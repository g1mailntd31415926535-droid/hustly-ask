"use client";

import { create } from "zustand";

interface AssistantState {
  isOpen: boolean;
  showHistory: boolean;
  activeConversationId: string | null;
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
}

export const useAssistantStore = create<AssistantState>((set) => ({
  isOpen: false,
  showHistory: false,
  activeConversationId: null,
  contextCompetitionId: null,
  contextCompetitionName: null,
  draftPrompt: null,
  openAssistant: (opts) =>
    set((state) => ({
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
      activeConversationId:
        opts?.conversationId !== undefined
          ? opts.conversationId
          : state.activeConversationId,
      draftPrompt: opts?.prompt !== undefined ? opts.prompt : state.draftPrompt,
    })),
  closeAssistant: () => set({ isOpen: false }),
  toggleAssistant: () => set((state) => ({ isOpen: !state.isOpen })),
  setShowHistory: (show) => set({ showHistory: show }),
  setActiveConversationId: (id) =>
    set({ activeConversationId: id, showHistory: false }),
  setContextCompetition: (id, name) =>
    set((state) => ({
      contextCompetitionId: id,
      contextCompetitionName: name,
      activeConversationId:
        state.contextCompetitionId !== id ? null : state.activeConversationId,
    })),
  startNewConversation: () =>
    set({
      activeConversationId: null,
      showHistory: false,
    }),
  clearDraftPrompt: () => set({ draftPrompt: null }),
}));
