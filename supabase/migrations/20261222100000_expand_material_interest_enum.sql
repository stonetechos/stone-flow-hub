-- Expand public.material_interest enum to include all 34 STOS product categories
-- so customer registration, quotations, and invoices never hit PostgreSQL 22P02 enum errors.

ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'italian_marble_slabs';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'indian_marble_slabs';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'granite_slabs';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'limestone_slabs';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'cobblestone';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'pebblestone';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'boulders';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'sculptures';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'custom_stone_basins';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'agate_stone_articles';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'waterfall';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'fountain';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'temple_work_handcrafting';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'terracotta_jali_blocks';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'terracotta_bricks';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'grc_jali_blocks';
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'grc_bricks';
