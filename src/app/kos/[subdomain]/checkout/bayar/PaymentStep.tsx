"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Copy, ImagePlus, MessageCircle } from "lucide-react";
import { PhotoError, preparePhoto } from "@/lib/photo";
import { PHOTO_ACCEPT } from "@/lib/kos-options";
import { rupiah } from "@/lib/rent";
import { createClient } from "@/lib/supabase/client";

type Props = {
  /** Id booking atau tagihan yang dibayar. */
  id: string;
  userId: string;
  amount: number;
  /** Tautan WhatsApp untuk menanyakan rekening tujuan; null bila pemilik belum mengisi nomor. */
  askLink: string | null;
  /** Server action yang mencatat berkas bukti: submitProof (booking) atau submitBillProof (tagihan). */
  submit: (id: string, path: string) => Promise<{ error: string } | { success: true }>;
  /** Tampilkan sebagai tiga langkah berurutan: tanya rekening, transfer, unggah bukti. */
  numbered?: boolean;
};

/** Nominal berkode unik, tombol tanya rekening, dan unggah bukti bayar. */
export function PaymentStep({ id, userId, amount, askLink, submit, numbered }: Props) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const [busy, setBusy] = useState<"foto" | "kirim" | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  async function choose(selected: File | undefined) {
    if (!selected) return;
    setBusy("foto");
    setErrorMsg("");
    try {
      // Isi berkas diperiksa lalu digambar ulang (data lokasi di foto ikut terbuang).
      setFile(await preparePhoto(selected));
    } catch (err) {
      setFile(null);
      setErrorMsg(err instanceof PhotoError ? err.message : "Foto tidak bisa diproses.");
    }
    setBusy(null);
  }

  async function send() {
    if (!file) return setErrorMsg("Pilih foto bukti pembayaran terlebih dahulu.");
    setBusy("kirim");
    setErrorMsg("");
    const supabase = createClient();
    const path = `${userId}/${id}-${crypto.randomUUID()}.jpg`;
    const upload = await supabase.storage.from("payment-proofs").upload(path, file, { contentType: "image/jpeg" });
    if (upload.error) {
      setErrorMsg(`Bukti gagal diunggah: ${upload.error.message}`);
      return setBusy(null);
    }
    const result = await submit(id, path);
    if ("error" in result) {
      await supabase.storage.from("payment-proofs").remove([path]);
      setErrorMsg(result.error);
      return setBusy(null);
    }
    router.refresh();
  }

  const nominal = (
    <div className="rounded-xl border border-primary-tint bg-primary-soft p-5 text-center">
      <p className="text-sm font-semibold text-gray-700">Transfer persis sebesar</p>
      <p className="mt-1 font-mono text-3xl font-bold text-primary" data-testid="nominal">{rupiah(amount)}</p>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(String(amount));
          setCopied(true);
        }}
        className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        <Copy aria-hidden className="size-4" />
        {copied ? "Nominal disalin" : "Salin nominal"}
      </button>
      <p className="mt-2 text-xs text-gray-700">Tiga angka terakhir adalah kode unik Anda. Jangan dibulatkan.</p>
    </div>
  );
  const ask = askLink ? (
    <a href={askLink} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-lg w-full">
      <MessageCircle aria-hidden className="size-5" />
      Tanya rekening via WhatsApp
    </a>
  ) : (
    <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      Nomor WhatsApp kos belum tersedia. Tanyakan rekening tujuan langsung ke pengelola kos.
    </p>
  );
  const upload = (
    <div>
      <p className="mb-1.5 text-sm font-medium text-gray-800">Bukti pembayaran</p>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Pratinjau bukti pembayaran" className="mb-3 max-h-64 w-full rounded-lg border border-gray-200 bg-gray-100 object-contain" />
      )}
      <input id={`proof-${id}`} type="file" accept={PHOTO_ACCEPT} onChange={(e) => void choose(e.target.files?.[0])} className="peer sr-only" />
      <label htmlFor={`proof-${id}`} className="btn btn-secondary w-full cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
        <ImagePlus aria-hidden className="size-4" />
        {busy === "foto" ? "Memproses..." : file ? "Ganti foto" : "Pilih foto bukti"}
      </label>
      <p className="mt-1.5 text-xs text-gray-600">JPG, PNG, atau WebP, maksimal 5 MB.</p>
    </div>
  );
  const steps = [
    ["Tanya rekening tujuan", ask],
    ["Transfer sesuai nominal", nominal],
    ["Unggah bukti, lalu kirim", upload],
  ] as const;

  return (
    <div className="space-y-5 text-left">
      {numbered ? (
        <ol className="space-y-6">
          {steps.map(([title, content], i) => (
            <li key={title} className="flex gap-3">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
              <div className="min-w-0 flex-1 space-y-3">
                <p className="pt-0.5 font-semibold text-gray-900">{title}</p>
                {content}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <>
          {nominal}
          {ask}
          {upload}
        </>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">{errorMsg}</div>
      )}

      <button type="button" onClick={() => void send()} disabled={!file || busy !== null} className="btn btn-primary btn-lg w-full">
        {busy === "kirim" ? "Mengirim..." : "Kirim Bukti"}
      </button>
    </div>
  );
}
