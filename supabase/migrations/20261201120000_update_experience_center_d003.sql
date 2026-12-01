-- Migration: Replace "E-02" with "D-003" in the Experience Center address across DB settings and company profile
-- Date: 2026-12-01

DO $$
BEGIN
  -- 1. Update app_settings landing content & branding JSONB if present
  IF to_regclass('public.app_settings') IS NOT NULL THEN
    UPDATE public.app_settings
    SET value = regexp_replace(value::text, 'E-02', 'D-003', 'gi')::jsonb,
        updated_at = now()
    WHERE value::text ~* 'E-02';

    UPDATE public.app_settings
    SET value = value || jsonb_build_object(
          'contactAddressJaipur',
          'D-003, Ground Floor, in front of The Festival Residency, SG Business Hub, Vasant Nagar, Gota, Ahmedabad, Gujarat, Pin Code: 380060'
        ),
        updated_at = now()
    WHERE key IN ('site.website_landing_content', 'website.landing_content')
      AND jsonb_typeof(value) = 'object';
  END IF;

  -- 2. Update site_settings if any row contains E-02
  IF to_regclass('public.site_settings') IS NOT NULL THEN
    UPDATE public.site_settings
    SET value = regexp_replace(value::text, 'E-02', 'D-003', 'gi')::jsonb,
        updated_at = now()
    WHERE value::text ~* 'E-02';
  END IF;

  -- 3. Update company_profiles (used by PDF quotations, invoices, POs, dispatches, and emails)
  IF to_regclass('public.company_profiles') IS NOT NULL THEN
    UPDATE public.company_profiles
    SET address_line1 = regexp_replace(address_line1, 'E-02', 'D-003', 'gi'),
        updated_at = now()
    WHERE address_line1 ~* 'E-02';

    UPDATE public.company_profiles
    SET address_line2 = regexp_replace(address_line2, 'E-02', 'D-003', 'gi'),
        updated_at = now()
    WHERE address_line2 ~* 'E-02';
  END IF;
END $$;
