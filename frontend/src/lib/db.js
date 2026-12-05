import Dexie from 'dexie';

export const db = new Dexie('GraminDokanDB');

db.version(1).stores({
  products: 'id, shop_id, name, barcode, stock_qty, expiry_date',
  customers: 'id, shop_id, name, phone, current_baki',
  bills: 'id, shop_id, customer_id, created_at',
  expenses: 'id, shop_id, expense_date',
  sync_queue: '++local_id, action, payload, created_at, status',
  // Extended offline stores for full offline & demo-mode parity
  bill_items: 'id, bill_id, product_id',
  khata_transactions: 'id, shop_id, customer_id, created_at',
  suppliers: 'id, shop_id, name',
  supplier_transactions: 'id, shop_id, supplier_id, created_at',
  shops: 'id',
});

db.version(2).stores({
  products: 'id, shop_id, name, barcode, stock_qty, expiry_date',
  customers: 'id, shop_id, name, phone, current_baki',
  bills: 'id, shop_id, customer_id, created_at',
  expenses: 'id, shop_id, expense_date',
  sync_queue: '++local_id, action, payload, created_at, status',
  bill_items: 'id, bill_id, product_id',
  khata_transactions: 'id, shop_id, customer_id, created_at',
  suppliers: 'id, shop_id, name',
  supplier_transactions: 'id, shop_id, supplier_id, created_at',
  shops: 'id',
  master_products: 'id, name, barcode, brand, unit',
});
