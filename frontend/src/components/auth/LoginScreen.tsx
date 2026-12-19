"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useDemoStore } from "@/store/demo-store";
import { HustlyLogo } from "@/components/layout/HustlyLogo";

/** hustly.space login: top bar, form on the left, photo panel on the right. */
export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const signIn = useDemoStore((s) => s.signIn);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNote(null);
    if (!email.trim() || !password) {
      setError("Nhập email và mật khẩu.");
      return;
    }
    setBusy(true);
    try {
      const account = await apiClient.login(email.trim(), password);
      await qc.cancelQueries();
      signIn(account);
      const next = params.get("next");
      const safe =
        next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.replace(
        account.role === "organizer"
          ? safe ?? "/organizer"
          : safe && !safe.startsWith("/organizer")
          ? safe
          : "/"
      );
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? "Email hoặc mật khẩu không đúng."
          : "Chưa kết nối được máy chủ. Thử lại sau vài giây."
      );
      setBusy(false);
    }
  };

  const demoOnly = (what: string) => {
    setError(null);
    setNote(
      `${what} chưa có trong bản demo. Hãy đăng nhập bằng tài khoản thí sinh hoặc BTC được cấp cho buổi demo.`
    );
  };

  const inputClass =
    "h-10 w-full rounded-md border border-[#303036] bg-[#1c1c20] px-4 text-[15px] text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-zinc-400";

  return (
    <div className="flex min-h-dvh flex-col bg-[#18181b] text-white">
      <header className="border-b border-white/[0.08]">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-6">
          <div className="flex flex-1 items-center">
            <Link href="/login" aria-label="hustly.space">
              <HustlyLogo />
            </Link>
          </div>
          <nav className="hidden items-center gap-8 text-[15px] text-zinc-400 md:flex">
            {["Competitions", "Projects", "Your Activities"].map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => demoOnly(`Mục "${l}" khi chưa đăng nhập`)}
                className="transition-colors hover:text-white"
              >
                {l}
              </button>
            ))}
          </nav>
          <div className="flex flex-1 justify-end">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#26262b] text-[12px] font-bold">
              EN
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 gap-10 px-6 py-[50px] lg:grid-cols-2 lg:gap-16">
        <div className="w-full max-w-[420px] lg:ml-[52px]">
          <h1 className="text-[32px] font-medium leading-tight tracking-tight">
            Login account
          </h1>
          <p className="mt-2 text-[16px] text-zinc-400">
            Welcome to hustly.space, đồng chí
          </p>

          <form onSubmit={submit} noValidate className="mt-9">
            <label className="block">
              <span className="mb-2.5 block text-[15px] font-semibold">
                Email
              </span>
              <input
                type="email"
                autoComplete="username"
                inputMode="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email..."
                className={inputClass}
              />
            </label>

            <label className="mt-7 block">
              <span className="mb-2.5 block text-[15px] font-semibold">
                Password
              </span>
              <span className="relative block">
                <input
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password..."
                  className={`${inputClass} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-zinc-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60"
                >
                  {show ? (
                    <EyeOff className="h-[18px] w-[18px]" />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" />
                  )}
                </button>
              </span>
            </label>

            <div className="mt-[22px] flex justify-end">
              <button
                type="button"
                onClick={() => demoOnly("Khôi phục mật khẩu")}
                className="text-[15px] font-semibold hover:underline"
              >
                Forgot password?
              </button>
            </div>

            {(error || note) && (
              <p
                role={error ? "alert" : "status"}
                className={
                  error
                    ? "mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[13.5px] text-rose-200"
                    : "mt-4 rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 text-[13.5px] text-zinc-300"
                }
              >
                {error ?? note}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-9 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-medium text-zinc-950 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? "Logging in…" : "Login"}
            </button>
          </form>

          <div className="my-[30px] flex items-center gap-4 text-[16px] text-zinc-300">
            <span className="h-px flex-1 bg-zinc-600" />
            or
            <span className="h-px flex-1 bg-zinc-600" />
          </div>

          <button
            type="button"
            onClick={() => demoOnly("Đăng nhập bằng Google")}
            className="flex h-11 w-full items-center justify-center gap-3 rounded-full border border-zinc-600 text-[15px] font-medium transition-colors hover:bg-white/[0.04]"
          >
            <GoogleMark />
            Continue with Google
          </button>

          <p className="mt-6 text-center text-[12.5px] leading-5 text-zinc-500">
            Bản demo HACK@HUSTLY 2026 · chỉ dùng tài khoản demo được cấp, không
            nhập mật khẩu hustly.space thật.
          </p>
        </div>

        <SkyPanel />
      </main>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Evening sky with a group of silhouettes, drawn in SVG. */
function SkyPanel() {
  const people = [
    { x: 105, y: 470, s: 1.15 },
    { x: 380, y: 705, s: 0.72 },
    { x: 488, y: 690, s: 0.78 },
    { x: 600, y: 712, s: 0.7 },
    { x: 705, y: 688, s: 0.76 },
    { x: 818, y: 702, s: 0.72 },
  ];
  return (
    <div
      aria-hidden
      className="relative hidden min-h-[640px] overflow-hidden rounded-[22px] lg:block"
    >
      <svg
        viewBox="0 0 880 900"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#173a55" />
            <stop offset="0.45" stopColor="#2f6f91" />
            <stop offset="0.72" stopColor="#5f9db0" />
            <stop offset="0.9" stopColor="#b9c9b6" />
            <stop offset="1" stopColor="#e7c98c" />
          </linearGradient>
          <radialGradient id="glow" cx="0.72" cy="1" r="0.5">
            <stop offset="0" stopColor="#fff1c9" stopOpacity="0.55" />
            <stop offset="1" stopColor="#fff1c9" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="880" height="900" fill="url(#sky)" />
        <rect width="880" height="900" fill="url(#glow)" />
        <g fill="#0d0f12">
          {people.map((p, i) => (
            <g key={i} transform={`translate(${p.x} ${p.y}) scale(${p.s})`}>
              <ellipse cx="0" cy="0" rx="38" ry="47" />
              <path d="M-20 38 C-22 62 -30 72 -62 82 C-100 94 -112 130 -116 420 L116 420 C112 130 100 94 62 82 C30 72 22 62 20 38 Z" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
