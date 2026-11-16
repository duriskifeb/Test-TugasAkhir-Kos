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
const revisionLabels: Record<string, string> = {
  data_kos: "Data kos dan alamat",
  dokumen_sku: "Bukti SKU",
  kamar: "Data kamar",
  foto_fasilitas: "Foto dan fasilitas",
  peraturan_deskripsi: "Peraturan dan deskripsi",
};

export function TenantRevisionWizard({
  tenantId,
  initialForm,
  note,
  revisionFields,
}: {
  tenantId: string;
  initialForm: WizardForm;
  note: string;
  revisionFields: string[];
}) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [step]);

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
      const target = bodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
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
      if (Object.keys(stepErrors).length) {
        setStep(currentStep);
        showErrors(stepErrors);
        return;
      }
    }

    const files = [...form.photos.building, ...form.photos.common, ...form.photos.street];
    if (form.existingPhotos.length + files.length > 6) {
      setStep(2);
      showErrors({ photos: "Maksimal 6 foto termasuk foto yang sudah tersimpan." });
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
      const payload = buildPayload(form, [...form.existingPhotos, ...newPhotoUrls], skuPath);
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
    <main className="mx-auto max-w-3xl p-4 sm:p-8">
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <header className="border-b border-orange-200 bg-orange-50 p-5 sm:p-8">
          <Link href="/dashboard/houses" className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900">
            <ArrowLeft className="size-4" />
            Kembali ke daftar kos
          </Link>
          <h1 ref={headingRef} tabIndex={-1} className="mt-5 text-2xl font-bold text-gray-900">
            Lengkapi Data Kos
          </h1>
          <div className="mt-4 flex items-start gap-3 rounded-lg border border-orange-200 bg-white p-4 text-sm text-orange-950">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-orange-700" />
            <div>
              <p className="font-semibold">Catatan dari admin</p>
              <p className="mt-1 whitespace-pre-wrap">{note}</p>
              <ul className="mt-2 list-inside list-disc">
                {revisionFields.map((field) => (
                  <li key={field}>{revisionLabels[field] ?? field}</li>
                ))}
              </ul>
            </div>
          </div>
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

        <div ref={bodyRef} className="max-h-[65dvh] overflow-y-auto p-5 sm:p-8">
          {highlightedSections.length > 0 && (
            <div className="mb-5 rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm text-orange-900">
              Bagian yang perlu diperiksa pada langkah ini:{" "}
              <strong>{highlightedSections.map((field) => revisionLabels[field] ?? field).join(", ")}</strong>
            </div>
          )}
          <div className={highlightedSections.length ? "rounded-xl border-2 border-orange-200 p-4 sm:p-5" : ""}>
            <StepView form={form} set={set} errors={errors} />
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
