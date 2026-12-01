-- =========================================================================
-- Restore strict Demo Mode vs Live Mode isolation across all ERP, Finance,
-- Execution, Inventory, and HR tables without disturbing any live records.
-- =========================================================================

-- 1. Ensure demo@stonetech.in profile has is_demo_mode = true
UPDATE public.profiles
SET is_demo_mode = true
WHERE lower(email) = 'demo@stonetech.in';

-- 2. Restore current_demo_mode(): ONLY true for demo@stonetech.in or profiles
-- explicitly toggled to is_demo_mode = true. Every real user remains false.
CREATE OR REPLACE FUNCTION public.current_demo_mode()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT (p.is_demo_mode OR lower(p.email) = 'demo@stonetech.in')
      FROM public.profiles p
      WHERE p.id = auth.uid()
    ),
    false
  );
$$;
REVOKE EXECUTE ON FUNCTION public.current_demo_mode() FROM anon, PUBLIC;

-- 3. Restore set_is_demo() trigger function:
--   - When auth.uid() IS NULL (server-side service_role seeding), preserve explicit NEW.is_demo (default false).
--   - When auth.uid() IS NOT NULL (client/user action), stamp NEW.is_demo from public.current_demo_mode().
CREATE OR REPLACE FUNCTION public.set_is_demo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.is_demo := public.current_demo_mode();
  ELSE
    NEW.is_demo := COALESCE(NEW.is_demo, false);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_is_demo() FROM anon, authenticated, PUBLIC;

-- 4. Add is_demo + RESTRICTIVE demo_mode_isolation policy + trg_*_set_demo trigger
-- across all operational, financial, and HR tables so Demo Mode & Live Mode
-- stay 100% isolated (including employees, payments, installations, liabilities, etc.).
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'customers','customer_contacts','projects','products','vendors',
    'enquiries','enquiry_items','followups','site_visits','project_notes',
    'rfqs','rfq_items','vendor_requests','vendor_quotes','vendor_quote_items',
    'quotes','quote_items','sales_orders','sales_order_items','purchase_orders','purchase_order_items',
    'production_orders','production_pieces','production_stages','qc_results',
    'inventory_items','inventory_movements','dispatches','dispatch_items',
    'invoices','invoice_items','payments','payment_links','receipts','receipt_allocations',
    'customer_payment_schedules','credit_notes','debit_notes','refunds',
    'estimates','estimate_items','estimate_cost_components','estimate_payment_schedules','estimate_documents',
    'purchase_invoices','vendor_payments','vendor_ledger_entries',
    'liabilities','liability_payments','business_expenses','ramans_cashbook',
    'personal_transfers','bank_accounts','bank_transactions',
    'installations','installation_teams','installation_agencies','installation_ledger',
    'installation_progress','installation_materials','installation_signoffs',
    'employees','hr_attendance_days','hr_attendance_punches','hr_leave_requests','hr_leave_balances',
    'hr_payroll_runs','hr_payslips','hr_payslip_lines','hr_employee_payments','hr_loans','hr_reimbursements',
    'workforce_tasks','workforce_score_snapshots','owner_notes',
    'tasks','activity_log','artwork_approvals','file_objects','favorites','comments'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false', t);
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I(is_demo)', t || '_is_demo_idx', t);
      EXECUTE format('DROP POLICY IF EXISTS "demo_mode_isolation" ON public.%I', t);
      EXECUTE format(
        $p$CREATE POLICY "demo_mode_isolation" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (is_demo = public.current_demo_mode()) WITH CHECK (is_demo = public.current_demo_mode())$p$,
        t
      );
      EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_set_demo ON public.%I', t, t);
      EXECUTE format(
        'CREATE TRIGGER trg_%I_set_demo BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_is_demo()',
        t, t
      );
    EXCEPTION WHEN undefined_table THEN
      NULL;
    END;
  END LOOP;
END $$;

-- 5. Make sure views touched by demo calculations run under caller RLS (security_invoker = true)
DO $$
DECLARE
  v text;
  views text[] := ARRAY[
    'customer_ledger','customer_payment_dashboard','payment_register',
    'vendor_ledger','employees_sensitive','installation_dashboard_kpis',
    'procurement_kpis','inventory_stock_ledger','installation_agency_ledger'
  ];
BEGIN
  FOREACH v IN ARRAY views LOOP
    BEGIN
      EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;
END $$;

-- 6. Mark pre-existing seeded demo records cleanly with is_demo = true
DO $$
BEGIN
  BEGIN UPDATE public.customers SET is_demo = true WHERE customer_code LIKE 'CUST-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.products SET is_demo = true WHERE product_code LIKE 'PRD-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.vendors SET is_demo = true WHERE vendor_code LIKE 'VND-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.enquiries SET is_demo = true WHERE enquiry_no LIKE 'ENQ-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.quotes SET is_demo = true WHERE quote_no LIKE 'QTE-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.sales_orders SET is_demo = true WHERE so_no LIKE 'SO-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.dispatches SET is_demo = true WHERE dispatch_no LIKE 'DSP-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.invoices SET is_demo = true WHERE invoice_no LIKE 'INV-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.receipts SET is_demo = true WHERE receipt_no LIKE 'RCT-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN UPDATE public.payments SET is_demo = true WHERE payment_no LIKE 'PAY-DEMO-%'; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN
    UPDATE public.projects SET is_demo = true
      WHERE project_code LIKE 'PRJ-DEMO-%'
         OR name ILIKE '%AuraStone%' OR name ILIKE '%Zenith%' OR name ILIKE '%Obsidian%'
         OR name ILIKE '%Celestial%' OR name ILIKE '%Elysian%' OR name ILIKE '%Veridian%';
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  BEGIN
    UPDATE public.tasks SET is_demo = true
      WHERE title ILIKE '%DSP-DEMO%' OR title ILIKE '%INV-DEMO%'
         OR title ILIKE '%QTE-DEMO%' OR title ILIKE '%SO-DEMO%';
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  BEGIN
    UPDATE public.liabilities SET is_demo = true
      WHERE name IN (
        'Apex Logistics & Heavy Crane Fleet (Rental)',
        'Metropolitan Industrial Power Grid — Unit 3',
        'Bodakdev Experience Atelier Lease'
      );
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $$;

NOTIFY pgrst, 'reload schema';
