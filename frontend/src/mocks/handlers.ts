import { delay, http, HttpResponse } from "msw";
import { API_BASE_URL } from "@/lib/constants";
import { DEMO_SESSION_PATTERN } from "@/lib/demo-session";
import type {
  ChatRequestBody,
  CreateIssueRequestBody,
  DemoUserRole,
  RejectIssueBody,
  ResolveIssueBody,
} from "@/types/api";
import { mockStore, type MockCtx } from "./storage";

const base = API_BASE_URL.replace(/\/$/, "");

function getDemoUser(request: Request): DemoUserRole {
  const header = request.headers.get("X-Demo-User");
  if (
    header === "participant_a" ||
    header === "participant_b" ||
    header === "organizer"
  ) {
    return header;
  }
  return "participant_a";
}

function errorJson(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

/** CONTRACT_V2 §1: missing header → "legacy"; malformed → 400 invalid_session. */
function getCtx(request: Request): MockCtx | Response {
  const raw = request.headers.get("X-Demo-Session");
  if (raw === null || raw === "") {
    return { session: "legacy", user: getDemoUser(request) };
  }
  if (!DEMO_SESSION_PATTERN.test(raw)) {
    return errorJson(400, "invalid_session", "Mã phiên demo không hợp lệ.");
  }
  return { session: raw, user: getDemoUser(request) };
}

function withCtx(
  request: Request,
  fn: (ctx: MockCtx) => Response | Promise<Response>
) {
  const ctx = getCtx(request);
  if (ctx instanceof Response) return ctx;
  return fn(ctx);
}

function result<T>(
  r: { error?: { status: number; code: string; message: string }; data?: T },
  okStatus = 200
) {
  if (r.error) return errorJson(r.error.status, r.error.code, r.error.message);
  return HttpResponse.json(r.data as object, { status: okStatus });
}

export const handlers = [
  http.get(`${base}/health`, async () => HttpResponse.json({ status: "ok" })),

  http.get(`${base}/competitions`, async ({ request }) => {
    await delay(120);
    const url = new URL(request.url);
    return HttpResponse.json(
      mockStore.listCompetitions(
        url.searchParams.get("q") || "",
        Number(url.searchParams.get("page") || "1"),
        Number(url.searchParams.get("page_size") || "10")
      )
    );
  }),

  http.get(
    `${base}/competitions/:competition_id/corrections`,
    async ({ request, params }) => {
      await delay(80);
      return withCtx(request, (ctx) =>
        HttpResponse.json(
          mockStore.listCorrections(ctx, String(params.competition_id))
        )
      );
    }
  ),

  http.get(`${base}/competitions/:competition_id`, async ({ params }) => {
    await delay(100);
    const comp = mockStore.getCompetition(String(params.competition_id));
    if (!comp) {
      return errorJson(404, "COMPETITION_NOT_FOUND", "Không tìm thấy cuộc thi.");
    }
    return HttpResponse.json(comp);
  }),

  http.post(`${base}/chat`, async ({ request }) => {
    const body = (await request.json()) as ChatRequestBody;
    // "mock cham" simulates a backend that never answers in time, to exercise
    // the client-side timeout + retry path.
    if (body.message.toLowerCase().includes("mock cham")) {
      await delay(60_000);
    } else {
      await delay(550);
    }
    return withCtx(request, (ctx) => result(mockStore.sendChat(ctx, body)));
  }),

  http.get(`${base}/conversations`, async ({ request }) => {
    await delay(80);
    return withCtx(request, (ctx) =>
      HttpResponse.json(mockStore.listConversations(ctx))
    );
  }),

  http.get(
    `${base}/conversations/:conversation_id`,
    async ({ request, params }) => {
      await delay(80);
      return withCtx(request, (ctx) => {
        const messages = mockStore.getConversationMessages(
          ctx,
          String(params.conversation_id)
        );
        if (!messages) {
          return errorJson(
            404,
            "CONVERSATION_NOT_FOUND",
            "Không tìm thấy lịch sử hội thoại."
          );
        }
        return HttpResponse.json(messages);
      });
    }
  ),

  http.post(`${base}/issues`, async ({ request }) => {
    await delay(280);
    const body = (await request.json()) as CreateIssueRequestBody;
    return withCtx(request, (ctx) =>
      result(mockStore.createIssueFromMessage(ctx, body.message_id), 201)
    );
  }),

  http.get(`${base}/issues`, async ({ request }) => {
    await delay(100);
    const url = new URL(request.url);
    return withCtx(request, (ctx) =>
      HttpResponse.json(
        mockStore.listIssues(
          ctx,
          url.searchParams.get("competition_id") || "",
          url.searchParams.get("status") || ""
        )
      )
    );
  }),

  http.get(`${base}/issues/:issue_id`, async ({ request, params }) => {
    await delay(80);
    return withCtx(request, (ctx) => {
      const issue = mockStore.getIssue(ctx, String(params.issue_id));
      if (!issue) {
        return errorJson(404, "ISSUE_NOT_FOUND", "Không tìm thấy vấn đề này.");
      }
      return HttpResponse.json(issue);
    });
  }),

  http.post(`${base}/issues/:issue_id/follow`, async ({ request, params }) => {
    await delay(200);
    return withCtx(request, (ctx) =>
      result(mockStore.followIssue(ctx, String(params.issue_id)))
    );
  }),

  http.patch(`${base}/issues/:issue_id/status`, async ({ request, params }) => {
    await delay(220);
    return withCtx(request, (ctx) =>
      result(mockStore.markUnderReview(ctx, String(params.issue_id)))
    );
  }),

  http.post(`${base}/issues/:issue_id/resolve`, async ({ request, params }) => {
    await delay(320);
    const body = (await request.json()) as ResolveIssueBody;
    return withCtx(request, (ctx) =>
      result(mockStore.resolveIssue(ctx, String(params.issue_id), body))
    );
  }),

  http.post(`${base}/issues/:issue_id/reject`, async ({ request, params }) => {
    await delay(260);
    const body = (await request.json()) as RejectIssueBody;
    return withCtx(request, (ctx) =>
      result(mockStore.rejectIssue(ctx, String(params.issue_id), body.reason))
    );
  }),

  http.get(`${base}/notifications`, async ({ request }) => {
    await delay(80);
    return withCtx(request, (ctx) =>
      HttpResponse.json(mockStore.listNotifications(ctx))
    );
  }),

  http.patch(
    `${base}/notifications/:notification_id/read`,
    async ({ request, params }) => {
      await delay(100);
      return withCtx(request, (ctx) => {
        const updated = mockStore.markNotificationRead(
          ctx,
          String(params.notification_id)
        );
        if (!updated) {
          return errorJson(404, "NOTIFICATION_NOT_FOUND", "Không tìm thấy thông báo.");
        }
        return HttpResponse.json(updated);
      });
    }
  ),

  http.post(`${base}/demo/session`, async () => {
    await delay(120);
    return HttpResponse.json({ session_id: mockStore.createSessionId() });
  }),

  // Resets ONLY the caller's session; legacy (no header) is refused.
  http.post(`${base}/demo/reset`, async ({ request }) => {
    await delay(180);
    return withCtx(request, (ctx) => {
      if (ctx.session === "legacy") {
        return errorJson(400, "session_required", "Cần mã phiên demo để reset.");
      }
      mockStore.reset(ctx.session);
      return HttpResponse.json({ ok: true });
    });
  }),
];
