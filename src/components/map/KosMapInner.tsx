"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useMemo } from "react";
import { Circle, MapContainer, Marker, TileLayer } from "react-leaflet";

export type KosMapInnerProps = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  name: string;
};

const pinHtml =
  '<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#2f5bdc;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(28,37,65,.35)"></div>';

export function KosMapInner({ latitude, longitude, accuracy, name }: KosMapInnerProps) {
  const center: [number, number] = [latitude, longitude];
  const icon = useMemo(
    () => L.divIcon({ className: "", html: pinHtml, iconSize: [28, 28], iconAnchor: [14, 28] }),
    [],
  );

  return (
    <MapContainer
      center={center}
      zoom={18}
      scrollWheelZoom={false}
      dragging={false}
      zoomControl={false}
      style={{ height: 300, width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      {accuracy != null && accuracy > 0 && (
        <Circle
          center={center}
          radius={Math.min(accuracy, 200)}
          pathOptions={{ color: "#2f5bdc", fillColor: "#2f5bdc", fillOpacity: 0.12, weight: 2 }}
        />
      )}
      <Marker position={center} icon={icon} alt={name} />
    </MapContainer>
  );
}
