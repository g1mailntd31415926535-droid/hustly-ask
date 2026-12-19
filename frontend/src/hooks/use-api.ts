"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, setApiDemoUser } from "@/lib/api-client";
import { POLLING_INTERVAL_MS } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import { useSessionStore } from "@/store/session-store";
import type {
  ChatRequestBody,
  HostedCompetitionBody,
  RejectIssueBody,
  ResolveIssueBody,
} from "@/types/api";

/**
 * Every session-scoped query key starts with [name, sessionId, demoUser, ...]
 * (CONTRACT_V2 §1) so caches never leak between demo sessions or roles.
 * Public, read-only competition data stays shared.
 */
export function useDemoScope() {
  const sessionId = useSessionStore((s) => s.sessionId);
  const demoUser = useDemoStore((s) => s.demoUser);
  return { sessionId, demoUser, ready: Boolean(sessionId) };
}

export function useCompetitions(params?: {
  q?: string;
  page?: number;
  page_size?: number;
}) {
  // Session-scoped: an organizer may have added events in this demo session.
  const sessionId = useSessionStore((s) => s.sessionId);
  return useQuery({
    queryKey: [
      "competitions",
      sessionId,
      params?.q ?? "",
      params?.page ?? 1,
      params?.page_size ?? 10,
    ],
    queryFn: () => apiClient.getCompetitions(params),
    staleTime: 30_000,
  });
}

export function useCompetition(competitionId: string | null) {
  const sessionId = useSessionStore((s) => s.sessionId);
  return useQuery({
    queryKey: ["competition", sessionId, competitionId],
    queryFn: () => apiClient.getCompetition(competitionId!),
    enabled: Boolean(competitionId),
    staleTime: 30_000,
  });
}

export function useCorrections(competitionId: string | null) {
  const { sessionId, demoUser, ready } = useDemoScope();
  return useQuery({
    queryKey: ["corrections", sessionId, demoUser, competitionId],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getCorrections(competitionId!);
    },
    enabled: ready && Boolean(competitionId),
    refetchInterval: POLLING_INTERVAL_MS * 2,
  });
}

export function useConversations() {
  const { sessionId, demoUser, ready } = useDemoScope();
  return useQuery({
    queryKey: ["conversations", sessionId, demoUser],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getConversations();
    },
    enabled: ready,
    staleTime: 5_000,
  });
}

export function useConversationMessages(conversationId: string | null) {
  const { sessionId, demoUser, ready } = useDemoScope();
  return useQuery({
    queryKey: ["conversation-messages", sessionId, demoUser, conversationId],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getConversationMessages(conversationId!);
    },
    enabled: ready && Boolean(conversationId),
    refetchInterval: POLLING_INTERVAL_MS,
    retry: false,
  });
}

/** Invalidate every session-scoped resource (prefix match on name). */
function invalidateSessionData(qc: ReturnType<typeof useQueryClient>) {
  for (const name of [
    "conversations",
    "conversation-messages",
    "issues",
    "issue",
    "notifications",
    "corrections",
  ]) {
    qc.invalidateQueries({ queryKey: [name] });
  }
}

export function useSendChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ChatRequestBody) => apiClient.sendChat(body),
    onSuccess: () => invalidateSessionData(qc),
  });
}

export function useCreateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) =>
      apiClient.createIssue({ message_id: messageId }),
    onSuccess: () => invalidateSessionData(qc),
  });
}

export function useIssues(params?: {
  competition_id?: string;
  status?: string;
}) {
  const { sessionId, demoUser, ready } = useDemoScope();
  return useQuery({
    queryKey: [
      "issues",
      sessionId,
      demoUser,
      params?.competition_id ?? "",
      params?.status ?? "",
    ],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getIssues(params);
    },
    enabled: ready,
    refetchInterval: POLLING_INTERVAL_MS,
  });
}

export function useIssue(issueId: string | null) {
  const { sessionId, demoUser, ready } = useDemoScope();
  return useQuery({
    queryKey: ["issue", sessionId, demoUser, issueId],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getIssue(issueId!);
    },
    enabled: ready && Boolean(issueId),
    refetchInterval: POLLING_INTERVAL_MS,
  });
}

export function useFollowIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (issueId: string) => apiClient.followIssue(issueId),
    onSuccess: () => invalidateSessionData(qc),
  });
}

export function useMarkIssueUnderReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (issueId: string) =>
      apiClient.markIssueUnderReview(issueId, { status: "under_review" }),
    onSuccess: () => invalidateSessionData(qc),
  });
}

export function useResolveIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      issueId,
      body,
    }: {
      issueId: string;
      body: ResolveIssueBody;
    }) => apiClient.resolveIssue(issueId, body),
    onSuccess: () => invalidateSessionData(qc),
  });
}

export function useRejectIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      issueId,
      body,
    }: {
      issueId: string;
      body: RejectIssueBody;
    }) => apiClient.rejectIssue(issueId, body),
    onSuccess: () => invalidateSessionData(qc),
  });
}

export function useNotifications() {
  const { sessionId, demoUser, ready } = useDemoScope();
  return useQuery({
    queryKey: ["notifications", sessionId, demoUser],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getNotifications();
    },
    enabled: ready,
    refetchInterval: POLLING_INTERVAL_MS,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      apiClient.markNotificationRead(notificationId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useResetDemo() {
  return useMutation({
    mutationFn: () => apiClient.resetDemo(),
  });
}

export function useCreateCompetition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: HostedCompetitionBody) => apiClient.createCompetition(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["competitions"] });
    },
  });
}

export function useCreateDemoSession() {
  return useMutation({
    mutationFn: () => apiClient.createDemoSession(),
  });
}
