"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Bell, LayoutDashboard, LogOut, Receipt, Wrench } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { useHydratedPathname } from "@/hooks/useHydratedPathname";
import { createClient } from "@/lib/supabase/client";
import type { RenterNotice } from "@/lib/renter-data";

const items = [
  { name: "Beranda", href: "/renter/dashboard", icon: LayoutDashboard },
  { name: "Tagihan", href: "/renter/dashboard/tagihan", icon: Receipt },
  { name: "Keluhan", href: "/renter/dashboard/keluhan", icon: Wrench },
];

const toneDot = { bahaya: "bg-red-500", ingat: "bg-amber-500", info: "bg-gray-400" };

/** Kerangka dashboard penyewa; bentuknya sama dengan dashboard pemilik, menunya milik penyewa. */
export function RenterShell({ name, notices, children }: { name: string; notices: RenterNotice[]; children: ReactNode }) {
  const router = useRouter();
  const pathname = useHydratedPathname();
  const [open, setOpen] = useState(false);
  // Info (misalnya menunggu verifikasi) tidak dihitung: tidak ada yang perlu dikerjakan.
  const count = notices.filter((n) => n.tone !== "info").length;

  async function logout() {
    await createClient().auth.signOut();
    router.push("/login?sebagai=penyewa");
    router.refresh();
  }

  const link = (item: (typeof items)[number], compact: boolean) => {
    const active = pathname === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${compact ? "shrink-0" : ""} ${
          active ? "bg-primary-soft text-primary" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        }`}
      >
        <item.icon className="size-[18px] shrink-0" />
        <span className="flex-1">{item.name}</span>
        {item.name === "Tagihan" && count > 0 && (
          <span className="grid min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{count}</span>
        )}
      </Link>
    );
  };

  return (
    <div className="app-shell min-h-dvh bg-white font-sans text-gray-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-gray-200 bg-white md:flex">
        <div className="flex h-16 items-center border-b border-gray-200 px-5">
          <Logo href="/renter/dashboard" />
        </div>
        <nav aria-label="Menu penyewa" className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {items.map((item) => link(item, false))}
        </nav>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col md:ml-56">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 sm:px-6">
          <p className="truncate text-sm font-semibold text-gray-900">Dashboard Penyewa</p>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-label={count ? `Pemberitahuan, ${count} perlu tindakan` : "Pemberitahuan"}
                className="relative grid size-10 place-items-center rounded-full text-gray-600 hover:bg-gray-100"
              >
                <Bell className="size-5" />
                {count > 0 && (
                  <span aria-hidden className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {count}
                  </span>
                )}
              </button>
              {open && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-2 shadow-pop">
                  {notices.length === 0 ? (
                    <p className="px-3 py-4 text-center text-sm text-gray-600">Tidak ada pemberitahuan.</p>
                  ) : (
                    <ul className="max-h-80 overflow-y-auto">
                      {notices.map((notice) => (
                        <li key={notice.id}>
                          <Link href={notice.href} onClick={() => setOpen(false)} className="flex gap-2 rounded-lg px-3 py-2 text-sm text-gray-800 hover:bg-gray-100">
                            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${toneDot[notice.tone]}`} />
                            {notice.text}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <span className="hidden max-w-40 truncate text-sm text-gray-700 sm:block">{name}</span>
            <button type="button" onClick={logout} className="btn btn-secondary">
              <LogOut className="size-4" />
              Keluar
            </button>
          </div>
        </header>

        <nav aria-label="Menu penyewa (ponsel)" className="flex gap-1 overflow-x-auto border-b border-gray-200 bg-white px-3 py-2 md:hidden">
          {items.map((item) => link(item, true))}
        </nav>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
