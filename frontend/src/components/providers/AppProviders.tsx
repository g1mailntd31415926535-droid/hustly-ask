"use client";

import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { USE_MOCKS } from "@/lib/constants";
import { setApiDemoUser } from "@/lib/api-client";
import { useDemoStore } from "@/store/demo-store";
import { useSessionStore } from "@/store/session-store";
import { useAssistantStore } from "@/store/assistant-store";
import { ToastProvider } from "./ToastProvider";
import { FloatingAssistant } from "@/components/assistant/FloatingAssistant";
import { AuthGate } from "@/components/auth/AuthGate";
import { usePathname } from "next/navigation";

let mswStartPromise: Promise<void> | null = null;

async function ensureMswStarted(): Promise<void> {
  if (!USE_MOCKS || typeof window === "undefined") return;
  if (!mswStartPromise) {
    mswStartPromise = (async () => {
      try {
        const { worker } = await import("@/mocks/browser");
        await worker.start({
          onUnhandledFrame: "bypass",
          serviceWorker: {
            url: "/mockServiceWorker.js",
          },
          quiet: true,
        });
      } catch (err) {
        console.warn(
          "[Hustly Ask] Service Worker unavailable, using in-page mock fetch:",
          err
        );
        const { installFetchFallback } = await import("@/mocks/fetch-fallback");
        installFetchFallback();
      }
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
  const account = useDemoStore((s) => s.account);
  const pathname = usePathname();
  const [ready, setReady] = useState(!USE_MOCKS);

  const sessionId = useSessionStore((s) => s.sessionId);
  const switchScope = useAssistantStore((s) => s.switchScope);

  useEffect(() => {
    setApiDemoUser(demoUser);
  }, [demoUser]);

  // Bind the assistant's active conversation to the current (session, role).
  useEffect(() => {
    if (sessionId) switchScope(`${sessionId}:${demoUser}`);
  }, [sessionId, demoUser, switchScope]);

  // When the session changes (new demo run here or in another tab), drop every
  // cached session-scoped query of the previous session.
  const prevSessionRef = React.useRef(sessionId);
  useEffect(() => {
    const prev = prevSessionRef.current;
    prevSessionRef.current = sessionId;
    if (prev && prev !== sessionId) {
      queryClient.removeQueries({
        predicate: (q) => q.queryKey[1] === prev,
      });
    }
  }, [sessionId, queryClient]);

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
        <AuthGate>{children}</AuthGate>
        {account && pathname !== "/login" && <FloatingAssistant />}
      </ToastProvider>
    </QueryClientProvider>
  );
}
