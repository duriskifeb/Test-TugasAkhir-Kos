-- Pendaftaran dan perbaikan data kos dengan banyak tipe kamar dan nomor kamar yang ditulis pemilik.
-- Membungkus setup_boarding_house dan resubmit_tenant_revision (20261129000000), validasi kosnya tetap di sana.
-- Jalankan setelah 20261208000000. Aman dijalankan ulang.

-- Memeriksa daftar tipe lalu menjabarkannya menjadi satu baris per kamar.
CREATE OR REPLACE FUNCTION public.expand_room_types(p_types JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_type JSONB;
  v_label TEXT;
  v_price NUMERIC;
  v_name TEXT;
  v_seen TEXT[] := '{}';
  v_rooms JSONB := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_types) IS DISTINCT FROM 'array' OR jsonb_array_length(p_types) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Isi 1 sampai 20 tipe kamar.' USING ERRCODE = '22023';
  END IF;

  FOR v_type IN SELECT value FROM jsonb_array_elements(p_types) LOOP
    v_label := nullif(btrim(coalesce(v_type->>'type', '')), '');
    v_price := nullif(v_type->>'price', '')::numeric;
    IF v_label IS NOT NULL AND length(v_label) > 40 THEN
      RAISE EXCEPTION 'Nama tipe kamar maksimal 40 karakter.' USING ERRCODE = '22023';
    END IF;
    IF coalesce(v_type->>'tenant_type', '') NOT IN ('putra', 'putri', 'campur') THEN
      RAISE EXCEPTION 'Pilih tipe penyewa untuk tiap tipe kamar.' USING ERRCODE = '22023';
    END IF;
    IF v_price IS NULL OR v_price <= 0 OR v_price > 9999999999.99 THEN
      RAISE EXCEPTION 'Harga sewa per bulan wajib diisi untuk tiap tipe kamar.' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_type->'facilities') IS DISTINCT FROM 'array' OR jsonb_array_length(v_type->'facilities') = 0 THEN
      RAISE EXCEPTION 'Fasilitas kamar wajib dipilih untuk tiap tipe.' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_type->'names') IS DISTINCT FROM 'array' OR jsonb_array_length(v_type->'names') = 0 THEN
      RAISE EXCEPTION 'Isi nomor kamar untuk tiap tipe.' USING ERRCODE = '22023';
    END IF;

    FOR v_name IN SELECT btrim(value) FROM jsonb_array_elements_text(v_type->'names') LOOP
      IF v_name = '' OR length(v_name) > 60 THEN
        RAISE EXCEPTION 'Nomor kamar tidak boleh kosong atau lebih dari 60 karakter.' USING ERRCODE = '22023';
      END IF;
      IF lower(v_name) = ANY (v_seen) THEN
        RAISE EXCEPTION 'Nomor kamar % ditulis dua kali.', v_name USING ERRCODE = '22023';
      END IF;
      v_seen := v_seen || lower(v_name);
      v_rooms := v_rooms || jsonb_build_array(jsonb_build_object(
        'name', v_name, 'room_type', v_label, 'price', v_price, 'tenant_type', v_type->>'tenant_type',
        'size_length', v_type->'size_length', 'size_width', v_type->'size_width', 'facilities', v_type->'facilities'));
    END LOOP;
  END LOOP;

  IF cardinality(v_seen) > 100 THEN
    RAISE EXCEPTION 'Jumlah kamar maksimal 100.' USING ERRCODE = '22023';
  END IF;
  RETURN v_rooms;
END;
$$;

CREATE OR REPLACE FUNCTION public.setup_boarding_house_types(p_data JSONB)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_rooms JSONB := public.expand_room_types(p_data->'room_types');
  v_first JSONB := p_data->'room_types'->0;
  v_tenant UUID;
BEGIN
  -- Fungsi lama membuat kos, halaman publik, dan satu kamar sementara dari tipe pertama.
  v_tenant := public.setup_boarding_house(p_data || jsonb_build_object(
    'room', jsonb_build_object('type', v_first->>'type', 'tenant_type', v_first->>'tenant_type',
      'size_length', v_first->'size_length', 'size_width', v_first->'size_width', 'count', 1, 'price', v_first->'price'),
    'room_facilities', v_first->'facilities'));

  DELETE FROM public.rooms WHERE boarding_house_id = v_tenant;
  INSERT INTO public.rooms (boarding_house_id, name, price, status, facilities, room_type, tenant_type, size_length, size_width)
  SELECT v_tenant, x.name, x.price, 'available', x.facilities, x.room_type, x.tenant_type, x.size_length, x.size_width
  FROM jsonb_to_recordset(v_rooms)
    AS x(name TEXT, price NUMERIC, facilities JSONB, room_type TEXT, tenant_type TEXT, size_length NUMERIC, size_width NUMERIC);

  RETURN v_tenant;
END;
$$;
REVOKE ALL ON FUNCTION public.setup_boarding_house_types(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.setup_boarding_house_types(JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.resubmit_tenant_revision_types(p_tenant_id UUID, p_data JSONB)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_rooms JSONB := public.expand_room_types(p_data->'room_types');
  v_first JSONB := p_data->'room_types'->0;
  v_old JSONB;
  v_count INTEGER;
  v_keep UUID[] := '{}';
  v_id UUID;
  x RECORD;
BEGIN
  -- Nama kamar dicatat dulu karena fungsi lama menamai ulang semuanya; kamar yang sama dipertahankan.
  SELECT coalesce(jsonb_object_agg(lower(name), id), '{}'::jsonb), count(*) INTO v_old, v_count
  FROM public.rooms WHERE boarding_house_id = p_tenant_id AND deleted_at IS NULL;
  IF v_count > 100 THEN
    RAISE EXCEPTION 'Kos dengan lebih dari 100 kamar tidak bisa diperbaiki lewat formulir ini.' USING ERRCODE = '22023';
  END IF;

  -- Fungsi lama memeriksa pemilik dan status, serta menyimpan data kos dan halaman publik.
  PERFORM public.resubmit_tenant_revision(p_tenant_id, p_data || jsonb_build_object(
    'room', jsonb_build_object('type', v_first->>'type', 'tenant_type', v_first->>'tenant_type',
      'size_length', v_first->'size_length', 'size_width', v_first->'size_width', 'count', greatest(v_count, 1), 'price', v_first->'price'),
    'room_facilities', v_first->'facilities'));

  FOR x IN SELECT * FROM jsonb_to_recordset(v_rooms)
    AS r(name TEXT, price NUMERIC, facilities JSONB, room_type TEXT, tenant_type TEXT, size_length NUMERIC, size_width NUMERIC)
  LOOP
    v_id := (v_old->>lower(x.name))::uuid;
    IF v_id IS NULL THEN
      INSERT INTO public.rooms (boarding_house_id, name, price, status, facilities, room_type, tenant_type, size_length, size_width)
      VALUES (p_tenant_id, x.name, x.price, 'available', x.facilities, x.room_type, x.tenant_type, x.size_length, x.size_width)
      RETURNING id INTO v_id;
    ELSE
      UPDATE public.rooms SET name = x.name, price = x.price, facilities = x.facilities, room_type = x.room_type,
        tenant_type = x.tenant_type, size_length = x.size_length, size_width = x.size_width
      WHERE id = v_id;
    END IF;
    v_keep := v_keep || v_id;
  END LOOP;

  -- Kamar yang tidak ada lagi di formulir dilepas, kecuali sedang dipakai atau punya riwayat.
  IF EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.boarding_house_id = p_tenant_id AND r.deleted_at IS NULL AND r.id <> ALL (v_keep)
      AND (r.status <> 'available'
        OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.room_id = r.id)
        OR EXISTS (SELECT 1 FROM public.renters n WHERE n.room_id = r.id)
        OR EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.room_id = r.id))
  ) THEN
    RAISE EXCEPTION 'Kamar yang dihapus dari daftar sedang dipakai atau punya riwayat.' USING ERRCODE = '22023';
  END IF;
  UPDATE public.rooms SET deleted_at = now()
  WHERE boarding_house_id = p_tenant_id AND deleted_at IS NULL AND id <> ALL (v_keep);
END;
$$;
REVOKE ALL ON FUNCTION public.resubmit_tenant_revision_types(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resubmit_tenant_revision_types(UUID, JSONB) TO authenticated;
