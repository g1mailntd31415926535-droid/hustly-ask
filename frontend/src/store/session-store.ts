"use client";

import { create } from "zustand";
import {
  getDemoSessionId,
  setDemoSessionId,
  subscribeDemoSession,
} from "@/lib/demo-session";

interface SessionState {
  /** Current demo session id ("" only during SSR). */
  sessionId: string;
  setSessionId: (id: string) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  sessionId: getDemoSessionId(),
  setSessionId: (id) => {
    setDemoSessionId(id);
    set({ sessionId: id });
  },
}));

// Keep the store in sync when another tab starts a new demo session.
if (typeof window !== "undefined") {
  subscribeDemoSession((id) => {
    if (useSessionStore.getState().sessionId !== id) {
      useSessionStore.setState({ sessionId: id });
    }
  });
}
