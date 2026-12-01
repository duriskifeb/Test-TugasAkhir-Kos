import { Notice } from "./checkout/Notice";

/** Pengganti halaman kos selama akun pemiliknya disuspend admin. */
export function ClosedKos({ name }: { name: string }) {
  return (
    <Notice title="Halaman kos sedang tidak tersedia">
      <p>{name} untuk sementara tidak menerima pengunjung dan booking baru.</p>
    </Notice>
  );
}
