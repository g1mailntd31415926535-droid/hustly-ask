import type {
  DemoAccount,
  HostedCompetitionBody,
  ApiErrorPayload,
  ChatRequestBody,
  ChatResponse,
  Competition,
  CompetitionCorrection,
  Conversation,
  CreateIssueRequestBody,
  DemoResetResponse,
  DemoSessionResponse,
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
import { getDemoSessionId } from "./demo-session";

/** Default per-request timeout; chat gets a longer budget (LLM + cold start). */
export const DEFAULT_TIMEOUT_MS = 20_000;
export const CHAT_TIMEOUT_MS = 35_000;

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

interface RequestOpts {
  role?: DemoUserRole;
  timeoutMs?: number;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  opts: RequestOpts = {}
): Promise<T> {
  const url = `${API_BASE_URL.replace(/\/$/, "")}${path}`;

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Demo-User", opts.role ?? activeDemoUser);
  const sessionId = getDemoSessionId();
  if (sessionId) headers.set("X-Demo-Session", sessionId);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort);
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
    if (timedOut) {
      throw new ApiError(
        0,
        "TIMEOUT",
        `Máy chủ chưa phản hồi sau ${Math.round(
          timeoutMs / 1000
        )} giây. Nội dung của bạn vẫn được giữ, hãy bấm Thử lại.`
      );
    }
    if (externalSignal?.aborted) throw err;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Hustly Ask đang tạm thời không kết nối được. Nội dung của bạn vẫn được giữ, hãy thử lại sau ít giây."
    );
  }
  clearTimeout(timer);
  externalSignal?.removeEventListener("abort", onExternalAbort);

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
    throw new ApiError(res.status, code, friendlyMessage(res.status, errPayload));
  }

  return parsed as T;
}

/** User-facing text only: contract messages (written in Vietnamese for people) pass
 *  through for 4xx; server errors, rate limits and raw framework payloads never do. */
function friendlyMessage(
  status: number,
  payload: Partial<ApiErrorPayload> | null
): string {
  if (status === 429) return "Hệ thống đang bận, bạn thử lại sau vài giây nhé.";
  if (status >= 500)
    return "Hustly Ask đang gặp sự cố tạm thời. Nội dung của bạn vẫn được giữ, hãy thử lại.";
  if (payload?.error?.code === "validation")
    return "Nội dung gửi chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé.";
  const m = payload?.error?.message;
  if (m && m.length < 300 && !/https?:\/\/|Traceback|Exception|\bat \w+\s*\(/.test(m)) return m;
  if (status === 404) return "Không tìm thấy nội dung này, có thể nó đã được làm mới.";
  return "Yêu cầu chưa thực hiện được. Vui lòng thử lại.";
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
    return request<ChatResponse>(
      "/chat",
      {
        method: "POST",
        body: JSON.stringify(body),
      },
      { timeoutMs: CHAT_TIMEOUT_MS }
    );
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

  /**
   * Organizer-approved conclusions shown next to the matching round
   * (CONTRACT_V2 §4). Older backends without this endpoint → empty list.
   */
  async getCorrections(competitionId: string): Promise<CompetitionCorrection[]> {
    try {
      const data = await request<CompetitionCorrection[]>(
        `/competitions/${encodeURIComponent(competitionId)}/corrections`
      );
      return Array.isArray(data) ? data : [];
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        return [];
      }
      throw err;
    }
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

  /** Creates a brand-new, empty demo session id on the server. */
  createDemoSession(): Promise<DemoSessionResponse> {
    return request<DemoSessionResponse>("/demo/session", { method: "POST" });
  },

  /**
   * Resets ONLY the session carried in X-Demo-Session. Organizer identity is
   * still sent for backends that gate reset behind the organizer role.
   */
  resetDemo(): Promise<DemoResetResponse> {
    return request<DemoResetResponse>(
      "/demo/reset",
      {
        method: "POST",
      },
      { role: "organizer" }
    );
  },

  login(email: string, password: string): Promise<DemoAccount> {
    return request<DemoAccount>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  createCompetition(body: HostedCompetitionBody): Promise<Competition> {
    return request<Competition>(
      "/competitions",
      { method: "POST", body: JSON.stringify(body) },
      { role: "organizer" }
    );
  },

  health(): Promise<HealthResponse> {
    return request<HealthResponse>("/health");
  },
};
