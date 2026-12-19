"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * `activeConversationId` always belongs to exactly one (demo session, role)
 * scope. Switching role or session swaps it for that scope's own last
 * conversation (or none) — chat history never leaks between A / B /
 * Organizer or between demo sessions.
 */
interface AssistantState {
  isOpen: boolean;
  showHistory: boolean;
  activeConversationId: string | null;
  /** `${sessionId}:${role}` the active conversation belongs to. */
  scopeKey: string | null;
  /** Last opened conversation per scope (persisted, survives refresh). */
  conversationByScope: Record<string, string>;
  contextCompetitionId: string | null;
  contextCompetitionName: string | null;
  draftPrompt: string | null;
  openAssistant: (opts?: {
    competitionId?: string | null;
    competitionName?: string | null;
    conversationId?: string | null;
    prompt?: string | null;
  }) => void;
  closeAssistant: () => void;
  toggleAssistant: () => void;
  setShowHistory: (show: boolean) => void;
  setActiveConversationId: (id: string | null) => void;
  setContextCompetition: (id: string | null, name: string | null) => void;
  startNewConversation: () => void;
  clearDraftPrompt: () => void;
  /** Switch to another (session, role) scope. */
  switchScope: (scopeKey: string) => void;
  /** Forget every remembered conversation of a session (new session / reset). */
  forgetSession: (sessionId: string) => void;
}

function remember(
  map: Record<string, string>,
  scopeKey: string | null,
  id: string | null
): Record<string, string> {
  if (!scopeKey) return map;
  const next = { ...map };
  if (id) next[scopeKey] = id;
  else delete next[scopeKey];
  return next;
}

export const useAssistantStore = create<AssistantState>()(
  persist(
    (set) => ({
      isOpen: false,
      showHistory: false,
      activeConversationId: null,
      scopeKey: null,
      conversationByScope: {},
      contextCompetitionId: null,
      contextCompetitionName: null,
      draftPrompt: null,
      openAssistant: (opts) =>
        set((state) => {
          const nextConv =
            opts?.conversationId !== undefined
              ? opts.conversationId
              : state.activeConversationId;
          return {
            isOpen: true,
            showHistory: false,
            contextCompetitionId:
              opts?.competitionId !== undefined
                ? opts.competitionId
                : state.contextCompetitionId,
            contextCompetitionName:
              opts?.competitionName !== undefined
                ? opts.competitionName
                : state.contextCompetitionName,
            activeConversationId: nextConv,
            conversationByScope: remember(
              state.conversationByScope,
              state.scopeKey,
              nextConv
            ),
            draftPrompt:
              opts?.prompt !== undefined ? opts.prompt : state.draftPrompt,
          };
        }),
      closeAssistant: () => set({ isOpen: false }),
      toggleAssistant: () => set((state) => ({ isOpen: !state.isOpen })),
      setShowHistory: (show) => set({ showHistory: show }),
      setActiveConversationId: (id) =>
        set((state) => ({
          activeConversationId: id,
          showHistory: false,
          conversationByScope: remember(
            state.conversationByScope,
            state.scopeKey,
            id
          ),
        })),
      setContextCompetition: (id, name) =>
        set((state) => {
          // First binding after a refresh (context still null) keeps the
          // restored conversation; only a real switch between competitions
          // starts a fresh one.
          const changed =
            state.contextCompetitionId !== null &&
            state.contextCompetitionId !== id;
          const nextConv = changed ? null : state.activeConversationId;
          return {
            contextCompetitionId: id,
            contextCompetitionName: name,
            activeConversationId: nextConv,
            conversationByScope: changed
              ? remember(state.conversationByScope, state.scopeKey, null)
              : state.conversationByScope,
          };
        }),
      startNewConversation: () =>
        set((state) => ({
          activeConversationId: null,
          showHistory: false,
          conversationByScope: remember(
            state.conversationByScope,
            state.scopeKey,
            null
          ),
        })),
      clearDraftPrompt: () => set({ draftPrompt: null }),
      switchScope: (scopeKey) =>
        set((state) => {
          if (state.scopeKey === scopeKey) return {};
          return {
            scopeKey,
            activeConversationId: state.conversationByScope[scopeKey] ?? null,
            showHistory: false,
          };
        }),
      forgetSession: (sessionId) =>
        set((state) => {
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(state.conversationByScope)) {
            if (!k.startsWith(`${sessionId}:`)) next[k] = v;
          }
          const activeInSession = state.scopeKey?.startsWith(`${sessionId}:`);
          return {
            conversationByScope: next,
            activeConversationId: activeInSession
              ? null
              : state.activeConversationId,
          };
        }),
    }),
    {
      name: "hustly-ask-assistant-v2",
      storage: createJSONStorage(() => localStorage),
      // Only the per-scope map is persisted; the active id is re-derived from
      // the real (session, role) scope on mount, never trusted blindly.
      partialize: (state) => ({
        conversationByScope: state.conversationByScope,
      }),
    }
  )
);
