"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DemoUserRole } from "@/types/api";
import { setApiDemoUser } from "@/lib/api-client";

interface DemoState {
  demoUser: DemoUserRole;
  setDemoUser: (user: DemoUserRole) => void;
}

export const useDemoStore = create<DemoState>()(
  persist(
    (set) => ({
      demoUser: "participant_a",
      setDemoUser: (user) => {
        setApiDemoUser(user);
        set({ demoUser: user });
      },
    }),
    {
      name: "hustly-ask-demo-role",
      onRehydrateStorage: () => (state) => {
        if (state?.demoUser) {
          setApiDemoUser(state.demoUser);
        }
      },
    }
  )
);
