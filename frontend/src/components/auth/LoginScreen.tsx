"use client";

import React, { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useDemoStore } from "@/store/demo-store";
import { HustlyLogo } from "@/components/layout/HustlyLogo";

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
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
      const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.replace(
        account.role === "organizer" ? safe ?? "/organizer" : safe && !safe.startsWith("/organizer") ? safe : "/"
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

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#0f1115] px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[780px] -translate-x-1/2 rounded-full bg-blue-500/10 blur-3xl"
      />
      <div className="relative w-full max-w-[400px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <HustlyLogo />
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-white">
            Đăng nhập
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Hỏi đáp cuộc thi và xác minh thông tin cùng Hustly Ask
          </p>
        </div>

        <form
          onSubmit={submit}
          noValidate
          className="space-y-4 rounded-2xl border border-white/10 bg-[#171a21] p-6 shadow-2xl shadow-black/40"
        >
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-zinc-300">Email</span>
            <span className="relative block">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="email"
                autoComplete="username"
                inputMode="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@gmail.com"
                className="h-11 w-full rounded-xl border border-white/12 bg-[#101217] pl-10 pr-3 text-[15px] text-white outline-none transition-colors placeholder:text-zinc-600 focus:border-blue-400/70 focus:ring-2 focus:ring-blue-400/20"
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-zinc-300">Mật khẩu</span>
            <span className="relative block">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11 w-full rounded-xl border border-white/12 bg-[#101217] pl-10 pr-11 text-[15px] text-white outline-none transition-colors placeholder:text-zinc-600 focus:border-blue-400/70 focus:ring-2 focus:ring-blue-400/20"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[13px] text-rose-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-[15px] font-semibold text-zinc-950 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </button>
        </form>

        <p className="mt-4 flex items-start justify-center gap-1.5 text-center text-[12px] leading-5 text-zinc-500">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Bản demo HACK@HUSTLY 2026: tài khoản thí sinh và BTC mô phỏng, không phải tài khoản Hustly thật.
        </p>
      </div>
    </main>
  );
}
