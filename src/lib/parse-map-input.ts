import { isInIndonesia } from "./geocode";

const NUMBER = "-?\\d+(?:\\.\\d+)?";
const PAIR = `(${NUMBER})\\s*,\\s*(${NUMBER})`;

function toPoint(raw: string | null | undefined): { lat: number; lng: number } | null {
  if (!raw) return null;
  const match = raw.trim().match(new RegExp(`^${PAIR}$`));
  if (!match) return null;

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return isInIndonesia(lat, lng) ? { lat, lng } : null;
}

function decode(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Mengubah link Google Maps atau koordinat polos menjadi titik yang dipakai peta.
 * Gratis: tidak memanggil Google API, hanya membaca pola teks URL.
 *
 * Contoh:
 * - "https://www.google.com/maps/place/Kos/@-7.2575,112.7521,17z" -> { lat: -7.2575, lng: 112.7521 }
 * - "https://maps.google.com/?q=!3d-7.2575!4d112.7521" -> { lat: -7.2575, lng: 112.7521 }
 * - "https://www.google.com/maps?q=-7.2575,112.7521" -> { lat: -7.2575, lng: 112.7521 }
 * - "https://maps.google.com/maps?ll=-7.2575,112.7521" -> { lat: -7.2575, lng: 112.7521 }
 * - "-7.2575, 112.7521" -> { lat: -7.2575, lng: 112.7521 }
 * - "0,0" -> null (di luar Indonesia)
 */
export function parseMapInput(input: string): { lat: number; lng: number } | null {
  const text = decode(input.trim());
  if (!text || text.length > 2000) return null;

  // !3d<lat>!4d<lng> lebih spesifik daripada @lat,lng (yang bisa sekadar pusat tampilan).
  const exact = text.match(new RegExp(`!3d(${NUMBER})!4d(${NUMBER})`, "i"));
  if (exact) return toPoint(`${exact[1]},${exact[2]}`);

  const viewport = text.match(new RegExp(`@(${NUMBER}),\\s*(${NUMBER})`));
  if (viewport) return toPoint(`${viewport[1]},${viewport[2]}`);

  const query = text.match(/[?&](?:q|ll)=([^&#]*)/i);
  if (query) return toPoint(query[1]);

  return toPoint(text);
}
