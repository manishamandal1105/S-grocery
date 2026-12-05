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
  const pendingCount = await db.sync_queue.where('status').equals('pending').count();
  const state = {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount,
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
  });
  await notifyListeners();
}

export async function getPendingSyncCount() {
  return db.sync_queue.where('status').equals('pending').count();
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
        console.warn('Sync item failed, will retry later:', item.action, err);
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
    case 'CREATE_BILL':
      return apiRequest('POST', '/api/bills', payload);
    case 'CANCEL_BILL':
      return apiRequest('DELETE', `/api/bills/${payload.id}`);
    case 'ADD_KHATA_ENTRY':
      return apiRequest('POST', '/api/khata/entry', payload);
    case 'UPSERT_SUPPLIER':
      return apiRequest('POST', '/api/suppliers', payload);
    case 'ADD_SUPPLIER_ENTRY':
      return apiRequest('POST', '/api/suppliers/entry', payload);
    case 'ADD_EXPENSE':
      return apiRequest('POST', '/api/expenses', payload);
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
    case 'CREATE_BILL': {
      const { error } = await supabase.rpc('create_bill_atomic', {
        p_customer_id: payload.customer_id || null,
        p_cash_paid: Number(payload.cash_paid || 0),
        p_upi_paid: Number(payload.upi_paid || 0),
        p_baki_amount: Number(payload.baki_amount || 0),
        p_items: payload.items,
      });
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
    case 'UPSERT_SUPPLIER': {
      const { error } = await supabase.from('suppliers').upsert({
        ...payload,
        shop_id: shopId,
      });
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
    case 'ADD_EXPENSE': {
      const { error } = await supabase.from('expenses').upsert({
        ...payload,
        shop_id: shopId,
      });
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
