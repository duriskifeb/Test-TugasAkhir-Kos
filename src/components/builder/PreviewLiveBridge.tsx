"use client";

import { useEffect } from "react";
import { setPreviewImage, setPreviewText } from "./preview-live-store";

/** Menjembatani pesan live dari builder ke store di dalam iframe preview. */
export function PreviewLiveBridge() {
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; field?: string; value?: string; key?: string; url?: string }
        | null;
      if (!data) return;

      if (data.type === "builder-preview-live-text" && data.field) {
        setPreviewText(data.field, data.value ?? "");
      } else if (data.type === "builder-preview-live-image" && data.key && data.url) {
        setPreviewImage(data.key, data.url);
      }
    }

    window.addEventListener("message", onMessage);
    // Beri tahu builder bahwa listener sudah siap supaya draft terbaru dikirim
    // ulang. Tanpa ini, pesan yang dikirim saat iframe baru load bisa hilang.
    if (window.parent !== window) {
      window.parent.postMessage({ type: "builder-preview-ready" }, window.location.origin);
    }
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return null;
}
