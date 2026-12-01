-- Denah kamar: lantai dan kotak tiap kamar, disusun pemilik.
-- Jalankan setelah 20261206000000. Aman dijalankan ulang.

ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS floor SMALLINT;
-- Nomor kotak pada lantainya, 6 kotak per baris, mulai dari 0.
ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS map_slot SMALLINT;
ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_map_position_check;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_map_position_check
  CHECK ((floor IS NULL OR floor BETWEEN 1 AND 20) AND (map_slot IS NULL OR map_slot BETWEEN 0 AND 599));

-- Menyimpan seluruh susunan sekaligus, hanya oleh pemilik kos itu.
CREATE OR REPLACE FUNCTION public.save_room_map(p_tenant_id UUID, p_rooms JSONB)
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
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rooms) AS x(floor INT, slot INT) GROUP BY x.floor, x.slot HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Dua kamar tidak boleh berada di kotak yang sama.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.rooms r SET floor = x.floor, map_slot = x.slot
  FROM jsonb_to_recordset(p_rooms) AS x(id UUID, floor INT, slot INT)
  WHERE r.id = x.id AND r.boarding_house_id = p_tenant_id AND r.deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.save_room_map(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_room_map(UUID, JSONB) TO authenticated;
