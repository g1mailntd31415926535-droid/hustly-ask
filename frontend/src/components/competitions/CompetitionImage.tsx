"use client";

import React, { useEffect, useRef, useState } from "react";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface CompetitionImageProps {
  id: string;
  name: string;
  src: string | null | undefined;
  type?: string;
  className?: string;
}

const PALETTES = [
  "from-indigo-600/45 via-blue-900/55 to-slate-900",
  "from-emerald-600/40 via-teal-900/55 to-slate-900",
  "from-violet-600/45 via-purple-900/55 to-slate-900",
  "from-amber-600/40 via-orange-900/50 to-slate-900",
  "from-rose-600/40 via-pink-900/50 to-slate-900",
];

function getInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "HS";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function HackHustlyFallbackArt({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col items-center justify-between overflow-hidden bg-gradient-to-br from-[#0b233a] via-[#102e47] to-[#1a1829] p-2.5",
        className
      )}
    >
      <svg
        viewBox="0 0 120 90"
        className="h-3/4 w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="94" cy="22" r="9" fill="#ff7043" fillOpacity="0.9" />
        <path
          d="M28 24L84 62L69 72L28 24Z"
          fill="#e2f1ff"
          stroke="#0f172a"
          strokeWidth="2.5"
        />
        <path
          d="M32 22L74 44L62 58L32 22Z"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="2.5"
        />
        <path d="M74 58L94 74L80 78L68 65Z" fill="#ff6b4a" />
        <circle
          cx="52"
          cy="40"
          r="5"
          fill="#38bdf8"
          stroke="#0f172a"
          strokeWidth="2"
        />
      </svg>
      <div className="w-full rounded bg-white px-1.5 py-0.5 text-center text-[10px] font-extrabold tracking-tight text-[#0d2238]">
        Hack@hustly
      </div>
    </div>
  );
}

export function CompetitionImage({
  id,
  name,
  src,
  type,
  className,
}: CompetitionImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [src]);

  const paletteIdx =
    id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    PALETTES.length;

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      {/* Instant crisp fallback layer — prevents blank dark squares while remote images load */}
      {(!loaded || failed || !src) &&
        (id === HACK_HUSTLY_ID ? (
          <HackHustlyFallbackArt className="absolute inset-0" />
        ) : (
          <div
            className={cn(
              "absolute inset-0 flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-2 text-center select-none",
              PALETTES[paletteIdx]
            )}
          >
            <span className="text-base font-extrabold tracking-tight text-white/90 sm:text-lg">
              {getInitials(name)}
            </span>
            {type && (
              <span className="mt-0.5 line-clamp-1 text-[9px] font-medium uppercase tracking-wider text-white/65">
                {type}
              </span>
            )}
          </div>
        ))}

      {src && !failed && (
        <img
          ref={imgRef}
          src={src}
          alt={name}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "relative z-10 h-full w-full object-cover transition-all duration-300 group-hover:scale-[1.03]",
            loaded ? "opacity-100" : "opacity-0"
          )}
        />
      )}
    </div>
  );
}
