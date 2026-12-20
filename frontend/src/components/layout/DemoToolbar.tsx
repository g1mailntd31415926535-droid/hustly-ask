"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  FlaskConical,
  LogOut,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { DEMO_USERS, USE_MOCKS } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import { useAssistantStore } from "@/store/assistant-store";
import { useSessionStore } from "@/store/session-store";
import { useCreateDemoSession, useResetDemo } from "@/hooks/use-api";
import { ApiError } from "@/lib/api-client";
import { isValidDemoSessionId, shortSessionLabel } from "@/lib/demo-session";
import { ConfirmDialog } from "./ConfirmDialog";
import { useToast } from "@/components/providers/ToastProvider";
import type { DemoUserRole } from "@/types/api";
import { cn } from "@/lib/utils";

const ROLE_ORDER: DemoUserRole[] = [
  "participant_a",
  "participant_b",
  "organizer",
];

export function DemoToolbar() {
  const router = useRouter();
  const qc = useQueryClient();
  const demoUser = useDemoStore((s) => s.demoUser);
  const setDemoUser = useDemoStore((s) => s.setDemoUser);
  const account = useDemoStore((s) => s.account);
  const signOut = useDemoStore((s) => s.signOut);
  const signIn = useDemoStore((s) => s.signIn);
  const pathname = usePathname();
  const sessionId = useSessionStore((s) => s.sessionId);
  const setSessionId = useSessionStore((s) => s.setSessionId);
  const forgetSession = useAssistantStore((s) => s.forgetSession);
  const resetMutation = useResetDemo();
  const newSessionMutation = useCreateDemoSession();
  const { pushToast } = useToast();

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [confirm, setConfirm] = useState<"reset" | "new" | null>(null);
  const busy = resetMutation.isPending || newSessionMutation.isPending;

  const handleSwitchRole = async (role: DemoUserRole) => {
    if (role === demoUser) return;
    await qc.cancelQueries();
    // The assistant store swaps to this role's own conversation (see
    // AppProviders → switchScope); nothing from the previous role is reused.
    setDemoUser(role);

    pushToast({
      tone: "info",
      title: `Đang dùng vai trò: ${DEMO_USERS[role].label}`,
      description: DEMO_USERS[role].description,
    });
  };

  // One switch for the whole demo: participant A, participant B or the organizer.
  const switchAccount = async (r: DemoUserRole) => {
    if (r === demoUser) return;
    await qc.cancelQueries();
    if (r === "organizer") {
      signIn({ email: "btc@gmail.com", role: "organizer", display_name: "Ban tổ chức" });
    } else {
      signIn({ email: "thisinh@gmail.com", role: "participant_a", display_name: "Thí sinh" });
      if (r === "participant_b") setDemoUser("participant_b");
      if (pathname.startsWith("/organizer")) router.replace("/");
    }
    pushToast({
      tone: "info",
      title: `Đang dùng vai trò: ${DEMO_USERS[r].label}`,
      description: DEMO_USERS[r].description,
    });
  };

  const handleReset = async () => {
    const current = sessionId;
    try {
      await qc.cancelQueries();
      await resetMutation.mutateAsync();
      forgetSession(current);
      qc.removeQueries({ predicate: (q) => q.queryKey[1] === current });
      if (!account) setDemoUser("participant_a");
      setConfirm(null);
      pushToast({
        tone: "success",
        title: "Đã xóa dữ liệu của lượt demo này",
        description: `Lượt demo ${shortSessionLabel(
          current
        )} đã trở về trạng thái ban đầu. Các lượt demo khác không bị ảnh hưởng.`,
      });
      router.refresh();
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Không thể đặt lại lượt demo",
        description:
          err instanceof ApiError
            ? err.message
            : "Vui lòng kiểm tra kết nối API và thử lại.",
      });
    }
  };

  const handleNewSession = async () => {
    const previous = sessionId;
    try {
      await qc.cancelQueries();
      const { session_id } = await newSessionMutation.mutateAsync();
      if (!isValidDemoSessionId(session_id)) {
        throw new ApiError(0, "invalid_session", "Máy chủ trả về mã phiên không hợp lệ.");
      }
      forgetSession(previous);
      setSessionId(session_id);
      qc.removeQueries({ predicate: (q) => q.queryKey[1] === previous });
      if (!account) setDemoUser("participant_a");
      setConfirm(null);
      pushToast({
        tone: "success",
        title: `Đã bắt đầu lượt demo mới (${shortSessionLabel(session_id)})`,
        description:
          "Không gian dữ liệu trống cho A, B và Organizer. Lượt trước vẫn được giữ nguyên trên máy chủ.",
      });
      router.refresh();
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Chưa tạo được lượt demo mới",
        description:
          err instanceof ApiError
            ? err.message
            : "Vui lòng kiểm tra kết nối API và thử lại.",
      });
    }
  };

  return (
    <div className="sticky top-0 z-50 border-b border-white/10 bg-[#0d0f13]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-6">
        {/* Left: Prototype indicator */}
        <div className="flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 font-semibold text-indigo-300">
            <FlaskConical className="h-3 w-3" />
            <span>HUSTLY ASK PROTOTYPE</span>
          </span>
          <span className="hidden items-center gap-1 text-zinc-400 md:inline-flex">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                USE_MOCKS ? "bg-emerald-400" : "bg-sky-400"
              )}
            />
            {USE_MOCKS
              ? "Mock API (MSW · localStorage)"
              : "Live Backend API"}
          </span>
          <span
            className="hidden text-zinc-400 sm:inline"
            title="Mỗi trình duyệt có một lượt demo riêng; dữ liệu của bạn không lẫn với giám khảo khác."
          >
            · Lượt demo{" "}
            <span className="font-mono font-semibold text-zinc-200">
              {mounted ? shortSessionLabel(sessionId) : "…"}
            </span>
          </span>
          <span className="hidden text-zinc-500 xl:inline">
            · Tài khoản demo, không phải tài khoản Hustly thật
          </span>
        </div>

        {/* Right: Role switcher + Reset Demo */}
        <div className="flex flex-wrap items-center gap-2">
          {mounted && account ? (
            <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#171a21] p-0.5 pl-2.5 text-[11px]">
              {account.role === "organizer" ? (
                <ShieldCheck className="h-3 w-3 text-amber-300" />
              ) : (
                <User className="h-3 w-3 text-blue-300" />
              )}
              <span className="font-semibold text-zinc-100">{account.display_name}</span>
              <span className="hidden text-zinc-500 sm:inline">{account.email}</span>
              {(
                // Participant A, participant B (same demo run) or the organizer.
                <span
                  role="radiogroup"
                  aria-label="Chuyển vai trò demo"
                  className="ml-1 inline-flex items-center rounded-full bg-black/30 p-0.5"
                >
                  {(["participant_a", "participant_b", "organizer"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={demoUser === r}
                      title={DEMO_USERS[r].description}
                      onClick={() => void switchAccount(r)}
                      className={cn(
                        "rounded-full px-2 py-0.5 font-semibold transition-colors",
                        demoUser === r
                          ? r === "organizer"
                            ? "bg-amber-500/30 text-amber-100"
                            : "bg-violet-500/30 text-violet-100"
                          : "text-zinc-400 hover:text-white"
                      )}
                    >
                      {r === "participant_a" ? "A" : r === "participant_b" ? "B" : "BTC"}
                    </button>
                  ))}
                </span>
              )}
              <button
                type="button"
                onClick={async () => {
                  await qc.cancelQueries();
                  signOut();
                  router.replace("/login");
                }}
                className="ml-1 inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium text-zinc-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50"
              >
                <LogOut className="h-3 w-3" />
                Đăng xuất
              </button>
            </div>
          ) : (
          <div
            role="radiogroup"
            aria-label="Chuyển đổi tài khoản demo"
            className="inline-flex items-center rounded-full border border-white/10 bg-[#171a21] p-0.5"
          >
            {ROLE_ORDER.map((role) => {
              const active = demoUser === role;
              const info = DEMO_USERS[role];
              return (
                <button
                  key={role}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void handleSwitchRole(role)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all",
                    active
                      ? role === "organizer"
                        ? "bg-amber-500 text-zinc-950 shadow-sm"
                        : role === "participant_b"
                        ? "bg-violet-500 text-white shadow-sm"
                        : "bg-white text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  {role === "organizer" ? (
                    <ShieldCheck className="h-3 w-3" />
                  ) : role === "participant_b" ? (
                    <Users className="h-3 w-3" />
                  ) : (
                    <User className="h-3 w-3" />
                  )}
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>
          )}

          <button
            type="button"
            onClick={() => setConfirm("new")}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white disabled:opacity-50"
            title="Tạo một lượt demo mới, trống, chỉ dành cho trình duyệt này"
          >
            <PlayCircle className="h-3 w-3" />
            <span>Lượt demo mới</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirm("reset")}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white disabled:opacity-50"
            title="Chỉ xóa dữ liệu của lượt demo này"
          >
            <RotateCcw
              className={cn(
                "h-3 w-3",
                resetMutation.isPending && "animate-spin"
              )}
            />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === "reset"}
        title="Reset lượt demo này?"
        tone="danger"
        confirmLabel="Xóa dữ liệu lượt này"
        busy={resetMutation.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void handleReset()}
      >
        <p>
          Chỉ xóa dữ liệu của <strong>lượt demo này</strong> (mã{" "}
          <span className="font-mono">{shortSessionLabel(sessionId)}</span>):
          hội thoại của Participant A, B, Organizer, yêu cầu xác minh, kết luận
          đã duyệt và thông báo.
        </p>
        <p className="text-zinc-400">
          Lượt demo của người khác không bị ảnh hưởng. Tài liệu cuộc thi giữ
          nguyên.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === "new"}
        title="Bắt đầu lượt demo mới?"
        confirmLabel="Bắt đầu lượt mới"
        busy={newSessionMutation.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void handleNewSession()}
      >
        <p>
          Trình duyệt này sẽ chuyển sang một không gian dữ liệu mới, trống cho
          cả ba vai A, B và Organizer.
        </p>
        <p className="text-zinc-400">
          Lượt hiện tại ({shortSessionLabel(sessionId)}) không bị xóa, nhưng
          bạn sẽ không quay lại được từ giao diện.
        </p>
      </ConfirmDialog>
    </div>
  );
}
