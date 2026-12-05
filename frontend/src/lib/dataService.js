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

  if (isApiConfigured) {
    const bundle = await apiRequest('GET', '/api/sync/bundle');
    shopData = bundle.shop;
    prodData = bundle.products;
    custData = bundle.customers;
    billData = bundle.bills;
    khataData = bundle.khata_transactions;
    suppData = bundle.suppliers;
    suppTxData = bundle.supplier_transactions;
    expData = bundle.expenses;
  } else {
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
        .limit(300),
      supabase
        .from('khata_transactions')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('suppliers').select('*').eq('shop_id', shopId).order('name'),
      supabase
        .from('supplier_transactions')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(500),
      supabase
        .from('expenses')
        .select('*')
        .eq('shop_id', shopId)
        .order('expense_date', { ascending: false })
        .limit(300),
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
  const record = {
    id: shopId,
    shop_name: profile.shop_name.trim(),
    owner_name: profile.owner_name.trim(),
    phone: profile.phone?.trim() || '',
    upi_id: profile.upi_id?.trim() || '',
    image_url: profile.image_url !== undefined ? profile.image_url : existing?.image_url || null,
    language: 'en',
    created_at: existing?.created_at || new Date().toISOString(),
  };
  await db.shops.put(record);
  await runOrQueue('UPSERT_SHOP', record, shopId);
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

export async function restockProduct(shopId, product, addedQty, newBuyingPrice) {
  const updated = {
    ...product,
    stock_qty: Number((Number(product.stock_qty || 0) + Number(addedQty || 0)).toFixed(3)),
    buying_price:
      newBuyingPrice !== '' && newBuyingPrice !== null && newBuyingPrice !== undefined
        ? Number(newBuyingPrice)
        : Number(product.buying_price || 0),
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
  const id = data.id || uuid();
  const initialBaki = Number(data.current_baki || 0);
  const record = {
    id,
    shop_id: shopId,
    name: data.name.trim(),
    phone: data.phone.trim(),
    address: data.address?.trim() || '',
    current_baki: initialBaki,
    last_baki_date: initialBaki > 0 ? new Date().toISOString() : data.last_baki_date || null,
    created_at: data.created_at || new Date().toISOString(),
  };
  await db.customers.put(record);
  await runOrQueue('UPSERT_CUSTOMER', record, shopId);

  if (!data.id && initialBaki > 0) {
    const tx = {
      id: uuid(),
      shop_id: shopId,
      customer_id: id,
      bill_id: null,
      type: 'DIYECHI',
      amount: initialBaki,
      note: 'Opening Baki',
      created_at: new Date().toISOString(),
    };
    await db.khata_transactions.put(tx);
  }
  return record;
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
        stock_qty: Math.max(0, Number((Number(prod.stock_qty) - qty).toFixed(3))),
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

  // 4. Sync cancellation to FastAPI / Supabase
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
  const record = {
    id: data.id || uuid(),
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

export async function addExpense({ shopId, title, amount, expenseDate }) {
  const record = {
    id: uuid(),
    shop_id: shopId,
    title: title.trim(),
    amount: Number(amount),
    expense_date: expenseDate || todayISO(),
    created_at: new Date().toISOString(),
  };
  await db.expenses.put(record);
  await runOrQueue('ADD_EXPENSE', record, shopId);
  return record;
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
        { onConflict: 'barcode' }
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

export async function searchOnlineCatalogSuggestions(query, limit = 8) {
  const cleanQ = String(query || '').trim();
  if (cleanQ.length < 2 || typeof navigator === 'undefined' || !navigator.onLine) {
    return [];
  }

  if (isApiConfigured) {
    try {
      const data = await apiRequest(
        'GET',
        `/api/products/catalog/search?q=${encodeURIComponent(cleanQ)}`
      );
      if (Array.isArray(data?.items)) {
        return data.items.slice(0, limit);
      }
    } catch {
      // fall through to direct Supabase / OpenFoodFacts
    }
  }

  const results = [];
  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase
        .from('master_products')
        .select('name,barcode,brand,unit,image_url')
        .ilike('name', `%${cleanQ}%`)
        .order('name', { ascending: true })
        .limit(8);
      if (Array.isArray(data)) {
        data.forEach((r) => {
          results.push({
            name: r.name,
            barcode: r.barcode || '',
            brand: r.brand || '',
            unit: r.unit || 'pkt',
            image_url: r.image_url || null,
            source: 'master_catalog',
          });
        });
      }
    } catch {
      // ignore if table not present
    }
  }

  if (cleanQ.length >= 3 && results.length < limit) {
    try {
      const resp = await fetch(
        `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
          cleanQ
        )}&search_simple=1&action=process&json=1&page_size=6&fields=code,product_name,product_name_en,brands,quantity,image_front_small_url`
      );
      if (resp.ok) {
        const data = await resp.json();
        for (const prod of data?.products || []) {
          const raw = (prod.product_name || prod.product_name_en || '').trim();
          const brand = (prod.brands || '').split(',')[0].trim();
          const qty = (prod.quantity || '').trim();
          const parts = [];
          if (brand && !raw.toLowerCase().includes(brand.toLowerCase())) parts.push(brand);
          if (raw) parts.push(raw);
          if (qty && !raw.toLowerCase().includes(qty.toLowerCase())) parts.push(qty);
          const fullName = parts.join(' ').trim();
          if (fullName) {
            results.push({
              name: fullName,
              barcode: String(prod.code || '').trim(),
              brand,
              unit: 'pkt',
              image_url: (prod.image_front_small_url || '').trim() || null,
              source: 'openfoodfacts_in',
            });
          }
        }
      }
    } catch {
      // ignore network failure
    }
  }

  return results.slice(0, limit);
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

  for (const domain of ['world.openfoodfacts.org', 'world.openbeautyfacts.org']) {
    try {
      const resp = await fetch(
        `https://${domain}/api/v2/product/${encodeURIComponent(
          clean
        )}.json?fields=product_name,product_name_en,brands,quantity,image_front_small_url`
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data?.status === 1 && data?.product) {
          const raw = (data.product.product_name || data.product.product_name_en || '').trim();
          const brand = (data.product.brands || '').split(',')[0].trim();
          const qty = (data.product.quantity || '').trim();
          const image_url = (data.product.image_front_small_url || '').trim() || null;
          const parts = [];
          if (brand && !raw.toLowerCase().includes(brand.toLowerCase())) parts.push(brand);
          if (raw) parts.push(raw);
          if (qty && !raw.toLowerCase().includes(qty.toLowerCase())) parts.push(qty);
          const fullName = parts.join(' ').trim();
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
      }
    } catch {
      // ignore network failure
    }
  }

  return { barcode: clean, found: false, partial: false, name: '', source: 'not_found' };
}
