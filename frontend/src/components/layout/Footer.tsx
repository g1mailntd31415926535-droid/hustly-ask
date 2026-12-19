import React from "react";
import Link from "next/link";
import { HustlyLogo } from "./HustlyLogo";
import { HACK_HUSTLY_ID } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/[0.08] bg-[#101216]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between md:px-6">
        <div className="space-y-2">
          <HustlyLogo />
          <p className="max-w-md text-xs leading-relaxed text-zinc-400">
            Hustly Ask — Trợ lý AI tra cứu &amp; xác minh thông tin cuộc thi
            tích hợp trên Hustlyspace. Prototype trình diễn cho HACK@HUSTLY
            2026.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-400">
          <Link href="/" className="transition-colors hover:text-white">
            Khám phá cuộc thi
          </Link>
          <Link
            href={`/competitions/${HACK_HUSTLY_ID}`}
            className="transition-colors hover:text-white"
          >
            HACK@HUSTLY
          </Link>
          <Link href="/organizer" className="transition-colors hover:text-white">
            Organizer AI Inbox
          </Link>
          <Link
            href="/notifications"
            className="transition-colors hover:text-white"
          >
            Thông báo
          </Link>
        </div>
      </div>
    </footer>
  );
}
