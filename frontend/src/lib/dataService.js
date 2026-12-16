import { db } from './db';
import { supabase, isSupabaseConfigured } from './supabase';
import { apiRequest, isApiConfigured } from './apiClient';
import { enqueueSync, executeRemoteAction, processSyncQueue } from './syncEngine';
import { todayISO } from '../utils/formatters';
import {
  STARTER_MASTER_PRODUCTS,
  searchStarterCatalog,
} from '../data/masterCatalog';

function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function canSyncOnline() {
  return (
    isSupabaseConfigured &&
    supabase &&
    typeof navigator !== 'undefined' &&
    navigator.onLine
  );
}

/**
 * Sync pending offline items first, then pull latest snapshot from Supabase into Dexie.
 */
export async function syncFromCloud(shopId) {
  if (!canSyncOnline() || !shopId) return;

  await processSyncQueue(shopId);
  const pending = await db.sync_queue.where('status').equals('pending').count();
  if (pending > 0) return;

  let shopData = null;
  let prodData = null;
  let custData = null;
  let billData = null;
  let khataData = null;
  let suppData = null;
  let suppTxData = null;
  let expData = null;

  let usedApiBundle = false;
  if (isApiConfigured) {
    try {
      const bundle = await apiRequest('GET', '/api/sync/bundle');
      shopData = bundle.shop;
      prodData = bundle.products;
      custData = bundle.customers;
      billData = bundle.bills;
      khataData = bundle.khata_transactions;
      suppData = bundle.suppliers;
      suppTxData = bundle.supplier_transactions;
      expData = bundle.expenses;
      usedApiBundle = true;
    } catch {
      // Fallback directly to Supabase if Render API is sleeping or unreachable
    }
  }

  if (!usedApiBundle) {
    const [
      shopRes,
      prodRes,
      custRes,
      billRes,
      khataRes,
      suppRes,
      suppTxRes,
      expRes,
    ] = await Promise.all([
      supabase.from('shops').select('*').eq('id', shopId).maybeSingle(),
      supabase.from('products').select('*').eq('shop_id', shopId).order('name'),
      supabase.from('customers').select('*').eq('shop_id', shopId).order('name'),
      supabase
        .from('bills')
        .select('*, bill_items(*)')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(2000),
      supabase
        .from('khata_transactions')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(2000),
      supabase.from('suppliers').select('*').eq('shop_id', shopId).order('name'),
      supabase
        .from('supplier_transactions')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(2000),
      supabase
        .from('expenses')
        .select('*')
        .eq('shop_id', shopId)
        .order('expense_date', { ascending: false })
        .limit(2000),
    ]);

    shopData = shopRes.data;
    prodData = prodRes.data;
    custData = custRes.data;
    billData = billRes.data;
    khataData = khataRes.data;
    suppData = suppRes.data;
    suppTxData = suppTxRes.data;
    expData = expRes.data;
  }

  if (shopData) {
    await db.shops.put(shopData);
  }

  if (prodData) {
    await db.products.where('shop_id').equals(shopId).delete();
    if (prodData.length) await db.products.bulkPut(prodData);
  }

  if (custData) {
    await db.customers.where('shop_id').equals(shopId).delete();
    if (custData.length) await db.customers.bulkPut(custData);
  }

  if (billData) {
    const existingBills = await db.bills.where('shop_id').equals(shopId).toArray();
    const existingBillIds = existingBills.map((b) => b.id);
    if (existingBillIds.length) {
      await db.bill_items.where('bill_id').anyOf(existingBillIds).delete();
    }
    await db.bills.where('shop_id').equals(shopId).delete();

    const billsOnly = [];
    const allItems = [];
    for (const row of billData) {
      const { bill_items: items = [], ...bill } = row;
      billsOnly.push(bill);
      items.forEach((it) => allItems.push(it));
    }
    if (billsOnly.length) await db.bills.bulkPut(billsOnly);
    if (allItems.length) await db.bill_items.bulkPut(allItems);
  }

  if (khataData) {
    await db.khata_transactions.where('shop_id').equals(shopId).delete();
    if (khataData.length) await db.khata_transactions.bulkPut(khataData);
  }

  if (suppData) {
    await db.suppliers.where('shop_id').equals(shopId).delete();
    if (suppData.length) await db.suppliers.bulkPut(suppData);
  }

  if (suppTxData) {
    await db.supplier_transactions.where('shop_id').equals(shopId).delete();
    if (suppTxData.length) await db.supplier_transactions.bulkPut(suppTxData);
  }

  if (expData) {
    await db.expenses.where('shop_id').equals(shopId).delete();
    if (expData.length) await db.expenses.bulkPut(expData);
  }
}

async function runOrQueue(action, payload, shopId) {
  if (!isSupabaseConfigured) return;
  if (canSyncOnline()) {
    try {
      await executeRemoteAction(action, payload, shopId);
      return;
    } catch (err) {
      console.warn(`Online action ${action} failed, queuing offline:`, err);
    }
  }
  await enqueueSync(action, payload);
}

// ============================================================
// READ HELPERS (Fast IndexedDB reads)
// ============================================================

export async function loadShopBundle(shopId) {
  const [
    shop,
    products,
    customers,
    bills,
    billItems,
    khataTransactions,
    suppliers,
    supplierTransactions,
    expenses,
  ] = await Promise.all([
    db.shops.get(shopId),
    db.products.where('shop_id').equals(shopId).toArray(),
    db.customers.where('shop_id').equals(shopId).toArray(),
    db.bills.where('shop_id').equals(shopId).toArray(),
    db.bill_items.toArray(),
    db.khata_transactions.where('shop_id').equals(shopId).toArray(),
    db.suppliers.where('shop_id').equals(shopId).toArray(),
    db.supplier_transactions.where('shop_id').equals(shopId).toArray(),
    db.expenses.where('shop_id').equals(shopId).toArray(),
  ]);

  products.sort((a, b) => a.name.localeCompare(b.name));
  customers.sort((a, b) => Number(b.current_baki || 0) - Number(a.current_baki || 0));
  bills.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  khataTransactions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  suppliers.sort((a, b) => Number(b.pending_payable || 0) - Number(a.pending_payable || 0));
  supplierTransactions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  expenses.sort((a, b) => (b.expense_date || '').localeCompare(a.expense_date || ''));

  const billIdsSet = new Set(bills.map((b) => b.id));
  const scopedBillItems = billItems.filter((it) => billIdsSet.has(it.bill_id));

  return {
    shop,
    products,
    customers,
    bills,
    billItems: scopedBillItems,
    khataTransactions,
    suppliers,
    supplierTransactions,
    expenses,
  };
}

// ============================================================
// WRITE MUTATIONS (Optimistic Dexie + Supabase/Queue)
// ============================================================

export async function saveShopProfile(shopId, profile) {
  const existing = await db.shops.get(shopId);
  const lang = ['en', 'bn', 'banglish'].includes(profile.language)
    ? profile.language
    : existing?.language || 'en';
  const record = {
    id: shopId,
    shop_name: profile.shop_name.trim(),
    owner_name: profile.owner_name.trim(),
    phone: profile.phone?.trim() || '',
    upi_id: profile.upi_id?.trim() || '',
    image_url: profile.image_url !== undefined ? profile.image_url : existing?.image_url || null,
    language: lang,
    created_at: existing?.created_at || new Date().toISOString(),
  };
  await db.shops.put(record);
  // Sync shop profile without blocking setup UI if backend cold-starts
  runOrQueue('UPSERT_SHOP', record, shopId).catch((err) => {
    console.warn('Background shop sync deferred:', err);
  });
  return record;
}

export async function upsertProduct(shopId, data) {
  const id = data.id || uuid();
  const record = {
    id,
    shop_id: shopId,
    name: data.name.trim(),
    barcode: data.barcode?.trim() || null,
    image_url: data.image_url?.trim() || null,
    unit: data.unit || 'pcs',
    buying_price: Number(data.buying_price || 0),
    selling_price: Number(data.selling_price || 0),
    stock_qty: Number(Number(data.stock_qty || 0).toFixed(3)),
    min_stock_alert: Number(Number(data.min_stock_alert ?? 5).toFixed(3)),
    expiry_date: data.expiry_date || null,
    updated_at: new Date().toISOString(),
  };
  await db.products.put(record);
  await runOrQueue('UPSERT_PRODUCT', record, shopId);
  // Crowdsource into local & shared master catalog without blocking shop save
  saveMasterProductCache({
    name: record.name,
    barcode: record.barcode,
    unit: record.unit,
    image_url: record.image_url,
  });
  return record;
}

export async function restockProduct(
  shopId,
  product,
  addedQty,
  newBuyingPrice,
  newSellingPrice
) {
  const hasNewSell =
    newSellingPrice !== '' &&
    newSellingPrice !== null &&
    newSellingPrice !== undefined &&
    Number(newSellingPrice) > 0;

  const updated = {
    ...product,
    stock_qty: Number((Number(product.stock_qty || 0) + Number(addedQty || 0)).toFixed(3)),
    buying_price:
      newBuyingPrice !== '' && newBuyingPrice !== null && newBuyingPrice !== undefined
        ? Number(newBuyingPrice)
        : Number(product.buying_price || 0),
    selling_price: hasNewSell
      ? Number(newSellingPrice)
      : Number(product.selling_price || 0),
    updated_at: new Date().toISOString(),
  };
  await db.products.put(updated);
  await runOrQueue('UPSERT_PRODUCT', updated, shopId);
  return updated;
}

export async function deleteProduct(shopId, productId) {
  await db.products.delete(productId);
  await runOrQueue('DELETE_PRODUCT', { id: productId }, shopId);
}

export async function saveCustomer(shopId, data) {
  const isEdit = Boolean(data.id);
  if (isEdit) {
    const existing = await db.customers.get(data.id);
    const updated = {
      ...(existing || {}),
      id: data.id,
      shop_id: shopId,
      name: data.name.trim(),
      phone: data.phone.trim(),
      address: data.address?.trim() || '',
      current_baki: Number(existing?.current_baki ?? data.current_baki ?? 0),
      last_baki_date: existing?.last_baki_date ?? data.last_baki_date ?? null,
      created_at: existing?.created_at || data.created_at || new Date().toISOString(),
    };
    await db.customers.put(updated);
    await runOrQueue(
      'UPDATE_CUSTOMER',
      { id: updated.id, name: updated.name, phone: updated.phone, address: updated.address },
      shopId
    );
    return updated;
  }

  const id = uuid();
  const initialBaki = Number(Number(data.current_baki || 0).toFixed(2));
  const now = new Date().toISOString();
  const localRecord = {
    id,
    shop_id: shopId,
    name: data.name.trim(),
    phone: data.phone.trim(),
    address: data.address?.trim() || '',
    current_baki: initialBaki,
    last_baki_date: initialBaki > 0 ? now : null,
    created_at: now,
  };
  await db.customers.put(localRecord);

  // Sync customer with 0 balance first, then record opening baki via atomic khata entry so ledger stays synced
  await runOrQueue(
    'UPSERT_CUSTOMER',
    {
      ...localRecord,
      current_baki: 0,
      last_baki_date: null,
    },
    shopId
  );

  if (initialBaki > 0) {
    const tx = {
      id: uuid(),
      shop_id: shopId,
      customer_id: id,
      bill_id: null,
      type: 'DIYECHI',
      amount: initialBaki,
      note: 'Opening Baki',
      created_at: now,
    };
    await db.khata_transactions.put(tx);
    await runOrQueue(
      'ADD_KHATA_ENTRY',
      { customer_id: id, type: 'DIYECHI', amount: initialBaki, note: 'Opening Baki' },
      shopId
    );
  }
  return localRecord;
}

export async function deleteCustomer(shopId, customerId) {
  await db.khata_transactions.where('customer_id').equals(customerId).delete();
  await db.customers.delete(customerId);
  await runOrQueue('DELETE_CUSTOMER', { id: customerId }, shopId);
}

export async function deleteKhataEntry(shopId, tx) {
  if (!tx?.id) return;
  const cust = await db.customers.get(tx.customer_id);
  if (cust) {
    const curr = Number(cust.current_baki || 0);
    const amt = Number(tx.amount || 0);
    const nextBaki =
      tx.type === 'DIYECHI'
        ? Math.max(0, Number((curr - amt).toFixed(2)))
        : Number((curr + amt).toFixed(2));
    await db.customers.put({ ...cust, current_baki: nextBaki });
  }
  await db.khata_transactions.delete(tx.id);
  await runOrQueue('DELETE_KHATA_ENTRY', { id: tx.id }, shopId);
}

export async function createBillAtomic({
  shopId,
  customerId,
  cashPaid,
  upiPaid,
  bakiAmount,
  items,
}) {
  const billId = uuid();
  const now = new Date().toISOString();

  let totalAmount = 0;
  let totalProfit = 0;
  const createdItems = [];

  for (const item of items) {
    const prod = await db.products.get(item.product_id);
    const qty = Number(Number(item.qty).toFixed(3));
    const unitPrice = Number(item.unit_price ?? prod?.selling_price ?? 0);
    const buyPrice = Number(prod?.buying_price ?? 0);
    const subtotal = Number((qty * unitPrice).toFixed(2));
    const profit = Number((qty * (unitPrice - buyPrice)).toFixed(2));

    totalAmount += subtotal;
    totalProfit += profit;

    createdItems.push({
      id: uuid(),
      bill_id: billId,
      product_id: item.product_id,
      product_name: prod?.name || item.product_name,
      qty,
      unit_price: unitPrice,
      subtotal,
    });

    if (prod) {
      await db.products.put({
        ...prod,
        stock_qty: Number((Number(prod.stock_qty) - qty).toFixed(3)),
        updated_at: now,
      });
    }
  }

  totalAmount = Number(totalAmount.toFixed(2));
  totalProfit = Number(totalProfit.toFixed(2));

  const bill = {
    id: billId,
    shop_id: shopId,
    customer_id: customerId || null,
    total_amount: totalAmount,
    cash_paid: Number(Number(cashPaid || 0).toFixed(2)),
    upi_paid: Number(Number(upiPaid || 0).toFixed(2)),
    baki_amount: Number(Number(bakiAmount || 0).toFixed(2)),
    total_profit: totalProfit,
    created_at: now,
  };

  await db.bills.put(bill);
  await db.bill_items.bulkPut(createdItems);

  if (bakiAmount > 0 && customerId) {
    await db.khata_transactions.put({
      id: uuid(),
      shop_id: shopId,
      customer_id: customerId,
      bill_id: billId,
      type: 'DIYECHI',
      amount: Number(bakiAmount),
      note: 'Bill Baki',
      created_at: now,
    });
    const cust = await db.customers.get(customerId);
    if (cust) {
      await db.customers.put({
        ...cust,
        current_baki: Number((Number(cust.current_baki || 0) + Number(bakiAmount)).toFixed(2)),
        last_baki_date: now,
      });
    }
  }

  const rpcPayload = {
    id: billId,
    customer_id: customerId || null,
    cash_paid: bill.cash_paid,
    upi_paid: bill.upi_paid,
    baki_amount: bill.baki_amount,
    items: items.map((i) => ({
      product_id: i.product_id,
      qty: Number(i.qty),
      unit_price: Number(i.unit_price),
    })),
  };

  await runOrQueue('CREATE_BILL', rpcPayload, shopId);
  if (canSyncOnline()) {
    try {
      await syncFromCloud(shopId);
    } catch {
      // ignore background refresh errors
    }
  }
  return { bill, items: createdItems };
}

export async function cancelBillAtomic(shopId, bill, items = []) {
  const now = new Date().toISOString();

  // 1. Restore deducted stock quantities in local Dexie cache
  for (const item of items) {
    if (!item.product_id) continue;
    const prod = await db.products.get(item.product_id);
    if (prod) {
      await db.products.put({
        ...prod,
        stock_qty: Number((Number(prod.stock_qty || 0) + Number(item.qty || 0)).toFixed(3)),
        updated_at: now,
      });
    }
  }

  // 2. Reverse customer Baki & khata transaction in local Dexie cache
  const bakiAmt = Number(bill.baki_amount || 0);
  if (bakiAmt > 0 && bill.customer_id) {
    const cust = await db.customers.get(bill.customer_id);
    if (cust) {
      await db.customers.put({
        ...cust,
        current_baki: Math.max(0, Number((Number(cust.current_baki || 0) - bakiAmt).toFixed(2))),
      });
    }
    await db.khata_transactions.where('bill_id').equals(bill.id).delete();
  }

  // 3. Remove bill & bill_items from Dexie
  await db.bill_items.where('bill_id').equals(bill.id).delete();
  await db.bills.delete(bill.id);

  // 4. If the offline CREATE_BILL hasn't synced yet, drop it directly from queue instead of create+cancel
  const pendingCreate = await db.sync_queue
    .where('status')
    .equals('pending')
    .filter((q) => q.action === 'CREATE_BILL' && q.payload?.id === bill.id)
    .first();

  if (pendingCreate) {
    await db.sync_queue.delete(pendingCreate.local_id);
    return;
  }

  // 5. Sync cancellation to FastAPI / Supabase
  await runOrQueue('CANCEL_BILL', { id: bill.id }, shopId);
}

export async function addKhataEntry({ shopId, customerId, type, amount, note }) {
  const numAmt = Number(amount);
  const now = new Date().toISOString();

  await db.khata_transactions.put({
    id: uuid(),
    shop_id: shopId,
    customer_id: customerId,
    bill_id: null,
    type,
    amount: numAmt,
    note: note?.trim() || '',
    created_at: now,
  });

  const cust = await db.customers.get(customerId);
  if (cust) {
    const current = Number(cust.current_baki || 0);
    const nextBaki =
      type === 'DIYECHI'
        ? Number((current + numAmt).toFixed(2))
        : Math.max(0, Number((current - numAmt).toFixed(2)));
    await db.customers.put({
      ...cust,
      current_baki: nextBaki,
      last_baki_date: type === 'DIYECHI' ? now : cust.last_baki_date,
    });
  }

  await runOrQueue(
    'ADD_KHATA_ENTRY',
    { customer_id: customerId, type, amount: numAmt, note: note?.trim() || null },
    shopId
  );
}

export async function saveSupplier(shopId, data) {
  const isEdit = Boolean(data.id);
  if (isEdit) {
    const existing = await db.suppliers.get(data.id);
    const updated = {
      ...(existing || {}),
      id: data.id,
      shop_id: shopId,
      name: data.name.trim(),
      phone: data.phone?.trim() || '',
      pending_payable: Number(existing?.pending_payable ?? data.pending_payable ?? 0),
      created_at: existing?.created_at || data.created_at || new Date().toISOString(),
    };
    await db.suppliers.put(updated);
    await runOrQueue(
      'UPDATE_SUPPLIER',
      { id: updated.id, name: updated.name, phone: updated.phone },
      shopId
    );
    return updated;
  }

  const record = {
    id: uuid(),
    shop_id: shopId,
    name: data.name.trim(),
    phone: data.phone?.trim() || '',
    pending_payable: Number(data.pending_payable || 0),
    created_at: data.created_at || new Date().toISOString(),
  };
  await db.suppliers.put(record);
  await runOrQueue('UPSERT_SUPPLIER', record, shopId);
  return record;
}

export async function deleteSupplier(shopId, supplierId) {
  await db.supplier_transactions.where('supplier_id').equals(supplierId).delete();
  await db.suppliers.delete(supplierId);
  await runOrQueue('DELETE_SUPPLIER', { id: supplierId }, shopId);
}

export async function addSupplierEntry({ shopId, supplierId, type, amount, note }) {
  const numAmt = Number(amount);
  const now = new Date().toISOString();

  await db.supplier_transactions.put({
    id: uuid(),
    shop_id: shopId,
    supplier_id: supplierId,
    type,
    amount: numAmt,
    note: note?.trim() || '',
    created_at: now,
  });

  const supp = await db.suppliers.get(supplierId);
  if (supp) {
    const current = Number(supp.pending_payable || 0);
    const nextPayable =
      type === 'PURCHASE'
        ? Number((current + numAmt).toFixed(2))
        : Math.max(0, Number((current - numAmt).toFixed(2)));
    await db.suppliers.put({
      ...supp,
      pending_payable: nextPayable,
    });
  }

  await runOrQueue(
    'ADD_SUPPLIER_ENTRY',
    { supplier_id: supplierId, type, amount: numAmt, note: note?.trim() || null },
    shopId
  );
}

export async function deleteSupplierEntry(shopId, tx) {
  if (!tx?.id) return;
  const supp = await db.suppliers.get(tx.supplier_id);
  if (supp) {
    const curr = Number(supp.pending_payable || 0);
    const amt = Number(tx.amount || 0);
    const nextPayable =
      tx.type === 'PURCHASE'
        ? Math.max(0, Number((curr - amt).toFixed(2)))
        : Number((curr + amt).toFixed(2));
    await db.suppliers.put({ ...supp, pending_payable: nextPayable });
  }
  await db.supplier_transactions.delete(tx.id);
  await runOrQueue('DELETE_SUPPLIER_ENTRY', { id: tx.id }, shopId);
}

export async function addExpense({ shopId, id, title, amount, expenseDate, createdAt }) {
  const record = {
    id: id || uuid(),
    shop_id: shopId,
    title: title.trim(),
    amount: Number(amount),
    expense_date: expenseDate || todayISO(),
    created_at: createdAt || new Date().toISOString(),
  };
  await db.expenses.put(record);
  await runOrQueue('ADD_EXPENSE', record, shopId);
  return record;
}

export async function deleteExpense(shopId, expenseId) {
  await db.expenses.delete(expenseId);
  await runOrQueue('DELETE_EXPENSE', { id: expenseId }, shopId);
}

function normalizeMasterKey(name) {
  return String(name || '').trim().toLowerCase();
}

async function saveMasterProductCache({ name, barcode, brand, unit, image_url }) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) return;
  const cleanBarcode = String(barcode || '').trim() || null;
  const masterId = cleanBarcode
    ? `barcode:${cleanBarcode}`
    : `name:${normalizeMasterKey(cleanName)}`;

  const entry = {
    id: masterId,
    name: cleanName,
    barcode: cleanBarcode,
    brand: String(brand || '').trim() || '',
    unit: unit || 'pkt',
    image_url: String(image_url || '').trim() || null,
  };

  try {
    await db.master_products.put(entry);
  } catch {
    // ignore local IndexedDB cache error
  }

  if (!canSyncOnline()) return;
  try {
    if (cleanBarcode) {
      await supabase.from('master_products').upsert(
        {
          name: cleanName,
          barcode: cleanBarcode,
          brand: entry.brand || null,
          unit: entry.unit,
          image_url: entry.image_url,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'barcode', ignoreDuplicates: true }
      );
    } else {
      const { data: existing } = await supabase
        .from('master_products')
        .select('id')
        .ilike('name', cleanName)
        .limit(1);
      if (!existing || existing.length === 0) {
        await supabase.from('master_products').insert({
          name: cleanName,
          brand: entry.brand || null,
          unit: entry.unit,
          image_url: entry.image_url,
        });
      }
    }
  } catch {
    // non-fatal if master_products migration is not yet applied
  }
}

export async function searchLocalCatalogSuggestions(
  query,
  { shopProducts = [], limit = 10 } = {}
) {
  const q = normalizeMasterKey(query);
  if (q.length < 2) return [];

  let localMaster = [];
  try {
    const allLocal = await db.master_products.toArray();
    localMaster = allLocal
      .filter((m) => normalizeMasterKey(m.name).includes(q))
      .map((m) => ({
        name: m.name,
        barcode: m.barcode || '',
        brand: m.brand || '',
        unit: m.unit || 'pkt',
        image_url: m.image_url || null,
        source: 'master_catalog',
      }));
  } catch {
    localMaster = [];
  }

  const starterHits = searchStarterCatalog(q, limit);
  const shopHits = (shopProducts || [])
    .filter((p) => normalizeMasterKey(p.name).includes(q))
    .slice(0, 4)
    .map((p) => ({
      name: p.name,
      barcode: p.barcode || '',
      brand: '',
      unit: p.unit || 'pcs',
      image_url: p.image_url || null,
      source: 'shop_existing',
    }));

  const seen = new Set();
  const merged = [];
  for (const item of [...localMaster, ...starterHits, ...shopHits]) {
    const key = normalizeMasterKey(item.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= limit) break;
  }
  return merged;
}

const OPENFACTS_FIELDS =
  'code,product_name,product_name_en,brands,quantity,image_front_small_url,image_small_url,image_front_url,image_thumb_url,image_url';

function extractOpenFactsImage(prod) {
  if (!prod) return null;
  for (const key of [
    'image_front_small_url',
    'image_small_url',
    'image_front_url',
    'image_thumb_url',
    'image_url',
  ]) {
    const val = String(prod[key] || '').trim();
    if (val) return val;
  }
  return null;
}

function formatOpenFactsName(prod) {
  const raw = (prod?.product_name || prod?.product_name_en || '').trim();
  const brand = (prod?.brands || '').split(',')[0].trim();
  const qty = (prod?.quantity || '').trim();
  const parts = [];
  if (brand && !raw.toLowerCase().includes(brand.toLowerCase())) parts.push(brand);
  if (raw) parts.push(raw);
  if (qty && !raw.toLowerCase().includes(qty.toLowerCase())) parts.push(qty);
  return { raw, brand, fullName: parts.join(' ').trim() };
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function queryOpenFactsDomainByName(domain, cleanQ, sourceLabel, pageSize = 6) {
  const url = `https://${domain}/cgi/search.pl?search_terms=${encodeURIComponent(
    cleanQ
  )}&search_simple=1&action=process&json=1&page_size=${pageSize}&fields=${OPENFACTS_FIELDS}`;
  const data = await fetchJsonWithTimeout(url, 4500);
  if (!data?.products) return [];

  const items = [];
  for (const prod of data.products) {
    const { raw, brand, fullName } = formatOpenFactsName(prod);
    if (!raw || !fullName) continue;
    items.push({
      name: fullName,
      barcode: String(prod.code || '').trim(),
      brand,
      unit: 'pkt',
      image_url: extractOpenFactsImage(prod),
      source: sourceLabel,
    });
  }
  return items;
}

async function searchOpenFactsBrowser(cleanQ, limit = 8) {
  if (cleanQ.length < 2) return [];
  const [foodHits, beautyHits] = await Promise.all([
    queryOpenFactsDomainByName('in.openfoodfacts.org', cleanQ, 'openfoodfacts_in', 6),
    queryOpenFactsDomainByName('world.openbeautyfacts.org', cleanQ, 'openbeautyfacts', 5),
  ]);
  const combined = [...foodHits, ...beautyHits];
  combined.sort((a, b) => (a.image_url ? 0 : 1) - (b.image_url ? 0 : 1));
  return combined.slice(0, limit);
}

export async function searchOnlineCatalogSuggestions(query, limit = 10) {
  const cleanQ = String(query || '').trim();
  if (cleanQ.length < 2 || typeof navigator === 'undefined' || !navigator.onLine) {
    return [];
  }

  const backendOrSupabasePromise = (async () => {
    if (isApiConfigured) {
      try {
        const data = await apiRequest(
          'GET',
          `/api/products/catalog/search?q=${encodeURIComponent(cleanQ)}`
        );
        if (Array.isArray(data?.items) && data.items.length > 0) {
          return data.items;
        }
      } catch {
        // fall through to direct Supabase
      }
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data } = await supabase
          .from('master_products')
          .select('name,barcode,brand,unit,image_url')
          .ilike('name', `%${cleanQ}%`)
          .order('name', { ascending: true })
          .limit(8);
        if (Array.isArray(data)) {
          return data.map((r) => ({
            name: r.name,
            barcode: r.barcode || '',
            brand: r.brand || '',
            unit: r.unit || 'pkt',
            image_url: r.image_url || null,
            source: 'master_catalog',
          }));
        }
      } catch {
        // ignore if table not present
      }
    }
    return [];
  })();

  const [dbItems, browserOpenFacts] = await Promise.all([
    backendOrSupabasePromise,
    searchOpenFactsBrowser(cleanQ, limit),
  ]);

  const byKey = new Map();
  for (const item of [...dbItems, ...browserOpenFacts]) {
    const key = normalizeMasterKey(item.name);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { ...item });
    } else {
      if (!prev.image_url && item.image_url) prev.image_url = item.image_url;
      if (!prev.barcode && item.barcode) prev.barcode = item.barcode;
    }
  }

  const merged = Array.from(byKey.values());
  merged.sort((a, b) => (a.image_url ? 0 : 1) - (b.image_url ? 0 : 1));
  return merged.slice(0, limit);
}

/**
 * Best-effort free thumbnail lookup by product name (OpenFoodFacts/OpenBeautyFacts first,
 * Wikipedia summary thumbnail fallback for loose/fresh groceries).
 */
export async function fetchProductImageByName(productName) {
  const rawName = String(productName || '').trim();
  if (rawName.length < 2 || typeof navigator === 'undefined' || !navigator.onLine) {
    return null;
  }

  // Strip bracket hints & trailing sizes like "(Aloo)", "(Loose)", "500ml", "1kg"
  const cleanSearch = rawName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(\.\d+)?\s*(kg|g|ml|l|pcs|pkt)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const query = cleanSearch || rawName;
  const queryTokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);

  const openFactsHits = await searchOpenFactsBrowser(query, 6);
  const scoredHit = openFactsHits
    .filter((h) => h.image_url)
    .map((h) => {
      const lower = h.name.toLowerCase();
      const score = queryTokens.reduce((acc, tok) => acc + (lower.includes(tok) ? 1 : 0), 0);
      return { item: h, score };
    })
    .sort((a, b) => b.score - a.score)[0];

  if (scoredHit && scoredHit.score > 0) {
    saveMasterProductCache({
      name: rawName,
      barcode: scoredHit.item.barcode,
      brand: scoredHit.item.brand,
      unit: scoredHit.item.unit,
      image_url: scoredHit.item.image_url,
    });
    return scoredHit.item.image_url;
  }

  // Fallback for loose staples/vegetables via Wikimedia/Wikipedia thumbnails (CORS origin=*)
  const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=1&prop=pageimages&pithumbsize=240&format=json&origin=*`;
  const wikiData = await fetchJsonWithTimeout(wikiUrl, 4000);
  const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
  const thumb = pages[0]?.thumbnail?.source || null;
  if (thumb) {
    saveMasterProductCache({ name: rawName, image_url: thumb });
  }
  return thumb;
}

export async function lookupBarcodeProduct(barcode) {
  const clean = String(barcode || '').trim();
  if (!clean) return { found: false, name: '' };

  // 1. Check local Dexie master cache & built-in starter catalog first (instant & offline)
  try {
    const localHit = await db.master_products.where('barcode').equals(clean).first();
    if (localHit?.name) {
      return {
        barcode: clean,
        found: true,
        partial: false,
        name: localHit.name,
        brand: localHit.brand || '',
        unit: localHit.unit || 'pkt',
        image_url: localHit.image_url || null,
        source: 'master_catalog',
      };
    }
  } catch {
    // ignore local read error
  }

  const starterHit = STARTER_MASTER_PRODUCTS.find((p) => p.barcode === clean);
  if (starterHit) {
    return {
      barcode: clean,
      found: true,
      partial: false,
      name: starterHit.name,
      brand: starterHit.brand || '',
      unit: starterHit.unit || 'pkt',
      image_url: starterHit.image_url || null,
      source: 'starter_catalog',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { found: false, name: '', source: 'offline' };
  }

  if (isApiConfigured) {
    try {
      const apiRes = await apiRequest('GET', `/api/products/lookup/${encodeURIComponent(clean)}`);
      if (apiRes?.found && apiRes?.name) {
        saveMasterProductCache({
          name: apiRes.name,
          barcode: clean,
          brand: apiRes.brand,
          unit: apiRes.unit || 'pkt',
          image_url: apiRes.image_url,
        });
      }
      return apiRes;
    } catch {
      // Fall through to Supabase / public OpenFoodFacts lookup
    }
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase
        .from('master_products')
        .select('name,barcode,brand,unit,image_url')
        .eq('barcode', clean)
        .limit(1);
      if (data && data[0]?.name) {
        saveMasterProductCache({ ...data[0], barcode: clean });
        return {
          barcode: clean,
          found: true,
          partial: false,
          name: data[0].name,
          brand: data[0].brand || '',
          unit: data[0].unit || 'pkt',
          image_url: data[0].image_url || null,
          source: 'master_catalog',
        };
      }
    } catch {
      // continue to OpenFoodFacts
    }
  }

  for (const domain of ['in.openfoodfacts.org', 'world.openfoodfacts.org', 'world.openbeautyfacts.org']) {
    try {
      const data = await fetchJsonWithTimeout(
        `https://${domain}/api/v2/product/${encodeURIComponent(
          clean
        )}.json?fields=${OPENFACTS_FIELDS}`,
        5000
      );
      if (data?.status === 1 && data?.product) {
        const { raw, brand, fullName } = formatOpenFactsName(data.product);
        const image_url = extractOpenFactsImage(data.product);
        if (fullName) {
          const result = {
            barcode: clean,
            found: Boolean(raw),
            partial: !raw,
            name: fullName,
            brand,
            unit: 'pkt',
            image_url,
            source: domain,
          };
          if (result.found) {
            saveMasterProductCache(result);
          }
          return result;
        }
      }
    } catch {
      // ignore network failure
    }
  }

  return { barcode: clean, found: false, partial: false, name: '', source: 'not_found' };
}
