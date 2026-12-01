import type { ReactNode } from "react";

/** Susunan halaman penyewa: pita judul berwarna, lalu satu kolom isi di tengah. */
export function RenterPage({ title, subtitle, banner, children }: { title: string; subtitle: ReactNode; banner?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="renter-hero">
        <div className="mx-auto max-w-3xl px-5 py-9 sm:py-12">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 text-white">{subtitle}</p>
          {banner}
        </div>
      </div>
      <div className="mx-auto max-w-3xl space-y-12 px-5 pt-10">{children}</div>
    </>
  );
}
