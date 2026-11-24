"use client";

import type { FormEvent, MouseEvent, ReactNode } from "react";
import { usePreviewSnapshot } from "./preview-live-store";

type EditableTag = "h1" | "h2" | "p" | "a" | "li";

type Props = {
  as: EditableTag;
  field: string;
  enabled: boolean;
  children: ReactNode;
  className?: string;
  href?: string;
};

/**
 * Teks yang bisa diedit langsung di preview builder.
 *
 * Semua atribut dirender dari props yang sama antara server dan client,
 * jadi tidak ada manipulasi DOM yang memicu hydration mismatch.
 */
export function EditableField({ as, field, enabled, children, className, href }: Props) {
  const live = usePreviewSnapshot();
  const content = live.values[field] ?? children;

  function handleInput(event: FormEvent<HTMLElement>) {
    if (!enabled) return;
    window.parent.postMessage(
      {
        type: "builder-preview-edit",
        field,
        value: event.currentTarget.textContent ?? "",
      },
      window.location.origin,
    );
  }

  function showOutline(event: MouseEvent<HTMLElement> | FormEvent<HTMLElement>) {
    if (enabled) event.currentTarget.style.outlineColor = "#2f5bdc";
  }

  function hideOutline(event: MouseEvent<HTMLElement> | FormEvent<HTMLElement>) {
    if (enabled) event.currentTarget.style.outlineColor = "transparent";
  }

  const common = {
    "data-builder-field": field,
    contentEditable: enabled || undefined,
    suppressContentEditableWarning: enabled || undefined,
    spellCheck: enabled ? false : undefined,
    title: enabled ? "Klik untuk mengedit" : undefined,
    onInput: enabled ? handleInput : undefined,
    onMouseEnter: enabled ? showOutline : undefined,
    onMouseLeave: enabled ? hideOutline : undefined,
    onFocus: enabled ? showOutline : undefined,
    onBlur: enabled ? hideOutline : undefined,
    style: enabled
      ? { outline: "1px dashed transparent", outlineOffset: "3px", cursor: "text" }
      : undefined,
    className,
  };

  if (as === "a") {
    return (
      <a
        {...common}
        href={href}
        onClick={enabled ? (event) => event.preventDefault() : undefined}
      >
        {content}
      </a>
    );
  }
  if (as === "h1") return <h1 {...common}>{content}</h1>;
  if (as === "h2") return <h2 {...common}>{content}</h2>;
  if (as === "p") return <p {...common}>{content}</p>;
  return <li {...common}>{content}</li>;
}
