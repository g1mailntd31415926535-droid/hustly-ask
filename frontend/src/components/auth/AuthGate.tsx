"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useDemoStore } from "@/store/demo-store";

/** Opening the site signs in as the demo organizer, so judges see the app
 * without a login step; the toolbar switches to participant A or B. */
const GUEST = { email: "btc@gmail.com", role: "organizer", display_name: "Ban tổ chức" } as const;

export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const account = useDemoStore((s) => s.account);
  const signIn = useDemoStore((s) => s.signIn);
  // sessionStorage is only readable in the browser: decide after mount so the
  // first client render matches the server HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const onLogin = pathname === "/login";
  const blocked = mounted && !account && !onLogin;

  useEffect(() => {
    if (!blocked) return;
    signIn({ ...GUEST });
  }, [blocked, signIn]);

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
