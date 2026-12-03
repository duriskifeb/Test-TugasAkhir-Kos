"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LayoutDashboard, Menu, ShieldCheck, Users, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { useHydratedPathname } from "@/hooks/useHydratedPathname";

const navItems = [
  { name: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
  { name: "Validasi Kos", href: "/admin/verifikasi", icon: ShieldCheck },
  { name: "Manajemen Pengguna", href: "/admin/users", icon: Users },
];

export function AdminSidebar() {
  const pathname = useHydratedPathname();

  return (
    <>
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-gray-200 px-5">
          <Logo href="/admin/dashboard" />
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          <p className="px-3 pb-2 pt-1 text-xs font-semibold text-gray-500">Admin Platform</p>
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-primary-soft text-primary"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                <item.icon className="size-[18px] shrink-0" />
                <span className="flex-1">{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}

/** Tombol hamburger + drawer untuk layar kecil, menggantikan sidebar admin yang disembunyikan di bawah md. */
export function AdminMobileNav() {
  const pathname = useHydratedPathname();
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  // Kunci scroll latar dan tutup drawer dengan Escape selama drawer terbuka.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  return (
    <>
      <div className="flex shrink-0 items-center border-b border-gray-200 bg-white px-3 py-2 md:hidden">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Tutup menu" : "Buka menu"}
          aria-expanded={open}
          aria-controls="admin-mobile-menu"
          className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-100"
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          <span>Menu</span>
        </button>
      </div>

      <div
        className={`fixed inset-0 z-50 md:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
        inert={!open}
      >
        <div
          className={`absolute inset-0 bg-gray-900/40 transition-opacity duration-300 ${
            open ? "opacity-100" : "opacity-0"
          }`}
          onClick={close}
          aria-hidden="true"
        />

        <div
          id="admin-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu admin"
          className={`absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col bg-white shadow-xl transition-transform duration-300 ease-out ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-gray-200 px-4">
            <div onClick={close} className="min-w-0">
              <Logo href="/admin/dashboard" />
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={close}
              aria-label="Tutup menu"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <nav aria-label="Menu admin" className="flex-1 space-y-0.5 overflow-y-auto p-3">
            <p className="px-3 pb-2 pt-1 text-xs font-semibold text-gray-500">Admin Platform</p>
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={close}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-primary-soft text-primary"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  }`}
                >
                  <item.icon className="size-[18px] shrink-0" />
                  <span className="flex-1">{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </>
  );
}
