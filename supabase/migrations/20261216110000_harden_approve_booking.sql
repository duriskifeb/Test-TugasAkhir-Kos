-- Hardening approve_booking: tambah guard auth + keanggotaan tenant.
-- Sebelumnya SECURITY INVOKER tanpa cek eksplisit pemanggil; sekarang juga memverifikasi
-- pemanggil adalah owner/staff tenant booking (atau admin). Tetap SECURITY INVOKER.
-- Idempotent (CREATE OR REPLACE).
--
-- Rollback: kembalikan definisi approve_booking dari
-- 20261031000000_add_transaction_snapshots.sql (tanpa guard tenant eksplisit).

CREATE OR REPLACE FUNCTION public.approve_booking(p_booking_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_booking public.bookings%ROWTYPE;
    v_renter_id UUID;
    v_rent DECIMAL(12,2);
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking tidak ditemukan.';
    END IF;

    -- Defense in depth: pemanggil harus owner/staff tenant booking (atau admin).
    -- Dicek sebelum status agar pemanggil tidak berhak selalu dapat pesan akses ditolak.
    IF NOT (
        EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = v_booking.boarding_house_id AND t.owner_id = v_uid)
        OR EXISTS (
            SELECT 1 FROM public.tenant_staffs ts
            JOIN public.profiles p ON p.email = ts.email
            WHERE ts.tenant_id = v_booking.boarding_house_id
              AND p.id = v_uid
              AND ts.status = 'active'
        )
        OR public.is_admin()
    ) THEN
        RAISE EXCEPTION 'Booking tidak ditemukan atau Anda tidak memiliki akses.';
    END IF;

    IF v_booking.status <> 'pending' THEN
        RAISE EXCEPTION 'Booking sudah diproses.';
    END IF;

    UPDATE public.bookings SET status = 'approved', updated_at = now() WHERE id = p_booking_id;

    INSERT INTO public.renters (tenant_id, room_id, full_name, phone_number, check_in_date, status)
    VALUES (v_booking.boarding_house_id, v_booking.room_id, v_booking.renter_name,
            v_booking.renter_phone, v_booking.planned_check_in, 'active')
    RETURNING id, monthly_rent_snapshot INTO v_renter_id, v_rent;

    UPDATE public.rooms SET status = 'occupied' WHERE id = v_booking.room_id AND boarding_house_id = v_booking.boarding_house_id;

    -- Tagihan pertama jatuh tempo 7 hari setelah rencana check-in.
    INSERT INTO public.payments (tenant_id, renter_id, amount, due_date, status)
    VALUES (v_booking.boarding_house_id, v_renter_id, COALESCE(v_rent, 0),
            v_booking.planned_check_in + 7, 'unpaid');

    RETURN v_renter_id;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_booking(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_booking(UUID) TO authenticated;
