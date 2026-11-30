import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // Tunnel gratis (cloudflared/ngrok) dipakai untuk menguji GPS dari HP.
  // Tanpa ini Next dev mem-blok origin selain localhost.
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok.app"],
};

export default nextConfig;
