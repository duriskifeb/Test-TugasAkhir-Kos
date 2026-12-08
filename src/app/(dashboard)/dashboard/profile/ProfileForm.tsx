"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function ProfileForm({ name, phone, phoneHint }: { name: string; phone: string; phoneHint: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const messageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error || saved) messageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error, saved]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get("full_name")).trim();
    setError(null);
    setSaved(false);
    setLoading(true);

    const supabase = createClient();
    const { error: saveError } = await supabase.rpc("update_my_profile", {
      p_name: fullName,
      p_phone: String(form.get("phone")).trim(),
    });
    if (saveError) {
      setError(
        saveError.code === "PGRST202"
          ? "Penyimpanan belum aktif. Jalankan migrasi 20261205000000 di Supabase."
          : saveError.message,
      );
    } else {
      // Nama di pojok kanan atas dibaca dari data akun, bukan dari tabel profil.
      await supabase.auth.updateUser({ data: { full_name: fullName } });
      setSaved(true);
      router.refresh();
    }
    setLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Edit profil" className="mt-6 space-y-4 border-t border-gray-100 pt-5">
      <div>
        <label htmlFor="profile-name" className="mb-1.5 block text-sm font-medium text-gray-800">
          Nama Lengkap
        </label>
        <input id="profile-name" name="full_name" required minLength={2} maxLength={100} defaultValue={name} autoComplete="name" className="field" />
      </div>
      <div>
        <label htmlFor="profile-phone" className="mb-1.5 block text-sm font-medium text-gray-800">
          Nomor Telepon
        </label>
        <input
          id="profile-phone"
          name="phone"
          type="tel"
          pattern="[0-9+\(\) \-]{8,20}"
          title="8 sampai 20 angka, boleh dengan +, spasi, kurung, atau strip"
          defaultValue={phone}
          placeholder="081234567890"
          autoComplete="tel"
          aria-describedby="profile-phone-hint"
          className="field"
        />
        <p id="profile-phone-hint" className="mt-1.5 text-xs text-gray-600">{phoneHint}</p>
      </div>

      <div ref={messageRef} aria-live="polite">
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {saved && <p role="status" className="text-sm font-semibold text-primary">Perubahan tersimpan.</p>}
      </div>

      <button type="submit" disabled={loading} className="btn btn-primary">
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {loading ? "Menyimpan..." : "Simpan Perubahan"}
      </button>
    </form>
  );
}
