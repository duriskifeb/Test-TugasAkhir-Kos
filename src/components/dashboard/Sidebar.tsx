"use client";

import Link from "next/link";
import {
  LayoutDashboard,
  Home,
  BedDouble,
  CalendarCheck,
  Users,
  CreditCard,
  UserCog,
  MonitorSmartphone,
  Settings,
  Wrench,
  LineChart,
  DoorOpen,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { useHydratedPathname } from "@/hooks/useHydratedPathname";

type NavItem = { name: string; href: string; icon: LucideIcon; showFor: string[] };

// Navigasi mengikuti Use Case Diagram + Website Builder.
// Pemilik juga mendapat menu operasional pengelola, supaya semua data kos bisa dilihat dan ditindaklanjuti.
const allNavItems: NavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, showFor: ["owner", "staff"] },
  { name: "Manajemen Cabang", href: "/dashboard/houses", icon: Home, showFor: ["owner"] },
  { name: "Kelola Data Kamar & Harga", href: "/dashboard/rooms", icon: BedDouble, showFor: ["owner"] },
  { name: "Kelola Data Kamar & Harga", href: "/dashboard/staff-rooms", icon: BedDouble, showFor: ["staff"] },

  // Operasional harian
  { name: "Kelola Data Penyewa Aktif", href: "/dashboard/renters-active", icon: Users, showFor: ["owner", "staff"] },
  { name: "Pengajuan Booking", href: "/dashboard/bookings", icon: CalendarCheck, showFor: ["owner", "staff"] },
  { name: "Verifikasi Pembayaran", href: "/dashboard/payments", icon: CreditCard, showFor: ["owner", "staff"] },
  { name: "Tindak Lanjut Komplain", href: "/dashboard/maintenance", icon: Wrench, showFor: ["owner", "staff"] },

  // Khusus Pemilik
  { name: "Lihat Laporan Keuangan", href: "/dashboard/financial-report", icon: LineChart, showFor: ["owner"] },
  { name: "Kelola Akun Staf", href: "/dashboard/staff", icon: UserCog, showFor: ["owner"] },
];

const builderItem: NavItem = {
  name: "Kustomisasi Website",
  href: "/dashboard/website-builder",
  icon: MonitorSmartphone,
  showFor: ["owner"],
};

const settingsItem: NavItem = {
  name: "Pengaturan",
  href: "/dashboard/settings",
  icon: Settings,
  showFor: ["owner", "staff"],
};

function itemsFor(role: string) {
  const main = allNavItems.filter((item) => item.showFor.includes(role));
  const builder = role === "owner" ? [builderItem] : [];
  return { main, builder };
}

// Sebelum kos terdaftar, menu tetap terlihat tetapi tidak bisa dibuka.
const lockedHint = "Daftarkan kos terlebih dahulu";
const revokedHint = "Akses dicabut. Hubungi admin.";

// Jalan ke halaman penyewa untuk akun dashboard yang juga memesan kamar. Tidak ikut dikunci.
const rentItem: NavItem = { name: "Sewa Saya", href: "/renter/dashboard", icon: DoorOpen, showFor: ["owner", "staff"] };

export function Sidebar({
  hasBoardingHouse = true,
  isRevoked = false,
  role = "owner",
  hasRentals = false,
}: {
  hasBoardingHouse?: boolean;
  isRevoked?: boolean;
  role?: string;
  hasRentals?: boolean;
}) {
  const pathname = useHydratedPathname();
  const locked = isRevoked || !hasBoardingHouse;
  const hint = isRevoked ? revokedHint : lockedHint;
  const { main, builder } = itemsFor(role);

  // Penyewa dan peran lain tidak punya menu dashboard; jangan tampilkan sidebar kosong.
  if (role !== "owner" && role !== "staff") return null;

  const link = (item: NavItem) => {
    const isActive = pathname === item.href;

    if (locked) {
      const isCurrent = item.href === "/dashboard";
      return (
        <div
          key={item.name + item.href}
          aria-disabled="true"
          aria-current={isCurrent ? "page" : undefined}
          title={hint}
          className={`flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium select-none ${
            isCurrent ? "bg-primary-soft text-primary" : "text-gray-500"
          }`}
        >
          <item.icon className={`size-[18px] shrink-0 ${isCurrent ? "" : "opacity-60"}`} />
          <span className="flex-1">{item.name}</span>
        </div>
      );
    }

    return (
      <Link
        key={item.name + item.href}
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
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-gray-200 bg-white">
      <div className="flex h-16 items-center border-b border-gray-200 px-5">
        <Logo href="/dashboard" asLink={!locked} />
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {main.map(link)}
        {builder.length > 0 && (
          <div className="mt-3 border-t border-gray-100 pt-3">{builder.map(link)}</div>
        )}
      </nav>

      <div className="border-t border-gray-100 p-3">
        {hasRentals && (
          <Link href={rentItem.href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900">
            <rentItem.icon className="size-[18px] shrink-0" />
            {rentItem.name}
          </Link>
        )}
        {link(settingsItem)}
      </div>
    </aside>
  );
}

/** Navigasi horizontal untuk layar kecil, menggantikan sidebar yang disembunyikan di bawah md. */
export function MobileNav({
  hasBoardingHouse = true,
  isRevoked = false,
  role = "owner",
  hasRentals = false,
}: {
  hasBoardingHouse?: boolean;
  isRevoked?: boolean;
  role?: string;
  hasRentals?: boolean;
}) {
  const pathname = useHydratedPathname();
  const locked = isRevoked || !hasBoardingHouse;
  const hint = isRevoked ? revokedHint : lockedHint;
  const { main, builder } = itemsFor(role);
  const items = [...main, ...builder, settingsItem];

  if (role !== "owner" && role !== "staff") return null;

  return (
    <nav
      aria-label="Menu utama"
      className="flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 bg-white px-3 py-2 md:hidden"
    >
      {items.map((item) => {
        const isActive = pathname === item.href;

        if (locked) {
          const isCurrent = item.href === "/dashboard";
          return (
            <span
              key={item.name + item.href}
              aria-disabled="true"
              aria-current={isCurrent ? "page" : undefined}
              title={hint}
              className={`flex shrink-0 cursor-not-allowed items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium select-none ${
                isCurrent ? "bg-primary-soft text-primary" : "text-gray-500"
              }`}
            >
              <item.icon className={`size-4 ${isCurrent ? "" : "opacity-60"}`} />
              {item.name}
            </span>
          );
        }

        return (
          <Link
            key={item.name + item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
              isActive ? "bg-primary-soft text-primary" : "text-gray-600"
            }`}
          >
            <item.icon className="size-4" />
            {item.name}
          </Link>
        );
      })}
      {hasRentals && (
        <Link href={rentItem.href} className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600">
          <rentItem.icon className="size-4" />
          {rentItem.name}
        </Link>
      )}
    </nav>
  );
}
