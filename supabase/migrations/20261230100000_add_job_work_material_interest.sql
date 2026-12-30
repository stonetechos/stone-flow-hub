-- Add 'job_work' to public.material_interest enum for Polishing, CNC, Laser, and Paintwork job work.
ALTER TYPE public.material_interest ADD VALUE IF NOT EXISTS 'job_work';
