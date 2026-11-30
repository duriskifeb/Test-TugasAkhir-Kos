-- Dashboard penyewa: penyewa membaca datanya sendiri, mengirim bukti tagihan, dan membuat keluhan.
-- Jalankan setelah 20261201000000. Aman dijalankan ulang.
-- Penyewa tidak diberi hak ubah langsung: semua perubahan lewat dua fungsi di bawah.

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS proof_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS proof_rejected_at TIMESTAMPTZ;

ALTER TABLE public.maintenance_requests
  ADD COLUMN IF NOT EXISTS reporter_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- ====================================================================
-- 1. Penyewa hanya membaca baris miliknya
-- ====================================================================
DROP POLICY IF EXISTS "Renter can view own rental" ON public.renters;
CREATE POLICY "Renter can view own rental"
  ON public.renters FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Renter can view own payments" ON public.payments;
CREATE POLICY "Renter can view own payments"
  ON public.payments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.renters r WHERE r.id = payments.renter_id AND r.user_id = auth.uid()));

DROP POLICY IF EXISTS "Renter can view own complaints" ON public.maintenance_requests;
CREATE POLICY "Renter can view own complaints"
  ON public.maintenance_requests FOR SELECT TO authenticated
  USING (reporter_user_id = auth.uid());

-- ====================================================================
-- 2. Bukti untuk tagihan lanjutan
-- ====================================================================
CREATE OR REPLACE FUNCTION public.submit_bill_proof(p_payment_id UUID, p_path TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_bill public.payments%ROWTYPE;
BEGIN
  SELECT p.* INTO v_bill
  FROM public.payments p
  JOIN public.renters r ON r.id = p.renter_id AND r.user_id = v_uid
  WHERE p.id = p_payment_id
  FOR UPDATE OF p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tagihan tidak ditemukan.' USING ERRCODE = '22023';
  END IF;
  IF v_bill.status = 'paid' THEN
    RAISE EXCEPTION 'Tagihan ini sudah lunas.' USING ERRCODE = '22023';
  END IF;
  IF v_bill.proof_path IS NOT NULL THEN
    RAISE EXCEPTION 'Bukti sudah dikirim, tunggu verifikasi.' USING ERRCODE = '22023';
  END IF;
  IF v_bill.due_date > (now() AT TIME ZONE 'Asia/Jakarta')::DATE + 7 THEN
    RAISE EXCEPTION 'Tagihan ini bisa dibayar mulai 7 hari sebelum jatuh tempo.' USING ERRCODE = '22023';
  END IF;
  IF p_path IS NULL OR p_path NOT LIKE v_uid::TEXT || '/%' OR p_path LIKE '%..%'
     OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'payment-proofs' AND name = p_path) THEN
    RAISE EXCEPTION 'Berkas bukti belum terunggah.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE proof_path = p_path)
     OR EXISTS (SELECT 1 FROM public.payments WHERE proof_path = p_path) THEN
    RAISE EXCEPTION 'Berkas bukti sudah dipakai.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.payments
  SET proof_path = p_path, proof_submitted_at = now(), proof_rejected_at = NULL
  WHERE id = p_payment_id;
END;
$$;

-- ====================================================================
-- 3. Keluhan dari penyewa
-- ====================================================================
CREATE OR REPLACE FUNCTION public.submit_complaint(p_renter_id UUID, p_title TEXT, p_description TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_renter public.renters%ROWTYPE;
  v_id UUID;
BEGIN
  SELECT * INTO v_renter FROM public.renters WHERE id = p_renter_id AND user_id = v_uid AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Keluhan hanya bisa dikirim untuk kamar yang sedang Anda tempati.' USING ERRCODE = '22023';
  END IF;
  IF char_length(trim(COALESCE(p_title, ''))) NOT BETWEEN 3 AND 100 THEN
    RAISE EXCEPTION 'Judul keluhan 3 sampai 100 karakter.' USING ERRCODE = '22023';
  END IF;
  IF char_length(trim(COALESCE(p_description, ''))) NOT BETWEEN 5 AND 1000 THEN
    RAISE EXCEPTION 'Penjelasan keluhan 5 sampai 1000 karakter.' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM public.maintenance_requests
      WHERE reporter_user_id = v_uid AND tenant_id = v_renter.tenant_id AND status <> 'resolved') >= 5 THEN
    RAISE EXCEPTION 'Masih ada 5 keluhan yang belum selesai. Tunggu ditangani terlebih dahulu.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.maintenance_requests (tenant_id, room_id, reported_by, title, description, status, reporter_user_id)
  VALUES (v_renter.tenant_id, v_renter.room_id, v_renter.full_name, trim(p_title), trim(p_description), 'pending', v_uid)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_bill_proof(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_bill_proof(UUID, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_complaint(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_complaint(UUID, TEXT, TEXT) TO authenticated;

-- ====================================================================
-- 4. Bukti yang dipakai tagihan juga tidak boleh dihapus pengunggahnya
-- ====================================================================
DROP POLICY IF EXISTS "payment_proofs_delete_unused" ON storage.objects;
CREATE POLICY "payment_proofs_delete_unused"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] = auth.uid()::TEXT
    AND NOT EXISTS (SELECT 1 FROM public.bookings b WHERE b.proof_path = storage.objects.name)
    AND NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.proof_path = storage.objects.name)
  );
