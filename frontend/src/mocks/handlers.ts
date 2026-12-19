import { delay, http, HttpResponse } from "msw";
import { API_BASE_URL } from "@/lib/constants";
import type {
  ChatRequestBody,
  CreateIssueRequestBody,
  DemoUserRole,
  RejectIssueBody,
  ResolveIssueBody,
} from "@/types/api";
import { mockStore } from "./storage";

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

export const handlers = [
  // GET /health
  http.get(`${base}/health`, async () => {
    return HttpResponse.json({ status: "ok" });
  }),

  // GET /competitions?q=&page=1&page_size=10
  http.get(`${base}/competitions`, async ({ request }) => {
    await delay(120);
    const url = new URL(request.url);
    const q = url.searchParams.get("q") || "";
    const page = Number(url.searchParams.get("page") || "1");
    const pageSize = Number(url.searchParams.get("page_size") || "10");
    return HttpResponse.json(mockStore.listCompetitions(q, page, pageSize));
  }),

  // GET /competitions/{competition_id}
  http.get(`${base}/competitions/:competition_id`, async ({ params }) => {
    await delay(100);
    const comp = mockStore.getCompetition(String(params.competition_id));
    if (!comp) {
      return errorJson(404, "COMPETITION_NOT_FOUND", "Không tìm thấy cuộc thi.");
    }
    return HttpResponse.json(comp);
  }),

  // POST /chat
  http.post(`${base}/chat`, async ({ request }) => {
    await delay(550);
    const user = getDemoUser(request);
    const body = (await request.json()) as ChatRequestBody;
    const result = mockStore.sendChat(user, body);
    if (result.error) {
      return errorJson(
        result.error.status,
        result.error.code,
        result.error.message
      );
    }
    return HttpResponse.json(result.data);
  }),

  // GET /conversations
  http.get(`${base}/conversations`, async ({ request }) => {
    await delay(80);
    const user = getDemoUser(request);
    return HttpResponse.json(mockStore.listConversations(user));
  }),

  // GET /conversations/{conversation_id}
  http.get(
    `${base}/conversations/:conversation_id`,
    async ({ request, params }) => {
      await delay(80);
      const user = getDemoUser(request);
      const messages = mockStore.getConversationMessages(
        user,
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
    }
  ),

  // POST /issues
  http.post(`${base}/issues`, async ({ request }) => {
    await delay(280);
    const user = getDemoUser(request);
    const body = (await request.json()) as CreateIssueRequestBody;
    const result = mockStore.createIssueFromMessage(user, body.message_id);
    if (result.error) {
      return errorJson(
        result.error.status,
        result.error.code,
        result.error.message
      );
    }
    return HttpResponse.json(result.data, { status: 201 });
  }),

  // GET /issues?competition_id=&status=
  http.get(`${base}/issues`, async ({ request }) => {
    await delay(100);
    const url = new URL(request.url);
    const competitionId = url.searchParams.get("competition_id") || "";
    const status = url.searchParams.get("status") || "";
    return HttpResponse.json(mockStore.listIssues(competitionId, status));
  }),

  // GET /issues/{issue_id}
  http.get(`${base}/issues/:issue_id`, async ({ params }) => {
    await delay(80);
    const issue = mockStore.getIssue(String(params.issue_id));
    if (!issue) {
      return errorJson(404, "ISSUE_NOT_FOUND", "Không tìm thấy vấn đề này.");
    }
    return HttpResponse.json(issue);
  }),

  // POST /issues/{issue_id}/follow
  http.post(`${base}/issues/:issue_id/follow`, async ({ request, params }) => {
    await delay(200);
    const user = getDemoUser(request);
    const result = mockStore.followIssue(user, String(params.issue_id));
    if (result.error) {
      return errorJson(
        result.error.status,
        result.error.code,
        result.error.message
      );
    }
    return HttpResponse.json(result.data);
  }),

  // PATCH /issues/{issue_id}/status
  http.patch(`${base}/issues/:issue_id/status`, async ({ params }) => {
    await delay(220);
    const result = mockStore.markUnderReview(String(params.issue_id));
    if (result.error) {
      return errorJson(
        result.error.status,
        result.error.code,
        result.error.message
      );
    }
    return HttpResponse.json(result.data);
  }),

  // POST /issues/{issue_id}/resolve
  http.post(`${base}/issues/:issue_id/resolve`, async ({ request, params }) => {
    await delay(320);
    const body = (await request.json()) as ResolveIssueBody;
    const result = mockStore.resolveIssue(String(params.issue_id), body);
    if (result.error) {
      return errorJson(
        result.error.status,
        result.error.code,
        result.error.message
      );
    }
    return HttpResponse.json(result.data);
  }),

  // POST /issues/{issue_id}/reject
  http.post(`${base}/issues/:issue_id/reject`, async ({ request, params }) => {
    await delay(260);
    const body = (await request.json()) as RejectIssueBody;
    const result = mockStore.rejectIssue(String(params.issue_id), body.reason);
    if (result.error) {
      return errorJson(
        result.error.status,
        result.error.code,
        result.error.message
      );
    }
    return HttpResponse.json(result.data);
  }),

  // GET /notifications
  http.get(`${base}/notifications`, async ({ request }) => {
    await delay(80);
    const user = getDemoUser(request);
    return HttpResponse.json(mockStore.listNotifications(user));
  }),

  // PATCH /notifications/{notification_id}/read
  http.patch(
    `${base}/notifications/:notification_id/read`,
    async ({ request, params }) => {
      await delay(100);
      const user = getDemoUser(request);
      const updated = mockStore.markNotificationRead(
        user,
        String(params.notification_id)
      );
      if (!updated) {
        return errorJson(
          404,
          "NOTIFICATION_NOT_FOUND",
          "Không tìm thấy thông báo."
        );
      }
      return HttpResponse.json(updated);
    }
  ),

  // POST /demo/reset
  http.post(`${base}/demo/reset`, async () => {
    await delay(180);
    mockStore.reset();
    return HttpResponse.json({ ok: true });
  }),
];
