"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  FileText,
  Globe,
  ImageOff,
  Maximize2,
  X,
} from "lucide-react";
import type { EvidenceCapture, Source } from "@/types/api";
import { formatDateTimeVN } from "@/lib/date";
import { cn } from "@/lib/utils";

/** "Build Phase • Mô tả" → readable source name + location for an organizer. */
export function describeSource(src: Source): { name: string; location: string } {
  const [head, ...rest] = src.title.split(" • ");
  const ev = src.evidence?.find((e) => e.primary && e.status !== "missing");
  switch (src.type) {
    case "round_description":
      return { name: "Hustly", location: `${head} · Mô tả vòng thi` };
    case "settings":
      return { name: "Hustly", location: `${head} · Cấu hình đóng bài` };
    case "round":
      return { name: "Hustly", location: `${head} · Lịch vòng thi` };
    case "rule":
      return { name: "Hustly", location: `${head} · Thể lệ vòng` };
    case "update":
      return { name: "Hustly · Thông báo", location: src.title };
    case "metadata":
      return { name: "Hustly · Trang cuộc thi", location: src.title };
    case "booklet": {
      const page = ev?.page ?? src.page;
      return {
        name: head,
        location: page ? `Trang ${page}` : rest.join(" · ").replace(/^tr\./, "Trang"),
      };
    }
    default:
      return { name: head, location: rest.join(" · ") };
  }
}

const TONES = {
  a: { badge: "bg-amber-400/15 text-amber-200", ring: "border-amber-300/90 bg-amber-300/10" },
  b: { badge: "bg-sky-400/15 text-sky-200", ring: "border-sky-300/90 bg-sky-300/10" },
  n: { badge: "bg-white/10 text-zinc-200", ring: "border-white/80 bg-white/10" },
} as const;
type Tone = keyof typeof TONES;

/** The real capture with highlight boxes drawn on top (the image itself is untouched). */
function CaptureImage({
  ev,
  alt,
  tone,
  onOpen,
}: {
  ev: EvidenceCapture;
  alt: string;
  tone: Tone;
  onOpen: () => void;
}) {
  const [failed, setFailed] = useState(false);
  if (!ev.image_url || failed) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-3 py-4 text-[13px] text-zinc-400">
        <ImageOff className="h-4 w-4 shrink-0" />
        <span>Không tải được ảnh minh chứng. Đoạn trích phía trên vẫn là nguyên văn nguồn.</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Phóng to ảnh minh chứng: ${alt}`}
      // Never upscale past the capture's own resolution (web: 2x, PDF: 3x renders).
      style={ev.width ? { maxWidth: Math.round(ev.width / (ev.kind === "web" ? 2 : 2.4)) } : undefined}
      className="group relative block w-full overflow-hidden rounded-lg border border-white/10 bg-black/30 text-left outline-none transition-colors hover:border-white/25 focus-visible:ring-2 focus-visible:ring-blue-400/60"
    >
      {/* width/height reserve the aspect ratio, so nothing jumps while the image loads */}
      <img
        src={ev.image_url}
        alt={alt}
        width={ev.width ?? undefined}
        height={ev.height ?? undefined}
        loading="lazy"
        onError={() => setFailed(true)}
        className="block h-auto w-full"
      />
      {ev.highlights.map(([x, y, w, h], i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn("pointer-events-none absolute rounded-[3px] border-2", TONES[tone].ring)}
          style={{
            left: `calc(${x * 100}% - 3px)`,
            top: `calc(${y * 100}% - 3px)`,
            width: `calc(${w * 100}% + 6px)`,
            height: `calc(${h * 100}% + 6px)`,
          }}
        />
      ))}
      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-zinc-100 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <Maximize2 className="h-3.5 w-3.5" />
        Phóng to
      </span>
    </button>
  );
}

function Lightbox({
  ev,
  title,
  tone,
  onClose,
}: {
  ev: EvidenceCapture;
  title: string;
  tone: Tone;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh minh chứng: ${title}`}
      className="fixed inset-0 z-[95] flex flex-col bg-black/90 p-3 sm:p-6"
      onClick={onClose}
    >
      <div className="mx-auto flex w-full max-w-[1500px] items-start justify-between gap-3 pb-3 text-sm text-zinc-200">
        <div className="min-w-0">
          <p className="font-semibold text-white">{title}</p>
          {ev.captured_at && (
            <p className="text-xs text-zinc-400">
              {ev.kind === "pdf" ? "Cắt từ PDF gốc" : "Chụp từ trang công khai"} ·{" "}
              {formatDateTimeVN(ev.captured_at)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {ev.source_url && (
            <a
              href={ev.source_url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-white/10"
            >
              {ev.kind === "pdf" ? "Mở tài liệu gốc" : "Mở trang gốc"}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng ảnh phóng to"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-zinc-100 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
          <img
            src={ev.image_url ?? ""}
            alt={title}
            className="block h-auto max-h-[calc(100dvh-140px)] w-auto max-w-[min(1500px,94vw)] rounded-lg"
          />
          {ev.highlights.map(([x, y, w, h], i) => (
            <span
              key={i}
              aria-hidden="true"
              className={cn("pointer-events-none absolute rounded-[3px] border-2", TONES[tone].ring)}
              style={{
                left: `calc(${x * 100}% - 4px)`,
                top: `calc(${y * 100}% - 4px)`,
                width: `calc(${w * 100}% + 8px)`,
                height: `calc(${h * 100}% + 8px)`,
              }}
            />
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** PDF text keeps the page's line wraps; re-join a wrapped sentence (next line starts
 * in lower case after a line without end punctuation). Only whitespace changes. */
function reflow(quote: string) {
  return quote
    .split("\n")
    .reduce<string[]>((out, line) => {
      const prev = out[out.length - 1];
      if (prev !== undefined && !/[.!?:;…]$/.test(prev) && /^[a-zà-ỹđ(]/.test(line)) {
        out[out.length - 1] = prev + " " + line;
      } else out.push(line);
      return out;
    }, [])
    .join("\n");
}

function Quote({ ev }: { ev: EvidenceCapture }) {
  return (
    <figure>
      <blockquote className="whitespace-pre-line border-l-2 border-white/25 pl-3 text-[14px] leading-relaxed text-zinc-100">
        {ev.quote_origin === "pdf_text_layer" && ev.quote ? reflow(ev.quote) : ev.quote}
        {/* a verbatim excerpt that stops mid-sentence is marked as such */}
        {ev.quote && !/[.!?…:;)”"]$/.test(ev.quote.trim()) ? " …" : ""}
      </blockquote>
      <figcaption className="mt-1.5 text-xs text-zinc-500">
        Nguyên văn ·{" "}
        {ev.quote_origin === "pdf_text_layer"
          ? `lấy từ lớp chữ của PDF${ev.document_version ? ` bản ${ev.document_version.split("-").reverse().join("/")}` : ""}`
          : "lấy từ nội dung trang công khai"}
      </figcaption>
    </figure>
  );
}

function Capture({
  ev,
  title,
  tone,
}: {
  ev: EvidenceCapture;
  title: string;
  tone: Tone;
}) {
  const [zoom, setZoom] = useState(false);
  const close = useCallback(() => setZoom(false), []);
  return (
    <div className="space-y-2.5">
      {ev.status === "stale" && (
        <p className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-2 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Nguồn đã thay đổi sau lần chụp. Ảnh và trích dẫn này có thể không còn khớp nội dung hiện tại.
        </p>
      )}
      {ev.quote && <Quote ev={ev} />}
      <CaptureImage ev={ev} alt={title} tone={tone} onOpen={() => setZoom(true)} />
      {zoom && ev.image_url && <Lightbox ev={ev} title={title} tone={tone} onClose={close} />}
    </div>
  );
}

function stripSummaryPrefix(text: string) {
  return text.replace(/^\[[^\]]*không phải trích nguyên văn\]\s*/i, "");
}

/** Text fallback when no verified capture exists: say exactly what kind of text it is. */
function ExcerptFallback({ src, missing }: { src: Source; missing?: EvidenceCapture }) {
  const kind = src.excerpt_kind ?? "source_text";
  return (
    <div className="space-y-2.5">
      {kind === "summary" ? (
        <p className="text-[14px] leading-relaxed text-zinc-200">{stripSummaryPrefix(src.excerpt)}</p>
      ) : (
        <blockquote className="line-clamp-6 whitespace-pre-line border-l-2 border-white/15 pl-3 text-[14px] leading-relaxed text-zinc-200">
          {src.excerpt}
        </blockquote>
      )}
      <p className="text-xs text-zinc-500">
        {kind === "summary"
          ? "Tóm tắt có cấu trúc, không phải nguyên văn."
          : kind === "pdf_text"
            ? "Văn bản trích tự động từ PDF, chưa đối chiếu với ảnh gốc."
            : "Trích từ dữ liệu nguồn đã lưu."}
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-3 py-3 text-[13px] text-zinc-400">
        <ImageOff className="h-4 w-4 shrink-0" />
        <span>
          {missing
            ? `Chưa có ảnh minh chứng: chưa có file gốc của ${missing.document_title ?? "tài liệu"}.`
            : "Chưa có ảnh minh chứng cho nguồn này."}
        </span>
      </div>
    </div>
  );
}

export function EvidenceCard({
  src,
  letter,
  tone = "n",
}: {
  src: Source;
  letter?: string;
  tone?: Tone;
}) {
  const { name, location } = describeSource(src);
  const items = src.evidence ?? [];
  const usable = items.filter((e) => e.status !== "missing");
  const primary = usable.find((e) => e.primary) ?? usable[0];
  const extra = usable.filter((e) => e !== primary);
  const missing = items.find((e) => e.status === "missing");
  const openUrl = primary?.source_url ?? src.url;
  const title = `${name} · ${location}`;

  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-white/10 bg-[#14171f] p-4">
      <header className="mb-3 flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300">
          {src.type === "booklet" ? <FileText className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          {letter && (
            <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", TONES[tone].badge)}>
              Nguồn {letter}
            </span>
          )}
          <p className="mt-1 text-[15px] font-semibold leading-snug text-white">
            {name} <span className="font-normal text-zinc-400">· {location}</span>
          </p>
          {primary?.document_version && (
            <p className="text-xs text-zinc-500">
              Phiên bản {primary.document_version.split("-").reverse().join("/")}
            </p>
          )}
        </div>
      </header>

      <div className="flex-1">
        {primary ? (
          <Capture ev={primary} title={title} tone={tone} />
        ) : (
          <ExcerptFallback src={src} missing={missing} />
        )}
      </div>

      {extra.length > 0 && (
        <details className="group mt-3 rounded-lg border border-white/[0.08] bg-white/[0.02]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-[13px] font-medium text-zinc-300 hover:text-white">
            <span>
              Đoạn liên quan khác trong nguồn này ({extra.map((e) => (e.page ? `trang ${e.page}` : e.label)).join(", ")})
            </span>
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 px-3 pb-3">
            {extra.map((e) => (
              <Capture
                key={e.id}
                ev={e}
                tone={tone}
                title={`${name} · ${e.page ? `Trang ${e.page}` : e.label ?? location}`}
              />
            ))}
          </div>
        </details>
      )}

      {openUrl && (
        <a
          href={openUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 self-start text-[13px] font-medium text-blue-300 hover:text-blue-200"
        >
          {src.type === "booklet" ? "Xem tài liệu gốc" : "Xem nguồn gốc"}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </article>
  );
}
