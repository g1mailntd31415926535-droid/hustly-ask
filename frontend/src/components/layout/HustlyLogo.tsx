import React from "react";
import { cn } from "@/lib/utils";

export function HustlyMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-7 w-9", className)}
      aria-hidden="true"
    >
      {/* Geometric winged fan mark inspired by hustly.space */}
      <path
        d="M4 28L12 5L36 16L4 28Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M4 28L18 7.5M4 28L24.5 10.5M4 28L30.5 13.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M12 5L36 16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HustlyLogo({ className }: { className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-2 select-none", className)}>
      <HustlyMark className="h-7 w-9 text-white" />
      <div className="flex flex-col leading-[0.95]">
        <span className="text-[15px] font-extrabold tracking-tight text-white">
          hustly
        </span>
        <span className="text-[13px] font-light tracking-tight text-white/80">
          space
        </span>
      </div>
    </div>
  );
}
