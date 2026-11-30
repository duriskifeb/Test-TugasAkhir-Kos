-- Handoff GPS HP -> laptop lewat QR. Gratis: Supabase + polling, tanpa Realtime.
-- Aman dijalankan ulang.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.location_handoffs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  token TEXT UNIQUE NOT NULL,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  accuracy REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '10 minutes'),
  used BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE public.location_handoffs ENABLE ROW LEVEL SECURITY;

-- Pemilik hanya bisa membuat dan melihat handoff miliknya sendiri.
-- Pembaruan titik dilakukan oleh fungsi SECURITY DEFINER di bawah.
DROP POLICY IF EXISTS "Pemilik dapat membuat handoff lokasi" ON public.location_handoffs;
CREATE POLICY "Pemilik dapat membuat handoff lokasi"
  ON public.location_handoffs FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Pemilik dapat melihat handoff lokasi" ON public.location_handoffs;
CREATE POLICY "Pemilik dapat melihat handoff lokasi"
  ON public.location_handoffs FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

-- HP tidak perlu login, jadi RPC ini sengaja dapat dipanggil anon.
-- Token acak 48 karakter hex menjadi satu-satunya kapabilitas pengirim.
CREATE OR REPLACE FUNCTION public.submit_location_handoff(
  p_token TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_accuracy REAL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_handoff public.location_handoffs%ROWTYPE;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RAISE EXCEPTION 'Tautan lokasi tidak valid.' USING ERRCODE = '22023';
  END IF;

  -- Kunci baris supaya dua pengiriman bersamaan tidak dua-duanya lolos.
  SELECT * INTO v_handoff
  FROM public.location_handoffs
  WHERE token = p_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tautan lokasi tidak ditemukan.' USING ERRCODE = '22023';
  END IF;
  IF v_handoff.used THEN
    RAISE EXCEPTION 'Tautan lokasi sudah dipakai.' USING ERRCODE = '22023';
  END IF;
  IF v_handoff.expires_at <= now() THEN
    RAISE EXCEPTION 'Tautan lokasi sudah kedaluwarsa.' USING ERRCODE = '22023';
  END IF;
  IF p_lat IS NULL OR p_lng IS NULL
     OR p_lat < -11.2 OR p_lat > 6.2
     OR p_lng < 95 OR p_lng > 141.1 THEN
    RAISE EXCEPTION 'Titik lokasi berada di luar wilayah Indonesia.' USING ERRCODE = '22023';
  END IF;
  IF p_accuracy IS NULL OR p_accuracy < 0 OR p_accuracy > 100 THEN
    RAISE EXCEPTION 'Akurasi lokasi tidak valid.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.location_handoffs
  SET latitude = p_lat,
      longitude = p_lng,
      accuracy = p_accuracy,
      used = true
  WHERE token = v_handoff.token;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_location_handoff(TEXT, DOUBLE PRECISION, DOUBLE PRECISION, REAL) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_location_handoff(TEXT, DOUBLE PRECISION, DOUBLE PRECISION, REAL) TO anon, authenticated;
