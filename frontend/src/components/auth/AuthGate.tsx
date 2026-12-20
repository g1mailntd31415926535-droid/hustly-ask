"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useDemoStore } from "@/store/demo-store";

/** Opening the site lands straight in the participant view, so judges see the
 * app without a login step. Only the organizer pages still ask to sign in. */
const GUEST = { email: "thisinh@gmail.com", role: "participant_a", display_name: "Thí sinh" } as const;

export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const account = useDemoStore((s) => s.account);
  const signIn = useDemoStore((s) => s.signIn);
  // sessionStorage is only readable in the browser: decide after mount so the
  // first client render matches the server HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const onLogin = pathname === "/login";
  const organizerPage = pathname.startsWith("/organizer");
  const blocked = mounted && !account && !onLogin;

  useEffect(() => {
    if (!blocked) return;
    if (!organizerPage) {
      signIn({ ...GUEST });
      return;
    }
    const next = window.location.pathname + window.location.search;
    router.replace(next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }, [blocked, organizerPage, router, signIn]);

  if (onLogin) return <>{children}</>;
  if (!mounted || !account) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0f1115]">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-blue-400" />
      </div>
    );
  }
  return <>{children}</>;
}
