const PHOTON = "https://photon.komoot.io";
const NOMINATIM = "https://nominatim.openstreetmap.org";
const OVERPASS = "https://overpass-api.de/api/interpreter";
const OSRM = "https://router.project-osrm.org";

/** Batas wilayah Indonesia yang dipakai pencarian dan validasi titik. */
export const INDONESIA_LAT_MIN = -11.2;
export const INDONESIA_LAT_MAX = 6.2;
export const INDONESIA_LNG_MIN = 95;
export const INDONESIA_LNG_MAX = 141.1;
export const INDONESIA_BOUNDS = {
  latMin: INDONESIA_LAT_MIN,
  latMax: INDONESIA_LAT_MAX,
  lngMin: INDONESIA_LNG_MIN,
  lngMax: INDONESIA_LNG_MAX,
} as const;
const INDONESIA_BBOX = `${INDONESIA_LNG_MIN},${INDONESIA_LAT_MIN},${INDONESIA_LNG_MAX},${INDONESIA_LAT_MAX}`;

export function isInIndonesia(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= INDONESIA_LAT_MIN &&
    lat <= INDONESIA_LAT_MAX &&
    lng >= INDONESIA_LNG_MIN &&
    lng <= INDONESIA_LNG_MAX
  );
}

// Snap hanya bila bangunan benar-benar dekat. Kalau GPS meleset lebih jauh
// dari ini, titik asli tetap dipakai agar tidak salah menempel ke bangunan lain.
const MAX_SNAP_DISTANCE_METERS = 25;

const AREA_TYPES = ["district", "locality", "city", "county", "state"];

export type Place = {
  lat: number;
  lng: number;
  title: string;
  subtitle: string;
  street: string;
  region: string;
  hasRtRw: boolean;
  /** Kecamatan/kota/jalan adalah area, bukan titik bangunan yang presisi. */
  isArea: boolean;
};

export type RoadSnap = { lat: number; lng: number; distanceMeters: number };

type PhotonFeature = {
  geometry?: { coordinates?: unknown };
  properties?: Record<string, string | undefined>;
};

const PROVINCE_ID: Record<string, string> = {
  "east java": "Jawa Timur",
  "central java": "Jawa Tengah",
  "west java": "Jawa Barat",
  jakarta: "DKI Jakarta",
  "special capital region of jakarta": "DKI Jakarta",
  "special region of yogyakarta": "DI Yogyakarta",
  "north sumatra": "Sumatera Utara",
  "west sumatra": "Sumatera Barat",
  "south sumatra": "Sumatera Selatan",
  "riau islands": "Kepulauan Riau",
  "bangka belitung islands": "Kepulauan Bangka Belitung",
  "west kalimantan": "Kalimantan Barat",
  "central kalimantan": "Kalimantan Tengah",
  "south kalimantan": "Kalimantan Selatan",
  "east kalimantan": "Kalimantan Timur",
  "north kalimantan": "Kalimantan Utara",
  "north sulawesi": "Sulawesi Utara",
  "central sulawesi": "Sulawesi Tengah",
  "south sulawesi": "Sulawesi Selatan",
  "southeast sulawesi": "Sulawesi Tenggara",
  "west sulawesi": "Sulawesi Barat",
  "west nusa tenggara": "Nusa Tenggara Barat",
  "east nusa tenggara": "Nusa Tenggara Timur",
  "north maluku": "Maluku Utara",
  "west papua": "Papua Barat",
  "central papua": "Papua Tengah",
  "highland papua": "Papua Pegunungan",
  "south papua": "Papua Selatan",
  "southwest papua": "Papua Barat Daya",
};

const localize = (value: string) => PROVINCE_ID[value.trim().toLowerCase()] ?? value;
const isUnit = (value: string) => /^(?:R[TW]\s*\.?\s*\d+[A-Z]?\s*[\/,]?\s*)+$/i.test(value.trim());

function unique(values: (string | undefined)[]) {
  const seen = new Set<string>();
  return values.flatMap((raw) => {
    const value = raw?.trim();
    const localized = value ? localize(value) : undefined;
    const key = localized?.toLowerCase();
    if (!localized || isUnit(localized) || !key || seen.has(key)) return [];
    seen.add(key);
    return [localized];
  });
}

function extractRtRw(values: (string | undefined)[]) {
  const units = values.flatMap((value) =>
    [...(value?.matchAll(/\bR[TW]\s*\.?\s*\d+[A-Z]?\b/gi) ?? [])].map((match) =>
      match[0].replace(/\s+/g, " ").trim(),
    ),
  );
  return [...new Set(units.map((unit) => unit.toLowerCase()))].map(
    (unit) => units.find((candidate) => candidate.toLowerCase() === unit)!,
  );
}

export function toPlace(feature: PhotonFeature): Place | null {
  const coordinates = feature.geometry?.coordinates;
  if (!Array.isArray(coordinates) || typeof coordinates[0] !== "number" || typeof coordinates[1] !== "number") {
    return null;
  }

  const [lng, lat] = coordinates as [number, number];
  const properties = feature.properties ?? {};
  const cityParts = (properties.city ?? "").split(",").map((part) => part.trim());
  if (cityParts.length > 2 && properties.state) cityParts.pop();

  const type = properties.type ?? "";
  // Jalan ikut ditandai area (garisnya panjang), tetapi nama jalan tidak
  // dimasukkan ke daftar wilayah pada ringkasan alamat.
  const isArea = AREA_TYPES.includes(type) || type === "street";
  const isBroadArea = AREA_TYPES.includes(type);
  const areaParts = unique([
    isBroadArea ? properties.name : undefined,
    properties.locality,
    properties.district,
    ...cityParts,
    properties.county,
    properties.state,
  ]);
  const streetName = properties.type === "street" ? properties.name : properties.street;
  const units = extractRtRw([
    properties.name,
    properties.locality,
    properties.district,
    ...cityParts,
    properties.county,
    properties.state,
  ]);
  const street = [...[streetName, properties.housenumber].filter(Boolean), ...units].join(", ");
  const title = [properties.name, streetName, areaParts[0]]
    .find((value) => value?.trim() && !isUnit(value))
    ?.trim();

  if (!title) return null;
  return {
    lat,
    lng,
    title,
    subtitle: areaParts.filter((part) => part.toLowerCase() !== title.toLowerCase()).join(", "),
    street,
    region: unique([...areaParts, properties.postcode]).join(", "),
    hasRtRw: units.length > 0,
    isArea,
  };
}

type SearchOptions = { signal?: AbortSignal; near?: { lat: number; lng: number } };

export type SearchResult = { places: Place[]; usedQuery: string };

async function searchOnce(query: string, options: SearchOptions) {
  const params = new URLSearchParams({ q: query, limit: "10", bbox: INDONESIA_BBOX });
  if (options.near) {
    params.set("lat", String(options.near.lat));
    params.set("lon", String(options.near.lng));
  }
  const response = await fetch(`${PHOTON}/api/?${params}`, { signal: options.signal });
  if (!response.ok) throw new Error(`Pencarian lokasi gagal (${response.status}).`);

  const data = (await response.json()) as { features?: PhotonFeature[] };
  const seen = new Set<string>();
  return (data.features ?? []).flatMap((feature) => {
    const properties = feature.properties ?? {};
    if (
      (properties.osm_key === "highway" && /^motorway/.test(properties.osm_value ?? ""))
      || /\bJalan Tol\b/i.test(properties.name ?? "")
    ) return [];

    const place = toPlace(feature);
    const key = place && `${place.title}|${place.subtitle}`.toLowerCase();
    if (!place || !key || seen.has(key)) return [];
    seen.add(key);
    return [place];
  });
}

export async function searchPlaces(query: string, options: SearchOptions = {}): Promise<SearchResult> {
  const words = query.trim().split(/\s+/);
  let usedQuery = words.join(" ");
  let places = await searchOnce(usedQuery, options);

  for (let count = words.length - 1; places.length === 0 && count >= 1 && count >= words.length - 2; count--) {
    const shorter = words.slice(0, count).join(" ");
    if (shorter.length < 3) break;
    places = await searchOnce(shorter, options);
    if (places.length) {
      usedQuery = shorter;
      const dropped = words.slice(count).map((word) => word.toLowerCase());
      places = places
        .map((place, index) => ({
          place,
          index,
          score: dropped.filter((word) => `${place.subtitle} ${place.region}`.toLowerCase().includes(word)).length,
        }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map(({ place }) => place);
    }
  }

  return { places: places.slice(0, 5), usedQuery };
}

export function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Alamat dari titik memakai Nominatim zoom 18, bukan Photon, supaya nama jalan
 * dan nomor rumah lebih rinci. Tetap gratis dan tanpa API key.
 */
export async function reversePlace(lat: number, lng: number, signal?: AbortSignal): Promise<Place | null> {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(lat),
    lon: String(lng),
    zoom: "18",
    addressdetails: "1",
    "accept-language": "id-ID,id;q=0.9,en;q=0.8",
  });
  const response = await fetch(`${NOMINATIM}/reverse?${params}`, { signal });
  if (!response.ok) throw new Error(`Alamat pada titik peta gagal dimuat (${response.status}).`);

  const data = (await response.json()) as {
    display_name?: string;
    address?: Record<string, string | undefined>;
  };
  const address = data.address ?? {};
  const road = address.road ?? address.pedestrian ?? address.footway ?? address.residential;
  const units = extractRtRw([address.name, road, data.display_name ?? ""]);
  const street = [...[road, address.house_number].filter(Boolean), ...units].join(", ");
  const regionValues = unique([
    address.suburb,
    address.neighbourhood,
    address.city_district,
    address.city ?? address.town ?? address.village,
    address.county,
    address.state,
    address.postcode,
  ]);
  const title =
    [street.split(",")[0], regionValues[0], data.display_name?.split(",")[0]].find((value) => value?.trim())?.trim() ??
    "";
  if (!title) return null;

  return {
    lat,
    lng,
    title,
    subtitle: regionValues.filter((value) => value.toLowerCase() !== title.toLowerCase()).join(", "),
    street,
    region: regionValues.join(", "),
    hasRtRw: units.length > 0,
    // Reverse geocode dilakukan tepat pada koordinat pin, jadi bukan area.
    isArea: false,
  };
}

/**
 * Menempelkan titik ke tengah bangunan terdekat bila jaraknya masih sangat
 * dekat. Memakai Overpass API (data OpenStreetMap) — GRATIS, tanpa API key.
 * Gagal atau tidak ada bangunan dekat → mengembalikan null, titik tidak diubah.
 */
export async function snapToNearestBuilding(
  lat: number,
  lng: number,
): Promise<{ lat: number; lng: number; distanceMeters: number } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const query = `[out:json][timeout:7];way(around:40,${lat},${lng})["building"];out center 8;`;
    const response = await fetch(OVERPASS, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: new URLSearchParams({ data: query }),
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      elements?: { center?: { lat: number; lon: number }; lat?: number; lon?: number }[];
    };
    let best: { lat: number; lng: number; distanceMeters: number } | null = null;
    for (const element of data.elements ?? []) {
      const point =
        element.center ??
        (typeof element.lat === "number" && typeof element.lon === "number"
          ? { lat: element.lat, lon: element.lon }
          : null);
      if (!point) continue;
      const distanceMeters = haversineMeters(lat, lng, point.lat, point.lon);
      if (distanceMeters <= MAX_SNAP_DISTANCE_METERS && (!best || distanceMeters < best.distanceMeters)) {
        best = { lat: point.lat, lng: point.lon, distanceMeters };
      }
    }
    return best;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Menempelkan titik ke jalan terdekat memakai OSRM Nearest (GRATIS, tanpa API key).
 * Hasilnya hanya dipakai setelah owner menyetujui di UI — snap otomatis bisa
 * menggeser kos yang memang berada di dalam bangunan agak masuk dari jalan.
 * Gagal / tidak ada jalan → null, koordinat asli tetap dipakai.
 */
export async function snapToNearestRoad(lat: number, lng: number): Promise<RoadSnap | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${OSRM}/nearest/v1/driving/${lng},${lat}`, {
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      waypoints?: { location?: unknown; distance?: number }[];
    };
    const location = data.waypoints?.[0]?.location;
    if (!Array.isArray(location) || typeof location[0] !== "number" || typeof location[1] !== "number") {
      return null;
    }

    const [snappedLng, snappedLat] = location as [number, number];
    const distance = data.waypoints?.[0]?.distance;
    return {
      lat: snappedLat,
      lng: snappedLng,
      distanceMeters: typeof distance === "number" ? distance : haversineMeters(lat, lng, snappedLat, snappedLng),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
