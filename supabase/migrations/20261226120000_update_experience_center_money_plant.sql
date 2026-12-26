-- Migration: Replace Experience Center address ("D-003, SG Business Hub, Vasant Nagar, Gota, Ahmedabad 380060")
-- with "A-222, 2nd Floor, Money Plant High Street, Jagatpur Road, Gota, Ahmedabad, Gujarat, India, 382470"
-- across DB settings and company profile.
-- Date: 2026-12-26

DO $$
BEGIN
  -- 1. Update app_settings landing content & branding JSONB if present
  IF to_regclass('public.app_settings') IS NOT NULL THEN
    UPDATE public.app_settings
    SET value = jsonb_set(
          value,
          '{contactAddressJaipur}',
          '"A-222, 2nd Floor, Money Plant High Street, Jagatpur Road, Gota, Ahmedabad, Gujarat, India, 382470"'::jsonb,
          true
        ),
        updated_at = now()
    WHERE key IN ('site.website_landing_content', 'website.landing_content')
      AND jsonb_typeof(value) = 'object';
  END IF;

  -- 2. Update site_settings if any row references SG Business Hub
  IF to_regclass('public.site_settings') IS NOT NULL THEN
    UPDATE public.site_settings
    SET value = regexp_replace(value::text, 'SG Business Hub', 'Money Plant High Street', 'gi')::jsonb,
        updated_at = now()
    WHERE value::text ~* 'SG Business Hub';
  END IF;

  -- 3. Update company_profiles (used by PDF quotations, invoices, POs, dispatches, and emails)
  IF to_regclass('public.company_profiles') IS NOT NULL THEN
    UPDATE public.company_profiles
    SET address_line1 = 'A-222, 2nd Floor, Money Plant High Street',
        address_line2 = 'Jagatpur Road, Gota',
        city = 'Ahmedabad',
        state = 'Gujarat',
        pincode = '382470',
        country = 'India',
        updated_at = now()
    WHERE coalesce(address_line1, '') || ' ' || coalesce(address_line2, '') || ' ' || coalesce(pincode, '') ~* '(\bD-003\b|\bE-02\b|380060|SG Business Hub|Festival Residency|Vasant Nagar)';
  END IF;
END $$;
