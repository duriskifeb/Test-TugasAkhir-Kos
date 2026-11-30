"use client";

import { useState } from "react";
import { chipClass, colorSwatches, fontOptions, swatchClass, templateStyles } from "@/lib/builder-options";

const styleHint: Record<string, string> = {
  modern: "Foto selebar layar, kartu membulat, bayangan halus.",
  minimalist: "Judul di kiri dan foto di kanan, garis tipis, ruang lega.",
  bold: "Blok warna tema, huruf besar, kontras tinggi.",
};

const legendClass = "mb-2 block text-sm font-semibold text-gray-700";

type Props = {
  theme: { templateStyle?: string; primaryColor?: string; fontFamily?: string };
  /** Dipanggil setiap pilihan berubah; builder lalu menyimpan otomatis dan memuat ulang preview. */
  onChange: () => void;
};

/** Pengaturan Template Layout, warna, dan huruf. Nama field sama dengan yang dibaca saat menyimpan. */
export function ThemeFields({ theme, onChange }: Props) {
  const [style, setStyle] = useState(theme.templateStyle && theme.templateStyle in styleHint ? theme.templateStyle : "modern");
  const [color, setColor] = useState(theme.primaryColor || "#2f5bdc");
  const [font, setFont] = useState(theme.fontFamily || "Inter");

  const pick = (set: (value: string) => void, value: string) => {
    set(value);
    onChange();
  };

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className={legendClass}>Template Layout</legend>
        <div className="grid grid-cols-3 gap-2">
          {templateStyles.map((option) => (
            <label key={option.value} className={chipClass}>
              <input
                type="radio"
                name="templateStyle"
                value={option.value}
                checked={style === option.value}
                onChange={() => pick(setStyle, option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-600">{styleHint[style]}</p>
      </fieldset>

      <fieldset>
        <legend className={legendClass}>Warna Utama</legend>
        <div className="flex flex-wrap items-center gap-2">
          {colorSwatches.map((swatch) => (
            <label key={swatch.hex} className={swatchClass} title={swatch.name}>
              <input
                type="radio"
                name="primaryColorSwatch"
                value={swatch.hex}
                checked={color.toLowerCase() === swatch.hex}
                onChange={() => pick(setColor, swatch.hex)}
                className="sr-only"
              />
              <span aria-hidden className="size-5 rounded-full" style={{ background: swatch.hex }} />
              <span className="sr-only">{swatch.name}</span>
            </label>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs font-medium text-gray-700">
          <input
            type="color"
            aria-label="Warna kustom"
            value={color}
            onChange={(e) => pick(setColor, e.target.value)}
            className="size-8 cursor-pointer rounded-md border border-gray-300 bg-white p-0.5"
          />
          Kustom
          <span className="font-mono text-gray-600">{color}</span>
        </label>
        {/* Satu-satunya field warna yang disimpan, baik dari bulatan maupun dari pilihan kustom. */}
        <input type="hidden" name="primaryColor" value={color} />
      </fieldset>

      <fieldset>
        <legend className={legendClass}>Jenis Huruf</legend>
        {/* Disusun ke bawah: panel builder terlalu sempit untuk tiga nama huruf sebaris. */}
        <div className="grid gap-2">
          {fontOptions.map((option) => (
            <label key={option.value} className={chipClass}>
              <input
                type="radio"
                name="fontFamily"
                value={option.value}
                checked={font === option.value}
                onChange={() => pick(setFont, option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
