"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DemoAccount, DemoUserRole } from "@/types/api";
import { setApiDemoUser } from "@/lib/api-client";

interface DemoState {
  demoUser: DemoUserRole;
  /** Signed-in demo account of THIS tab (null = signed out). */
  account: DemoAccount | null;
  setDemoUser: (user: DemoUserRole) => void;
  signIn: (account: DemoAccount) => void;
  signOut: () => void;
}

/**
 * The role lives in sessionStorage, so each browser tab keeps its own sign-in:
 * a participant tab and an organizer tab can run side by side, while both tabs
 * still share one demo session (localStorage `hustly-demo-session`).
 */
export const useDemoStore = create<DemoState>()(
  persist(
    (set) => ({
      demoUser: "participant_a",
      account: null,
      setDemoUser: (user) => {
        setApiDemoUser(user);
        set({ demoUser: user });
      },
      signIn: (account) => {
        setApiDemoUser(account.role);
        set({ account, demoUser: account.role });
      },
      signOut: () => {
        setApiDemoUser("participant_a");
        set({ account: null, demoUser: "participant_a" });
      },
    }),
    {
      name: "hustly-ask-demo-auth",
      storage: createJSONStorage(() => sessionStorage),
      onRehydrateStorage: () => (state) => {
        if (state?.demoUser) {
          setApiDemoUser(state.demoUser);
        }
      },
    }
  )
);
