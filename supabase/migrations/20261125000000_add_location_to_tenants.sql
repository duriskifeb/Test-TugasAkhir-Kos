-- Keakuratan lokasi kos (Tahap 1): koordinat dari GPS browser, akurasi, dan waktu update.
-- Tidak menambah pin peta interaktif (Tahap 2).

ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS location_accuracy REAL;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

-- Aman dijalankan ulang jika constraint dengan nama sama sudah pernah dibuat.
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_latitude_range;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_latitude_range
  CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90));

ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_longitude_range;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_longitude_range
  CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));
