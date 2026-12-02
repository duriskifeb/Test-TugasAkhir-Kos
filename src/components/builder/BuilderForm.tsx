"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveWebsiteSettings } from "@/app/(dashboard)/dashboard/website-builder/actions";
import { ThemeFields } from "./ThemeFields";
import { 
  Loader2, Save, LayoutTemplate, Type, Palette, Monitor, Smartphone, 
  CheckCircle2, GripVertical, Image as ImageIcon, BedDouble, ExternalLink
} from "lucide-react";
import { 
  DndContext, 
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { PHOTO_ACCEPT } from "@/lib/kos-options";

// Komponen Sortable Item (Blok Drag & Drop)
function SortableSectionItem({ 
  id, 
  title, 
  icon: Icon,
  isActive,
  onClick
}: { 
  id: string, 
  title: string, 
  icon: any,
  isActive: boolean,
  onClick: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`flex items-center justify-between p-3 mb-2 rounded-lg border ${
        isActive ? 'border-primary bg-indigo-50/50' : 'border-gray-200 bg-white hover:border-gray-300'
      } cursor-pointer transition-colors shadow-sm`}
      onClick={onClick}
    >
      <div className="flex items-center gap-3">
        <div {...attributes} {...listeners} className="cursor-grab text-gray-500 hover:text-gray-600">
          <GripVertical className="w-4 h-4" />
        </div>
        <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-gray-500'}`} />
        <span className={`text-sm font-medium ${isActive ? 'text-primary' : 'text-gray-700'}`}>
          {title}
        </span>
      </div>
    </div>
  );
}

// Urutan awal saat kos belum punya susunan tersimpan. Blok yang tersimpan
// tetap diutamakan, blok yang belum ada ditambahkan di akhir.
const DEFAULT_SECTIONS = [
  { id: 'hero', title: 'Teks Pembuka (Hero)', icon: Type },
  { id: 'rooms', title: 'Daftar Kamar (Otomatis)', icon: BedDouble },
  { id: 'features', title: 'Fasilitas & Keunggulan', icon: CheckCircle2 },
  { id: 'gallery', title: 'Galeri Foto', icon: ImageIcon },
];

const LEFT_TABS = [
  { id: 'theme', label: 'Tema', icon: Palette },
  { id: 'hero', label: 'Hero', icon: Type },
  { id: 'features', label: 'Fasilitas', icon: CheckCircle2 },
  { id: 'rooms', label: 'Kamar', icon: BedDouble },
];

const RIGHT_TABS = [
  { id: 'gallery', label: 'Galeri', icon: ImageIcon },
  { id: 'layout', label: 'Susunan Layout', icon: GripVertical },
];

const TAB_TITLES: Record<string, string> = {
  theme: 'Pengaturan Tema & Template',
  hero: 'Pengaturan Hero Section',
  features: 'Pengaturan Fasilitas',
  rooms: 'Pengaturan Daftar Kamar',
  gallery: 'Pengaturan Galeri',
  layout: 'Susunan Layout',
};

// Halaman dirender selebar layar sungguhan lalu diperkecil agar pas di kolom preview.
// Tanpa ini kolom yang sempit membuat halaman tampil seperti di HP.
const PREVIEW_DEVICES = [
  { id: "laptop", label: "Laptop", width: 1100, icon: Monitor },
  { id: "hp", label: "HP", width: 390, icon: Smartphone },
] as const;

export function BuilderForm({ 
  tenant, 
  heroData,
  featuresData,
  galleryData,
  layoutOrder
}: {
  tenant: any;
  heroData: any;
  featuresData: any;
  galleryData?: any;
  layoutOrder?: string[] | null;
}) {
  // Satu URL yang dipakai panel tengah maupun tab baru, supaya isinya identik.
  const previewUrl = `/kos/${tenant.subdomain}`;

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "editing" | "saving" | "synced" | "error">("idle");

  // Preview memakai dua iframe. Yang sedang tampil tidak pernah diganti src-nya;
  // halaman baru dimuat di iframe tersembunyi, lalu ditukar setelah siap.
  // Ini menghilangkan layar putih saat autosave / render ulang.
  const [currentFrame, setCurrentFrame] = useState(() => ({ id: 0, url: `${previewUrl}?preview=0` }));
  const [incomingFrame, setIncomingFrame] = useState<{ id: number; url: string } | null>(null);
  const frameIdRef = useRef(0);

  const [device, setDevice] = useState<(typeof PREVIEW_DEVICES)[number]["id"]>("laptop");
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    // Di layar sempit, tampilan HP lebih terbaca daripada tampilan laptop yang sangat diperkecil.
    if (window.innerWidth < 1024) setDevice("hp");
    const observer = new ResizeObserver(([entry]) => {
      setStage({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const deviceWidth = PREVIEW_DEVICES.find((d) => d.id === device)!.width;
  const scale = stage.width ? Math.min(1, stage.width / deviceWidth) : 1;
  const frameStyle: React.CSSProperties | undefined = stage.width
    ? {
        width: deviceWidth,
        height: stage.height / scale,
        left: Math.max(0, (stage.width - deviceWidth * scale) / 2),
        transform: `scale(${scale})`,
        transformOrigin: "top left",
      }
    : undefined;
  const frameRefs = useRef<Map<number, HTMLIFrameElement>>(new Map());

  const theme = tenant.theme || { primaryColor: "#2f5bdc", fontFamily: "Inter" };
  const features = featuresData?.items || [];

  // State untuk Drag and Drop Layout: urutan tersimpan jadi acuan, sisanya dari default.
  const [sections, setSections] = useState(() => {
    const saved = (layoutOrder ?? []).filter((id) => DEFAULT_SECTIONS.some((s) => s.id === id));
    const ordered = saved
      .map((id) => DEFAULT_SECTIONS.find((s) => s.id === id)!)
      .map((s) => ({ ...s }));
    const missing = DEFAULT_SECTIONS.filter((s) => !saved.includes(s.id)).map((s) => ({ ...s }));
    return [...ordered, ...missing];
  });

  // Ref untuk auto-save real-time: form, urutan terbaru, dan antrean penyimpanan.
  const formRef = useRef<HTMLFormElement>(null);
  const objectUrlsRef = useRef<Map<string, string>>(new Map());
  const sectionsRef = useRef(sections);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  // Edit dari preview tidak perlu me-reload iframe (karet/text cursor bisa hilang).
  const skipPreviewRefreshRef = useRef(false);
  const [galleryUrls, setGalleryUrls] = useState<string[]>(() => {
    const images = (galleryData as { images?: Array<{ url?: unknown }> } | null | undefined)?.images;
    return (images ?? [])
      .map((image) => image?.url)
      .filter((url: unknown): url is string => typeof url === "string" && url.length > 0);
  });
  // URL yang dipakai thumbnail: langsung memakai URL lokal saat foto dipilih,
  // tanpa menunggu autosave selesai.
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>(() => galleryUrls);
  const galleryPreviewsRef = useRef(galleryPreviews);

  // Fix Hydration mismatch
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);
  
  // Tab kiri dan kanan berdiri sendiri agar kedua panel bisa dipakai bersamaan.
  const [leftTab, setLeftTab] = useState<string>('theme');
  const [rightTab, setRightTab] = useState<string>('gallery');

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  function openSection(id: string) {
    if (id === 'gallery' || id === 'layout') {
      setRightTab(id);
    } else {
      setLeftTab(id);
    }
  }

  // Halaman baru dimuat di iframe tersembunyi. Iframe yang tampil tidak pernah
  // di-remount, jadi tidak ada kilatan putih saat autosave.
  const requestPreviewRefresh = useCallback(() => {
    const id = ++frameIdRef.current;
    setIncomingFrame({ id, url: `${previewUrl}?preview=${id}` });
  }, [previewUrl]);

  // Simpan otomatis setelah berhenti mengetik / menggeser blok, lalu refresh preview.
  // Antrean promise memastikan penyimpanan berurutan tanpa referensi silang.
  const runSave = useCallback(async (silent: boolean) => {
    const task = saveChainRef.current.then(async () => {
      const form = formRef.current;
      if (!form) return;

      setSyncStatus("saving");
      const formData = new FormData(form);
      formData.append("layoutOrder", sectionsRef.current.map((s) => s.id).join(","));

      try {
        const result = await saveWebsiteSettings(formData);
        if (result?.error) {
          setSyncStatus("error");
          setMessage({ type: "error", text: result.error });
        } else if (result?.success) {
          setSyncStatus("synced");
          if ("galleryUrls" in result && Array.isArray(result.galleryUrls)) {
            const savedUrls = result.galleryUrls as string[];
            setGalleryUrls(savedUrls);
            setGalleryPreviews(savedUrls);
            galleryPreviewsRef.current = savedUrls;
          }
          // Foto sudah terunggah, kosongkan input agar tidak diunggah ulang.
          form.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach((input) => {
            input.value = "";
          });
          if (!silent) setMessage({ type: "success", text: result.success });
          if (skipPreviewRefreshRef.current) {
            skipPreviewRefreshRef.current = false;
          } else {
            requestPreviewRefresh();
          }
        }
      } catch (err) {
        setSyncStatus("error");
        setMessage({ type: "error", text: "Terjadi kesalahan jaringan." });
      }
    });
    saveChainRef.current = task.catch(() => {});
    await task;
  }, [requestPreviewRefresh]);

  const scheduleSave = useCallback((silent: boolean) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void runSave(silent);
    }, 350);
  }, [runSave]);

  // Dipasang langsung di setiap field agar perubahan selalu tertangkap.
  const handleFieldChange = useCallback(() => {
    setSyncStatus("editing");
    scheduleSave(true);
  }, [scheduleSave]);

  // Preview berubah seketika saat mengetik, tanpa menunggu autosave selesai.
  const postLive = useCallback((message: Record<string, unknown>) => {
    frameRefs.current.forEach((frame) => {
      frame.contentWindow?.postMessage(message, window.location.origin);
    });
  }, []);

  const attachFrameRef = useCallback(
    (id: number) => (node: HTMLIFrameElement | null) => {
      if (node) frameRefs.current.set(id, node);
      else frameRefs.current.delete(id);
    },
    [],
  );

  // Iframe baru harus langsung menampilkan draft terbaru, bukan hanya data database.
  const resendLiveValues = useCallback((frame: HTMLIFrameElement) => {
    const form = formRef.current;
    const target = frame.contentWindow;
    if (!form || !target) return;

    const data = new FormData(form);
    data.forEach((value, field) => {
      if (typeof value !== "string" || field.startsWith("existingGalleryUrl")) return;
      target.postMessage(
        { type: "builder-preview-live-text", field, value },
        window.location.origin,
      );
    });
    galleryPreviewsRef.current.forEach((url, index) => {
      if (!url) return;
      target.postMessage(
        { type: "builder-preview-live-image", key: `galleryImage${index}`, url },
        window.location.origin,
      );
    });
  }, []);

  function handleIncomingLoad(id: number) {
    if (!incomingFrame || incomingFrame.id !== id) return;
    const frame = frameRefs.current.get(id);
    if (frame) resendLiveValues(frame);
    setCurrentFrame(incomingFrame);
    setIncomingFrame(null);
  }

  function handleLiveInput(event: React.FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement)
    ) return;
    const field = target.name;
    if (!field || field.startsWith("existingGalleryUrl") || target.type === "file") return;
    postLive({ type: "builder-preview-live-text", field, value: target.value });
  }

  function handleGalleryFile(index: number, file: File | null) {
    const key = `galleryImage${index}`;
    const previous = objectUrlsRef.current.get(key);
    if (previous) URL.revokeObjectURL(previous);
    if (!file || file.size === 0) {
      objectUrlsRef.current.delete(key);
      return;
    }

    const url = URL.createObjectURL(file);
    objectUrlsRef.current.set(key, url);

    // Tampilkan foto baru di kotak thumbnail seketika, bukan setelah autosave.
    const next = [...galleryPreviewsRef.current];
    next[index] = url;
    galleryPreviewsRef.current = next;
    setGalleryPreviews(next);

    postLive({ type: "builder-preview-live-image", key, url });
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; field?: string; value?: string } | null;
      if (!data) return;

      // Iframe mengabari bahwa listener pesannya sudah aktif. Kirim ulang foto
      // dan teks terbaru supaya tidak ada pesan yang terlewat saat iframe baru load.
      if (data.type === "builder-preview-ready") {
        const frame = Array.from(frameRefs.current.values()).find(
          (item) => item.contentWindow === event.source,
        );
        if (frame) resendLiveValues(frame);
        return;
      }

      if (data.type !== "builder-preview-edit" || !data.field) return;

      const input = formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[name="${data.field}"]`,
      );
      if (!input) return;
      input.value = data.value ?? "";
      // Perubahan berasal dari preview, jadi jangan reload iframe saat simpan.
      skipPreviewRefreshRef.current = true;
      handleFieldChange();
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [handleFieldChange, resendLiveValues]);

  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);

  useEffect(() => {
    const objectUrls = objectUrlsRef.current;
    const saveTimer = saveTimerRef;
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    
    if (over && active.id !== over.id) {
      const oldIndex = sections.findIndex((item) => item.id === active.id);
      const newIndex = sections.findIndex((item) => item.id === over.id);
      const next = arrayMove(sections, oldIndex, newIndex);
      setSections(next);
      setSyncStatus("editing");
      scheduleSave(true);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setLoading(true);
    setMessage(null);
    await runSave(false);
    setLoading(false);
  }

  return (
    <form
      id="builder-form"
      ref={formRef}
      onInput={handleLiveInput}
      onSubmit={handleSubmit}
      className="flex flex-col lg:h-[calc(100vh-5rem)] lg:flex-row"
    >
      
      {/* KIRI: Pengaturan tema dan teks */}
      <div className="flex w-full min-w-0 flex-col border-b border-gray-200 bg-gray-50 lg:w-1/4 lg:border-b-0 lg:border-r">
        <div className="sticky top-0 z-10 border-b border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <LayoutTemplate className="w-5 h-5 text-primary" />
              Website Builder
            </h1>
            <span
              className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold ${
                syncStatus === "saving" || syncStatus === "editing"
                  ? "bg-amber-50 text-amber-700"
                  : syncStatus === "error"
                    ? "bg-red-50 text-red-700"
                    : "bg-green-50 text-green-700"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  syncStatus === "saving" || syncStatus === "editing"
                    ? "animate-pulse bg-amber-500"
                    : syncStatus === "error"
                      ? "bg-red-500"
                      : "bg-green-500"
                }`}
              />
              {syncStatus === "saving"
                ? "Menyimpan..."
                : syncStatus === "editing"
                  ? "Ada perubahan"
                  : syncStatus === "error"
                    ? "Gagal simpan"
                    : "Tersinkron"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">Atur tema dan konten website kos Anda.</p>
        </div>

        {message && (
          <div className={`m-3 p-3 rounded-lg text-sm font-medium ${message.type === "success" ? "bg-green-50 text-green-700 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"}`}>
            {message.text}
          </div>
        )}

        <div className="flex flex-wrap gap-1 border-b border-gray-200 bg-white px-3 pt-2">
          {LEFT_TABS.map((tab) => {
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLeftTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-t-lg border-b-2 px-2.5 py-2 text-xs font-semibold transition-colors ${
                  leftTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto bg-white p-5">
          <h2 className="mb-5 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
            {TAB_TITLES[leftTab]}
          </h2>

          <div className={leftTab === 'theme' ? 'block' : 'hidden'}>
            <ThemeFields theme={theme} onChange={handleFieldChange} />
          </div>

          <div className={leftTab === 'hero' ? 'block' : 'hidden'}>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Judul Besar (Headline)</label>
                <input type="text" name="heroTitle" defaultValue={heroData?.title || ""} placeholder="Kos Eksklusif Ternyaman" className="field" required onChange={handleFieldChange} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Sub-judul (Penjelasan)</label>
                <textarea name="heroSubtitle" defaultValue={heroData?.subtitle || ""} placeholder="Berada di pusat kota dengan fasilitas lengkap..." rows={4} className="field resize-none" required onChange={handleFieldChange} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Teks Tombol Aksi</label>
                <input type="text" name="heroCtaText" defaultValue={heroData?.ctaText || "Lihat Kamar"} className="field" required onChange={handleFieldChange} />
              </div>
            </div>
          </div>

          <div className={leftTab === 'features' ? 'block' : 'hidden'}>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Keunggulan 1</label>
                <input type="text" name="feature1Text" defaultValue={features[0]?.text || ""} placeholder="Lokasi Strategis" className="field" onChange={handleFieldChange} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Keunggulan 2</label>
                <input type="text" name="feature2Text" defaultValue={features[1]?.text || ""} placeholder="Keamanan 24 Jam" className="field" onChange={handleFieldChange} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Keunggulan 3</label>
                <input type="text" name="feature3Text" defaultValue={features[2]?.text || ""} placeholder="Kamar Mandi Dalam" className="field" onChange={handleFieldChange} />
              </div>
            </div>
          </div>

          <div className={leftTab === 'rooms' ? 'block' : 'hidden'}>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Judul Bagian Kamar</label>
                <input type="text" name="roomsTitle" defaultValue={(featuresData as any)?.roomsTitle || "Pilihan Kamar"} placeholder="Kamar yang Tersedia" className="field" onChange={handleFieldChange} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Nomor WhatsApp Booking</label>
                <input type="text" name="whatsappNumber" defaultValue={(featuresData as any)?.whatsappNumber || ""} placeholder="6281234567890 (Gunakan 62)" className="field" onChange={handleFieldChange} />
                <p className="text-xs text-gray-500 mt-1">Nomor ini akan digunakan saat calon penyewa mengklik tombol "Pesan via WhatsApp".</p>
              </div>
              <div className="p-4 bg-indigo-50 text-indigo-700 rounded-xl border border-indigo-100 mt-4">
                <p className="text-sm font-medium">Info: Daftar kamar akan diambil secara otomatis dari menu <strong>Manajemen Kamar</strong>.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-gray-200 bg-white p-4">
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Simpan & Publikasikan
          </button>
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={syncStatus === "editing" || syncStatus === "saving"}
            onClick={(e) => {
              if (syncStatus === "editing" || syncStatus === "saving") e.preventDefault();
            }}
            className={`flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 ${
              syncStatus === "editing" || syncStatus === "saving" ? "cursor-not-allowed opacity-50" : ""
            }`}
          >
            <ExternalLink className="w-4 h-4" />
            {syncStatus === "editing" || syncStatus === "saving"
              ? "Menunggu sinkron..."
              : "Lihat Preview (tab baru)"}
          </a>
        </div>
      </div>

      {/* TENGAH: halaman publik yang sama persis dengan tab baru, diperkecil sesuai perangkat yang dipilih. */}
      <div className="flex h-[520px] w-full min-w-0 flex-col bg-gray-100 lg:h-auto lg:flex-1">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 bg-white px-3 py-2">
          <div role="group" aria-label="Tampilan preview" className="flex gap-1 rounded-lg bg-gray-100 p-1">
            {PREVIEW_DEVICES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setDevice(id)}
                aria-pressed={device === id}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  device === id ? "bg-white text-gray-900 shadow-card" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-gray-600">
            Lebar {deviceWidth} px{scale < 1 ? `, diperkecil ${Math.round(scale * 100)}%` : ""}
          </span>
        </div>
        <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden">
          {[currentFrame, incomingFrame]
            .filter((frame): frame is { id: number; url: string } => frame !== null)
            .map((frame) => {
              const isVisible = frame.id === currentFrame.id;
              return (
                <iframe
                  key={frame.id}
                  ref={attachFrameRef(frame.id)}
                  src={frame.url}
                  onLoad={isVisible ? undefined : () => handleIncomingLoad(frame.id)}
                  style={frameStyle}
                  className={`absolute top-0 left-0 h-full w-full max-w-none border-0 bg-white ${
                    isVisible ? "" : "pointer-events-none opacity-0"
                  }`}
                  title={isVisible ? "Live Preview" : "Live Preview (menyiapkan halaman)"}
                  // allow-popups: tombol Booking dan tautan WhatsApp di preview membuka tab baru yang berfungsi penuh.
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                />
              );
            })}
        </div>
      </div>

      {/* KANAN: Galeri dan Susunan Layout */}
      <div className="flex w-full min-w-0 flex-col border-t border-gray-200 bg-gray-50 lg:w-1/4 lg:border-l lg:border-t-0">
        <div className="sticky top-0 z-10 border-b border-gray-200 bg-white p-4">
          <h2 className="text-base font-bold text-gray-900">Pengaturan Tambahan</h2>
          <p className="mt-1 text-[11px] text-gray-500">Galeri foto dan urutan blok website.</p>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-gray-200 bg-white px-3 pt-2">
          {RIGHT_TABS.map((tab) => {
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-t-lg border-b-2 px-2.5 py-2 text-xs font-semibold transition-colors ${
                  rightTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto bg-white p-5">
          <h3 className="mb-5 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
            {TAB_TITLES[rightTab]}
          </h3>

          <div className={rightTab === 'gallery' ? 'block' : 'hidden'}>
            <div className="space-y-4">
              <p className="text-sm text-gray-600">Unggah maksimal 6 foto untuk galeri kos Anda.</p>
              <div className="grid grid-cols-2 gap-3">
                {[0, 1, 2, 3, 4, 5].map((index) => {
                  const savedImage = galleryUrls[index];
                  // Pakai URL lokal lebih dulu supaya kotak berubah seketika.
                  const previewImage = galleryPreviews[index] || savedImage;
                  return (
                    <div key={`gallery-${index}`} className="relative group aspect-[4/3] rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center overflow-hidden hover:bg-gray-100 transition-colors">
                      <input 
                        type="file" 
                        name={`galleryImage${index}`} 
                        accept={PHOTO_ACCEPT}
                        onChange={(event) => {
                          handleGalleryFile(index, event.target.files?.[0] ?? null);
                          handleFieldChange();
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                      />
                      {savedImage && (
                        <input type="hidden" name={`existingGalleryUrl${index}`} value={savedImage} />
                      )}
                      
                      {previewImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previewImage} alt="Gallery item" className="absolute inset-0 w-full h-full object-cover z-10" />
                      ) : (
                        <>
                          <ImageIcon className="w-6 h-6 text-gray-500 mb-2" />
                          <span className="text-[10px] font-medium text-gray-500">Pilih Foto</span>
                        </>
                      )}
                      <div className="absolute inset-0 bg-gray-900/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
                        <span className="text-white text-xs font-bold">Ubah Foto</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className={rightTab === 'layout' ? 'block' : 'hidden'}>
            <div className="space-y-2">
              {isMounted ? (
                <DndContext 
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext 
                    items={sections.map(s => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {sections.map((section) => (
                      <SortableSectionItem 
                        key={section.id} 
                        id={section.id} 
                        title={section.title}
                        icon={section.icon}
                        isActive={rightTab === section.id}
                        onClick={() => openSection(section.id)}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="space-y-2 opacity-50">
                  {sections.map(section => (
                    <div key={section.id} className="p-3 bg-white border border-gray-200 rounded-xl flex items-center gap-3">
                      <GripVertical className="w-4 h-4 text-gray-500" />
                      <span className="text-sm font-medium">{section.title}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-gray-500 italic">*Geser titik-titik untuk mengubah urutan. Klik nama blok untuk membuka pengaturannya.</p>
            </div>
          </div>
        </div>
      </div>
      
    </form>
  );
}
