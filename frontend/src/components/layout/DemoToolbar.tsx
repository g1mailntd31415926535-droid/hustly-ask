"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, RotateCcw, ShieldCheck, User, Users } from "lucide-react";
import { DEMO_USERS, USE_MOCKS } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import { useAssistantStore } from "@/store/assistant-store";
import { useResetDemo } from "@/hooks/use-api";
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
  const setActiveConversationId = useAssistantStore(
    (s) => s.setActiveConversationId
  );
  const resetMutation = useResetDemo();
  const { pushToast } = useToast();

  const handleSwitchRole = async (role: DemoUserRole) => {
    if (role === demoUser) return;
    setActiveConversationId(null);
    await qc.cancelQueries();
    setDemoUser(role);
    qc.invalidateQueries({ queryKey: ["conversations"] });
    qc.invalidateQueries({ queryKey: ["conversation-messages"] });
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["issues"] });

    pushToast({
      tone: "info",
      title: `Đang dùng vai trò: ${DEMO_USERS[role].label}`,
      description: DEMO_USERS[role].description,
    });
  };

  const handleReset = async () => {
    try {
      setActiveConversationId(null);
      await qc.cancelQueries();
      await resetMutation.mutateAsync();
      setDemoUser("participant_a");
      qc.clear();
      pushToast({
        tone: "success",
        title: "Đã đặt lại dữ liệu Demo",
        description:
          "Toàn bộ hội thoại, yêu cầu xác minh và thông báo đã trở về trạng thái ban đầu.",
      });
      router.refresh();
    } catch {
      pushToast({
        tone: "error",
        title: "Không thể đặt lại dữ liệu",
        description: "Vui lòng kiểm tra kết nối API và thử lại.",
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
          <span className="hidden text-zinc-500 xl:inline">
            · Tài khoản mô phỏng (không thu thập đăng nhập thật)
          </span>
        </div>

        {/* Right: Role switcher + Reset Demo */}
        <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            onClick={handleReset}
            disabled={resetMutation.isPending}
            className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white disabled:opacity-50"
            title="Đặt lại toàn bộ kịch bản demo về trạng thái ban đầu"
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
    </div>
  );
}
