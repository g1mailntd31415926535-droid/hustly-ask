"use client";

import React, { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { Source } from "@/types/api";
import { formatDateTimeVN, formatSourceValueVN } from "@/lib/date";
import { cn } from "@/lib/utils";

const SOURCE_TYPE_LABEL: Record<string, string> = {
  booklet: "Booklet",
  settings: "Cấu hình cuộc thi",
  competition_settings: "Cấu hình cuộc thi",
  round_description: "Mô tả vòng thi",
  round: "Lịch vòng thi",
  rule: "Thể lệ",
  competition_rules: "Thể lệ",
  update: "Thông báo BTC",
  announcement: "Thông báo BTC",
  metadata: "Hồ sơ cuộc thi",
  terms: "Điều lệ",
  official_answer: "Xác nhận BTC",
  competition: "Cuộc thi",
  social_post: "Mạng xã hội",
  catalog: "Danh mục",
};

interface SourcesAccordionProps {
  sources: Source[];
  defaultOpen?: boolean;
  label?: string;
}

export function SourcesAccordion({
  sources,
  defaultOpen = false,
  label,
}: SourcesAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="border-t border-white/[0.08] pt-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left text-[11.5px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
      >
        <span>{label || `Nguồn dẫn chứng (${sources.length})`}</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 text-zinc-500 transition-transform duration-150",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="mt-2.5 divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {sources.map((src) => (
            <div key={src.id} className="space-y-1 py-2.5 first:pt-2 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[11.5px] font-semibold text-zinc-200">
                  {src.title}
                </p>
                <span className="shrink-0 text-[10px] text-zinc-500">
                  {SOURCE_TYPE_LABEL[src.type] || src.type}
                </span>
              </div>

              {src.value && (
                <p className="text-[11.5px] font-semibold tabular-nums text-white">
                  {formatSourceValueVN(src.value)}
                </p>
              )}

              <p className="text-[11px] leading-[1.55] text-zinc-400">
                “{src.excerpt}”
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-zinc-500">
                <div className="flex items-center gap-2.5">
                  {src.page !== null && <span>Trang {src.page}</span>}
                  {src.updated_at && (
                    <span>Cập nhật {formatDateTimeVN(src.updated_at)}</span>
                  )}
                </div>
                {src.url && (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-zinc-300 underline decoration-white/25 underline-offset-2 transition-colors hover:text-white"
                  >
                    <span>Mở nguồn</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
