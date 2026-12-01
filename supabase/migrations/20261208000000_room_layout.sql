-- Papan denah 10 kolom untuk disusun dengan seret: posisi disimpan sebagai baris dan kolom.
-- Jalankan setelah 20261207000000. Aman dijalankan ulang.

ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS map_row SMALLINT;
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS map_col SMALLINT;
-- Susunan lama (6 kotak per baris) dipindahkan. Hanya yang belum punya posisi baru, jadi aman diulang.
UPDATE public.rooms SET map_row = map_slot / 6, map_col = map_slot % 6 WHERE map_slot IS NOT NULL AND map_row IS NULL;

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_map_grid_check;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_map_grid_check
  CHECK ((map_row IS NULL OR map_row BETWEEN 0 AND 99) AND (map_col IS NULL OR map_col BETWEEN 0 AND 9));

-- Menyimpan seluruh susunan sekaligus, hanya oleh pemilik kos itu.
CREATE OR REPLACE FUNCTION public.save_room_layout(p_tenant_id UUID, p_rooms JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant_id AND owner_id = auth.uid()) THEN
    RAISE EXCEPTION 'Hanya pemilik kos yang bisa menyusun denah.' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_rooms) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rooms) > 600 THEN
    RAISE EXCEPTION 'Susunan denah tidak sesuai.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rooms) AS x(floor INT, "row" INT, col INT) GROUP BY x.floor, x."row", x.col HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Dua kamar tidak boleh berada di kotak yang sama.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.rooms r SET floor = x.floor, map_row = x."row", map_col = x.col
  FROM jsonb_to_recordset(p_rooms) AS x(id UUID, floor INT, "row" INT, col INT)
  WHERE r.id = x.id AND r.boarding_house_id = p_tenant_id AND r.deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.save_room_layout(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_room_layout(UUID, JSONB) TO authenticated;

DROP FUNCTION IF EXISTS public.save_room_map(UUID, JSONB);
