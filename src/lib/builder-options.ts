// Pilihan tema Website Builder, dipakai builder asli dan demo di landing page supaya keduanya selalu sama.

export const templateStyles = [
  { value: "modern", label: "Modern" },
  { value: "minimalist", label: "Minimalis" },
  { value: "bold", label: "Bold" },
] as const;

export const fontOptions = [
  { value: "Inter", label: "Inter" },
  { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans" },
  { value: "Merriweather", label: "Merriweather" },
] as const;

export const colorSwatches = [
  { name: "Hijau", hex: "#087c67" },
  { name: "Biru", hex: "#2f5bdc" },
  { name: "Merah marun", hex: "#be123c" },
  { name: "Oranye", hex: "#c2410c" },
  { name: "Teal", hex: "#0f766e" },
];

/** Tombol pilihan berbentuk kotak; radio di dalamnya disembunyikan tetapi tetap bisa dipakai keyboard. */
export const chipClass =
  "relative flex cursor-pointer items-center justify-center rounded-lg border border-gray-300 bg-white px-2 py-2 text-center text-xs font-semibold text-gray-700 transition-colors hover:border-gray-400 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary";

export const chipTightClass = chipClass.replace("px-2", "px-1");

/** Bulatan warna; cincin gelap menandai warna yang terpilih. */
export const swatchClass =
  "relative grid size-8 cursor-pointer place-items-center rounded-full border-2 border-transparent has-[:checked]:border-gray-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary";
