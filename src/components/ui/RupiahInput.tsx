import type { InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** Angka saja, tanpa pemisah ribuan. */
  value: string;
  onChange: (digits: string) => void;
};

/** Isian rupiah yang memberi titik ribuan saat diketik. Untuk dikirim lewat form, pakai input hidden berisi value. */
export function RupiahInput({ value, onChange, className = "", ...props }: Props) {
  return (
    <div
      className={`flex overflow-hidden rounded-lg border border-gray-300 bg-white focus-within:border-primary focus-within:shadow-[0_0_0_3px_var(--color-primary-tint)] ${className}`}
    >
      <span className="flex items-center border-r border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-gray-600">Rp</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value ? Number(value).toLocaleString("id-ID") : ""}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10))}
        className="min-h-11 w-full border-none bg-transparent px-3 text-sm outline-none"
        {...props}
      />
    </div>
  );
}
