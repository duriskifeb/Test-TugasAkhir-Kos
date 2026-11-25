import Image from "next/image";
import Link from "next/link";

export function Logo({
  href = "/",
  className = "",
  asLink = true,
}: {
  href?: string;
  className?: string;
  /** false: tampil sebagai teks biasa, misalnya saat sidebar dikunci. */
  asLink?: boolean;
}) {
  const classes = `inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-gray-900 ${className}`;
  const content = (
    <>
      <Image
        src="/Icon-Build-Kos.png"
        alt=""
        width={32}
        height={32}
        className="size-8 object-contain"
      />
      Build Kos
    </>
  );

  if (!asLink) return <span className={classes}>{content}</span>;

  return (
    <Link href={href} className={classes}>
      {content}
    </Link>
  );
}
