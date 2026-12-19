"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, setApiDemoUser } from "@/lib/api-client";
import { POLLING_INTERVAL_MS } from "@/lib/constants";
import { useDemoStore } from "@/store/demo-store";
import type {
  ChatRequestBody,
  RejectIssueBody,
  ResolveIssueBody,
} from "@/types/api";

export function useCompetitions(params?: {
  q?: string;
  page?: number;
  page_size?: number;
}) {
  return useQuery({
    queryKey: [
      "competitions",
      params?.q ?? "",
      params?.page ?? 1,
      params?.page_size ?? 10,
    ],
    queryFn: () => apiClient.getCompetitions(params),
    staleTime: 30_000,
  });
}

export function useCompetition(competitionId: string | null) {
  return useQuery({
    queryKey: ["competition", competitionId],
    queryFn: () => apiClient.getCompetition(competitionId!),
    enabled: Boolean(competitionId),
    staleTime: 30_000,
  });
}

export function useConversations() {
  const demoUser = useDemoStore((s) => s.demoUser);
  return useQuery({
    queryKey: ["conversations", demoUser],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getConversations();
    },
    staleTime: 5_000,
  });
}

export function useConversationMessages(conversationId: string | null) {
  const demoUser = useDemoStore((s) => s.demoUser);
  return useQuery({
    queryKey: ["conversation-messages", demoUser, conversationId],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getConversationMessages(conversationId!);
    },
    enabled: Boolean(conversationId),
    refetchInterval: POLLING_INTERVAL_MS,
  });
}

export function useSendChat() {
  const qc = useQueryClient();
  const demoUser = useDemoStore((s) => s.demoUser);

  return useMutation({
    mutationFn: (body: ChatRequestBody) => apiClient.sendChat(body),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["conversations", demoUser] });
      qc.invalidateQueries({
        queryKey: ["conversation-messages", demoUser, data.conversation_id],
      });
      qc.invalidateQueries({ queryKey: ["issues"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useCreateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) =>
      apiClient.createIssue({ message_id: messageId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["issues"] });
      qc.invalidateQueries({ queryKey: ["conversation-messages"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useIssues(params?: {
  competition_id?: string;
  status?: string;
}) {
  const demoUser = useDemoStore((s) => s.demoUser);
  return useQuery({
    queryKey: [
      "issues",
      demoUser,
      params?.competition_id ?? "",
      params?.status ?? "",
    ],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getIssues(params);
    },
    refetchInterval: POLLING_INTERVAL_MS,
  });
}

export function useIssue(issueId: string | null) {
  const demoUser = useDemoStore((s) => s.demoUser);
  return useQuery({
    queryKey: ["issue", demoUser, issueId],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getIssue(issueId!);
    },
    enabled: Boolean(issueId),
    refetchInterval: POLLING_INTERVAL_MS,
  });
}

export function useFollowIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (issueId: string) => apiClient.followIssue(issueId),
    onSuccess: (issue) => {
      qc.invalidateQueries({ queryKey: ["issues"] });
      qc.invalidateQueries({ queryKey: ["issue", undefined, issue.id] });
      qc.invalidateQueries({ queryKey: ["conversation-messages"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useMarkIssueUnderReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (issueId: string) =>
      apiClient.markIssueUnderReview(issueId, { status: "under_review" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["issues"] });
      qc.invalidateQueries({ queryKey: ["issue"] });
      qc.invalidateQueries({ queryKey: ["conversation-messages"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["issues"] });
      qc.invalidateQueries({ queryKey: ["issue"] });
      qc.invalidateQueries({ queryKey: ["conversation-messages"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["issues"] });
      qc.invalidateQueries({ queryKey: ["issue"] });
      qc.invalidateQueries({ queryKey: ["conversation-messages"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useNotifications() {
  const demoUser = useDemoStore((s) => s.demoUser);
  return useQuery({
    queryKey: ["notifications", demoUser],
    queryFn: () => {
      setApiDemoUser(demoUser);
      return apiClient.getNotifications();
    },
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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.resetDemo(),
    onSuccess: () => {
      qc.invalidateQueries();
    },
  });
}
