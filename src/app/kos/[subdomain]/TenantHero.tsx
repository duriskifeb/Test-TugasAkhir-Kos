import { EditableField } from "@/components/builder/EditableField";
import { PreviewImage } from "@/components/builder/PreviewImage";
import type { TemplateStyle } from "./looks";

type Props = {
  template: TemplateStyle;
  title: string;
  subtitle: string;
  ctaText: string;
  imageUrl?: string;
  editable: boolean;
};

/** Bagian pembuka halaman publik. Tiap template punya susunan sendiri; field yang bisa diedit sama. */
export function TenantHero({ template, title, subtitle, ctaText, imageUrl, editable }: Props) {
  const text = (classes: { h1: string; p: string; cta: string }) => (
    <>
      <EditableField as="h1" field="heroTitle" enabled={editable} className={classes.h1}>
        {title}
      </EditableField>
      <EditableField as="p" field="heroSubtitle" enabled={editable} className={classes.p}>
        {subtitle}
      </EditableField>
      <EditableField as="a" field="heroCtaText" enabled={editable} href="#kamar" className={classes.cta}>
        {ctaText}
      </EditableField>
    </>
  );
  const photo = (classes: string) =>
    imageUrl && (
      <div className={`aspect-[4/3] overflow-hidden bg-gray-100 ${classes}`}>
        <PreviewImage imageKey="galleryImage0" src={imageUrl} alt="" aria-hidden className="size-full object-cover" />
      </div>
    );

  // Minimalis: teks di kiri, foto di kanan.
  if (template === "minimalist") {
    return (
      <div className="bg-white">
        <div className={`mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:px-6 md:py-24 ${imageUrl ? "md:grid-cols-2" : ""}`}>
          <div>
            {text({
              h1: "text-4xl leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl",
              p: "mt-5 max-w-xl text-lg leading-relaxed text-gray-600",
              cta: "btn btn-lg mt-8 inline-flex !rounded-none border-primary bg-white text-primary hover:bg-primary-soft",
            })}
          </div>
          {photo("border border-gray-300")}
        </div>
      </div>
    );
  }

  // Bold: blok warna tema penuh, tombol dengan warna terbalik.
  if (template === "bold") {
    return (
      <div className="bg-primary text-(color:--color-on-primary)">
        <div className={`mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:px-6 md:py-24 ${imageUrl ? "md:grid-cols-[1.15fr_1fr]" : ""}`}>
          <div>
            {text({
              h1: "text-5xl leading-[1.02] font-black tracking-tight text-balance md:text-6xl",
              p: "mt-6 max-w-xl text-xl leading-relaxed",
              cta: "btn btn-lg mt-8 inline-flex !rounded-full bg-(--color-on-primary) px-8 font-bold text-primary",
            })}
          </div>
          {photo("rounded-2xl")}
        </div>
      </div>
    );
  }

  // Modern: foto selebar layar dengan teks di tengah.
  if (imageUrl) {
    return (
      <div className="relative overflow-hidden bg-primary">
        <PreviewImage imageKey="galleryImage0" src={imageUrl} alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/75" />
        <div className="relative mx-auto max-w-6xl px-5 py-24 text-center md:px-6 md:py-32">
          {text({
            h1: "mx-auto max-w-3xl text-4xl leading-[1.05] font-extrabold tracking-tight text-balance text-white md:text-6xl",
            p: "mx-auto mt-5 max-w-xl text-lg leading-relaxed text-white/85",
            cta: "btn btn-primary btn-lg mt-8 inline-flex",
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-primary-soft">
      <div className="mx-auto max-w-6xl px-5 py-16 md:px-6 md:py-24">
        {text({
          h1: "max-w-3xl text-4xl leading-[1.05] font-extrabold tracking-tight text-balance md:text-6xl",
          p: "mt-5 max-w-xl text-lg leading-relaxed text-gray-700",
          cta: "btn btn-primary btn-lg mt-8 inline-flex",
        })}
      </div>
    </div>
  );
}
