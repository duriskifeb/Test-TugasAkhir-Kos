/** Kartu pesan satu layar untuk alur pemesanan (kamar tidak tersedia, status booking, dan sejenisnya). */
export function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-gray-50 p-4">
      <div className="card w-full max-w-md p-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/Icon-add-kos.png" alt="" className="mx-auto mb-4 size-16 object-contain" />
        <h1 className="font-display text-2xl font-bold text-gray-900">{title}</h1>
        <div className="mt-2 space-y-4 text-sm leading-relaxed text-gray-600">{children}</div>
      </div>
    </div>
  );
}
