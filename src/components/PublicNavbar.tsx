"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";

type TemplateStyle = "modern" | "minimalist" | "bold";

type Props = {
  tenantName: string;
  /** Tautan WhatsApp siap pakai; null bila pemilik belum mengisi nomor. */
  waLink: string | null;
  /** Tautan laporan keluhan; jatuh ke dashboard penyewa bila nomor kosong. */
  complaintLink: string;
  hasGalleryImages: boolean;
  templateStyle: TemplateStyle;
};

function HomePlusMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
      <path
        d="M4.6 14.2 16 4l11.4 10.2"
        fill="none"
        stroke="#16a34a"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 12.6V27a1 1 0 0 0 1 1h16.4a1 1 0 0 0 1-1V12.6"
        fill="none"
        stroke="#16a34a"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24.5" cy="8" r="5.5" fill="#16a34a" />
      <path d="M24.5 5.4v5.2M21.9 8h5.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function WhatsAppIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.22 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.44.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.44-.06-.12-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.43 1.03 2.6.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.17-.48-.29Z" />
    </svg>
  );
}

const whatsappButton =
  "items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1eb856]";

export function PublicNavbar({
  tenantName,
  waLink,
  complaintLink,
  hasGalleryImages,
  templateStyle,
}: Props) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const borderClass =
    templateStyle === "minimalist"
      ? "border-b-2 border-gray-900"
      : "border-b border-gray-100 shadow-sm";

  const links = [
    { label: "Beranda", href: "#hero" },
    { label: "Fasilitas", href: "#fasilitas" },
    { label: "Kamar", href: "#kamar" },
    ...(hasGalleryImages ? [{ label: "Galeri", href: "#galeri" }] : []),
  ];

  return (
    <header className={`sticky top-0 z-50 bg-white ${borderClass}`}>
      <nav
        aria-label="Navigasi utama"
        className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
      >
        <a href="#hero" onClick={close} className="flex min-w-0 items-center gap-2.5">
          <HomePlusMark />
          <span className="truncate text-xl font-bold capitalize text-gray-900">{tenantName}</span>
        </a>

        <div className="hidden flex-1 items-center justify-center gap-6 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-gray-600 hover:text-primary"
            >
              {link.label}
            </a>
          ))}
        </div>

        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden md:inline-flex ${whatsappButton}`}
          >
            <WhatsAppIcon />
            Hubungi WhatsApp
          </a>
        )}

        <div className="flex items-center gap-2 md:hidden">
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Hubungi WhatsApp"
              className="inline-flex size-10 items-center justify-center rounded-lg bg-[#25D366] text-white transition-colors hover:bg-[#1eb856]"
            >
              <WhatsAppIcon className="size-5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            aria-controls="public-navbar-menu"
            className="inline-flex size-10 items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </nav>

      {open && (
        <div
          id="public-navbar-menu"
          className="border-b border-gray-100 bg-white shadow-md md:hidden"
        >
          <nav aria-label="Navigasi seluler" className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3 sm:px-6">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={close}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                {link.label}
              </a>
            ))}
            {waLink && (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className={`inline-flex w-full ${whatsappButton} mt-1`}
              >
                <WhatsAppIcon />
                Hubungi WhatsApp
              </a>
            )}
            <a
              href={complaintLink}
              target={complaintLink.startsWith("http") ? "_blank" : undefined}
              rel={complaintLink.startsWith("http") ? "noopener noreferrer" : undefined}
              onClick={close}
              className="rounded-lg px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              Lapor Keluhan
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
