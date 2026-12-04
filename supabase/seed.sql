-- ============================================================
-- Gramin Dokan — Sample Test Data Seed Script
-- ============================================================
-- Run this in Supabase SQL Editor AFTER:
--   1. Running supabase/schema.sql
--   2. Creating your 1 owner user in Authentication -> Users
-- ============================================================

-- Ensure authenticated role has required permissions (safe if already granted)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION create_bill_atomic(UUID, NUMERIC, NUMERIC, NUMERIC, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION add_khata_entry(UUID, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION add_supplier_entry(UUID, TEXT, NUMERIC, TEXT) TO authenticated;

DO $$
DECLARE
  v_shop_id UUID;

  v_p_rice UUID := gen_random_uuid();
  v_p_oil UUID := gen_random_uuid();
  v_p_dal UUID := gen_random_uuid();
  v_p_sugar UUID := gen_random_uuid();
  v_p_milk UUID := gen_random_uuid();
  v_p_biscuit UUID := gen_random_uuid();
  v_p_salt UUID := gen_random_uuid();
  v_p_potato UUID := gen_random_uuid();
  v_p_tea UUID := gen_random_uuid();
  v_p_soap UUID := gen_random_uuid();

  v_c_ratan UUID := gen_random_uuid();
  v_c_gita UUID := gen_random_uuid();
  v_c_subhash UUID := gen_random_uuid();
  v_c_kartik UUID := gen_random_uuid();

  v_b1 UUID := gen_random_uuid();
  v_b2 UUID := gen_random_uuid();

  v_s_haldar UUID := gen_random_uuid();
  v_s_nabadwip UUID := gen_random_uuid();
BEGIN
  -- Pick the single shop owner user from auth.users
  SELECT id INTO v_shop_id FROM auth.users ORDER BY created_at ASC LIMIT 1;

  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'No user found in auth.users. Create your owner user in Authentication -> Users first.';
  END IF;

  -- 1. Create Shop Profile if not already created
  INSERT INTO shops (id, shop_name, owner_name, phone, upi_id, language)
  VALUES (v_shop_id, 'Maa Tara Bhandar', 'Shop Owner', '9876543210', '9876543210@ybl', 'en')
  ON CONFLICT (id) DO NOTHING;

  -- Guard against accidental duplicate seed runs
  IF EXISTS (SELECT 1 FROM products WHERE shop_id = v_shop_id) THEN
    RAISE NOTICE 'Products already exist for this shop. Skipping seed.';
    RETURN;
  END IF;

  -- 2. Products (Loose kg/L, Packets, Low Stock, and Expiring Soon <= 15 days)
  INSERT INTO products (id, shop_id, name, unit, buying_price, selling_price, stock_qty, min_stock_alert, expiry_date)
  VALUES
    (v_p_rice,    v_shop_id, 'Miniket Rice',          'kg',  52.00,  60.00, 42.500, 10.000, NULL),
    (v_p_oil,     v_shop_id, 'Loose Mustard Oil',     'L',  140.00, 160.00, 14.000,  5.000, NULL),
    (v_p_dal,     v_shop_id, 'Masoor Dal',            'kg',  96.00, 112.00,  3.500,  5.000, NULL), -- Low stock alert
    (v_p_sugar,   v_shop_id, 'Sugar (Chini)',         'kg',  40.00,  46.00, 20.000,  5.000, NULL),
    (v_p_milk,    v_shop_id, 'Amul Taaza Milk 500ml', 'pkt', 25.00,  28.00, 10.000,  4.000, CURRENT_DATE + 3),  -- Expiring in 3 days
    (v_p_biscuit, v_shop_id, 'Marie Biscuit',         'pkt',  8.50,  10.00,  4.000,  5.000, CURRENT_DATE + 11), -- Low stock + expiring in 11 days
    (v_p_salt,    v_shop_id, 'Tata Salt 1kg',         'pkt', 22.00,  28.00, 16.000,  5.000, CURRENT_DATE + 180),
    (v_p_potato,  v_shop_id, 'Potato (Aloo)',         'kg',  20.00,  28.00, 28.000, 10.000, NULL),
    (v_p_tea,     v_shop_id, 'Loose Tea Leaf',        'kg', 260.00, 320.00,  4.500,  2.000, NULL),
    (v_p_soap,    v_shop_id, 'Lifebuoy Soap',         'pcs', 30.00,  36.00, 12.000,  4.000, CURRENT_DATE + 240);

  -- 3. Customers (Includes Overdue 15+ days, Recent Baki, and Clear balance)
  INSERT INTO customers (id, shop_id, name, phone, address, current_baki, last_baki_date, created_at)
  VALUES
    (v_c_ratan,   v_shop_id, 'Ratan Biswas', '9830011223', 'Kodamtala Para', 480.00, NOW() - INTERVAL '19 days', NOW() - INTERVAL '30 days'),
    (v_c_gita,    v_shop_id, 'Gita Devi',    '9748055667', 'School More',    185.00, NOW() - INTERVAL '3 days',  NOW() - INTERVAL '20 days'),
    (v_c_subhash, v_shop_id, 'Subhash Roy',  '9831044556', 'Station Road',    95.00, NOW() - INTERVAL '1 day',   NOW() - INTERVAL '15 days'),
    (v_c_kartik,  v_shop_id, 'Kartik Das',   '9123456780', 'Purba Para',       0.00, NOW() - INTERVAL '10 days', NOW() - INTERVAL '25 days');

  -- 4. Khata Ledger Transactions
  INSERT INTO khata_transactions (shop_id, customer_id, bill_id, type, amount, note, created_at)
  VALUES
    (v_shop_id, v_c_ratan,   NULL, 'DIYECHI', 480.00, 'Rice, Oil & Dal credit', NOW() - INTERVAL '19 days'),
    (v_shop_id, v_c_gita,    NULL, 'DIYECHI', 285.00, 'Monthly groceries',      NOW() - INTERVAL '4 days'),
    (v_shop_id, v_c_gita,    NULL, 'PEYECHI', 100.00, 'Cash payment received',  NOW() - INTERVAL '3 days'),
    (v_shop_id, v_c_kartik,  NULL, 'DIYECHI', 150.00, 'Sugar & Tea',            NOW() - INTERVAL '12 days'),
    (v_shop_id, v_c_kartik,  NULL, 'PEYECHI', 150.00, 'Full cash settled',      NOW() - INTERVAL '10 days');

  -- 5. Sample Today Bills (Cash + UPI bill, and Split Cash + Baki bill)
  INSERT INTO bills (id, shop_id, customer_id, total_amount, cash_paid, upi_paid, baki_amount, total_profit, created_at)
  VALUES
    (v_b1, v_shop_id, v_c_kartik,  220.00, 120.00, 100.00,  0.00, 28.50, NOW() - INTERVAL '2 hours'),
    (v_b2, v_shop_id, v_c_subhash, 196.00, 101.00,   0.00, 95.00, 26.50, NOW() - INTERVAL '45 minutes');

  INSERT INTO bill_items (bill_id, product_id, product_name, qty, unit_price, subtotal)
  VALUES
    (v_b1, v_p_rice,    'Miniket Rice',      2.000,  60.00, 120.00),
    (v_b1, v_p_oil,     'Loose Mustard Oil', 0.625, 160.00, 100.00),
    (v_b2, v_p_dal,     'Masoor Dal',        1.000, 112.00, 112.00),
    (v_b2, v_p_sugar,   'Sugar (Chini)',     1.000,  46.00,  46.00),
    (v_b2, v_p_biscuit, 'Marie Biscuit',     1.000,  10.00,  10.00),
    (v_b2, v_p_milk,    'Amul Taaza Milk 500ml', 1.000, 28.00, 28.00);

  INSERT INTO khata_transactions (shop_id, customer_id, bill_id, type, amount, note, created_at)
  VALUES
    (v_shop_id, v_c_subhash, v_b2, 'DIYECHI', 95.00, 'Bill Baki', NOW() - INTERVAL '45 minutes');

  -- 6. Mahajan (Suppliers) & Transactions
  INSERT INTO suppliers (id, shop_id, name, phone, pending_payable, created_at)
  VALUES
    (v_s_haldar,   v_shop_id, 'Haldar Wholesale',    '9831122334', 4500.00, NOW() - INTERVAL '12 days'),
    (v_s_nabadwip, v_shop_id, 'Nabadwip Oil Mill',   '9433099887', 1800.00, NOW() - INTERVAL '5 days');

  INSERT INTO supplier_transactions (shop_id, supplier_id, type, amount, note, created_at)
  VALUES
    (v_shop_id, v_s_haldar,   'PURCHASE', 6500.00, 'Rice & Dal wholesale',   NOW() - INTERVAL '7 days'),
    (v_shop_id, v_s_haldar,   'PAID',     2000.00, 'Paid via UPI',           NOW() - INTERVAL '4 days'),
    (v_shop_id, v_s_nabadwip, 'PURCHASE', 1800.00, 'Mustard oil tin',        NOW() - INTERVAL '2 days');

  -- 7. Daily Shop Expenses
  INSERT INTO expenses (shop_id, title, amount, expense_date)
  VALUES
    (v_shop_id, 'Van fare & Tea',        60.00, CURRENT_DATE),
    (v_shop_id, 'Shop electricity bill', 450.00, CURRENT_DATE - 2);
END $$;
