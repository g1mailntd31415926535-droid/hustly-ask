"use client";

import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { USE_MOCKS } from "@/lib/constants";
import { setApiDemoUser } from "@/lib/api-client";
import { useDemoStore } from "@/store/demo-store";
import { ToastProvider } from "./ToastProvider";
import { FloatingAssistant } from "@/components/assistant/FloatingAssistant";

let mswStartPromise: Promise<void> | null = null;

async function ensureMswStarted(): Promise<void> {
  if (!USE_MOCKS || typeof window === "undefined") return;
  if (!mswStartPromise) {
    mswStartPromise = (async () => {
      const { worker } = await import("@/mocks/browser");
      await worker.start({
        onUnhandledFrame: "bypass",
        serviceWorker: {
          url: "/mockServiceWorker.js",
        },
        quiet: true,
      });
    })();
  }
  return mswStartPromise;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const demoUser = useDemoStore((s) => s.demoUser);
  const [ready, setReady] = useState(!USE_MOCKS);

  useEffect(() => {
    setApiDemoUser(demoUser);
  }, [demoUser]);

  useEffect(() => {
    if (!USE_MOCKS) {
      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => {
            for (const reg of regs) {
              if (reg.active?.scriptURL?.includes("mockServiceWorker.js")) {
                reg.unregister().catch(() => {});
              }
            }
          })
          .catch(() => {});
      }
      setReady(true);
      return;
    }
    let cancelled = false;
    ensureMswStarted()
      .catch((err) => {
        console.warn("[Hustly Ask] MSW initialization warning:", err);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#14161a] text-white">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-blue-400" />
          <span className="text-sm font-medium text-zinc-300">
            Đang khởi tạo Hustlyspace &amp; Hustly Ask...
          </span>
        </div>
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        {children}
        <FloatingAssistant />
      </ToastProvider>
    </QueryClientProvider>
  );
}
