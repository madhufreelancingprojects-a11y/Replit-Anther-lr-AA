-- =============================================================================
-- AMMAIYAPPA TRANSPORT — LR & BILLING MANAGEMENT (DIRECT ACCESS MODE)
-- Complete Supabase PostgreSQL Schema & Atomic Sequential Numbering
-- =============================================================================
-- Run this entire script inside the Supabase Dashboard -> SQL Editor.
-- Safe to run on a fresh project. Do NOT expose your service_role key anywhere.
-- Note: Direct-access mode allows the web app to open without a login screen.
-- Anyone with your deployed app URL and anon key can read/write these tables.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. UTILITY TRIGGER: Auto-maintain updated_at timestamps
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. COMPANY SETTINGS TABLE (Single workspace row: id = 1)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'Ammaiyappa Transport',
  tagline TEXT DEFAULT 'Fleet Owners & Transport Contractors',
  logo_url TEXT DEFAULT '',
  address TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  pan_number TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  bank_account_name TEXT DEFAULT 'Ammaiyappa Transport',
  bank_account_number TEXT DEFAULT '',
  bank_ifsc TEXT DEFAULT '',
  bank_branch TEXT DEFAULT '',
  signature_url TEXT DEFAULT '',
  stamp_url TEXT DEFAULT '',
  jurisdiction TEXT DEFAULT '',
  lr_terms TEXT DEFAULT E'1. Goods are booked strictly at Owner''s Risk unless otherwise specified.\n2. Consignment will be delivered against surrender of the original Consignee Copy.\n3. The transport company is not responsible for leakage, breakage, or perishable deterioration.\n4. Subject to local jurisdiction only.',
  bill_terms TEXT DEFAULT E'1. Payment is due within the agreed credit period from the bill date.\n2. Please make cheques/NEFT/RTGS payable to the company bank account listed above.\n3. Interest may apply on overdue invoices as per mutual agreement.\n4. Subject to local jurisdiction only.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.company_settings (id, company_name)
VALUES (1, 'Ammaiyappa Transport')
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_company_settings_updated_at ON public.company_settings;
CREATE TRIGGER trg_company_settings_updated_at
  BEFORE UPDATE ON public.company_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. ATOMIC COUNTERS (lr_counter starts at 24 -> first LR is AA-0025)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lr_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  prefix TEXT NOT NULL DEFAULT 'AA',
  last_number INTEGER NOT NULL DEFAULT 24 CHECK (last_number >= 24),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.lr_counter (id, prefix, last_number)
VALUES (1, 'AA', 24)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.bill_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  prefix TEXT NOT NULL DEFAULT 'INV',
  last_number INTEGER NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.bill_counter (id, prefix, last_number)
VALUES (1, 'INV', 0)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. LORRY RECEIPTS (lrs) TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lrs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lr_number TEXT NOT NULL UNIQUE,
  lr_date DATE NOT NULL DEFAULT CURRENT_DATE,

  consignor_name TEXT NOT NULL,
  consignor_address TEXT DEFAULT '',
  consignor_gst TEXT DEFAULT '',

  consignee_name TEXT NOT NULL,
  consignee_address TEXT DEFAULT '',
  consignee_gst TEXT DEFAULT '',

  from_location TEXT NOT NULL,
  to_location TEXT NOT NULL,

  vehicle_number TEXT DEFAULT '',
  vehicle_type TEXT DEFAULT '',
  driver_name TEXT DEFAULT '',
  driver_mobile TEXT DEFAULT '',

  invoice_number TEXT DEFAULT '',
  invoice_date DATE,
  invoice_value NUMERIC(14, 2) DEFAULT 0,
  eway_bill_number TEXT DEFAULT '',

  num_packages INTEGER NOT NULL DEFAULT 0 CHECK (num_packages >= 0),
  packing_method TEXT DEFAULT '',
  description_of_goods TEXT NOT NULL DEFAULT '',
  hsn_code TEXT DEFAULT '',

  actual_weight NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (actual_weight >= 0),
  charged_weight NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (charged_weight >= 0),
  weight_unit TEXT NOT NULL DEFAULT 'KG' CHECK (weight_unit IN ('KG', 'MT', 'TON', 'NOS')),

  freight_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (freight_amount >= 0),
  loading_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (loading_charges >= 0),
  unloading_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (unloading_charges >= 0),
  other_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (other_charges >= 0),
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),

  payment_type TEXT NOT NULL DEFAULT 'To Pay' CHECK (payment_type IN ('To Pay', 'Paid', 'TBB')),
  risk_type TEXT NOT NULL DEFAULT 'Owner Risk' CHECK (risk_type IN ('Owner Risk', 'Carrier Risk')),
  remarks TEXT DEFAULT '',

  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Cancelled')),
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT DEFAULT '',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lrs_created ON public.lrs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lrs_lr_number ON public.lrs (lr_number);
CREATE INDEX IF NOT EXISTS idx_lrs_lr_date ON public.lrs (lr_date DESC);
CREATE INDEX IF NOT EXISTS idx_lrs_consignor ON public.lrs (consignor_name);
CREATE INDEX IF NOT EXISTS idx_lrs_consignee ON public.lrs (consignee_name);

DROP TRIGGER IF EXISTS trg_lrs_updated_at ON public.lrs;
CREATE TRIGGER trg_lrs_updated_at
  BEFORE UPDATE ON public.lrs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Hard guarantee: An existing LR number can NEVER be altered after creation.
CREATE OR REPLACE FUNCTION public.prevent_lr_number_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.lr_number IS DISTINCT FROM OLD.lr_number THEN
    RAISE EXCEPTION 'LR number (%) is permanent and cannot be modified.', OLD.lr_number;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lrs_immutable_number ON public.lrs;
CREATE TRIGGER trg_lrs_immutable_number
  BEFORE UPDATE ON public.lrs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_lr_number_change();

-- -----------------------------------------------------------------------------
-- 5. BILLS & BILL ITEMS TABLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number TEXT NOT NULL UNIQUE,
  bill_date DATE NOT NULL DEFAULT CURRENT_DATE,

  customer_name TEXT NOT NULL,
  customer_address TEXT DEFAULT '',
  customer_gst TEXT DEFAULT '',

  primary_lr_number TEXT DEFAULT '',
  from_location TEXT DEFAULT '',
  to_location TEXT DEFAULT '',
  vehicle_number TEXT DEFAULT '',
  description TEXT DEFAULT '',

  freight_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (freight_charges >= 0),
  loading_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (loading_charges >= 0),
  unloading_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (unloading_charges >= 0),
  other_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (other_charges >= 0),
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),

  is_gst_bill BOOLEAN NOT NULL DEFAULT TRUE,
  gst_type TEXT NOT NULL DEFAULT 'CGST_SGST' CHECK (gst_type IN ('CGST_SGST', 'IGST', 'NONE')),
  gst_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (gst_percentage >= 0 AND gst_percentage <= 100),
  cgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),

  amount_in_words TEXT DEFAULT '',
  payment_terms TEXT DEFAULT '',
  remarks TEXT DEFAULT '',

  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Cancelled')),
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT DEFAULT '',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bills_created ON public.bills (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bills_bill_number ON public.bills (bill_number);
CREATE INDEX IF NOT EXISTS idx_bills_customer ON public.bills (customer_name);

DROP TRIGGER IF EXISTS trg_bills_updated_at ON public.bills;
CREATE TRIGGER trg_bills_updated_at
  BEFORE UPDATE ON public.bills
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Hard guarantee: An existing Bill number can NEVER be altered after creation.
CREATE OR REPLACE FUNCTION public.prevent_bill_number_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.bill_number IS DISTINCT FROM OLD.bill_number THEN
    RAISE EXCEPTION 'Bill number (%) is permanent and cannot be modified.', OLD.bill_number;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bills_immutable_number ON public.bills;
CREATE TRIGGER trg_bills_immutable_number
  BEFORE UPDATE ON public.bills
  FOR EACH ROW EXECUTE FUNCTION public.prevent_bill_number_change();

CREATE TABLE IF NOT EXISTS public.bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  lr_id UUID REFERENCES public.lrs(id) ON DELETE SET NULL,
  lr_number TEXT DEFAULT '',
  lr_date DATE,
  from_location TEXT DEFAULT '',
  to_location TEXT DEFAULT '',
  vehicle_number TEXT DEFAULT '',
  description TEXT DEFAULT '',
  num_packages INTEGER NOT NULL DEFAULT 0 CHECK (num_packages >= 0),
  weight NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (weight >= 0),
  freight_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (freight_charges >= 0),
  loading_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (loading_charges >= 0),
  unloading_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (unloading_charges >= 0),
  other_charges NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (other_charges >= 0),
  line_total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bill_items_bill_id ON public.bill_items (bill_id, sort_order);

-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (DIRECT ACCESS — NO LOGIN REQUIRED)
-- -----------------------------------------------------------------------------
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lr_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lrs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_items ENABLE ROW LEVEL SECURITY;

-- company_settings
DROP POLICY IF EXISTS "Direct read company_settings" ON public.company_settings;
CREATE POLICY "Direct read company_settings" ON public.company_settings
  FOR SELECT TO anon, authenticated USING (id = 1);

DROP POLICY IF EXISTS "Direct insert company_settings" ON public.company_settings;
CREATE POLICY "Direct insert company_settings" ON public.company_settings
  FOR INSERT TO anon, authenticated WITH CHECK (id = 1);

DROP POLICY IF EXISTS "Direct update company_settings" ON public.company_settings;
CREATE POLICY "Direct update company_settings" ON public.company_settings
  FOR UPDATE TO anon, authenticated USING (id = 1) WITH CHECK (id = 1);

-- counters: no direct client read/write; modified ONLY via SECURITY DEFINER RPCs
DROP POLICY IF EXISTS "Deny direct access lr_counter" ON public.lr_counter;
CREATE POLICY "Deny direct access lr_counter" ON public.lr_counter
  FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct access bill_counter" ON public.bill_counter;
CREATE POLICY "Deny direct access bill_counter" ON public.bill_counter
  FOR ALL USING (false) WITH CHECK (false);

-- lrs
DROP POLICY IF EXISTS "Direct select lrs" ON public.lrs;
CREATE POLICY "Direct select lrs" ON public.lrs
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Direct insert lrs" ON public.lrs;
CREATE POLICY "Direct insert lrs" ON public.lrs
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Direct update lrs" ON public.lrs;
CREATE POLICY "Direct update lrs" ON public.lrs
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- Soft cancellation only: disallow permanent deletion via client
DROP POLICY IF EXISTS "Block hard delete lrs" ON public.lrs;
CREATE POLICY "Block hard delete lrs" ON public.lrs
  FOR DELETE TO anon, authenticated USING (false);

-- bills
DROP POLICY IF EXISTS "Direct select bills" ON public.bills;
CREATE POLICY "Direct select bills" ON public.bills
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Direct insert bills" ON public.bills;
CREATE POLICY "Direct insert bills" ON public.bills
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Direct update bills" ON public.bills;
CREATE POLICY "Direct update bills" ON public.bills
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Block hard delete bills" ON public.bills;
CREATE POLICY "Block hard delete bills" ON public.bills
  FOR DELETE TO anon, authenticated USING (false);

-- bill_items
DROP POLICY IF EXISTS "Direct all bill_items" ON public.bill_items;
CREATE POLICY "Direct all bill_items" ON public.bill_items
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 7. ATOMIC SEQUENTIAL NUMBERING & TRANSACTIONAL RPC FUNCTIONS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.peek_next_lr_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_last INTEGER;
BEGIN
  SELECT prefix, last_number INTO v_prefix, v_last
  FROM public.lr_counter
  WHERE id = 1;

  IF NOT FOUND THEN
    v_prefix := 'AA';
    v_last := 24;
  END IF;

  RETURN v_prefix || '-' || LPAD((v_last + 1)::TEXT, 4, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.peek_next_bill_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_last INTEGER;
BEGIN
  SELECT prefix, last_number INTO v_prefix, v_last
  FROM public.bill_counter
  WHERE id = 1;

  IF NOT FOUND THEN
    v_prefix := 'INV';
    v_last := 0;
  END IF;

  RETURN v_prefix || '-' || LPAD((v_last + 1)::TEXT, 4, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.create_lr_atomic(p_data JSONB)
RETURNS public.lrs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_next_num INTEGER;
  v_lr_number TEXT;
  v_freight NUMERIC(14, 2);
  v_loading NUMERIC(14, 2);
  v_unloading NUMERIC(14, 2);
  v_other NUMERIC(14, 2);
  v_total NUMERIC(14, 2);
  v_inserted public.lrs;
BEGIN
  IF COALESCE(TRIM(p_data ->> 'consignor_name'), '') = '' THEN
    RAISE EXCEPTION 'Consignor name is required.';
  END IF;
  IF COALESCE(TRIM(p_data ->> 'consignee_name'), '') = '' THEN
    RAISE EXCEPTION 'Consignee name is required.';
  END IF;
  IF COALESCE(TRIM(p_data ->> 'from_location'), '') = '' THEN
    RAISE EXCEPTION 'From location is required.';
  END IF;
  IF COALESCE(TRIM(p_data ->> 'to_location'), '') = '' THEN
    RAISE EXCEPTION 'To location is required.';
  END IF;

  -- Lock counter row exclusively for the duration of this transaction
  UPDATE public.lr_counter
  SET last_number = last_number + 1,
      updated_at = NOW()
  WHERE id = 1
  RETURNING prefix, last_number INTO v_prefix, v_next_num;

  IF NOT FOUND THEN
    INSERT INTO public.lr_counter (id, prefix, last_number)
    VALUES (1, 'AA', 25)
    RETURNING prefix, last_number INTO v_prefix, v_next_num;
  END IF;

  v_lr_number := v_prefix || '-' || LPAD(v_next_num::TEXT, 4, '0');

  v_freight   := GREATEST(COALESCE((p_data ->> 'freight_amount')::NUMERIC, 0), 0);
  v_loading   := GREATEST(COALESCE((p_data ->> 'loading_charges')::NUMERIC, 0), 0);
  v_unloading := GREATEST(COALESCE((p_data ->> 'unloading_charges')::NUMERIC, 0), 0);
  v_other     := GREATEST(COALESCE((p_data ->> 'other_charges')::NUMERIC, 0), 0);
  v_total     := v_freight + v_loading + v_unloading + v_other;

  INSERT INTO public.lrs (
    lr_number, lr_date,
    consignor_name, consignor_address, consignor_gst,
    consignee_name, consignee_address, consignee_gst,
    from_location, to_location,
    vehicle_number, vehicle_type, driver_name, driver_mobile,
    invoice_number, invoice_date, invoice_value, eway_bill_number,
    num_packages, packing_method, description_of_goods, hsn_code,
    actual_weight, charged_weight, weight_unit,
    freight_amount, loading_charges, unloading_charges, other_charges, total_amount,
    payment_type, risk_type, remarks, status
  ) VALUES (
    v_lr_number,
    COALESCE(NULLIF(p_data ->> 'lr_date', '')::DATE, CURRENT_DATE),
    TRIM(p_data ->> 'consignor_name'),
    COALESCE(p_data ->> 'consignor_address', ''),
    UPPER(TRIM(COALESCE(p_data ->> 'consignor_gst', ''))),
    TRIM(p_data ->> 'consignee_name'),
    COALESCE(p_data ->> 'consignee_address', ''),
    UPPER(TRIM(COALESCE(p_data ->> 'consignee_gst', ''))),
    TRIM(p_data ->> 'from_location'),
    TRIM(p_data ->> 'to_location'),
    UPPER(TRIM(COALESCE(p_data ->> 'vehicle_number', ''))),
    TRIM(COALESCE(p_data ->> 'vehicle_type', '')),
    TRIM(COALESCE(p_data ->> 'driver_name', '')),
    TRIM(COALESCE(p_data ->> 'driver_mobile', '')),
    TRIM(COALESCE(p_data ->> 'invoice_number', '')),
    NULLIF(p_data ->> 'invoice_date', '')::DATE,
    GREATEST(COALESCE((p_data ->> 'invoice_value')::NUMERIC, 0), 0),
    TRIM(COALESCE(p_data ->> 'eway_bill_number', '')),
    GREATEST(COALESCE((p_data ->> 'num_packages')::INTEGER, 0), 0),
    TRIM(COALESCE(p_data ->> 'packing_method', '')),
    TRIM(COALESCE(p_data ->> 'description_of_goods', '')),
    TRIM(COALESCE(p_data ->> 'hsn_code', '')),
    GREATEST(COALESCE((p_data ->> 'actual_weight')::NUMERIC, 0), 0),
    GREATEST(COALESCE((p_data ->> 'charged_weight')::NUMERIC, 0), 0),
    CASE
      WHEN COALESCE(p_data ->> 'weight_unit', 'KG') IN ('KG', 'MT', 'TON', 'NOS')
        THEN COALESCE(p_data ->> 'weight_unit', 'KG')
      ELSE 'KG'
    END,
    v_freight, v_loading, v_unloading, v_other, v_total,
    CASE
      WHEN COALESCE(p_data ->> 'payment_type', 'To Pay') IN ('To Pay', 'Paid', 'TBB')
        THEN COALESCE(p_data ->> 'payment_type', 'To Pay')
      ELSE 'To Pay'
    END,
    CASE
      WHEN COALESCE(p_data ->> 'risk_type', 'Owner Risk') IN ('Owner Risk', 'Carrier Risk')
        THEN COALESCE(p_data ->> 'risk_type', 'Owner Risk')
      ELSE 'Owner Risk'
    END,
    COALESCE(p_data ->> 'remarks', ''),
    'Active'
  )
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_bill_atomic(p_bill JSONB, p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_next_num INTEGER;
  v_bill_number TEXT;
  v_bill_id UUID;
  v_item JSONB;
  v_sort INTEGER := 0;
  v_bill_row public.bills;
  v_items_json JSONB;
  v_freight NUMERIC(14, 2);
  v_loading NUMERIC(14, 2);
  v_unloading NUMERIC(14, 2);
  v_other NUMERIC(14, 2);
  v_subtotal NUMERIC(14, 2);
  v_is_gst BOOLEAN;
  v_gst_type TEXT;
  v_gst_pct NUMERIC(5, 2);
  v_cgst NUMERIC(14, 2) := 0;
  v_sgst NUMERIC(14, 2) := 0;
  v_igst NUMERIC(14, 2) := 0;
  v_grand NUMERIC(14, 2);
BEGIN
  IF COALESCE(TRIM(p_bill ->> 'customer_name'), '') = '' THEN
    RAISE EXCEPTION 'Customer name is required.';
  END IF;

  UPDATE public.bill_counter
  SET last_number = last_number + 1,
      updated_at = NOW()
  WHERE id = 1
  RETURNING prefix, last_number INTO v_prefix, v_next_num;

  IF NOT FOUND THEN
    INSERT INTO public.bill_counter (id, prefix, last_number)
    VALUES (1, 'INV', 1)
    RETURNING prefix, last_number INTO v_prefix, v_next_num;
  END IF;

  v_bill_number := v_prefix || '-' || LPAD(v_next_num::TEXT, 4, '0');

  v_freight   := GREATEST(COALESCE((p_bill ->> 'freight_charges')::NUMERIC, 0), 0);
  v_loading   := GREATEST(COALESCE((p_bill ->> 'loading_charges')::NUMERIC, 0), 0);
  v_unloading := GREATEST(COALESCE((p_bill ->> 'unloading_charges')::NUMERIC, 0), 0);
  v_other     := GREATEST(COALESCE((p_bill ->> 'other_charges')::NUMERIC, 0), 0);
  v_subtotal  := ROUND(v_freight + v_loading + v_unloading + v_other, 2);

  v_is_gst := COALESCE((p_bill ->> 'is_gst_bill')::BOOLEAN, TRUE);
  v_gst_pct := CASE WHEN v_is_gst THEN LEAST(GREATEST(COALESCE((p_bill ->> 'gst_percentage')::NUMERIC, 0), 0), 100) ELSE 0 END;
  v_gst_type := CASE
    WHEN NOT v_is_gst THEN 'NONE'
    WHEN COALESCE(p_bill ->> 'gst_type', 'CGST_SGST') IN ('CGST_SGST', 'IGST') THEN COALESCE(p_bill ->> 'gst_type', 'CGST_SGST')
    ELSE 'CGST_SGST'
  END;

  IF v_gst_type = 'CGST_SGST' THEN
    v_cgst := ROUND(v_subtotal * (v_gst_pct / 2.0) / 100.0, 2);
    v_sgst := ROUND(v_subtotal * (v_gst_pct / 2.0) / 100.0, 2);
  ELSIF v_gst_type = 'IGST' THEN
    v_igst := ROUND(v_subtotal * v_gst_pct / 100.0, 2);
  END IF;

  v_grand := ROUND(v_subtotal + v_cgst + v_sgst + v_igst, 2);

  INSERT INTO public.bills (
    bill_number, bill_date,
    customer_name, customer_address, customer_gst,
    primary_lr_number, from_location, to_location, vehicle_number, description,
    freight_charges, loading_charges, unloading_charges, other_charges, subtotal,
    is_gst_bill, gst_type, gst_percentage, cgst_amount, sgst_amount, igst_amount, grand_total,
    amount_in_words, payment_terms, remarks, status
  ) VALUES (
    v_bill_number,
    COALESCE(NULLIF(p_bill ->> 'bill_date', '')::DATE, CURRENT_DATE),
    TRIM(p_bill ->> 'customer_name'),
    COALESCE(p_bill ->> 'customer_address', ''),
    UPPER(TRIM(COALESCE(p_bill ->> 'customer_gst', ''))),
    TRIM(COALESCE(p_bill ->> 'primary_lr_number', '')),
    TRIM(COALESCE(p_bill ->> 'from_location', '')),
    TRIM(COALESCE(p_bill ->> 'to_location', '')),
    UPPER(TRIM(COALESCE(p_bill ->> 'vehicle_number', ''))),
    TRIM(COALESCE(p_bill ->> 'description', '')),
    v_freight, v_loading, v_unloading, v_other, v_subtotal,
    v_is_gst, v_gst_type, v_gst_pct, v_cgst, v_sgst, v_igst, v_grand,
    TRIM(COALESCE(p_bill ->> 'amount_in_words', '')),
    TRIM(COALESCE(p_bill ->> 'payment_terms', '')),
    COALESCE(p_bill ->> 'remarks', ''),
    'Active'
  )
  RETURNING * INTO v_bill_row;

  v_bill_id := v_bill_row.id;

  IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      INSERT INTO public.bill_items (
        bill_id, lr_id, lr_number, lr_date,
        from_location, to_location, vehicle_number, description,
        num_packages, weight,
        freight_charges, loading_charges, unloading_charges, other_charges, line_total,
        sort_order
      ) VALUES (
        v_bill_id,
        NULLIF(v_item ->> 'lr_id', '')::UUID,
        TRIM(COALESCE(v_item ->> 'lr_number', '')),
        NULLIF(v_item ->> 'lr_date', '')::DATE,
        TRIM(COALESCE(v_item ->> 'from_location', '')),
        TRIM(COALESCE(v_item ->> 'to_location', '')),
        UPPER(TRIM(COALESCE(v_item ->> 'vehicle_number', ''))),
        TRIM(COALESCE(v_item ->> 'description', '')),
        GREATEST(COALESCE((v_item ->> 'num_packages')::INTEGER, 0), 0),
        GREATEST(COALESCE((v_item ->> 'weight')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'freight_charges')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'loading_charges')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'unloading_charges')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'other_charges')::NUMERIC, 0), 0),
        GREATEST(
          COALESCE((v_item ->> 'freight_charges')::NUMERIC, 0) +
          COALESCE((v_item ->> 'loading_charges')::NUMERIC, 0) +
          COALESCE((v_item ->> 'unloading_charges')::NUMERIC, 0) +
          COALESCE((v_item ->> 'other_charges')::NUMERIC, 0),
          0
        ),
        v_sort
      );
      v_sort := v_sort + 1;
    END LOOP;
  END IF;

  SELECT COALESCE(jsonb_agg(bi ORDER BY bi.sort_order), '[]'::JSONB)
  INTO v_items_json
  FROM public.bill_items bi
  WHERE bi.bill_id = v_bill_id;

  RETURN to_jsonb(v_bill_row) || jsonb_build_object('items', v_items_json);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_bill_atomic(p_bill_id UUID, p_bill JSONB, p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_sort INTEGER := 0;
  v_bill_row public.bills;
  v_items_json JSONB;
  v_freight NUMERIC(14, 2);
  v_loading NUMERIC(14, 2);
  v_unloading NUMERIC(14, 2);
  v_other NUMERIC(14, 2);
  v_subtotal NUMERIC(14, 2);
  v_is_gst BOOLEAN;
  v_gst_type TEXT;
  v_gst_pct NUMERIC(5, 2);
  v_cgst NUMERIC(14, 2) := 0;
  v_sgst NUMERIC(14, 2) := 0;
  v_igst NUMERIC(14, 2) := 0;
  v_grand NUMERIC(14, 2);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.bills WHERE id = p_bill_id) THEN
    RAISE EXCEPTION 'Bill not found.';
  END IF;

  v_freight   := GREATEST(COALESCE((p_bill ->> 'freight_charges')::NUMERIC, 0), 0);
  v_loading   := GREATEST(COALESCE((p_bill ->> 'loading_charges')::NUMERIC, 0), 0);
  v_unloading := GREATEST(COALESCE((p_bill ->> 'unloading_charges')::NUMERIC, 0), 0);
  v_other     := GREATEST(COALESCE((p_bill ->> 'other_charges')::NUMERIC, 0), 0);
  v_subtotal  := ROUND(v_freight + v_loading + v_unloading + v_other, 2);

  v_is_gst := COALESCE((p_bill ->> 'is_gst_bill')::BOOLEAN, TRUE);
  v_gst_pct := CASE WHEN v_is_gst THEN LEAST(GREATEST(COALESCE((p_bill ->> 'gst_percentage')::NUMERIC, 0), 0), 100) ELSE 0 END;
  v_gst_type := CASE
    WHEN NOT v_is_gst THEN 'NONE'
    WHEN COALESCE(p_bill ->> 'gst_type', 'CGST_SGST') IN ('CGST_SGST', 'IGST') THEN COALESCE(p_bill ->> 'gst_type', 'CGST_SGST')
    ELSE 'CGST_SGST'
  END;

  IF v_gst_type = 'CGST_SGST' THEN
    v_cgst := ROUND(v_subtotal * (v_gst_pct / 2.0) / 100.0, 2);
    v_sgst := ROUND(v_subtotal * (v_gst_pct / 2.0) / 100.0, 2);
  ELSIF v_gst_type = 'IGST' THEN
    v_igst := ROUND(v_subtotal * v_gst_pct / 100.0, 2);
  END IF;

  v_grand := ROUND(v_subtotal + v_cgst + v_sgst + v_igst, 2);

  UPDATE public.bills
  SET
    bill_date = COALESCE(NULLIF(p_bill ->> 'bill_date', '')::DATE, bill_date),
    customer_name = TRIM(COALESCE(p_bill ->> 'customer_name', customer_name)),
    customer_address = COALESCE(p_bill ->> 'customer_address', customer_address),
    customer_gst = UPPER(TRIM(COALESCE(p_bill ->> 'customer_gst', customer_gst))),
    primary_lr_number = TRIM(COALESCE(p_bill ->> 'primary_lr_number', primary_lr_number)),
    from_location = TRIM(COALESCE(p_bill ->> 'from_location', from_location)),
    to_location = TRIM(COALESCE(p_bill ->> 'to_location', to_location)),
    vehicle_number = UPPER(TRIM(COALESCE(p_bill ->> 'vehicle_number', vehicle_number))),
    description = TRIM(COALESCE(p_bill ->> 'description', description)),
    freight_charges = v_freight,
    loading_charges = v_loading,
    unloading_charges = v_unloading,
    other_charges = v_other,
    subtotal = v_subtotal,
    is_gst_bill = v_is_gst,
    gst_type = v_gst_type,
    gst_percentage = v_gst_pct,
    cgst_amount = v_cgst,
    sgst_amount = v_sgst,
    igst_amount = v_igst,
    grand_total = v_grand,
    amount_in_words = TRIM(COALESCE(p_bill ->> 'amount_in_words', '')),
    payment_terms = TRIM(COALESCE(p_bill ->> 'payment_terms', '')),
    remarks = COALESCE(p_bill ->> 'remarks', ''),
    updated_at = NOW()
  WHERE id = p_bill_id
  RETURNING * INTO v_bill_row;

  DELETE FROM public.bill_items WHERE bill_id = p_bill_id;

  IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      INSERT INTO public.bill_items (
        bill_id, lr_id, lr_number, lr_date,
        from_location, to_location, vehicle_number, description,
        num_packages, weight,
        freight_charges, loading_charges, unloading_charges, other_charges, line_total,
        sort_order
      ) VALUES (
        p_bill_id,
        NULLIF(v_item ->> 'lr_id', '')::UUID,
        TRIM(COALESCE(v_item ->> 'lr_number', '')),
        NULLIF(v_item ->> 'lr_date', '')::DATE,
        TRIM(COALESCE(v_item ->> 'from_location', '')),
        TRIM(COALESCE(v_item ->> 'to_location', '')),
        UPPER(TRIM(COALESCE(v_item ->> 'vehicle_number', ''))),
        TRIM(COALESCE(v_item ->> 'description', '')),
        GREATEST(COALESCE((v_item ->> 'num_packages')::INTEGER, 0), 0),
        GREATEST(COALESCE((v_item ->> 'weight')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'freight_charges')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'loading_charges')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'unloading_charges')::NUMERIC, 0), 0),
        GREATEST(COALESCE((v_item ->> 'other_charges')::NUMERIC, 0), 0),
        GREATEST(
          COALESCE((v_item ->> 'freight_charges')::NUMERIC, 0) +
          COALESCE((v_item ->> 'loading_charges')::NUMERIC, 0) +
          COALESCE((v_item ->> 'unloading_charges')::NUMERIC, 0) +
          COALESCE((v_item ->> 'other_charges')::NUMERIC, 0),
          0
        ),
        v_sort
      );
      v_sort := v_sort + 1;
    END LOOP;
  END IF;

  SELECT COALESCE(jsonb_agg(bi ORDER BY bi.sort_order), '[]'::JSONB)
  INTO v_items_json
  FROM public.bill_items bi
  WHERE bi.bill_id = p_bill_id;

  RETURN to_jsonb(v_bill_row) || jsonb_build_object('items', v_items_json);
END;
$$;

GRANT EXECUTE ON FUNCTION public.peek_next_lr_number() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.peek_next_bill_number() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_lr_atomic(JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_bill_atomic(JSONB, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_bill_atomic(UUID, JSONB, JSONB) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 8. SUPABASE STORAGE BUCKET FOR LOGO, SIGNATURE & COMPANY STAMP
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-assets', 'company-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Direct read company assets" ON storage.objects;
CREATE POLICY "Direct read company assets" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'company-assets');

DROP POLICY IF EXISTS "Direct upload company assets" ON storage.objects;
CREATE POLICY "Direct upload company assets" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'company-assets');

DROP POLICY IF EXISTS "Direct update company assets" ON storage.objects;
CREATE POLICY "Direct update company assets" ON storage.objects
  FOR UPDATE TO anon, authenticated
  USING (bucket_id = 'company-assets');

DROP POLICY IF EXISTS "Direct delete company assets" ON storage.objects;
CREATE POLICY "Direct delete company assets" ON storage.objects
  FOR DELETE TO anon, authenticated
  USING (bucket_id = 'company-assets');
