"use client";

import { usePreviewSnapshot } from "./preview-live-store";

type Props = {
  imageKey: string;
  src: string;
  alt: string;
  className?: string;
  "aria-hidden"?: boolean;
};

/** Gambar yang bisa diganti langsung saat memilih foto di builder. */
export function PreviewImage({ imageKey, src, alt, className, ...rest }: Props) {
  const live = usePreviewSnapshot();
  const finalSrc = live.images[imageKey] ?? src;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={finalSrc} alt={alt} className={className} {...rest} />
  );
}
