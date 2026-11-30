-- Presisi lokasi kos: sumber titik wajib dicatat dan titik harus berada di Indonesia.
-- Aman dijalankan ulang.

ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS location_source TEXT;

ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_location_source_valid;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_location_source_valid
  CHECK (location_source IS NULL OR location_source IN (
    'search', 'gps', 'manual_pin', 'maps_link', 'phone_gps'
  ));

-- Pendaftaran kos. Disalin dari 20261102000000_require_sku_documents.sql,
-- dengan tambahan validasi dan penyimpanan sumber/akurasi titik.
CREATE OR REPLACE FUNCTION public.setup_boarding_house(p_data JSONB)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid         UUID    := auth.uid();
  v_name        TEXT    := btrim(coalesce(p_data->>'name', ''));
  v_subdomain   TEXT    := btrim(regexp_replace(lower(btrim(coalesce(p_data->>'subdomain', ''))), '[^a-z0-9]+', '-', 'g'), '-');
  v_address     TEXT    := btrim(coalesce(p_data->>'address', ''));
  v_sku_document_path TEXT := btrim(coalesce(p_data->>'sku_document_path', ''));
  v_landmark    TEXT    := nullif(btrim(coalesce(p_data->>'landmark', '')), '');
  v_description TEXT    := nullif(btrim(coalesce(p_data->>'description', '')), '');
  v_latitude    DOUBLE PRECISION := nullif(p_data->>'latitude', '')::double precision;
  v_longitude   DOUBLE PRECISION := nullif(p_data->>'longitude', '')::double precision;
  v_location_source TEXT := nullif(btrim(coalesce(p_data->>'location_source', '')), '');
  v_location_accuracy REAL := nullif(p_data->>'location_accuracy', '')::real;
  v_room        JSONB   := coalesce(p_data->'room', '{}'::jsonb);
  v_room_type   TEXT    := nullif(btrim(coalesce(v_room->>'type', '')), '');
  v_tenant_type TEXT    := nullif(v_room->>'tenant_type', '');
  v_length      NUMERIC := nullif(v_room->>'size_length', '')::numeric;
  v_width       NUMERIC := nullif(v_room->>'size_width', '')::numeric;
  v_count       INTEGER := nullif(v_room->>'count', '')::integer;
  v_price       NUMERIC := nullif(v_room->>'price', '')::numeric;
  v_room_facilities JSONB := CASE WHEN jsonb_typeof(p_data->'room_facilities') = 'array' THEN p_data->'room_facilities' ELSE '[]'::jsonb END;
  v_highlights  JSONB   := CASE WHEN jsonb_typeof(p_data->'highlights') = 'array' THEN p_data->'highlights' ELSE '[]'::jsonb END;
  v_photos      JSONB   := CASE WHEN jsonb_typeof(p_data->'photos') = 'array' THEN p_data->'photos' ELSE '[]'::jsonb END;
  v_subtitle    TEXT    := CASE
    WHEN nullif(btrim(coalesce(p_data->>'description', '')), '') IS NULL THEN 'Kamar nyaman dengan fasilitas lengkap.'
    WHEN length(btrim(p_data->>'description')) <= 160 THEN btrim(p_data->>'description')
    ELSE coalesce(
      substring(left(btrim(p_data->>'description'), 161) from '^.*[[:alnum:]]{2}\.(?=\s)'),
      regexp_replace(left(btrim(p_data->>'description'), 157), '\s+\S*$', '') || '...'
    )
  END;
  v_tenant_id   UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anda belum masuk.' USING ERRCODE = '28000';
  END IF;
  IF v_name = '' THEN
    RAISE EXCEPTION 'Nama kos wajib diisi.' USING ERRCODE = '22023';
  END IF;
  IF length(v_subdomain) < 3 THEN
    RAISE EXCEPTION 'Link website minimal 3 karakter (huruf, angka, dan tanda hubung).' USING ERRCODE = '22023';
  END IF;
  IF v_address = '' THEN
    RAISE EXCEPTION 'Alamat kos wajib diisi.' USING ERRCODE = '22023';
  END IF;
  IF v_latitude IS NULL OR v_longitude IS NULL THEN
    RAISE EXCEPTION 'Titik lokasi kos wajib ditandai di peta.' USING ERRCODE = '22023';
  END IF;
  IF v_latitude < -11.2 OR v_latitude > 6.2 OR v_longitude < 95 OR v_longitude > 141.1 THEN
    RAISE EXCEPTION 'Titik lokasi berada di luar wilayah Indonesia.' USING ERRCODE = '22023';
  END IF;
  IF v_location_source IS NOT NULL AND v_location_source NOT IN ('search', 'gps', 'manual_pin', 'maps_link', 'phone_gps') THEN
    RAISE EXCEPTION 'Sumber titik lokasi tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF v_sku_document_path !~ (
    '^' || v_uid::text || '/onboarding/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$'
  ) THEN
    RAISE EXCEPTION 'Bukti SKU wajib diunggah dalam format PDF, JPG, atau PNG.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects
    WHERE bucket_id = 'tenant-documents'
      AND name = v_sku_document_path
  ) THEN
    RAISE EXCEPTION 'Bukti SKU belum berhasil diunggah. Silakan unggah ulang.' USING ERRCODE = '22023';
  END IF;
  IF v_tenant_type IS NULL OR v_tenant_type NOT IN ('putra', 'putri', 'campur') THEN
    RAISE EXCEPTION 'Pilih tipe penyewa: putra, putri, atau campur.' USING ERRCODE = '22023';
  END IF;
  IF v_count IS NULL OR v_count < 1 OR v_count > 100 THEN
    RAISE EXCEPTION 'Jumlah kamar harus antara 1 dan 100.' USING ERRCODE = '22023';
  END IF;
  IF v_price IS NULL OR v_price <= 0 THEN
    RAISE EXCEPTION 'Harga sewa per bulan wajib diisi.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_photos) > 6 THEN
    RAISE EXCEPTION 'Maksimal 6 foto.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(v_photos) AS u
    WHERE u !~ ('^https?://[^/]+/storage/v1/object/public/tenant-assets/' || v_uid::text || '/[^?#[:space:]]+$')
  ) THEN
    RAISE EXCEPTION 'Alamat foto tidak valid. Unggah foto lewat formulir pendaftaran.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenants WHERE subdomain = v_subdomain) THEN
    RAISE EXCEPTION 'Link website ini sudah digunakan, silakan pilih yang lain.' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.tenants (
    owner_id, name, subdomain, address, sku_document_path, landmark, latitude, longitude,
    location_source, location_accuracy, location_updated_at,
    description, facilities, rules, status
  )
  VALUES (
    v_uid, v_name, v_subdomain, v_address, v_sku_document_path, v_landmark, v_latitude, v_longitude,
    v_location_source, v_location_accuracy, now(),
    nullif(btrim(coalesce(p_data->>'description', '')), ''), p_data->'facilities', p_data->'rules', 'UNVERIFIED'
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.rooms (
    boarding_house_id, name, price, status, facilities,
    room_type, tenant_type, size_length, size_width
  )
  SELECT
    v_tenant_id,
    coalesce(v_room_type, 'Kamar') || ' ' || n,
    v_price, 'available', v_room_facilities,
    v_room_type, v_tenant_type, v_length, v_width
  FROM generate_series(1, v_count) AS n;

  INSERT INTO public.page_sections (tenant_id, section_type, content, order_index)
  VALUES
    (v_tenant_id, 'hero', jsonb_build_object(
      'title', v_name,
      'subtitle', v_subtitle,
      'ctaText', 'Lihat Kamar'), 1),
    (v_tenant_id, 'features', jsonb_build_object(
      'title', 'Fasilitas & Keunggulan',
      'roomsTitle', 'Pilihan Kamar',
      'whatsappNumber', '',
      'items', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('icon', 'CheckCircle2', 'text', h)), '[]'::jsonb)
        FROM (SELECT h FROM jsonb_array_elements_text(v_highlights) AS h LIMIT 3) AS top3
      )), 2),
    (v_tenant_id, 'rooms', '{}'::jsonb, 3);

  IF jsonb_array_length(v_photos) > 0 THEN
    INSERT INTO public.page_sections (tenant_id, section_type, content, order_index)
    VALUES (v_tenant_id, 'gallery', jsonb_build_object(
      'title', 'Galeri Foto',
      'images', (
        SELECT jsonb_agg(jsonb_build_object('url', u))
        FROM jsonb_array_elements_text(v_photos) AS u
      )), 4);
  END IF;

  RETURN v_tenant_id;
END;
$$;

REVOKE ALL ON FUNCTION public.setup_boarding_house(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.setup_boarding_house(JSONB) TO authenticated;

-- Pengajuan ulang revisi. Disalin dari 20261109000000_add_tenant_revision_details.sql,
-- dengan tambahan validasi dan penyimpanan sumber/akurasi titik.
CREATE OR REPLACE FUNCTION public.resubmit_tenant_revision(p_tenant_id UUID, p_data JSONB)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_tenant public.tenants%ROWTYPE;
  v_name TEXT := btrim(coalesce(p_data->>'name', ''));
  v_subdomain TEXT := btrim(regexp_replace(lower(btrim(coalesce(p_data->>'subdomain', ''))), '[^a-z0-9]+', '-', 'g'), '-');
  v_address TEXT := btrim(coalesce(p_data->>'address', ''));
  v_sku_document_path TEXT := btrim(coalesce(p_data->>'sku_document_path', ''));
  v_description TEXT := nullif(btrim(coalesce(p_data->>'description', '')), '');
  v_latitude DOUBLE PRECISION := nullif(p_data->>'latitude', '')::double precision;
  v_longitude DOUBLE PRECISION := nullif(p_data->>'longitude', '')::double precision;
  v_location_source TEXT := nullif(btrim(coalesce(p_data->>'location_source', '')), '');
  v_location_accuracy REAL := nullif(p_data->>'location_accuracy', '')::real;
  v_room JSONB := coalesce(p_data->'room', '{}'::jsonb);
  v_room_type TEXT := nullif(btrim(coalesce(v_room->>'type', '')), '');
  v_tenant_type TEXT := nullif(v_room->>'tenant_type', '');
  v_length NUMERIC := nullif(v_room->>'size_length', '')::numeric;
  v_width NUMERIC := nullif(v_room->>'size_width', '')::numeric;
  v_count INTEGER := nullif(v_room->>'count', '')::integer;
  v_price NUMERIC := nullif(v_room->>'price', '')::numeric;
  v_room_facilities JSONB := CASE WHEN jsonb_typeof(p_data->'room_facilities') = 'array' THEN p_data->'room_facilities' ELSE '[]'::jsonb END;
  v_highlights JSONB := CASE WHEN jsonb_typeof(p_data->'highlights') = 'array' THEN p_data->'highlights' ELSE '[]'::jsonb END;
  v_photos JSONB := CASE WHEN jsonb_typeof(p_data->'photos') = 'array' THEN p_data->'photos' ELSE '[]'::jsonb END;
  v_current_room_count INTEGER;
  v_subtitle TEXT := CASE
    WHEN nullif(btrim(coalesce(p_data->>'description', '')), '') IS NULL THEN 'Kamar nyaman dengan fasilitas lengkap.'
    WHEN length(btrim(p_data->>'description')) <= 160 THEN btrim(p_data->>'description')
    ELSE coalesce(
      substring(left(btrim(p_data->>'description'), 161) from '^.*[[:alnum:]]{2}\.(?=\s)'),
      regexp_replace(left(btrim(p_data->>'description'), 157), '\s+\S*$', '') || '...'
    )
  END;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anda belum masuk.' USING ERRCODE = '28000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid AND role = 'owner') THEN
    RAISE EXCEPTION 'Hanya pemilik kos yang dapat mengirim ulang data revisi.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE id = p_tenant_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND OR v_tenant.status <> 'NEEDS_REVISION' THEN
    RAISE EXCEPTION 'Data kos tidak ditemukan atau tidak sedang menunggu perbaikan.' USING ERRCODE = '42501';
  END IF;
  IF length(v_name) < 3 OR length(v_name) > 60
     OR length(v_subdomain) < 3 OR length(v_subdomain) > 40
     OR v_subdomain !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     OR v_address = '' OR length(v_address) > 500 THEN
    RAISE EXCEPTION 'Nama, link website, dan alamat kos wajib diisi.' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(p_data->>'landmark', '')) > 500 OR length(coalesce(p_data->>'description', '')) > 1500 THEN
    RAISE EXCEPTION 'Patokan alamat atau deskripsi terlalu panjang.' USING ERRCODE = '22023';
  END IF;
  IF v_latitude IS NULL OR v_longitude IS NULL THEN
    RAISE EXCEPTION 'Titik lokasi kos wajib ditandai di peta.' USING ERRCODE = '22023';
  END IF;
  IF v_latitude < -11.2 OR v_latitude > 6.2 OR v_longitude < 95 OR v_longitude > 141.1 THEN
    RAISE EXCEPTION 'Titik lokasi berada di luar wilayah Indonesia.' USING ERRCODE = '22023';
  END IF;
  IF v_location_source IS NOT NULL AND v_location_source NOT IN ('search', 'gps', 'manual_pin', 'maps_link', 'phone_gps') THEN
    RAISE EXCEPTION 'Sumber titik lokasi tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_data->'room') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_data->'facilities') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_data->'rules') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_data->'photos') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_data->'room_facilities') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_data->'highlights') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Struktur data formulir tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF v_sku_document_path !~ (
    '^' || v_uid::text || '/onboarding/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$'
  ) OR NOT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'tenant-documents' AND name = v_sku_document_path
  ) THEN
    RAISE EXCEPTION 'Bukti SKU wajib tersedia dalam format PDF, JPG, atau PNG.' USING ERRCODE = '22023';
  END IF;
  IF v_tenant_type IS NULL OR v_tenant_type NOT IN ('putra', 'putri', 'campur')
     OR v_count IS NULL OR v_count < 1 OR v_count > 100
     OR v_price IS NULL OR v_price <= 0 OR v_price > 9999999999.99
     OR (v_room_type IS NOT NULL AND length(v_room_type) > 40)
     OR (v_length IS NOT NULL AND (v_length <= 0 OR v_length > 999.9))
     OR (v_width IS NOT NULL AND (v_width <= 0 OR v_width > 999.9)) THEN
    RAISE EXCEPTION 'Data tipe kamar, jumlah kamar, dan harga sewa tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_photos) > 6 THEN
    RAISE EXCEPTION 'Maksimal 6 foto.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_photos) AS u
    WHERE u !~ ('^https?://[^/]+/storage/v1/object/public/tenant-assets/' || v_uid::text || '/[^?#[:space:]]+$')
  ) THEN
    RAISE EXCEPTION 'Alamat foto tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.tenants WHERE subdomain = v_subdomain AND id <> p_tenant_id) THEN
    RAISE EXCEPTION 'Link website ini sudah digunakan, silakan pilih yang lain.' USING ERRCODE = '23505';
  END IF;

  SELECT count(*) INTO v_current_room_count
  FROM public.rooms
  WHERE boarding_house_id = p_tenant_id AND deleted_at IS NULL;

  IF v_count < v_current_room_count AND EXISTS (
    SELECT 1
    FROM (
      SELECT id, status, row_number() OVER (ORDER BY created_at DESC, id DESC) AS room_number
      FROM public.rooms
      WHERE boarding_house_id = p_tenant_id AND deleted_at IS NULL
    ) AS removable
    WHERE removable.room_number <= v_current_room_count - v_count
      AND (
        removable.status <> 'available'
        OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.room_id = removable.id)
        OR EXISTS (SELECT 1 FROM public.renters r WHERE r.room_id = removable.id)
        OR EXISTS (SELECT 1 FROM public.maintenance_requests m WHERE m.room_id = removable.id)
      )
  ) THEN
    RAISE EXCEPTION 'Jumlah kamar tidak dapat dikurangi karena kamar yang akan dilepas memiliki riwayat atau sedang digunakan.' USING ERRCODE = '22023';
  END IF;

  IF v_count < v_current_room_count THEN
    WITH numbered_rooms AS (
      SELECT id, row_number() OVER (ORDER BY created_at DESC, id DESC) AS room_number
      FROM public.rooms
      WHERE boarding_house_id = p_tenant_id AND deleted_at IS NULL
    )
    UPDATE public.rooms AS room
    SET deleted_at = now()
    FROM numbered_rooms
    WHERE room.id = numbered_rooms.id
      AND numbered_rooms.room_number <= v_current_room_count - v_count;
  END IF;

  UPDATE public.tenants
  SET name = v_name,
      subdomain = v_subdomain,
      address = v_address,
      sku_document_path = v_sku_document_path,
      landmark = nullif(btrim(coalesce(p_data->>'landmark', '')), ''),
      latitude = v_latitude,
      longitude = v_longitude,
      location_source = v_location_source,
      location_accuracy = v_location_accuracy,
      location_updated_at = now(),
      description = v_description,
      facilities = p_data->'facilities',
      rules = p_data->'rules',
      status = 'UNVERIFIED',
      revision_note = NULL,
      revision_fields = '{}'
  WHERE id = p_tenant_id AND owner_id = v_uid;

  WITH numbered_rooms AS (
    SELECT id, row_number() OVER (ORDER BY created_at, id) AS room_number
    FROM public.rooms
    WHERE boarding_house_id = p_tenant_id AND deleted_at IS NULL
  )
  UPDATE public.rooms AS room
  SET name = coalesce(v_room_type, 'Kamar') || ' ' || numbered_rooms.room_number,
      price = v_price,
      facilities = v_room_facilities,
      room_type = v_room_type,
      tenant_type = v_tenant_type,
      size_length = v_length,
      size_width = v_width
  FROM numbered_rooms
  WHERE room.id = numbered_rooms.id;

  IF v_count > v_current_room_count THEN
    INSERT INTO public.rooms (
      boarding_house_id, name, price, status, facilities,
      room_type, tenant_type, size_length, size_width
    )
    SELECT
      p_tenant_id, coalesce(v_room_type, 'Kamar') || ' ' || n,
      v_price, 'available', v_room_facilities,
      v_room_type, v_tenant_type, v_length, v_width
    FROM generate_series(v_current_room_count + 1, v_count) AS n;
  END IF;

  UPDATE public.page_sections
  SET content = coalesce(content, '{}'::jsonb) || jsonb_build_object('title', v_name, 'subtitle', v_subtitle)
  WHERE tenant_id = p_tenant_id AND section_type = 'hero';
  IF NOT FOUND THEN
    INSERT INTO public.page_sections (tenant_id, section_type, content, order_index)
    VALUES (p_tenant_id, 'hero', jsonb_build_object('title', v_name, 'subtitle', v_subtitle, 'ctaText', 'Lihat Kamar'), 1);
  END IF;

  UPDATE public.page_sections
  SET content = coalesce(content, '{}'::jsonb) || jsonb_build_object(
    'items', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('icon', 'CheckCircle2', 'text', h)), '[]'::jsonb)
      FROM (SELECT h FROM jsonb_array_elements_text(v_highlights) AS h LIMIT 3) AS top3
    )
  )
  WHERE tenant_id = p_tenant_id AND section_type = 'features';
  IF NOT FOUND THEN
    INSERT INTO public.page_sections (tenant_id, section_type, content, order_index)
    VALUES (
      p_tenant_id, 'features',
      jsonb_build_object(
        'title', 'Fasilitas & Keunggulan',
        'roomsTitle', 'Pilihan Kamar',
        'whatsappNumber', '',
        'items', (
          SELECT coalesce(jsonb_agg(jsonb_build_object('icon', 'CheckCircle2', 'text', h)), '[]'::jsonb)
          FROM (SELECT h FROM jsonb_array_elements_text(v_highlights) AS h LIMIT 3) AS top3
        )
      ),
      2
    );
  END IF;

  UPDATE public.page_sections
  SET content = jsonb_build_object(
    'title', 'Galeri Foto',
    'images', (SELECT coalesce(jsonb_agg(jsonb_build_object('url', u)), '[]'::jsonb) FROM jsonb_array_elements_text(v_photos) AS u)
  )
  WHERE tenant_id = p_tenant_id AND section_type = 'gallery';
  IF NOT FOUND AND jsonb_array_length(v_photos) > 0 THEN
    INSERT INTO public.page_sections (tenant_id, section_type, content, order_index)
    VALUES (
      p_tenant_id, 'gallery',
      jsonb_build_object(
        'title', 'Galeri Foto',
        'images', (SELECT jsonb_agg(jsonb_build_object('url', u)) FROM jsonb_array_elements_text(v_photos) AS u)
      ),
      4
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.resubmit_tenant_revision(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resubmit_tenant_revision(UUID, JSONB) TO authenticated;
