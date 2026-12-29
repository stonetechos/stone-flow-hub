-- Migration: 20261229103000_add_field_sales_customer_type.sql
-- Adds 'field_sales' to public.customer_type enum for customers contacted during field sales / site visits.

ALTER TYPE public.customer_type ADD VALUE IF NOT EXISTS 'field_sales';
