-- GABUNGAN SEMUA MIGRASI untuk project Supabase BARU (sekali tempel di SQL Editor, lalu Run).
-- File ini hanya alat bantu sekali pakai, dibuat dari isi supabase/migrations/ secara berurutan.
-- Jangan di-commit. Jika salah satu langkah gagal, seluruh skrip dibatalkan (satu transaksi), jadi aman diulang.

-- ====================================================================
-- 20260812144857_initial_schema.sql
-- ====================================================================
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create ENUMs
CREATE TYPE user_role AS ENUM ('admin', 'owner', 'staff', 'renter');
CREATE TYPE room_status AS ENUM ('available', 'occupied', 'maintenance');

-- 1. Profiles Table (Extends auth.users)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    role user_role DEFAULT 'owner'::user_role NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Tenants Table (Boarding Houses)
CREATE TABLE public.tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    subdomain TEXT UNIQUE,
    plan TEXT DEFAULT 'free' NOT NULL,
    logo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Rooms Table
CREATE TABLE public.rooms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    boarding_house_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    price DECIMAL(12,2) NOT NULL,
    status room_status DEFAULT 'available'::room_status NOT NULL,
    facilities JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Page Sections Table (Website Builder)
CREATE TABLE public.page_sections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
    section_type TEXT NOT NULL,
    content JSONB DEFAULT '{}'::jsonb NOT NULL,
    order_index INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-------------------------------------------------------

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_sections ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can view and update their own profile
CREATE POLICY "Users can view own profile" 
    ON public.profiles FOR SELECT 
    USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" 
    ON public.profiles FOR UPDATE 
    USING (auth.uid() = id);

-- Tenants: Owners can view and manage their own tenants (boarding houses)
CREATE POLICY "Owners can view own tenants" 
    ON public.tenants FOR SELECT 
    USING (auth.uid() = owner_id);

CREATE POLICY "Owners can insert own tenants" 
    ON public.tenants FOR INSERT 
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owners can update own tenants" 
    ON public.tenants FOR UPDATE 
    USING (auth.uid() = owner_id);

CREATE POLICY "Owners can delete own tenants" 
    ON public.tenants FOR DELETE 
    USING (auth.uid() = owner_id);

-- Rooms: Owners can manage rooms belonging to their boarding house
CREATE POLICY "Owners can view rooms of their tenant" 
    ON public.rooms FOR SELECT 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = rooms.boarding_house_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can insert rooms to their tenant" 
    ON public.rooms FOR INSERT 
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = rooms.boarding_house_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can update rooms of their tenant" 
    ON public.rooms FOR UPDATE 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = rooms.boarding_house_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can delete rooms of their tenant" 
    ON public.rooms FOR DELETE 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = rooms.boarding_house_id 
        AND tenants.owner_id = auth.uid()
    ));

-- Page Sections: Owners can manage sections belonging to their tenant
CREATE POLICY "Owners can view page sections of their tenant" 
    ON public.page_sections FOR SELECT 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = page_sections.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can insert page sections to their tenant" 
    ON public.page_sections FOR INSERT 
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = page_sections.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can update page sections of their tenant" 
    ON public.page_sections FOR UPDATE 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = page_sections.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can delete page sections of their tenant" 
    ON public.page_sections FOR DELETE 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = page_sections.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

-------------------------------------------------------
-- PUBLIC ACCESS POLICIES (For Public Pages)
-------------------------------------------------------
-- Note: These policies allow anyone (including anon) to view data.
-- If we want to restrict by subdomain in the future, we will do it at application level
-- or via RLS if possible. For now, we allow public read.

CREATE POLICY "Anyone can view tenants" 
    ON public.tenants FOR SELECT 
    USING (true);

CREATE POLICY "Anyone can view available rooms" 
    ON public.rooms FOR SELECT 
    USING (status = 'available'::room_status);

CREATE POLICY "Anyone can view page sections" 
    ON public.page_sections FOR SELECT 
    USING (true);

-------------------------------------------------------
-- TRIGGERS
-------------------------------------------------------
-- Automatically create profile when a new user signs up

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, role)
    VALUES (
        new.id,
        new.raw_user_meta_data->>'full_name',
        COALESCE((new.raw_user_meta_data->>'role')::user_role, 'owner'::user_role)
    );
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();


-- ====================================================================
-- 20260813000000_add_admin_roles.sql
-- ====================================================================
-- Add 'role' column to profiles if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('admin', 'owner', 'staff', 'renter');
    END IF;
END$$;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role user_role DEFAULT 'owner'::user_role NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;

-- Create a SECURITY DEFINER function to check admin status without triggering RLS recursively
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'::user_role
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update RLS for profiles so admins can read/update all
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles" 
    ON public.profiles FOR SELECT 
    USING ( public.is_admin() );

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" 
    ON public.profiles FOR UPDATE 
    USING ( public.is_admin() );

-- Add 'status' column to tenants (boarding houses) if it doesn't exist
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'UNVERIFIED';

-- We need to ensure admins can view and update tenants (boarding houses).
DROP POLICY IF EXISTS "Admins can view all tenants" ON public.tenants;
CREATE POLICY "Admins can view all tenants" 
    ON public.tenants FOR SELECT 
    USING ( public.is_admin() );

DROP POLICY IF EXISTS "Admins can update all tenants" ON public.tenants;
CREATE POLICY "Admins can update all tenants" 
    ON public.tenants FOR UPDATE 
    USING ( public.is_admin() );


-- Create a dummy admin user in auth.users and profiles
DO $$
DECLARE
  admin_uid UUID := '00000000-0000-0000-0000-000000000000'::UUID; -- deterministic UUID for dummy admin
BEGIN
  -- Insert into auth.users (if not exists)
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@admin.com') THEN
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at
    ) VALUES (
      admin_uid,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'admin@admin.com',
      crypt('admin123', gen_salt('bf')),
      now(),
      '{"full_name": "Super Admin"}',
      now(),
      now()
    );
    
    -- handle_new_user trigger might have fired and created the profile as 'owner'
    -- We force the profile to be 'admin'
    UPDATE public.profiles SET role = 'admin'::user_role, email = 'admin@admin.com', full_name = 'Super Admin' WHERE id = admin_uid;
    
    -- If the trigger failed or didn't exist for this UUID, insert it manually
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = admin_uid) THEN
        INSERT INTO public.profiles (id, full_name, email, role) 
        VALUES (admin_uid, 'Super Admin', 'admin@admin.com', 'admin'::user_role);
    END IF;
  END IF;
END
$$;


-- ====================================================================
-- 20260813000001_add_suspend_column.sql
-- ====================================================================
-- Tambahkan kolom is_suspended pada tabel profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT false;

-- (Sudah tercover oleh migration sebelumnya: Admins can update all profiles)


-- ====================================================================
-- 20260813000002_add_address_to_tenants.sql
-- ====================================================================
-- Tambahkan kolom address dan description ke tabel tenants
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS description TEXT;


-- ====================================================================
-- 20260813000003_fix_profiles_insert.sql
-- ====================================================================
-- 1. Tambahkan policy agar user baru bisa INSERT ke tabel profiles saat register
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" 
    ON public.profiles FOR INSERT 
    WITH CHECK (auth.uid() = id);

-- 2. Secara otomatis perbaiki data user yang profilnya gagal tersimpan sebelumnya
INSERT INTO public.profiles (id, full_name, role)
SELECT id, raw_user_meta_data->>'full_name', 'owner'::user_role
FROM auth.users
WHERE id NOT IN (SELECT id FROM public.profiles);


-- ====================================================================
-- 20260813000004_add_phone_to_profiles.sql
-- ====================================================================
-- Tambahkan kolom phone dan updated_at pada tabel profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE;


-- ====================================================================
-- 20260813000005_add_theme_to_tenants.sql
-- ====================================================================
-- Tambahkan kolom theme pada tabel tenants untuk menyimpan pengaturan visual website builder
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS theme JSONB DEFAULT '{"primaryColor": "#3b23c6", "fontFamily": "Inter"}'::jsonb NOT NULL;


-- ====================================================================
-- 20260813000006_add_public_read_policies.sql
-- ====================================================================
-- Mengizinkan publik (siapapun) untuk membaca data tenant, rooms, dan page_sections
-- Ini diperlukan agar public landing page (/kos/[subdomain]) bisa diakses tanpa login.

-- Tenants
CREATE POLICY "Public can view tenants" 
    ON public.tenants FOR SELECT 
    USING (true);

-- Rooms
CREATE POLICY "Public can view rooms" 
    ON public.rooms FOR SELECT 
    USING (true);

-- Page Sections
CREATE POLICY "Public can view page sections" 
    ON public.page_sections FOR SELECT 
    USING (true);


-- ====================================================================
-- 20260813000007_add_staff_management.sql
-- ====================================================================
-- 1. Penambahan role 'staff' ke enum user_role
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'staff';

-- 2. Pembuatan tabel tenant_staffs (Undangan Staf)
CREATE TABLE public.tenant_staffs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'pending' NOT NULL, -- pending | active
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(tenant_id, email)
);

-- Enable RLS on tenant_staffs
ALTER TABLE public.tenant_staffs ENABLE ROW LEVEL SECURITY;

-- Owner can view and manage their staffs
CREATE POLICY "Owners can view staffs" 
    ON public.tenant_staffs FOR SELECT 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = tenant_staffs.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can insert staffs" 
    ON public.tenant_staffs FOR INSERT 
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = tenant_staffs.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

CREATE POLICY "Owners can delete staffs" 
    ON public.tenant_staffs FOR DELETE 
    USING (EXISTS (
        SELECT 1 FROM public.tenants 
        WHERE tenants.id = tenant_staffs.tenant_id 
        AND tenants.owner_id = auth.uid()
    ));

-- 3. Modifikasi trigger handle_new_user untuk mendeteksi email karyawan
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS trigger AS $$
DECLARE
  is_staff BOOLEAN;
BEGIN
  -- Cek apakah email user yang mendaftar ada di tabel tenant_staffs
  SELECT EXISTS(SELECT 1 FROM public.tenant_staffs WHERE email = new.email) INTO is_staff;
  
  IF is_staff THEN
    -- Jika dia adalah karyawan, paksa role menjadi 'staff'
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (new.id, new.email, new.raw_user_meta_data->>'full_name', 'staff'::user_role);
    
    -- Ubah status undangan menjadi active
    UPDATE public.tenant_staffs SET status = 'active' WHERE email = new.email;
  ELSE
    -- Jika pendaftar biasa, role default (tenant) atau sesuai metadata
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
      new.id, 
      new.email, 
      new.raw_user_meta_data->>'full_name',
      COALESCE((new.raw_user_meta_data->>'role')::user_role, 'tenant'::user_role)
    );
  END IF;
  
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Perbarui RLS Policy agar 'staff' bisa mengelola Kamar (rooms) dan Page Sections
-- Karena RLS untuk rooms/page_sections saat ini hanya public SELECT dan owner INSERT/UPDATE/DELETE.
-- Kita akan berikan akses INSERT/UPDATE/DELETE ke staff.

-- RLS Rooms untuk Staff
CREATE POLICY "Staff can manage rooms" 
    ON public.rooms FOR ALL 
    USING (
      EXISTS (
        SELECT 1 FROM public.tenant_staffs ts
        JOIN public.profiles p ON p.email = ts.email
        WHERE ts.tenant_id = rooms.boarding_house_id
        AND p.id = auth.uid()
        AND ts.status = 'active'
      )
    );

-- RLS Page Sections untuk Staff
CREATE POLICY "Staff can manage page sections" 
    ON public.page_sections FOR ALL 
    USING (
      EXISTS (
        SELECT 1 FROM public.tenant_staffs ts
        JOIN public.profiles p ON p.email = ts.email
        WHERE ts.tenant_id = page_sections.tenant_id
        AND p.id = auth.uid()
        AND ts.status = 'active'
      )
    );


-- ====================================================================
-- 20260813000008_add_staff_features.sql
-- ====================================================================
-- 1. Tabel Renters (Penghuni Kamar)
CREATE TABLE public.renters (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
    room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    phone_number TEXT,
    check_in_date DATE NOT NULL,
    status TEXT DEFAULT 'active' NOT NULL, -- active | moved_out
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Tabel Payments (Tagihan)
CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
    renter_id UUID REFERENCES public.renters(id) ON DELETE CASCADE NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    status TEXT DEFAULT 'unpaid' NOT NULL, -- unpaid | paid
    due_date DATE NOT NULL,
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Tabel Maintenance (Keluhan/Perbaikan)
CREATE TABLE public.maintenance_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
    room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
    reported_by TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL, -- pending | in_progress | resolved
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Aktifkan RLS untuk keamanan
ALTER TABLE public.renters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_requests ENABLE ROW LEVEL SECURITY;

-- 5. Buat Hak Akses (Policies) untuk Pemilik dan Staf
-- (Script ini otomatis memberi akses ke Owner dan Staff yang aktif)

-- Akses Renters
CREATE POLICY "Manage renters" ON public.renters FOR ALL USING (
  EXISTS (SELECT 1 FROM public.tenants WHERE tenants.id = renters.tenant_id AND tenants.owner_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.tenant_staffs ts JOIN public.profiles p ON p.email = ts.email WHERE ts.tenant_id = renters.tenant_id AND p.id = auth.uid() AND ts.status = 'active')
);

-- Akses Payments
CREATE POLICY "Manage payments" ON public.payments FOR ALL USING (
  EXISTS (SELECT 1 FROM public.tenants WHERE tenants.id = payments.tenant_id AND tenants.owner_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.tenant_staffs ts JOIN public.profiles p ON p.email = ts.email WHERE ts.tenant_id = payments.tenant_id AND p.id = auth.uid() AND ts.status = 'active')
);

-- Akses Maintenance
CREATE POLICY "Manage maintenance" ON public.maintenance_requests FOR ALL USING (
  EXISTS (SELECT 1 FROM public.tenants WHERE tenants.id = maintenance_requests.tenant_id AND tenants.owner_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.tenant_staffs ts JOIN public.profiles p ON p.email = ts.email WHERE ts.tenant_id = maintenance_requests.tenant_id AND p.id = auth.uid() AND ts.status = 'active')
);

-- ====================================================================
-- 20260904000000_add_storage_bucket.sql
-- ====================================================================
-- Create a bucket for tenant gallery images if not exists
INSERT INTO storage.buckets (id, name, public) 
VALUES ('tenant-assets', 'tenant-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Policy to allow public to view images
CREATE POLICY "Give public access to tenant assets" 
ON storage.objects FOR SELECT 
USING (bucket_id = 'tenant-assets');

-- Policy to allow authenticated users to upload their own tenant assets
CREATE POLICY "Allow authenticated users to upload assets" 
ON storage.objects FOR INSERT 
WITH CHECK (
    bucket_id = 'tenant-assets' AND 
    auth.role() = 'authenticated'
);


-- ====================================================================
-- 20260906000000_add_bookings_table.sql
-- ====================================================================
-- Create bookings table
CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    boarding_house_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    renter_name TEXT NOT NULL,
    renter_phone TEXT NOT NULL,
    renter_email TEXT,
    planned_check_in DATE NOT NULL,
    additional_notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Setup Row Level Security (RLS)
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- 1. Allow public (anyone) to insert new bookings (calon penyewa yang submit form)
CREATE POLICY "Allow public to submit bookings" 
    ON public.bookings FOR INSERT 
    WITH CHECK (true);

-- 2. Allow Owner to view/update bookings for their boarding houses
CREATE POLICY "Owner can view their bookings" 
    ON public.bookings FOR SELECT 
    USING (
        boarding_house_id IN (
            SELECT id FROM public.tenants WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Owner can update their bookings" 
    ON public.bookings FOR UPDATE 
    USING (
        boarding_house_id IN (
            SELECT id FROM public.tenants WHERE owner_id = auth.uid()
        )
    );

-- 3. Allow Staff to view/update bookings for their assigned boarding house
CREATE POLICY "Staff can view assigned bookings" 
    ON public.bookings FOR SELECT 
    USING (
        boarding_house_id IN (
            SELECT tenant_id FROM public.tenant_staffs 
            WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
            AND status = 'active'
        )
    );

CREATE POLICY "Staff can update assigned bookings" 
    ON public.bookings FOR UPDATE 
    USING (
        boarding_house_id IN (
            SELECT tenant_id FROM public.tenant_staffs 
            WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid())
            AND status = 'active'
        )
    );


-- ====================================================================
-- 20260906000001_fix_bookings_rls.sql
-- ====================================================================
-- Drop the problematic staff policies that query auth.users
DROP POLICY IF EXISTS "Staff can view assigned bookings" ON public.bookings;
DROP POLICY IF EXISTS "Staff can update assigned bookings" ON public.bookings;

-- Recreate policies using authenticated JWT email directly instead of querying auth.users
CREATE POLICY "Staff can view assigned bookings" 
    ON public.bookings FOR SELECT 
    USING (
        boarding_house_id IN (
            SELECT tenant_id FROM public.tenant_staffs 
            WHERE email = auth.jwt()->>'email'
            AND status = 'active'
        )
    );

CREATE POLICY "Staff can update assigned bookings" 
    ON public.bookings FOR UPDATE 
    USING (
        boarding_house_id IN (
            SELECT tenant_id FROM public.tenant_staffs 
            WHERE email = auth.jwt()->>'email'
            AND status = 'active'
        )
    );


-- ====================================================================
-- 20260923000000_fix_handle_new_user_role.sql
-- ====================================================================
-------------------------------------------------------
-- FIX: Perbaiki fungsi handle_new_user agar membaca
-- role dari raw_user_meta_data dengan benar.
-- Sebelumnya trigger selalu default ke 'owner' meskipun
-- sudah dikirim role 'renter' dari signUp options.data
-------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  _role user_role;
  _raw_role TEXT;
BEGIN
  -- Ambil nilai role dari metadata yang dikirim saat signUp
  _raw_role := new.raw_user_meta_data->>'role';
  
  -- Validasi: apakah nilai tersebut valid sebagai user_role enum?
  -- Jika tidak valid atau kosong, default ke 'owner'
  IF _raw_role IN ('admin', 'owner', 'staff', 'renter') THEN
    _role := _raw_role::user_role;
  ELSE
    _role := 'owner'::user_role;
  END IF;

  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    new.id,
    new.raw_user_meta_data->>'full_name',
    _role
  );
  
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ====================================================================
-- 20261031000000_add_transaction_snapshots.sql
-- ====================================================================
-- Snapshot data master pada tabel transaksi.
--
-- Nilai master (nama kamar, harga, nama kos, nama penghuni) disalin ke tabel transaksi saat
-- transaksi dibuat, sehingga mengubah atau menghapus master tidak mengubah riwayat.
-- Foreign key tetap dipertahankan untuk relasi dan laporan.
--
-- TIDAK di-snapshot karena harus selalu terbaru: rooms.status, rooms.facilities,
-- status aktif staf, dan konfigurasi website (page_sections, tenants.theme).
--
-- Migration ini aman dijalankan ulang (idempotent).

-------------------------------------------------------
-- 1. Kolom snapshot (nullable dulu agar backfill aman)
-------------------------------------------------------
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS room_name_snapshot TEXT,
    ADD COLUMN IF NOT EXISTS room_price_snapshot DECIMAL(12,2),
    ADD COLUMN IF NOT EXISTS boarding_house_name_snapshot TEXT;

ALTER TABLE public.renters
    ADD COLUMN IF NOT EXISTS room_name_snapshot TEXT,
    ADD COLUMN IF NOT EXISTS monthly_rent_snapshot DECIMAL(12,2);

ALTER TABLE public.payments
    ADD COLUMN IF NOT EXISTS renter_name_snapshot TEXT,
    ADD COLUMN IF NOT EXISTS room_name_snapshot TEXT;

ALTER TABLE public.maintenance_requests
    ADD COLUMN IF NOT EXISTS room_name_snapshot TEXT;

-- Soft delete kamar: kamar yang "dihapus" hanya diberi tanda, barisnya tetap ada untuk riwayat.
ALTER TABLE public.rooms
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;

-------------------------------------------------------
-- 2. Backfill dari data master saat ini
--    COALESCE + WHERE ... IS NULL: nilai yang sudah terisi tidak pernah ditimpa.
-------------------------------------------------------
UPDATE public.bookings b
SET room_name_snapshot = COALESCE(b.room_name_snapshot, r.name),
    room_price_snapshot = COALESCE(b.room_price_snapshot, r.price),
    boarding_house_name_snapshot = COALESCE(b.boarding_house_name_snapshot, t.name)
FROM public.rooms r, public.tenants t
WHERE r.id = b.room_id
  AND t.id = b.boarding_house_id
  AND (b.room_name_snapshot IS NULL
       OR b.room_price_snapshot IS NULL
       OR b.boarding_house_name_snapshot IS NULL);

UPDATE public.renters x
SET room_name_snapshot = COALESCE(x.room_name_snapshot, r.name),
    monthly_rent_snapshot = COALESCE(x.monthly_rent_snapshot, r.price)
FROM public.rooms r
WHERE r.id = x.room_id
  AND (x.room_name_snapshot IS NULL OR x.monthly_rent_snapshot IS NULL);

UPDATE public.payments p
SET renter_name_snapshot = COALESCE(p.renter_name_snapshot, rn.full_name),
    room_name_snapshot = COALESCE(p.room_name_snapshot, rn.room_name_snapshot)
FROM public.renters rn
WHERE rn.id = p.renter_id
  AND (p.renter_name_snapshot IS NULL OR p.room_name_snapshot IS NULL);

UPDATE public.maintenance_requests m
SET room_name_snapshot = r.name
FROM public.rooms r
WHERE r.id = m.room_id
  AND m.room_name_snapshot IS NULL;

-- NOT NULL hanya untuk kolom yang pasti terisi. Kamar pada renters, payments (nama kamar), dan
-- maintenance_requests bersifat opsional (penghuni tanpa kamar, keluhan area umum), jadi tetap nullable.
ALTER TABLE public.bookings
    ALTER COLUMN room_name_snapshot SET NOT NULL,
    ALTER COLUMN room_price_snapshot SET NOT NULL,
    ALTER COLUMN boarding_house_name_snapshot SET NOT NULL;

ALTER TABLE public.payments
    ALTER COLUMN renter_name_snapshot SET NOT NULL;

-------------------------------------------------------
-- 3. Foreign key ke master: RESTRICT, bukan CASCADE / SET NULL
--    Riwayat tidak ikut terhapus atau kehilangan relasi ketika master dihapus.
-------------------------------------------------------
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_room_id_fkey;
ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_room_id_fkey
    FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE RESTRICT;

ALTER TABLE public.renters DROP CONSTRAINT IF EXISTS renters_room_id_fkey;
ALTER TABLE public.renters
    ADD CONSTRAINT renters_room_id_fkey
    FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE RESTRICT;

ALTER TABLE public.maintenance_requests DROP CONSTRAINT IF EXISTS maintenance_requests_room_id_fkey;
ALTER TABLE public.maintenance_requests
    ADD CONSTRAINT maintenance_requests_room_id_fkey
    FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE RESTRICT;

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_renter_id_fkey;
ALTER TABLE public.payments
    ADD CONSTRAINT payments_renter_id_fkey
    FOREIGN KEY (renter_id) REFERENCES public.renters(id) ON DELETE RESTRICT;

-------------------------------------------------------
-- 4. Trigger: salin snapshot dari master saat transaksi dibuat
--    Dijalankan di database, jadi nilai dari klien (termasuk harga) selalu ditimpa.
--    SECURITY DEFINER agar tetap bisa membaca master walau RLS pemanggil membatasinya.
-------------------------------------------------------

-- 4a. bookings: nama kamar, harga kamar, nama kos
CREATE OR REPLACE FUNCTION public.snapshot_booking()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_room public.rooms%ROWTYPE;
    v_tenant_name TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT * INTO v_room FROM public.rooms WHERE id = NEW.room_id;
        IF NOT FOUND OR v_room.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Kamar tidak ditemukan atau sudah tidak tersedia.';
        END IF;
        IF v_room.boarding_house_id <> NEW.boarding_house_id THEN
            RAISE EXCEPTION 'Kamar tidak termasuk kos yang dipilih.';
        END IF;

        SELECT name INTO v_tenant_name FROM public.tenants WHERE id = NEW.boarding_house_id;

        NEW.room_name_snapshot := v_room.name;
        NEW.room_price_snapshot := v_room.price;
        NEW.boarding_house_name_snapshot := v_tenant_name;
    ELSE
        -- Snapshot tidak boleh berubah setelah terisi.
        NEW.room_name_snapshot := COALESCE(OLD.room_name_snapshot, NEW.room_name_snapshot);
        NEW.room_price_snapshot := COALESCE(OLD.room_price_snapshot, NEW.room_price_snapshot);
        NEW.boarding_house_name_snapshot := COALESCE(OLD.boarding_house_name_snapshot, NEW.boarding_house_name_snapshot);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_snapshot ON public.bookings;
CREATE TRIGGER bookings_snapshot
    BEFORE INSERT OR UPDATE ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.snapshot_booking();

-- 4b. renters: nama kamar dan harga sewa bulanan saat check-in
CREATE OR REPLACE FUNCTION public.snapshot_renter()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_room public.rooms%ROWTYPE;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.room_id IS DISTINCT FROM OLD.room_id THEN
        -- Penghuni baru, atau dipindah ke kamar lain: ambil dari master saat ini.
        IF NEW.room_id IS NULL THEN
            NEW.room_name_snapshot := NULL;
            NEW.monthly_rent_snapshot := NULL;
        ELSE
            SELECT * INTO v_room FROM public.rooms WHERE id = NEW.room_id;
            NEW.room_name_snapshot := v_room.name;
            NEW.monthly_rent_snapshot := v_room.price;
        END IF;
    ELSE
        NEW.room_name_snapshot := COALESCE(OLD.room_name_snapshot, NEW.room_name_snapshot);
        NEW.monthly_rent_snapshot := COALESCE(OLD.monthly_rent_snapshot, NEW.monthly_rent_snapshot);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS renters_snapshot ON public.renters;
CREATE TRIGGER renters_snapshot
    BEFORE INSERT OR UPDATE ON public.renters
    FOR EACH ROW EXECUTE FUNCTION public.snapshot_renter();

-- 4c. payments: nama penghuni dan nama kamar saat tagihan terbit
--     (kolom amount sudah menyimpan nominal tagihan, jadi tidak perlu snapshot lagi)
CREATE OR REPLACE FUNCTION public.snapshot_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_renter_name TEXT;
    v_room_name TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT rn.full_name, rm.name
        INTO v_renter_name, v_room_name
        FROM public.renters rn
        LEFT JOIN public.rooms rm ON rm.id = rn.room_id
        WHERE rn.id = NEW.renter_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Penghuni tidak ditemukan.';
        END IF;

        NEW.renter_name_snapshot := v_renter_name;
        NEW.room_name_snapshot := v_room_name;
    ELSE
        NEW.renter_name_snapshot := COALESCE(OLD.renter_name_snapshot, NEW.renter_name_snapshot);
        NEW.room_name_snapshot := COALESCE(OLD.room_name_snapshot, NEW.room_name_snapshot);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payments_snapshot ON public.payments;
CREATE TRIGGER payments_snapshot
    BEFORE INSERT OR UPDATE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.snapshot_payment();

-- 4d. maintenance_requests: nama kamar saat keluhan dicatat (NULL = area umum)
CREATE OR REPLACE FUNCTION public.snapshot_maintenance_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.room_id IS NULL THEN
            NEW.room_name_snapshot := NULL;
        ELSE
            SELECT name INTO NEW.room_name_snapshot FROM public.rooms WHERE id = NEW.room_id;
        END IF;
    ELSE
        NEW.room_name_snapshot := COALESCE(OLD.room_name_snapshot, NEW.room_name_snapshot);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS maintenance_requests_snapshot ON public.maintenance_requests;
CREATE TRIGGER maintenance_requests_snapshot
    BEFORE INSERT OR UPDATE ON public.maintenance_requests
    FOR EACH ROW EXECUTE FUNCTION public.snapshot_maintenance_request();

-------------------------------------------------------
-- 5. approve_booking: setujui booking dalam SATU transaksi database
--    (status booking, penghuni baru, kamar terisi, tagihan pertama). Jika salah satu gagal,
--    semuanya dibatalkan. SECURITY INVOKER: RLS pemanggil (pemilik atau staf) tetap berlaku.
--    Harga tagihan diambil dari snapshot penghuni (master saat disetujui), bukan dari klien.
-------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_booking(p_booking_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_booking public.bookings%ROWTYPE;
    v_renter_id UUID;
    v_rent DECIMAL(12,2);
BEGIN
    SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Booking tidak ditemukan.';
    END IF;
    IF v_booking.status <> 'pending' THEN
        RAISE EXCEPTION 'Booking sudah diproses.';
    END IF;

    UPDATE public.bookings SET status = 'approved', updated_at = now() WHERE id = p_booking_id;

    INSERT INTO public.renters (tenant_id, room_id, full_name, phone_number, check_in_date, status)
    VALUES (v_booking.boarding_house_id, v_booking.room_id, v_booking.renter_name,
            v_booking.renter_phone, v_booking.planned_check_in, 'active')
    RETURNING id, monthly_rent_snapshot INTO v_renter_id, v_rent;

    UPDATE public.rooms SET status = 'occupied' WHERE id = v_booking.room_id;

    -- Tagihan pertama jatuh tempo 7 hari setelah rencana check-in.
    INSERT INTO public.payments (tenant_id, renter_id, amount, due_date, status)
    VALUES (v_booking.boarding_house_id, v_renter_id, COALESCE(v_rent, 0),
            v_booking.planned_check_in + 7, 'unpaid');

    RETURN v_renter_id;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_booking(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_booking(UUID) TO authenticated;

-------------------------------------------------------
-- 6. Kamar yang sudah di-soft-delete tidak terlihat oleh publik
--    (policy lama "Public can view rooms" membuka semua kamar, termasuk yang sudah dihapus)
-------------------------------------------------------
DROP POLICY IF EXISTS "Public can view rooms" ON public.rooms;
CREATE POLICY "Public can view rooms"
    ON public.rooms FOR SELECT
    USING (deleted_at IS NULL);

DROP POLICY IF EXISTS "Anyone can view available rooms" ON public.rooms;
CREATE POLICY "Anyone can view available rooms"
    ON public.rooms FOR SELECT
    USING (status = 'available'::room_status AND deleted_at IS NULL);


