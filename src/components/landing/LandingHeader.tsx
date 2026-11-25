"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/ui/Logo";

const navLinks = [
  { href: "/peta", label: "Peta Kos" },
  { href: "#alur", label: "Alur kerja" },
  { href: "#fitur", label: "Fitur" },
  { href: "#peran", label: "Peran" },
  { href: "#faq", label: "Tanya jawab" },
];

export function LandingHeader() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const updateVisibility = () => setVisible(window.scrollY > 48);

    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);

  const navigation = (
    <>
      <Logo className="landing-logo" />
      <nav aria-label="Navigasi utama" className="hidden items-center gap-7 lg:flex">
        {navLinks.map((link) => (
          <a key={link.href} href={link.href} className="landing-nav-link">
            {link.label}
          </a>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        <Link href="/login" className="landing-login">
          Masuk
        </Link>
        <Link href="/register" className="landing-signup">
          Daftar
        </Link>
      </div>
    </>
  );

  return (
    <>
      <div className="landing-header-at-top">
        <div className="landing-header-top-inner">{navigation}</div>
      </div>
      <header className={`landing-header fixed inset-x-0 top-0 z-50 ${visible ? "is-visible" : ""}`}>
        <div className="landing-header-inner">{navigation}</div>
      </header>
    </>
  );
}
