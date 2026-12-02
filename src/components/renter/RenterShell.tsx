"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Building2, LogOut } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { useHydratedPathname } from "@/hooks/useHydratedPathname";
import { createClient } from "@/lib/supabase/client";
import type { RenterNotice } from "@/lib/renter-data";

const items = [
  { name: "Beranda", href: "/renter/dashboard" },
  { name: "Tagihan", href: "/renter/dashboard/tagihan" },
  { name: "Keluhan", href: "/renter/dashboard/keluhan" },
];

const toneDot = { bahaya: "bg-red-600", ingat: "bg-amber-500", info: "bg-gray-400" };
const panel = "absolute right-0 z-40 mt-2 rounded-xl border border-gray-200 bg-white shadow-pop";
const menuItem = "flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium";

type Props = {
  name: string;
  email: string;
  /** Jumlah tagihan yang perlu dikerjakan, tampil di menu Tagihan. */
  billCount: number;
  notices: RenterNotice[];
  /** Jadwal bayar berikutnya per kamar, untuk ikon pengingat. */
  schedule: { id: string; room: string; text: string }[];
  /** Booking belum disetujui: menu disembunyikan. */
  locked?: boolean;
  isOwner?: boolean;
  children: ReactNode;
};

/** Kerangka halaman penyewa: navbar atas seperti halaman awal, tanpa sidebar karena menunya hanya tiga. */
export function RenterShell({ name, email, billCount, notices, schedule, locked, isOwner, children }: Props) {
  const router = useRouter();
  const pathname = useHydratedPathname();
  const [open, setOpen] = useState<"pengingat" | "akun" | null>(null);
  const menus = useRef<HTMLDivElement>(null);
  // Info (misalnya menunggu persetujuan) tidak dihitung: tidak ada yang perlu dikerjakan.
  const count = notices.filter((n) => n.tone !== "info").length;
  const initials = name.split(" ").map((word) => word[0]).join("").slice(0, 2).toUpperCase();

  // Menu ditutup lewat Esc atau klik di luarnya.
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const outside = event instanceof KeyboardEvent ? event.key === "Escape" : !menus.current?.contains(event.target as Node);
      if (outside) setOpen(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function logout() {
    await createClient().auth.signOut();
    // Penyewa juga kembali ke landing page awal setelah keluar.
    router.push("/");
    router.refresh();
  }

  const toggle = (menu: "pengingat" | "akun") => setOpen((current) => (current === menu ? null : menu));

  const links = items.map((item) => {
    const active = pathname === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
          active ? "bg-primary-soft text-primary" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        }`}
      >
        {item.name}
        {item.name === "Tagihan" && billCount > 0 && (
          <span className="grid min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{billCount}</span>
        )}
      </Link>
    );
  });

  return (
    <div className="app-shell flex min-h-dvh flex-col bg-white font-sans text-gray-900">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo href="/renter/dashboard" />
          {!locked && (
            <nav aria-label="Menu penyewa" className="hidden gap-1 md:flex">
              {links}
            </nav>
          )}
          <div ref={menus} className="flex items-center gap-2">
            {/* Di ponsel panel pengingat menempel ke tepi layar, bukan ke ikonnya. */}
            <div className="sm:relative">
              <button
                type="button"
                onClick={() => toggle("pengingat")}
                aria-expanded={open === "pengingat"}
                aria-label={count ? `Pemberitahuan, ${count} perlu tindakan` : "Pemberitahuan"}
                className="relative grid size-10 place-items-center rounded-full text-gray-700 hover:bg-gray-100"
              >
                <Bell aria-hidden className="size-5" />
                {count > 0 && (
                  <span aria-hidden className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
                    {count}
                  </span>
                )}
              </button>
              {open === "pengingat" && (
                <div role="region" aria-label="Pengingat" className={`${panel} max-h-[70dvh] w-80 overflow-y-auto py-2 max-sm:inset-x-3 max-sm:w-auto`}>
                  <p className="px-4 py-1 text-sm font-bold text-gray-900">Pengingat</p>
                  {notices.length === 0 ? (
                    <p className="px-4 py-2 text-sm text-gray-600">Tidak ada yang perlu dibayar sekarang.</p>
                  ) : (
                    <ul>
                      {notices.map((notice) => (
                        <li key={notice.id}>
                          <Link href={notice.href} onClick={() => setOpen(null)} className="flex gap-2 px-4 py-2 text-sm text-gray-800 hover:bg-gray-100">
                            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${toneDot[notice.tone]}`} />
                            {notice.text}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {schedule.length > 0 && (
                    <>
                      <p className="mt-2 border-t border-gray-100 px-4 pt-3 pb-1 text-sm font-bold text-gray-900">Jadwal berikutnya</p>
                      <ul>
                        {schedule.map((entry) => (
                          <li key={entry.id}>
                            <Link href="/renter/dashboard/tagihan" onClick={() => setOpen(null)} className="block px-4 py-2 text-sm hover:bg-gray-100">
                              <span className="block text-gray-800">{entry.text}</span>
                              <span className="block text-xs text-gray-600">{entry.room}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggle("akun")}
                aria-expanded={open === "akun"}
                aria-haspopup="menu"
                aria-label="Menu akun"
                className="grid size-10 place-items-center rounded-full bg-primary-tint text-sm font-bold text-primary hover:brightness-95"
              >
                {initials}
              </button>
              {open === "akun" && (
                <div className={`${panel} w-64 py-1`}>
                  <div className="border-b border-gray-100 px-4 py-2">
                    <p className="truncate text-sm font-semibold text-gray-900">{name}</p>
                    <p className="truncate text-xs text-gray-600">{email}</p>
                  </div>
                  <div role="menu">
                    {isOwner && (
                      <Link href="/dashboard" role="menuitem" className={`${menuItem} text-gray-800 hover:bg-primary-soft hover:text-primary`}>
                        <Building2 aria-hidden className="size-4" />
                        Dashboard Pemilik
                      </Link>
                    )}
                    <button type="button" role="menuitem" onClick={logout} className={`${menuItem} text-red-700 hover:bg-red-50`}>
                      <LogOut aria-hidden className="size-4" />
                      Keluar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        {!locked && (
          <nav aria-label="Menu penyewa (ponsel)" className="grid grid-cols-3 gap-1 border-t border-gray-100 px-3 py-2 md:hidden">
            {links}
          </nav>
        )}
      </header>

      <main className="flex-1 pb-16">{children}</main>
    </div>
  );
}
