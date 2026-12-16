import { db } from './db';
import { supabase, isSupabaseConfigured } from './supabase';
import { apiRequest, isApiConfigured } from './apiClient';

const listeners = new Set();
let syncing = false;
let initialized = false;

export function subscribeSync(listener) {
  listeners.add(listener);
  notifyListeners();
  return () => listeners.delete(listener);
}

async function notifyListeners() {
  const [pendingCount, failedCount] = await Promise.all([
    db.sync_queue.where('status').equals('pending').count(),
    db.sync_queue.where('status').equals('failed').count(),
  ]);
  const state = {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount,
    failedCount,
    syncing,
  };
  listeners.forEach((fn) => fn(state));
}

export async function enqueueSync(action, payload) {
  await db.sync_queue.add({
    action,
    payload,
    created_at: new Date().toISOString(),
    status: 'pending',
    retries: 0,
  });
  await notifyListeners();
}

export async function getPendingSyncCount() {
  return db.sync_queue.where('status').equals('pending').count();
}

export async function retryFailedSyncItems(shopId) {
  const failedItems = await db.sync_queue.where('status').equals('failed').toArray();
  for (const item of failedItems) {
    await db.sync_queue.update(item.local_id, { status: 'pending', retries: 0, error: null });
  }
  await notifyListeners();
  if (shopId) {
    return processSyncQueue(shopId);
  }
  return { synced: 0, failed: 0 };
}

export async function clearFailedSyncItems() {
  await db.sync_queue.where('status').equals('failed').delete();
  await notifyListeners();
}

function isPermanentSyncError(err) {
  const status = err?.status;
  if (typeof status === 'number' && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
    return true;
  }
  const code = String(err?.code || '');
  // PostgreSQL / PostgREST data, constraint, or raised business-rule errors
  if (['22P02', '23502', '23503', '23505', '23514', 'P0001', 'PGRST116'].includes(code)) {
    return true;
  }
  return false;
}

export async function processSyncQueue(shopId) {
  if (syncing || !isSupabaseConfigured || !supabase || !shopId) {
    await notifyListeners();
    return { synced: 0, failed: 0 };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await notifyListeners();
    return { synced: 0, failed: 0 };
  }

  syncing = true;
  await notifyListeners();

  let synced = 0;
  let failed = 0;

  try {
    const pendingItems = await db.sync_queue
      .where('status')
      .equals('pending')
      .sortBy('local_id');

    for (const item of pendingItems) {
      try {
        await executeRemoteAction(item.action, item.payload, shopId);
        await db.sync_queue.delete(item.local_id);
        synced += 1;
      } catch (err) {
        console.warn('Sync item failed:', item.action, err);
        const nextRetries = Number(item.retries || 0) + 1;
        if (isPermanentSyncError(err) || nextRetries >= 5) {
          await db.sync_queue.update(item.local_id, {
            status: 'failed',
            retries: nextRetries,
            error: err?.message || 'Sync failed',
          });
          failed += 1;
          // Continue processing remaining queue items so 1 bad entry cannot deadlock sync
          continue;
        }
        await db.sync_queue.update(item.local_id, {
          retries: nextRetries,
          error: err?.message || 'Network error',
        });
        failed += 1;
        break;
      }
    }
  } finally {
    syncing = false;
    await notifyListeners();
  }

  return { synced, failed };
}

async function executeViaFastApi(action, payload) {
  switch (action) {
    case 'UPSERT_SHOP':
      return apiRequest('PUT', '/api/shop', payload);
    case 'UPSERT_PRODUCT':
      return apiRequest('POST', '/api/products', payload);
    case 'DELETE_PRODUCT':
      return apiRequest('DELETE', `/api/products/${payload.id}`);
    case 'UPSERT_CUSTOMER':
      return apiRequest('POST', '/api/customers', payload);
    case 'UPDATE_CUSTOMER':
      return apiRequest('PATCH', `/api/customers/${payload.id}`, {
        name: payload.name,
        phone: payload.phone,
        address: payload.address,
      });
    case 'DELETE_CUSTOMER':
      return apiRequest('DELETE', `/api/customers/${payload.id}`);
    case 'CREATE_BILL':
      return apiRequest('POST', '/api/bills', payload);
    case 'CANCEL_BILL':
      return apiRequest('DELETE', `/api/bills/${payload.id}`);
    case 'ADD_KHATA_ENTRY':
      return apiRequest('POST', '/api/khata/entry', payload);
    case 'DELETE_KHATA_ENTRY':
      return apiRequest('DELETE', `/api/khata/${payload.id}`);
    case 'UPSERT_SUPPLIER':
      return apiRequest('POST', '/api/suppliers', payload);
    case 'UPDATE_SUPPLIER':
      return apiRequest('PATCH', `/api/suppliers/${payload.id}`, {
        name: payload.name,
        phone: payload.phone,
      });
    case 'DELETE_SUPPLIER':
      return apiRequest('DELETE', `/api/suppliers/${payload.id}`);
    case 'ADD_SUPPLIER_ENTRY':
      return apiRequest('POST', '/api/suppliers/entry', payload);
    case 'DELETE_SUPPLIER_ENTRY':
      return apiRequest('DELETE', `/api/suppliers/transactions/${payload.id}`);
    case 'ADD_EXPENSE':
      return apiRequest('POST', '/api/expenses', payload);
    case 'DELETE_EXPENSE':
      return apiRequest('DELETE', `/api/expenses/${payload.id}`);
    default:
      throw new Error(`Unknown sync action: ${action}`);
  }
}

export async function executeRemoteAction(action, payload, shopId) {
  if (isApiConfigured) {
    return executeViaFastApi(action, payload);
  }

  if (!supabase) throw new Error('Supabase not configured');

  switch (action) {
    case 'UPSERT_SHOP': {
      const { error } = await supabase.from('shops').upsert({
        id: shopId,
        ...payload,
      });
      if (error) throw error;
      break;
    }
    case 'UPSERT_PRODUCT': {
      const { error } = await supabase.from('products').upsert({
        ...payload,
        shop_id: shopId,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      break;
    }
    case 'DELETE_PRODUCT': {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', payload.id)
        .eq('shop_id', shopId);
      if (error) throw error;
      break;
    }
    case 'UPSERT_CUSTOMER': {
      const { error } = await supabase.from('customers').upsert({
        ...payload,
        shop_id: shopId,
      });
      if (error) throw error;
      break;
    }
    case 'UPDATE_CUSTOMER': {
      const { error } = await supabase
        .from('customers')
        .update({
          name: payload.name,
          phone: payload.phone,
          address: payload.address || '',
        })
        .eq('id', payload.id)
        .eq('shop_id', shopId);
      if (error) throw error;
      break;
    }
    case 'DELETE_CUSTOMER': {
      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', payload.id)
        .eq('shop_id', shopId);
      if (error) throw error;
      break;
    }
    case 'CREATE_BILL': {
      const baseRpc = {
        p_customer_id: payload.customer_id || null,
        p_cash_paid: Number(payload.cash_paid || 0),
        p_upi_paid: Number(payload.upi_paid || 0),
        p_baki_amount: Number(payload.baki_amount || 0),
        p_items: payload.items,
      };
      if (payload.id) {
        const { error } = await supabase.rpc('create_bill_atomic', {
          ...baseRpc,
          p_id: payload.id,
        });
        if (!error) break;
        if (!String(error.message || '').includes('p_id')) {
          throw error;
        }
      }
      const { error } = await supabase.rpc('create_bill_atomic', baseRpc);
      if (error) throw error;
      break;
    }
    case 'CANCEL_BILL': {
      const { error } = await supabase.rpc('cancel_bill_atomic', {
        p_bill_id: payload.id,
      });
      if (error) throw error;
      break;
    }
    case 'ADD_KHATA_ENTRY': {
      const { error } = await supabase.rpc('add_khata_entry', {
        p_customer_id: payload.customer_id,
        p_type: payload.type,
        p_amount: Number(payload.amount),
        p_note: payload.note || null,
      });
      if (error) throw error;
      break;
    }
    case 'DELETE_KHATA_ENTRY': {
      const { error } = await supabase.rpc('delete_khata_entry_atomic', {
        p_tx_id: payload.id,
      });
      if (error) throw error;
      break;
    }
    case 'UPSERT_SUPPLIER': {
      const { error } = await supabase.from('suppliers').upsert({
        ...payload,
        shop_id: shopId,
      });
      if (error) throw error;
      break;
    }
    case 'UPDATE_SUPPLIER': {
      const { error } = await supabase
        .from('suppliers')
        .update({
          name: payload.name,
          phone: payload.phone || '',
        })
        .eq('id', payload.id)
        .eq('shop_id', shopId);
      if (error) throw error;
      break;
    }
    case 'DELETE_SUPPLIER': {
      const { error } = await supabase
        .from('suppliers')
        .delete()
        .eq('id', payload.id)
        .eq('shop_id', shopId);
      if (error) throw error;
      break;
    }
    case 'ADD_SUPPLIER_ENTRY': {
      const { error } = await supabase.rpc('add_supplier_entry', {
        p_supplier_id: payload.supplier_id,
        p_type: payload.type,
        p_amount: Number(payload.amount),
        p_note: payload.note || null,
      });
      if (error) throw error;
      break;
    }
    case 'DELETE_SUPPLIER_ENTRY': {
      const { error } = await supabase.rpc('delete_supplier_entry_atomic', {
        p_tx_id: payload.id,
      });
      if (error) throw error;
      break;
    }
    case 'ADD_EXPENSE': {
      const { error } = await supabase.from('expenses').upsert({
        ...payload,
        shop_id: shopId,
      });
      if (error) throw error;
      break;
    }
    case 'DELETE_EXPENSE': {
      const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', payload.id)
        .eq('shop_id', shopId);
      if (error) throw error;
      break;
    }
    default:
      throw new Error(`Unknown sync action: ${action}`);
  }
}

export function initSyncListeners(getContext) {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const handleOnline = async () => {
    await notifyListeners();
    const { shopId, onSynced } = getContext();
    if (shopId) {
      const res = await processSyncQueue(shopId);
      if (res.synced > 0 && onSynced) {
        onSynced();
      }
    }
  };

  const handleOffline = () => {
    notifyListeners();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
}
