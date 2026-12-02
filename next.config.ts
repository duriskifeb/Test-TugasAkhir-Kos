import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // Tunnel gratis (cloudflared/ngrok) dipakai untuk menguji GPS dari HP.
  // Tanpa ini Next dev mem-blok origin selain localhost.
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok.app"],
  experimental: {
    // Website Builder mengirim galeri lewat Server Action. Default Next.js 1 MB
    // membuat foto dari kamera/HP gagal tersimpan. Galeri dibatasi 6 x 5 MB.
    serverActions: {
      bodySizeLimit: "32mb",
    },
  },
};

export default nextConfig;
