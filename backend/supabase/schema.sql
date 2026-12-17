-- ============================================================
-- Gramin Dokan — Complete PostgreSQL / Supabase Schema
-- ============================================================

-- ============================================================
-- PART A: TABLES
-- ============================================================

CREATE TABLE shops (
  id UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT,
  upi_id TEXT,
  image_url TEXT,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn', 'banglish')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE shops ADD COLUMN IF NOT EXISTS image_url TEXT;

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  barcode TEXT,
  image_url TEXT,
  unit TEXT NOT NULL DEFAULT 'pcs', -- 'kg', 'g', 'L', 'ml', 'pcs', 'pkt'
  buying_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(10,2) NOT NULL,
  stock_qty NUMERIC(10,3) NOT NULL DEFAULT 0, -- Supports 0.250 kg
  min_stock_alert NUMERIC(10,3) NOT NULL DEFAULT 5,
  expiry_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  current_baki NUMERIC(10,2) NOT NULL DEFAULT 0,
  last_baki_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  total_amount NUMERIC(10,2) NOT NULL,
  cash_paid NUMERIC(10,2) NOT NULL DEFAULT 0,
  upi_paid NUMERIC(10,2) NOT NULL DEFAULT 0,
  baki_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_profit NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  qty NUMERIC(10,3) NOT NULL,
  unit_price NUMERIC(10,2) NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL
);

CREATE TABLE khata_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  bill_id UUID REFERENCES bills(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('DIYECHI', 'PEYECHI')),
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  pending_payable NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE supplier_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('PURCHASE', 'PAID')),
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- PART B: INDEXES
-- ============================================================
CREATE INDEX idx_products_shop ON products(shop_id);
CREATE INDEX idx_products_barcode ON products(shop_id, barcode) WHERE barcode IS NOT NULL;
CREATE INDEX idx_products_expiry ON products(shop_id, expiry_date) WHERE expiry_date IS NOT NULL;
CREATE INDEX idx_customers_shop ON customers(shop_id);
CREATE INDEX idx_bills_shop_date ON bills(shop_id, created_at DESC);
CREATE INDEX idx_khata_customer ON khata_transactions(customer_id, created_at DESC);
CREATE INDEX idx_supplier_tx_supplier ON supplier_transactions(supplier_id, created_at DESC);
CREATE INDEX idx_expenses_shop_date ON expenses(shop_id, expense_date DESC);

-- ============================================================
-- PART C: ROW LEVEL SECURITY (Multi-Shop Isolation)
-- ============================================================
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE khata_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shop_owner_all" ON shops FOR ALL USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "products_owner_all" ON products FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());
CREATE POLICY "customers_owner_all" ON customers FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());
CREATE POLICY "bills_owner_all" ON bills FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());
CREATE POLICY "khata_owner_all" ON khata_transactions FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());
CREATE POLICY "suppliers_owner_all" ON suppliers FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());
CREATE POLICY "supplier_tx_owner_all" ON supplier_transactions FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());
CREATE POLICY "expenses_owner_all" ON expenses FOR ALL USING (shop_id = auth.uid()) WITH CHECK (shop_id = auth.uid());

CREATE POLICY "bill_items_owner_all" ON bill_items FOR ALL
  USING (EXISTS (SELECT 1 FROM bills WHERE bills.id = bill_items.bill_id AND bills.shop_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM bills WHERE bills.id = bill_items.bill_id AND bills.shop_id = auth.uid()));

-- ============================================================
-- PART D: ATOMIC RPC FUNCTIONS
-- ============================================================

DROP FUNCTION IF EXISTS create_bill_atomic(UUID, NUMERIC, NUMERIC, NUMERIC, JSONB);

CREATE OR REPLACE FUNCTION create_bill_atomic(
  p_customer_id UUID,
  p_cash_paid NUMERIC,
  p_upi_paid NUMERIC,
  p_baki_amount NUMERIC,
  p_items JSONB,
  p_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_shop_id UUID := auth.uid();
  v_bill_id UUID := COALESCE(p_id, gen_random_uuid());
  v_item JSONB;
  v_product RECORD;
  v_total_amount NUMERIC(10,2) := 0;
  v_total_profit NUMERIC(10,2) := 0;
  v_qty NUMERIC(10,3);
  v_unit_price NUMERIC(10,2);
  v_subtotal NUMERIC(10,2);
  v_payment_sum NUMERIC(10,2);
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Idempotency: if offline sync retries an already-saved client bill ID, return it safely
  IF p_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM bills WHERE id = p_id AND shop_id = v_shop_id
  ) THEN
    RETURN p_id;
  END IF;

  IF p_cash_paid < 0 OR p_upi_paid < 0 OR p_baki_amount < 0 THEN
    RAISE EXCEPTION 'Negative payment amounts are not allowed';
  END IF;

  IF p_baki_amount > 0 AND p_customer_id IS NULL THEN
    RAISE EXCEPTION 'Customer is required when Baki amount is greater than zero';
  END IF;

  IF p_customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM customers WHERE id = p_customer_id AND shop_id = v_shop_id
  ) THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Bill must contain at least one item';
  END IF;

  INSERT INTO bills (id, shop_id, customer_id, total_amount, cash_paid, upi_paid, baki_amount, total_profit)
  VALUES (v_bill_id, v_shop_id, p_customer_id, 0, p_cash_paid, p_upi_paid, p_baki_amount, 0);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT id, name, buying_price, selling_price INTO v_product
    FROM products
    WHERE id = (v_item->>'product_id')::UUID AND shop_id = v_shop_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found';
    END IF;

    v_qty := (v_item->>'qty')::NUMERIC(10,3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero';
    END IF;

    v_unit_price := COALESCE((v_item->>'unit_price')::NUMERIC(10,2), v_product.selling_price);
    IF v_unit_price < 0 THEN
      RAISE EXCEPTION 'Item price cannot be negative';
    END IF;

    v_subtotal := ROUND(v_qty * v_unit_price, 2);

    v_total_amount := v_total_amount + v_subtotal;
    v_total_profit := v_total_profit + ROUND(v_qty * (v_unit_price - v_product.buying_price), 2);

    INSERT INTO bill_items (bill_id, product_id, product_name, qty, unit_price, subtotal)
    VALUES (v_bill_id, v_product.id, v_product.name, v_qty, v_unit_price, v_subtotal);

    UPDATE products
    SET stock_qty = stock_qty - v_qty, updated_at = NOW()
    WHERE id = v_product.id AND shop_id = v_shop_id;
  END LOOP;

  v_payment_sum := ROUND(p_cash_paid + p_upi_paid + p_baki_amount, 2);
  IF ABS(v_payment_sum - v_total_amount) > 0.01 THEN
    RAISE EXCEPTION 'Payment amounts (%) must equal bill total (%)', v_payment_sum, v_total_amount;
  END IF;

  UPDATE bills
  SET total_amount = v_total_amount, total_profit = v_total_profit
  WHERE id = v_bill_id;

  IF p_baki_amount > 0 AND p_customer_id IS NOT NULL THEN
    INSERT INTO khata_transactions (shop_id, customer_id, bill_id, type, amount, note)
    VALUES (v_shop_id, p_customer_id, v_bill_id, 'DIYECHI', p_baki_amount, 'Bill Baki');

    UPDATE customers
    SET current_baki = current_baki + p_baki_amount, last_baki_date = NOW()
    WHERE id = p_customer_id AND shop_id = v_shop_id;
  END IF;

  RETURN v_bill_id;
END;
$$;

CREATE OR REPLACE FUNCTION add_khata_entry(
  p_customer_id UUID,
  p_type TEXT,
  p_amount NUMERIC,
  p_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_shop_id UUID := auth.uid();
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero';
  END IF;

  IF p_type NOT IN ('DIYECHI', 'PEYECHI') THEN
    RAISE EXCEPTION 'Invalid khata entry type';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM customers WHERE id = p_customer_id AND shop_id = v_shop_id) THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  INSERT INTO khata_transactions (shop_id, customer_id, type, amount, note)
  VALUES (v_shop_id, p_customer_id, p_type, p_amount, p_note);

  IF p_type = 'DIYECHI' THEN
    UPDATE customers
    SET current_baki = current_baki + p_amount, last_baki_date = NOW()
    WHERE id = p_customer_id AND shop_id = v_shop_id;
  ELSIF p_type = 'PEYECHI' THEN
    UPDATE customers
    SET current_baki = GREATEST(0, current_baki - p_amount)
    WHERE id = p_customer_id AND shop_id = v_shop_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION delete_khata_entry_atomic(
  p_tx_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_shop_id UUID := auth.uid();
  v_tx RECORD;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, customer_id, type, amount INTO v_tx
  FROM khata_transactions
  WHERE id = p_tx_id AND shop_id = v_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Khata transaction not found';
  END IF;

  IF v_tx.type = 'DIYECHI' THEN
    UPDATE customers
    SET current_baki = GREATEST(0, current_baki - v_tx.amount)
    WHERE id = v_tx.customer_id AND shop_id = v_shop_id;
  ELSIF v_tx.type = 'PEYECHI' THEN
    UPDATE customers
    SET current_baki = current_baki + v_tx.amount
    WHERE id = v_tx.customer_id AND shop_id = v_shop_id;
  END IF;

  DELETE FROM khata_transactions
  WHERE id = p_tx_id AND shop_id = v_shop_id;
END;
$$;

CREATE OR REPLACE FUNCTION add_supplier_entry(
  p_supplier_id UUID,
  p_type TEXT,
  p_amount NUMERIC,
  p_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_shop_id UUID := auth.uid();
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero';
  END IF;

  IF p_type NOT IN ('PURCHASE', 'PAID') THEN
    RAISE EXCEPTION 'Invalid supplier entry type';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE id = p_supplier_id AND shop_id = v_shop_id) THEN
    RAISE EXCEPTION 'Supplier not found';
  END IF;

  INSERT INTO supplier_transactions (shop_id, supplier_id, type, amount, note)
  VALUES (v_shop_id, p_supplier_id, p_type, p_amount, p_note);

  IF p_type = 'PURCHASE' THEN
    UPDATE suppliers
    SET pending_payable = pending_payable + p_amount
    WHERE id = p_supplier_id AND shop_id = v_shop_id;
  ELSIF p_type = 'PAID' THEN
    UPDATE suppliers
    SET pending_payable = GREATEST(0, pending_payable - p_amount)
    WHERE id = p_supplier_id AND shop_id = v_shop_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION delete_supplier_entry_atomic(
  p_tx_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_shop_id UUID := auth.uid();
  v_tx RECORD;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, supplier_id, type, amount INTO v_tx
  FROM supplier_transactions
  WHERE id = p_tx_id AND shop_id = v_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier transaction not found';
  END IF;

  IF v_tx.type = 'PURCHASE' THEN
    UPDATE suppliers
    SET pending_payable = GREATEST(0, pending_payable - v_tx.amount)
    WHERE id = v_tx.supplier_id AND shop_id = v_shop_id;
  ELSIF v_tx.type = 'PAID' THEN
    UPDATE suppliers
    SET pending_payable = pending_payable + v_tx.amount
    WHERE id = v_tx.supplier_id AND shop_id = v_shop_id;
  END IF;

  DELETE FROM supplier_transactions
  WHERE id = p_tx_id AND shop_id = v_shop_id;
END;
$$;

CREATE OR REPLACE FUNCTION cancel_bill_atomic(
  p_bill_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_shop_id UUID := auth.uid();
  v_bill RECORD;
  v_item RECORD;
BEGIN
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id, customer_id, baki_amount INTO v_bill
  FROM bills
  WHERE id = p_bill_id AND shop_id = v_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill not found';
  END IF;

  -- Restore deducted product stock quantities
  FOR v_item IN
    SELECT product_id, qty FROM bill_items
    WHERE bill_id = p_bill_id AND product_id IS NOT NULL
  LOOP
    UPDATE products
    SET stock_qty = stock_qty + v_item.qty, updated_at = NOW()
    WHERE id = v_item.product_id AND shop_id = v_shop_id;
  END LOOP;

  -- Reverse added customer Baki & khata ledger entry
  IF v_bill.baki_amount > 0 AND v_bill.customer_id IS NOT NULL THEN
    UPDATE customers
    SET current_baki = GREATEST(0, current_baki - v_bill.baki_amount)
    WHERE id = v_bill.customer_id AND shop_id = v_shop_id;

    DELETE FROM khata_transactions
    WHERE bill_id = p_bill_id AND shop_id = v_shop_id;
  END IF;

  DELETE FROM bills
  WHERE id = p_bill_id AND shop_id = v_shop_id;
END;
$$;

-- ============================================================
-- PART E: PERMISSIONS FOR AUTHENTICATED SHOP OWNER
-- ============================================================
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION create_bill_atomic(UUID, NUMERIC, NUMERIC, NUMERIC, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION add_khata_entry(UUID, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_khata_entry_atomic(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION add_supplier_entry(UUID, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_supplier_entry_atomic(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION cancel_bill_atomic(UUID) TO authenticated;

-- ============================================================
-- PART F: SUPABASE STORAGE BUCKET (Shop & Product Images)
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('shop-assets', 'shop-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "public_read_shop_assets" ON storage.objects
  FOR SELECT USING (bucket_id = 'shop-assets');

CREATE POLICY "owner_upload_shop_assets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'shop-assets' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "owner_update_shop_assets" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'shop-assets' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "owner_delete_shop_assets" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'shop-assets' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- PART G: GLOBAL CROWDSOURCED MASTER PRODUCT CATALOG
-- ============================================================
CREATE TABLE IF NOT EXISTS master_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  barcode TEXT UNIQUE,
  brand TEXT,
  unit TEXT NOT NULL DEFAULT 'pcs',
  image_url TEXT,
  category TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_master_products_barcode ON master_products(barcode);
CREATE INDEX IF NOT EXISTS idx_master_products_name ON master_products(LOWER(name));

ALTER TABLE master_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read_master_products" ON master_products
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_master_products" ON master_products;
CREATE POLICY "authenticated_insert_master_products" ON master_products
  FOR INSERT TO authenticated
  WITH CHECK (created_by IS NULL OR created_by = auth.uid());

DROP POLICY IF EXISTS "authenticated_update_master_products" ON master_products;
CREATE POLICY "authenticated_update_master_products" ON master_products
  FOR UPDATE TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

GRANT SELECT, INSERT, UPDATE ON master_products TO authenticated;

-- ============================================================
-- PART H: FREE WEB PUSH SUBSCRIPTIONS (VAPID)
-- ============================================================
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, endpoint)
);

-- Migrate legacy global-unique constraint if table already existed
ALTER TABLE push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_endpoint_key;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'push_subscriptions_shop_id_endpoint_key'
  ) THEN
    ALTER TABLE push_subscriptions
      ADD CONSTRAINT push_subscriptions_shop_id_endpoint_key UNIQUE (shop_id, endpoint);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_shop ON push_subscriptions(shop_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_manage_push_subscriptions" ON push_subscriptions
  FOR ALL TO authenticated
  USING (shop_id = auth.uid())
  WITH CHECK (shop_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON push_subscriptions TO authenticated;
