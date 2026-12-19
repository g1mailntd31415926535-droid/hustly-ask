import type {
  ApiErrorPayload,
  ChatRequestBody,
  ChatResponse,
  Competition,
  Conversation,
  CreateIssueRequestBody,
  DemoResetResponse,
  DemoUserRole,
  HealthResponse,
  Issue,
  Message,
  Notification,
  PaginatedCompetitions,
  RejectIssueBody,
  ResolveIssueBody,
  UpdateIssueStatusBody,
} from "@/types/api";
import { API_BASE_URL } from "./constants";

/**
 * Typed API Error matching the shared contract:
 * { "error": { "code": "string", "message": "string" } }
 */
export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

let activeDemoUser: DemoUserRole = "participant_a";

export function setApiDemoUser(user: DemoUserRole): void {
  activeDemoUser = user;
}

export function getApiDemoUser(): DemoUserRole {
  return activeDemoUser;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  roleOverride?: DemoUserRole
): Promise<T> {
  const url = `${API_BASE_URL.replace(/\/$/, "")}${path}`;

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Demo-User", roleOverride ?? activeDemoUser);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Không thể kết nối tới máy chủ Hustly Ask. Hãy kiểm tra backend đang chạy tại " +
        API_BASE_URL +
        " và thử lại."
    );
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errPayload = parsed as Partial<ApiErrorPayload> | null;
    const code = errPayload?.error?.code || `HTTP_${res.status}`;
    const message =
      errPayload?.error?.message ||
      `Yêu cầu thất bại (mã ${res.status}). Vui lòng thử lại.`;
    throw new ApiError(res.status, code, message);
  }

  return parsed as T;
}

/**
 * Centralized API Client — Single Module
 * Works identically against both live FastAPI backend (NEXT_PUBLIC_USE_MOCKS=false)
 * and optional isolated MSW demo mode (NEXT_PUBLIC_USE_MOCKS=true).
 */
export const apiClient = {
  getCompetitions(params?: {
    q?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedCompetitions> {
    const sp = new URLSearchParams();
    sp.set("q", params?.q ?? "");
    sp.set("page", String(params?.page ?? 1));
    sp.set("page_size", String(params?.page_size ?? 10));
    return request<PaginatedCompetitions>(`/competitions?${sp.toString()}`);
  },

  getCompetition(competitionId: string): Promise<Competition> {
    return request<Competition>(
      `/competitions/${encodeURIComponent(competitionId)}`
    );
  },

  sendChat(body: ChatRequestBody): Promise<ChatResponse> {
    return request<ChatResponse>("/chat", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getConversations(): Promise<Conversation[]> {
    return request<Conversation[]>("/conversations");
  },

  getConversationMessages(conversationId: string): Promise<Message[]> {
    return request<Message[]>(
      `/conversations/${encodeURIComponent(conversationId)}`
    );
  },

  createIssue(body: CreateIssueRequestBody): Promise<Issue> {
    return request<Issue>("/issues", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getIssues(params?: {
    competition_id?: string;
    status?: string;
  }): Promise<Issue[]> {
    const sp = new URLSearchParams();
    if (params?.competition_id) {
      sp.set("competition_id", params.competition_id);
    }
    if (params?.status) {
      sp.set("status", params.status);
    }
    const qs = sp.toString();
    return request<Issue[]>(qs ? `/issues?${qs}` : "/issues");
  },

  getIssue(issueId: string): Promise<Issue> {
    return request<Issue>(`/issues/${encodeURIComponent(issueId)}`);
  },

  followIssue(issueId: string): Promise<Issue> {
    return request<Issue>(`/issues/${encodeURIComponent(issueId)}/follow`, {
      method: "POST",
    });
  },

  markIssueUnderReview(
    issueId: string,
    body: UpdateIssueStatusBody = { status: "under_review" }
  ): Promise<Issue> {
    return request<Issue>(`/issues/${encodeURIComponent(issueId)}/status`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },

  resolveIssue(issueId: string, body: ResolveIssueBody): Promise<Issue> {
    return request<Issue>(`/issues/${encodeURIComponent(issueId)}/resolve`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  rejectIssue(issueId: string, body: RejectIssueBody): Promise<Issue> {
    return request<Issue>(`/issues/${encodeURIComponent(issueId)}/reject`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getNotifications(): Promise<Notification[]> {
    return request<Notification[]>("/notifications");
  },

  markNotificationRead(notificationId: string): Promise<Notification> {
    return request<Notification>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: "PATCH",
      }
    );
  },

  /**
   * Backend /demo/reset requires organizer identity; prototype toolbar passes
   * organizer role explicitly in demo mode so reset works from any tab.
   */
  resetDemo(): Promise<DemoResetResponse> {
    return request<DemoResetResponse>(
      "/demo/reset",
      {
        method: "POST",
      },
      "organizer"
    );
  },

  health(): Promise<HealthResponse> {
    return request<HealthResponse>("/health");
  },
};
