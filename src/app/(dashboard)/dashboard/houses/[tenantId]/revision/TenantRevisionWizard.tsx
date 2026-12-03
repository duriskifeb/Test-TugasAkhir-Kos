"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { removeSkuDocument, uploadSkuDocument } from "@/lib/sku-document";
import { StepDataKos } from "@/components/dashboard/onboarding/StepDataKos";
import { StepKamar } from "@/components/dashboard/onboarding/StepKamar";
import { StepFotoFasilitas } from "@/components/dashboard/onboarding/StepFotoFasilitas";
import {
  buildPayload,
  photoFiles,
  splitPhotoUrls,
  stepTitles,
  validateStep,
  type Errors,
  type WizardForm,
} from "@/components/dashboard/onboarding/types";
import { resubmitTenantRevision } from "../../actions";

const LAST_STEP = stepTitles.length - 1;
const stepFields = [
  new Set(["data_kos", "dokumen_sku"]),
  new Set(["kamar"]),
  new Set(["foto_fasilitas", "peraturan_deskripsi"]),
];
const fieldStep: Record<string, number> = {
  data_kos: 0,
  dokumen_sku: 0,
  kamar: 1,
  foto_fasilitas: 2,
  peraturan_deskripsi: 2,
};
const revisionLabels: Record<string, string> = {
  data_kos: "Data kos dan alamat",
  dokumen_sku: "Bukti SKU",
  kamar: "Data kamar",
  foto_fasilitas: "Foto dan fasilitas",
  peraturan_deskripsi: "Peraturan dan deskripsi",
};

function initialRevisionStep(fields: string[]) {
  for (const field of fields) {
    const stepIndex = fieldStep[field];
    if (stepIndex !== undefined) return stepIndex;
  }
  return 0;
}

export function TenantRevisionWizard({
  tenantId,
  initialForm,
  revisionFields,
  revisionNote,
}: {
  tenantId: string;
  initialForm: WizardForm;
  revisionFields: string[];
  revisionNote: string | null;
}) {
  const [step, setStep] = useState(() => initialRevisionStep(revisionFields));
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  // Arahkan langsung ke bagian pertama yang ditandai admin, bukan hanya ke judul halaman.
  const targetRevisionField = revisionFields.find((field) => fieldStep[field] !== undefined) ?? null;
  useEffect(() => {
    if (!targetRevisionField) return;
    const frame = requestAnimationFrame(() => {
      const target = Array.from(document.querySelectorAll<HTMLElement>("[data-revision-field]"))
        .find((element) => element.dataset.revisionField === targetRevisionField);
      if (!target) return;
      target.scrollIntoView({ block: "center", behavior: "smooth" });
      target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [targetRevisionField]);

  const set = (patch: Partial<WizardForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };

  const showErrors = (nextErrors: Errors) => {
    setErrors(nextErrors);
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
      if (target && target.matches("input, select, textarea")) target.focus({ preventScroll: true });
    });
  };

  const next = () => {
    const nextErrors = validateStep(form, step);
    if (Object.keys(nextErrors).length) return showErrors(nextErrors);
    setErrors({});
    setStep((current) => Math.min(current + 1, LAST_STEP));
  };

  const submit = async () => {
    for (let currentStep = 0; currentStep <= LAST_STEP; currentStep += 1) {
      const stepErrors = validateStep(form, currentStep);
      if (currentStep === 0 && revisionFields.includes("dokumen_sku") && !form.skuDocument) {
        stepErrors.skuDocument = "Admin meminta bukti SKU diperbarui. Unggah dokumen yang sudah diperbaiki.";
      }
      if (currentStep === 0 && revisionFields.length > 0 && !revisionFields.includes("dokumen_sku")) {
        delete stepErrors.skuDocument;
      }
      if (Object.keys(stepErrors).length) {
        setStep(currentStep);
        showErrors(stepErrors);
        return;
      }
    }

    const files = photoFiles(form);
    if (form.existingPhotos.length + form.photos.other.length > 6) {
      setStep(2);
      showErrors({ photos: "Maksimal 6 foto Galeri termasuk foto yang sudah tersimpan." });
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    const supabase = createClient();
    const uploadedPhotoPaths: string[] = [];
    let uploadedSkuPath: string | null = null;
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Sesi Anda berakhir. Silakan masuk kembali.");

      let skuPath = form.existingSkuDocumentPath;
      if (form.skuDocument) {
        setProgress("Mengunggah bukti SKU...");
        uploadedSkuPath = await uploadSkuDocument(supabase, user.id, form.skuDocument);
        skuPath = uploadedSkuPath;
      }
      if (!skuPath) throw new Error("Bukti SKU belum tersedia. Unggah dokumen terlebih dahulu.");

      const newPhotoUrls: string[] = [];
      for (const [index, file] of files.entries()) {
        setProgress(`Mengunggah foto ${index + 1} dari ${files.length}...`);
        const path = `${user.id}/onboarding/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage
          .from("tenant-assets")
          .upload(path, file, { contentType: "image/jpeg" });
        if (error) throw new Error(`Foto ${file.name} gagal diunggah: ${error.message}`);
        uploadedPhotoPaths.push(path);
        newPhotoUrls.push(supabase.storage.from("tenant-assets").getPublicUrl(path).data.publicUrl);
      }

      setProgress("Menyimpan perbaikan data kos...");
      // Sampul dan Galeri terpisah. Sampul baru menggantikan sampul tersimpan; tanpa keduanya, sampul dihapus.
      const { coverUrl, galleryUrls } = splitPhotoUrls(form, newPhotoUrls);
      const payload = buildPayload(form, [...form.existingPhotos, ...galleryUrls], skuPath, coverUrl ?? form.existingCover);
      const result = await resubmitTenantRevision(tenantId, payload);
      if (!result.success) throw new Error(result.error);
      setSubmitted(true);
    } catch (error) {
      if (uploadedPhotoPaths.length) {
        const { error: cleanupError } = await supabase.storage.from("tenant-assets").remove(uploadedPhotoPaths);
        if (cleanupError) console.error("Gagal membersihkan foto revisi yang belum tersimpan:", cleanupError);
      }
      if (uploadedSkuPath) await removeSkuDocument(supabase, uploadedSkuPath);
      setSubmitError(error instanceof Error ? error.message : "Perbaikan gagal dikirim. Silakan coba kembali.");
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  if (submitted) {
    return (
      <main className="mx-auto max-w-2xl p-4 sm:p-8">
        <section className="rounded-xl border border-green-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <CheckCircle2 className="mx-auto size-12 text-green-700" />
          <h1 className="mt-4 text-2xl font-bold text-gray-900">Perbaikan berhasil dikirim</h1>
          <p className="mt-2 text-sm text-gray-600">Data kos Anda kembali menunggu pemeriksaan admin.</p>
          <Link href="/dashboard/houses" className="btn btn-primary mt-6">
            Kembali ke Manajemen Kos
          </Link>
        </section>
      </main>
    );
  }

  const StepView = [StepDataKos, StepKamar, StepFotoFasilitas][step];
  const highlightedSections = revisionFields.filter((field) => stepFields[step].has(field));

  return (
    <main className="mx-auto w-full max-w-3xl px-2 pt-2 pb-10 sm:px-4 sm:pt-4 sm:pb-12">
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <header className="border-b border-orange-200 bg-orange-50 p-5 sm:p-8">
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-gray-900">
            Lengkapi Data Kos
          </h1>
          {revisionNote && (
            <p className="mt-2 whitespace-pre-line rounded-lg border border-orange-200 bg-white p-3 text-sm text-orange-900">
              <span className="font-semibold">Catatan admin: </span>{revisionNote}
            </p>
          )}
          <ol aria-label="Langkah formulir revisi" className="mt-5 flex items-center gap-2">
            {stepTitles.map((title, index) => (
              <li key={title} className="flex flex-1 items-center gap-2">
                <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  index <= step ? "bg-primary text-white" : "bg-gray-200 text-gray-600"
                }`}>
                  {index + 1}
                </span>
                <span className={`hidden text-xs font-medium sm:inline ${index === step ? "text-primary" : "text-gray-500"}`}>
                  {title}
                </span>
              </li>
            ))}
          </ol>
        </header>

        <div className="p-5 pb-7 sm:p-8 sm:pb-10">
          {highlightedSections.length > 0 && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm text-orange-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                Periksa dan perbaiki bagian yang ditandai: {" "}
                <strong>{highlightedSections.map((field) => revisionLabels[field] ?? field).join(", ")}</strong>
              </p>
            </div>
          )}
          <div className={highlightedSections.length ? "rounded-xl border-2 border-orange-300 bg-orange-50/30 p-4 sm:p-5" : ""}>
            <StepView form={form} set={set} errors={errors} revisionFields={revisionFields} />
          </div>
          {errors.photos && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{errors.photos}</p>}
          {submitError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{submitError}</p>}
          {progress && <p aria-live="polite" className="mt-4 text-sm text-gray-600">{progress}</p>}
        </div>

        <footer className="flex items-center justify-between border-t border-gray-200 p-4 sm:px-8">
          {step > 0 ? (
            <button type="button" disabled={submitting} onClick={() => setStep((current) => current - 1)} className="btn btn-secondary">
              <ArrowLeft className="size-4" />
              Kembali
            </button>
          ) : <span />}
          {step < LAST_STEP ? (
            <button type="button" onClick={next} className="btn btn-primary">
              Lanjut
              <ArrowRight className="size-4" />
            </button>
          ) : (
            <button type="button" disabled={submitting} onClick={() => void submit()} className="btn btn-primary disabled:opacity-60">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              {submitting ? "Mengirim..." : "Kirim Ulang untuk Verifikasi"}
            </button>
          )}
        </footer>
      </div>
    </main>
  );
}
