ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS revision_note TEXT,
  ADD COLUMN IF NOT EXISTS revision_fields TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.tenants.revision_note IS
  'Required admin instructions shown to the owner while a tenant is in NEEDS_REVISION.';
COMMENT ON COLUMN public.tenants.revision_fields IS
  'Form sections the owner must review before resubmitting a tenant.';
COMMENT ON COLUMN public.tenants.status IS
  'Verification state: UNVERIFIED (awaiting review), NEEDS_REVISION (owner must update the marked form sections), VERIFIED (approved), or REVOKED (access revoked by admin).';

CREATE OR REPLACE FUNCTION public.protect_tenant_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN new;
  END IF;

  IF tg_op = 'INSERT' AND new.status IS DISTINCT FROM 'UNVERIFIED' THEN
    RAISE EXCEPTION 'Kos baru harus berstatus UNVERIFIED sampai admin memverifikasinya.' USING ERRCODE = '42501';
  END IF;

  IF tg_op = 'UPDATE' THEN
    IF new.status IS DISTINCT FROM old.status THEN
      IF old.status = 'NEEDS_REVISION'
         AND new.status = 'UNVERIFIED'
         AND old.owner_id = auth.uid()
         AND new.owner_id = old.owner_id
         AND new.revision_note IS NULL
         AND cardinality(new.revision_fields) = 0 THEN
        RETURN new;
      END IF;

      RAISE EXCEPTION 'Status verifikasi kos hanya dapat diubah oleh admin.' USING ERRCODE = '42501';
    END IF;

    IF old.owner_id = auth.uid()
       AND (new.revision_note IS DISTINCT FROM old.revision_note
         OR new.revision_fields IS DISTINCT FROM old.revision_fields) THEN
      RAISE EXCEPTION 'Catatan revisi hanya dapat diubah oleh admin.' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN new;
END;
$$;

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
