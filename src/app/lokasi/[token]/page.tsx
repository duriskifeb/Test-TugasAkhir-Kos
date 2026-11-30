"use client";

import { useEffect, useMemo, useRef, useState, use, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const WATCH_WINDOW_MS = 15000;
const TARGET_ACCURACY_METERS = 10;
const TOKEN_PATTERN = /^[0-9a-f]{48}$/i;

type Phase = "ready" | "locating" | "sending" | "success" | "error";
type Point = { lat: number; lng: number; accuracy: number };

function geoErrorMessage(code: number) {
  if (code === 1) {
    return "Izin lokasi ditolak. Aktifkan izin lokasi presisi di browser HP, lalu coba lagi.";
  }
  if (code === 2) return "Lokasi tidak tersedia. Coba lagi di luar ruangan.";
  return "Waktu pengambilan lokasi habis. Coba lagi di luar ruangan.";
}

function rpcErrorMessage(message: string) {
  if (/sudah dipakai/i.test(message)) {
    return "Tautan ini sudah dipakai. Minta QR baru di laptop Anda.";
  }
  if (/kedaluwarsa/i.test(message)) {
    return "Tautan ini sudah kedaluwarsa. Minta QR baru di laptop Anda.";
  }
  if (/tidak ditemukan|tidak valid/i.test(message)) {
    return "Tautan lokasi tidak valid. Minta QR baru di laptop Anda.";
  }
  return message || "Gagal mengirim lokasi. Coba lagi.";
}

export default function PhoneHandoffPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const supabase = useMemo(() => createClient(), []);
  const [phase, setPhase] = useState<Phase>("ready");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bestRef = useRef<Point | null>(null);
  const activeRef = useRef(false);
  const watchRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tokenValid = TOKEN_PATTERN.test(token);

  useEffect(() => {
    return () => {
      if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  function stopWatching() {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    activeRef.current = false;
  }

  async function submitBest() {
    stopWatching();
    const point = bestRef.current;
    if (!point) {
      setError("Lokasi belum tersedia. Coba lagi di luar ruangan.");
      setPhase("error");
      return;
    }

    setPhase("sending");
    const { error: rpcError } = await supabase.rpc("submit_location_handoff", {
      p_token: token,
      p_lat: point.lat,
      p_lng: point.lng,
      p_accuracy: Math.round(point.accuracy),
    });

    if (rpcError) {
      setError(rpcErrorMessage(rpcError.message));
      setPhase("error");
      return;
    }
    setError(null);
    setPhase("success");
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "locating" || phase === "sending") return;
    if (!tokenValid) {
      setError("Tautan lokasi tidak valid. Minta QR baru di laptop Anda.");
      setPhase("error");
      return;
    }
    if (!navigator.geolocation) {
      setError("Browser ini tidak mendukung lokasi. Gunakan browser di HP Anda.");
      setPhase("error");
      return;
    }
    if (!window.isSecureContext) {
      setError("Pengambilan lokasi perlu HTTPS. Buka tautan ini di HP lewat alamat HTTPS.");
      setPhase("error");
      return;
    }

    setError(null);
    setAccuracy(null);
    bestRef.current = null;
    activeRef.current = true;
    setPhase("locating");

    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        if (!activeRef.current) return;
        const { latitude, longitude, accuracy: currentAccuracy } = position.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(currentAccuracy)) {
          return;
        }
        setAccuracy(Math.round(currentAccuracy));
        if (!bestRef.current || currentAccuracy < bestRef.current.accuracy) {
          bestRef.current = { lat: latitude, lng: longitude, accuracy: currentAccuracy };
        }
        if (currentAccuracy <= TARGET_ACCURACY_METERS) void submitBest();
      },
      (positionError) => {
        if (!activeRef.current) return;
        stopWatching();
        setError(geoErrorMessage(positionError.code));
        setPhase("error");
      },
      { enableHighAccuracy: true, timeout: WATCH_WINDOW_MS, maximumAge: 0 },
    );

    timerRef.current = setTimeout(() => {
      if (activeRef.current) void submitBest();
    }, WATCH_WINDOW_MS);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-5 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-primary">
          <MapPin aria-hidden className="size-6" />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-gray-900">Kirim lokasi kos</h1>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          Berdirilah di depan bangunan kos, lalu izinkan HP memakai GPS presisi. Titik akan langsung
          muncul di peta laptop Anda.
        </p>

        {phase === "success" ? (
          <div
            role="status"
            className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800"
          >
            <CheckCircle2 aria-hidden className="mb-2 size-6" />
            Berhasil, kembali ke laptop Anda.
          </div>
        ) : (
          <form onSubmit={start} className="mt-6">
            <button
              type="submit"
              disabled={!tokenValid || phase === "locating" || phase === "sending"}
              className="btn btn-primary flex w-full items-center justify-center gap-2 py-3 text-base font-semibold disabled:opacity-60"
            >
              {phase === "locating" || phase === "sending" ? (
                <Loader2 aria-hidden className="size-5 animate-spin" />
              ) : (
                <MapPin aria-hidden className="size-5" />
              )}
              {phase === "locating"
                ? "Mencari lokasi..."
                : phase === "sending"
                  ? "Mengirim lokasi..."
                  : "Ambil lokasi saya"}
            </button>

            {phase === "locating" && (
              <p aria-live="polite" className="mt-3 text-center text-sm text-gray-600">
                {accuracy != null
                  ? `Akurasi sementara ±${accuracy} m. Menunggu sinyal GPS yang lebih presisi...`
                  : "Menyalakan GPS presisi. Tunggu beberapa detik di luar ruangan..."}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-800"
              >
                <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}
          </form>
        )}

        <p className="mt-6 border-t border-gray-100 pt-4 text-xs leading-relaxed text-gray-500">
          GPS paling akurat di luar ruangan dengan izin lokasi presisi. Tautan ini hanya bisa dipakai
          sekali dan berlaku 10 menit.
        </p>
      </div>
    </main>
  );
}
