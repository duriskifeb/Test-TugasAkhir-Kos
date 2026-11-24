"use client";

import { useSyncExternalStore } from "react";

export type PreviewSnapshot = {
  values: Record<string, string>;
  images: Record<string, string>;
};

const EMPTY: PreviewSnapshot = { values: {}, images: {} };
let snapshot: PreviewSnapshot = EMPTY;
const listeners = new Set<() => void>();

function update(next: PreviewSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function setPreviewText(field: string, value: string) {
  update({ ...snapshot, values: { ...snapshot.values, [field]: value } });
}

export function setPreviewImage(key: string, url: string) {
  update({ ...snapshot, images: { ...snapshot.images, [key]: url } });
}

export function subscribePreview(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPreviewSnapshot() {
  return snapshot;
}

// Dipakai saat SSR/hydration supaya HTML server dan client identik.
export function getServerPreviewSnapshot() {
  return EMPTY;
}

export function usePreviewSnapshot() {
  return useSyncExternalStore(
    subscribePreview,
    getPreviewSnapshot,
    getServerPreviewSnapshot,
  );
}
