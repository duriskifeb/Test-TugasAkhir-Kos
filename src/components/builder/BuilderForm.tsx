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
import { COVER_ASPECT_LABEL, MAX_PHOTOS, PHOTO_ACCEPT, heroImageUrl } from "@/lib/kos-options";
import { PhotoError, preparePhoto } from "@/lib/photo";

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
  // Foto yang sudah dipilih tetapi belum tersimpan, per slot galeri.
  const pendingFilesRef = useRef<Map<number, File>>(new Map());
  const [processingSlot, setProcessingSlot] = useState<number | null>(null);
  // Foto sampul (gambar pembuka) terpisah dari Galeri. Kos lama tanpa sampul memakai
  // foto Galeri pertama sebagai gambar pembuka sampai sampul dipasang.
  const [coverPreview, setCoverPreview] = useState<string | null>(() => heroImageUrl(heroData));
  const coverPreviewRef = useRef(coverPreview);
  const pendingCoverRef = useRef<File | null>(null);
  const [processingCover, setProcessingCover] = useState(false);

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
      // Foto yang ikut dikirim pada penyimpanan ini. Foto yang dipilih saat penyimpanan
      // masih berjalan tetap tertunda dan ikut pada penyimpanan berikutnya.
      const sentFiles = new Map(pendingFilesRef.current);
      sentFiles.forEach((file, index) => formData.append(`galleryImage${index}`, file));
      const sentCover = pendingCoverRef.current;
      if (sentCover) formData.append("heroImage", sentCover);

      try {
        const result = await saveWebsiteSettings(formData);
        if (result?.error) {
          setSyncStatus("error");
          setMessage({ type: "error", text: result.error });
        } else if (result?.success) {
          setSyncStatus("synced");
          // Foto yang sudah terunggah dilepas dari antrean, kecuali slot itu sudah diganti lagi.
          sentFiles.forEach((file, index) => {
            if (pendingFilesRef.current.get(index) === file) pendingFilesRef.current.delete(index);
          });
          if ("galleryUrls" in result && Array.isArray(result.galleryUrls)) {
            const savedUrls = result.galleryUrls as string[];
            const next = [...savedUrls];
            pendingFilesRef.current.forEach((_, index) => {
              const local = galleryPreviewsRef.current[index];
              if (local) next[index] = local;
            });
            setGalleryUrls(savedUrls);
            setGalleryPreviews(next);
            galleryPreviewsRef.current = next;
          }
          if (sentCover && pendingCoverRef.current === sentCover) pendingCoverRef.current = null;
          // Sampul dari server dipakai kecuali pemilik sudah memilih sampul lain lagi.
          if (!pendingCoverRef.current && "heroImageUrl" in result) {
            const savedCover = typeof result.heroImageUrl === "string" ? result.heroImageUrl : null;
            coverPreviewRef.current = savedCover;
            setCoverPreview(savedCover);
          }
          // Foto gagal diunggah selalu diberitahukan, termasuk saat simpan otomatis,
          // supaya foto yang kembali ke versi lama tidak terjadi tanpa penjelasan.
          if ("photoError" in result && typeof result.photoError === "string") {
            setSyncStatus("error");
            setMessage({ type: "error", text: result.photoError });
          } else if (!silent) {
            setMessage({ type: "success", text: result.success });
          }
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
    const heroUrl = coverPreviewRef.current ?? galleryPreviewsRef.current[0];
    if (heroUrl) {
      target.postMessage({ type: "builder-preview-live-image", key: "heroImage", url: heroUrl }, window.location.origin);
    }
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

  async function handleGalleryFile(index: number, selected: File | null) {
    if (!selected || selected.size === 0) return;
    const key = `galleryImage${index}`;

    // Foto diperiksa dan diperkecil sebelum diunggah.
    setProcessingSlot(index);
    let file: File;
    try {
      file = await preparePhoto(selected);
    } catch (err) {
      setMessage({ type: "error", text: err instanceof PhotoError ? err.message : `${selected.name} tidak bisa diproses.` });
      return;
    } finally {
      setProcessingSlot(null);
    }

    const previous = objectUrlsRef.current.get(key);
    if (previous) URL.revokeObjectURL(previous);
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.set(key, url);
    pendingFilesRef.current.set(index, file);

    // Tampilkan foto baru di kotak thumbnail seketika, bukan setelah autosave.
    const next = [...galleryPreviewsRef.current];
    next[index] = url;
    galleryPreviewsRef.current = next;
    setGalleryPreviews(next);

    postLive({ type: "builder-preview-live-image", key, url });
    // Kos tanpa sampul memakai foto Galeri pertama sebagai gambar pembuka.
    if (index === 0 && !coverPreviewRef.current) {
      postLive({ type: "builder-preview-live-image", key: "heroImage", url });
    }
    handleFieldChange();
  }

  async function handleCoverFile(selected: File | null) {
    if (!selected || selected.size === 0) return;
    const key = "heroImage";

    // Sampul dipotong ke lanskap 4:3 bila rasionya jauh berbeda.
    setProcessingCover(true);
    let file: File;
    try {
      file = await preparePhoto(selected, { cover: true });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof PhotoError ? err.message : `${selected.name} tidak bisa diproses.` });
      return;
    } finally {
      setProcessingCover(false);
    }

    const previous = objectUrlsRef.current.get(key);
    if (previous) URL.revokeObjectURL(previous);
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.set(key, url);
    pendingCoverRef.current = file;
    coverPreviewRef.current = url;
    setCoverPreview(url);

    postLive({ type: "builder-preview-live-image", key, url });
    handleFieldChange();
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
      <input type="hidden" name="tenantId" value={tenant.id} />
      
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
              <div>
                <p className="text-sm font-semibold text-gray-900">Foto Sampul</p>
                <p className="mt-0.5 text-xs text-gray-600">
                  Gambar pembuka di bagian atas halaman kos, terpisah dari Galeri. Disarankan lanskap {COVER_ASPECT_LABEL};
                  foto dengan rasio lain dipotong otomatis di bagian tengah.
                  {!coverPreview && galleryPreviews[0] && " Saat ini gambar pembuka memakai foto Galeri pertama."}
                </p>
              </div>
              <div className="relative group aspect-[4/3] rounded-xl border-2 border-dashed border-primary/50 bg-gray-50 flex flex-col items-center justify-center overflow-hidden hover:bg-gray-100 transition-colors">
                <input
                  type="file"
                  accept={PHOTO_ACCEPT}
                  aria-label="Pilih foto sampul"
                  disabled={processingCover}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    void handleCoverFile(file);
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                />
                <span className="pointer-events-none absolute left-2 top-2 z-20 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-primary shadow-card">
                  Foto Sampul · {COVER_ASPECT_LABEL}
                </span>
                {processingCover && (
                  <span className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-white/70 text-xs font-semibold text-gray-700">
                    Memproses...
                  </span>
                )}
                {coverPreview || galleryPreviews[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverPreview || galleryPreviews[0]}
                    alt="Foto sampul"
                    className={`absolute inset-0 w-full h-full object-cover z-10 ${coverPreview ? "" : "opacity-60"}`}
                  />
                ) : (
                  <>
                    <ImageIcon className="w-6 h-6 text-gray-500 mb-2" />
                    <span className="text-[10px] font-medium text-gray-500">Pilih Sampul</span>
                  </>
                )}
                <div className="absolute inset-0 bg-gray-900/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
                  <span className="text-white text-xs font-bold">{coverPreview ? "Ganti Sampul" : "Pasang Sampul"}</span>
                </div>
              </div>

              <div className="border-t border-gray-100 pt-4">
                <p className="text-sm font-semibold text-gray-900">Foto Galeri</p>
                <p className="mt-0.5 text-xs text-gray-600">Maksimal {MAX_PHOTOS} foto, ukuran dan orientasi bebas.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: MAX_PHOTOS }, (_, index) => index).map((index) => {
                  const savedImage = galleryUrls[index];
                  // Pakai URL lokal lebih dulu supaya kotak berubah seketika.
                  const previewImage = galleryPreviews[index] || savedImage;
                  // Server menyimpan foto berurutan tanpa celah, jadi slot diisi berurutan
                  // supaya posisi foto tidak bergeser setelah tersimpan.
                  const filledCount = galleryPreviews.filter(Boolean).length;
                  const locked = !previewImage && index > filledCount;
                  if (locked) {
                    return (
                      <div key={`gallery-${index}`} aria-hidden="true" className="aspect-[4/3] rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50" />
                    );
                  }
                  return (
                    <div key={`gallery-${index}`} className="relative group aspect-[4/3] rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center overflow-hidden hover:bg-gray-100 transition-colors">
                      {/* Tanpa name: foto yang sudah diproses dikirim lewat antrean, bukan berkas mentah dari input. */}
                      <input
                        type="file"
                        accept={PHOTO_ACCEPT}
                        aria-label={`Pilih foto galeri ${index + 1}`}
                        disabled={processingSlot === index}
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null;
                          // Dikosongkan agar memilih berkas yang sama lagi tetap terdeteksi.
                          event.target.value = "";
                          void handleGalleryFile(index, file);
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                      />
                      {processingSlot === index && (
                        <span className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-white/70 text-xs font-semibold text-gray-700">
                          Memproses...
                        </span>
                      )}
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
