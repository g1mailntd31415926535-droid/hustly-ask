/**
 * MSW mock backend (optional, NEXT_PUBLIC_USE_MOCKS=true) — follows CONTRACT_V2.
 *
 * - Data is namespaced per demo session (X-Demo-Session); missing header →
 *   "legacy". Each session lives under its own localStorage key, so resetting
 *   one never touches another.
 * - Issues are grouped by a NARROW scope (e.g. "submission.required_files"),
 *   never by a broad topic. A message is "verified" only when an issue with the
 *   SAME scope was resolved by the Organizer in the SAME session.
 * - Joining a group is always explicit (POST /issues); chatting never adds a
 *   private question to a group by itself.
 * This is a mock for UI work; the FastAPI backend remains the source of truth.
 */
import competitionsRaw from "@/data/competitions.json";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { formatDateVN } from "@/lib/date";
import type {
  AnswerHistoryEntry,
  ChatBasis,
  ChatResponse,
  Competition,
  CompetitionCorrection,
  Conversation,
  DemoUserRole,
  Issue,
  Message,
  Notification,
  Source,
} from "@/types/api";
import { classifyQuestion, HACK_SOURCES } from "./knowledge-base";

const STORAGE_PREFIX = "hustly_ask_mock_db_v2:";

export interface MockCtx {
  session: string;
  user: DemoUserRole;
}

type MockResult<T> = {
  error?: { status: number; code: string; message: string };
  data?: T;
};

interface InternalIssue extends Issue {
  scope: string;
  scope_label: string;
  asked_by_users: string[];
  followers: string[];
  attached_message_ids: string[];
  notified_users: string[];
  linked_conversations: Partial<Record<DemoUserRole, string>>;
  rejected_reason?: string | null;
}

interface InternalConversation extends Conversation {
  owner: DemoUserRole;
}

interface InternalMessage extends Message {
  conversation_id: string;
  owner: DemoUserRole;
  scope?: string | null;
  competition_id: string | null;
  user_question?: string;
  issue_id?: string | null;
}

interface InternalNotification extends Notification {
  recipient: DemoUserRole;
}

interface MockDatabase {
  issues: InternalIssue[];
  conversations: InternalConversation[];
  messages: InternalMessage[];
  notifications: InternalNotification[];
  seq: number;
}

export const ALL_COMPETITIONS: Competition[] =
  competitionsRaw as Competition[];

/* ------------------------------------------------------------------ */
/* Scope catalogue (mock knowledge of HACK@HUSTLY)                      */
/* ------------------------------------------------------------------ */

interface ScopeMeta {
  label: string;
  round: string | null;
  title: string;
  decision_brief: string;
  suggested_answer: string | null;
  sources: Source[];
  category: string;
}

const SCOPES: Record<string, ScopeMeta> = {
  "submission.required_files": {
    label: "Hồ sơ cần nộp (Build Phase)",
    round: "Build Phase",
    title: "Build Phase cần nộp những gì: Founder memo + video hay thêm pitch deck?",
    decision_brief:
      "Hướng dẫn hồ sơ trong Booklet Final yêu cầu thư mục Drive đúng 2 file (Founder memo + video), còn mô tả vòng Build Phase trên trang thi nhắc pitch deck tối đa 10 slide. BTC cần chốt bộ hồ sơ hợp lệ duy nhất.",
    suggested_answer:
      "Hồ sơ Build Phase là 01 thư mục Google Drive có đúng 2 file: Founder memo (tối đa 1 trang A4, dòng đầu ghi link prototype và repo nếu có) và video demo tối đa 3 phút. Đặt tên thư mục TÊNĐỘI_HACK@HUSTLY_2026, bật quyền xem qua link và dán link thư mục qua form Hustly. Không cần nộp pitch deck.",
    sources: [HACK_SOURCES.booklet_p5_submission, HACK_SOURCES.build_phase_submission],
    category: "Submission",
  },
  "submission.edit_after_submit": {
    label: "Sửa link / nộp lại sau khi đã nộp",
    round: "Build Phase",
    title: "Có được sửa link Drive hoặc nộp lại hồ sơ sau lần nộp đầu không?",
    decision_brief:
      "Nguồn hiện có không nói về việc sửa link hay nộp lại sau khi đã nộp. BTC cần cho biết có được sửa không, và tới mốc nào.",
    suggested_answer: null,
    sources: [HACK_SOURCES.booklet_p5_submission],
    category: "Submission",
  },
  "submission.penalty": {
    label: "Hình phạt / trừ điểm",
    round: "Build Phase",
    title: "Vượt giới hạn hồ sơ (số slide, nộp muộn) có bị trừ điểm không?",
    decision_brief:
      "Nguồn hiện có không nêu mức trừ điểm. BTC cần nói rõ có chế tài hay không.",
    suggested_answer: null,
    sources: [HACK_SOURCES.booklet_p5_submission, HACK_SOURCES.build_phase_submission],
    category: "Submission",
  },
};

const DEADLINE_HISTORY: AnswerHistoryEntry[] = [
  {
    label: "Hạn nộp bài",
    previous_value: "23:59 ngày 19/12/2026",
    previous_source: "Booklet (bản 16/12) • tr. 6, 10",
    current_value: "21:00 ngày 19/12/2026",
    current_source:
      "Booklet Final • tr. 6, 10; Thông báo IMPORTANT DATES 17/12",
    note: "Bản trước ghi 23:59, đã đính chính",
  },
];

/* ------------------------------------------------------------------ */
/* Persistence per session                                              */
/* ------------------------------------------------------------------ */

function emptyDb(): MockDatabase {
  return { seq: 100, issues: [], conversations: [], messages: [], notifications: [] };
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

const memoryDbs = new Map<string, MockDatabase>();

function loadDb(session: string): MockDatabase {
  if (!isBrowser()) {
    if (!memoryDbs.has(session)) memoryDbs.set(session, emptyDb());
    return memoryDbs.get(session)!;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + session);
    return raw ? (JSON.parse(raw) as MockDatabase) : emptyDb();
  } catch {
    return emptyDb();
  }
}

function saveDb(session: string, db: MockDatabase): void {
  if (!isBrowser()) {
    memoryDbs.set(session, db);
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_PREFIX + session, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

function nextId(db: MockDatabase, prefix: string): string {
  db.seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${db.seq}`;
}

/* ------------------------------------------------------------------ */
/* Public mappers                                                       */
/* ------------------------------------------------------------------ */

function toPublicIssue(issue: InternalIssue): Issue {
  return {
    id: issue.id,
    competition_id: issue.competition_id,
    title: issue.title,
    summary: issue.summary,
    category: issue.category,
    status: issue.status,
    priority: issue.priority,
    unique_user_count: issue.asked_by_users.length,
    message_count: issue.attached_message_ids.length,
    follower_count: issue.followers.length,
    related_questions: [...issue.related_questions],
    sources: [...issue.sources],
    suggested_answer: issue.suggested_answer,
    official_answer: issue.official_answer,
    created_at: issue.created_at,
    updated_at: issue.updated_at,
    resolved_at: issue.resolved_at,
    scope: issue.scope,
    scope_label: issue.scope_label,
    decision_brief: issue.decision_brief ?? null,
    question_count: issue.attached_message_ids.length,
  };
}

function pendingText(issue: Issue, user: DemoUserRole, raw: InternalIssue): string {
  const following = raw.followers.includes(user);
  const asked = raw.asked_by_users.includes(user);
  const state =
    issue.status === "under_review" ? "BTC đang xem" : "Đã gửi, BTC chưa mở";
  return `**Chưa có kết luận từ BTC** cho “${raw.scope_label}”. Trạng thái: ${state}. ${issue.unique_user_count} người đã hỏi, ${issue.follower_count} người theo dõi.${
    following
      ? asked
        ? " Câu hỏi của bạn đã nằm trong nhóm, bạn đang theo dõi."
        : " Bạn đang theo dõi (câu hỏi của bạn chưa được thêm vào nhóm)."
      : ""
  }`;
}

function toPublicMessage(
  msg: InternalMessage,
  db: MockDatabase,
  user: DemoUserRole
): Message {
  let response = msg.response;
  const issueId = msg.issue_id || response?.issue?.id;
  if (response && issueId) {
    const latest = db.issues.find((i) => i.id === issueId);
    if (latest) {
      const pub = toPublicIssue(latest);
      const sameScope = msg.scope === latest.scope;
      if (latest.status === "resolved" && latest.official_answer && sameScope) {
        response = {
          ...response,
          type: "verified",
          basis: "btc_verified",
          answer: latest.official_answer,
          verified_scope_label: latest.scope_label,
          unanswered_parts: [],
          recommended_action: null,
          issue: pub,
        };
      } else if (latest.status === "rejected") {
        response = {
          ...response,
          type: "insufficient_information",
          basis: "none",
          verified_scope_label: null,
          answer: `BTC đã từ chối yêu cầu này${
            latest.rejected_reason ? `: ${latest.rejected_reason}` : ""
          }. Chưa có kết luận chính thức cho “${latest.scope_label}”.`,
          issue: pub,
        };
      } else if (latest.status === "pending" || latest.status === "under_review") {
        response = {
          ...response,
          type: "pending_verification",
          verified_scope_label: null,
          answer: pendingText(pub, user, latest),
          issue: pub,
        };
      } else {
        response = { ...response, verified_scope_label: null, issue: pub };
      }
    }
  }
  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    response,
    created_at: msg.created_at,
  };
}

function toPublicNotification(n: InternalNotification): Notification {
  return {
    id: n.id,
    title: n.title,
    body: n.body,
    issue_id: n.issue_id,
    conversation_id: n.conversation_id,
    is_read: n.is_read,
    created_at: n.created_at,
  };
}

function hackComp(): Competition | null {
  return ALL_COMPETITIONS.find((c) => c.id === HACK_HUSTLY_ID) || null;
}

function base(
  msgId: string,
  convId: string,
  competitionId: string | null,
  partial: Partial<ChatResponse> & {
    type: ChatResponse["type"];
    answer: string;
    basis: ChatBasis;
  }
): ChatResponse {
  return {
    message_id: msgId,
    conversation_id: convId,
    competition_id: competitionId,
    sources: [],
    recommended_action: null,
    issue: null,
    scope: null,
    scope_label: null,
    verified_scope_label: null,
    history: [],
    unanswered_parts: [],
    ...partial,
  };
}

/** Find the session's issue for a narrow scope (open or resolved, not rejected). */
function findScopedIssue(db: MockDatabase, competitionId: string, scope: string) {
  return db.issues.find(
    (i) =>
      i.competition_id === competitionId &&
      i.scope === scope &&
      i.status !== "rejected"
  );
}

/* ------------------------------------------------------------------ */
/* Store                                                                */
/* ------------------------------------------------------------------ */

export const mockStore = {
  createSessionId(): string {
    const alphabet =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const bytes = new Uint8Array(20);
    crypto.getRandomValues(bytes);
    let out = "s_";
    for (const b of bytes) out += alphabet[b % alphabet.length];
    return out;
  },

  reset(session: string): void {
    if (isBrowser()) window.localStorage.removeItem(STORAGE_PREFIX + session);
    memoryDbs.delete(session);
  },

  listCompetitions(q: string, page: number, pageSize: number) {
    const query = q.trim().toLowerCase();
    const filtered = query
      ? ALL_COMPETITIONS.filter((c) => {
          return (
            c.name.toLowerCase().includes(query) ||
            c.host_name.toLowerCase().includes(query) ||
            c.description.toLowerCase().includes(query) ||
            c.type.toLowerCase().includes(query) ||
            c.categories.some((cat) => cat.toLowerCase().includes(query)) ||
            (c.location && c.location.toLowerCase().includes(query))
          );
        })
      : ALL_COMPETITIONS;

    const safePage = Math.max(1, page);
    const safeSize = Math.max(1, Math.min(250, pageSize));
    const start = (safePage - 1) * safeSize;
    return {
      items: filtered.slice(start, start + safeSize),
      total: filtered.length,
      page: safePage,
      page_size: safeSize,
    };
  },

  getCompetition(id: string): Competition | null {
    return ALL_COMPETITIONS.find((c) => c.id === id) || null;
  },

  listCorrections(ctx: MockCtx, competitionId: string): CompetitionCorrection[] {
    const db = loadDb(ctx.session);
    return db.issues
      .filter(
        (i) =>
          i.competition_id === competitionId &&
          i.status === "resolved" &&
          i.official_answer
      )
      .map((i) => ({
        id: `corr-${i.id}`,
        scope: i.scope,
        scope_label: i.scope_label,
        round_name: SCOPES[i.scope]?.round ?? null,
        conclusion: i.official_answer!,
        resolved_at: i.resolved_at || i.updated_at,
        organizer_label: "BTC (vai mô phỏng)",
        source_titles: i.sources.map((s) => s.title),
        status: "current" as const,
        previous: [],
      }));
  },

  listConversations(ctx: MockCtx): Conversation[] {
    const db = loadDb(ctx.session);
    return db.conversations
      .filter((c) => c.owner === ctx.user)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .map((c) => ({
        id: c.id,
        title: c.title,
        competition_id: c.competition_id,
        updated_at: c.updated_at,
      }));
  },

  getConversationMessages(ctx: MockCtx, conversationId: string): Message[] | null {
    const db = loadDb(ctx.session);
    const conv = db.conversations.find(
      (c) => c.id === conversationId && c.owner === ctx.user
    );
    if (!conv) return null;
    return db.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((m) => toPublicMessage(m, db, ctx.user));
  },

  sendChat(
    ctx: MockCtx,
    body: { competition_id: string | null; conversation_id: string | null; message: string }
  ): MockResult<ChatResponse> {
    const text = body.message.trim();
    if (!text) {
      return {
        error: { status: 400, code: "EMPTY_MESSAGE", message: "Vui lòng nhập câu hỏi trước khi gửi." },
      };
    }

    const { topic, matchedCompetition } = classifyQuestion(
      text,
      body.competition_id,
      ALL_COMPETITIONS
    );

    if (topic === "simulate_error") {
      return {
        error: {
          status: 503,
          code: "AI_SERVICE_UNAVAILABLE",
          message:
            "Hustly Ask (mock) đang mô phỏng lỗi máy chủ. Câu hỏi của bạn đã được giữ lại — bấm Thử lại.",
        },
      };
    }

    const db = loadDb(ctx.session);
    const nowIso = new Date().toISOString();
    const effectiveCompetitionId = body.competition_id || matchedCompetition?.id || null;

    let conv = body.conversation_id
      ? db.conversations.find((c) => c.id === body.conversation_id && c.owner === ctx.user)
      : undefined;
    if (!conv) {
      conv = {
        id: nextId(db, "conv"),
        owner: ctx.user,
        title: text.length > 58 ? `${text.slice(0, 58)}…` : text,
        competition_id: effectiveCompetitionId,
        updated_at: nowIso,
      };
      db.conversations.push(conv);
    } else {
      conv.updated_at = nowIso;
    }

    db.messages.push({
      id: nextId(db, "msg-u"),
      conversation_id: conv.id,
      owner: ctx.user,
      role: "user",
      content: text,
      response: null,
      competition_id: effectiveCompetitionId,
      created_at: nowIso,
    });

    const mid = nextId(db, "msg-a");
    const cid = conv.id;
    let resp: ChatResponse | undefined;
    let scope: string | null = null;

    /** Generic grouped-scope answer: verified / pending / fallback. */
    const scoped = (
      scopeKey: string,
      fallback: () => ChatResponse
    ): ChatResponse => {
      scope = scopeKey;
      const meta = SCOPES[scopeKey];
      const existing = findScopedIssue(db, HACK_HUSTLY_ID, scopeKey);
      if (existing && existing.status === "resolved" && existing.official_answer) {
        return base(mid, cid, HACK_HUSTLY_ID, {
          type: "verified",
          basis: "btc_verified",
          answer: existing.official_answer,
          sources: existing.sources,
          scope: scopeKey,
          scope_label: meta.label,
          verified_scope_label: meta.label,
          issue: toPublicIssue(existing),
        });
      }
      if (existing) {
        const pub = toPublicIssue(existing);
        return base(mid, cid, HACK_HUSTLY_ID, {
          type: "pending_verification",
          basis: "none",
          answer: pendingText(pub, ctx.user, existing),
          sources: existing.sources,
          scope: scopeKey,
          scope_label: meta.label,
          recommended_action:
            "Bấm “Thêm câu hỏi của tôi vào nhóm & theo dõi” nếu bạn muốn BTC thấy câu hỏi này, hoặc “Chỉ nhận thông báo”.",
          issue: pub,
        });
      }
      return fallback();
    };

    switch (topic) {
      case "hack_deadline":
        scope = "due.build";
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "official_notice",
          answer:
            "Hạn nộp bài Build Phase là **21:00 ngày 19/12/2026** (giờ Việt Nam). Đây là mốc nộp bài, khác với hạn đăng ký đã đóng lúc 20:00 ngày 13/12.",
          sources: [HACK_SOURCES.booklet_final_p6_deadline, HACK_SOURCES.update_1712_dates, HACK_SOURCES.build_phase_settings],
          scope: "due.build",
          scope_label: "Hạn nộp bài (Build Phase)",
          history: DEADLINE_HISTORY,
          recommended_action: "Nộp sớm trước 21:00 và kiểm tra lại quyền xem của link Drive.",
        });
        break;
      case "hack_late":
        scope = "due.build";
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "official_notice",
          answer:
            "**Không kịp nếu là 22h ngày 19/12**: hạn nộp bài Build Phase là 21:00 ngày 19/12/2026 (giờ Việt Nam). Mốc 23:59 trong bản booklet cũ đã được đính chính, đừng chờ tới mốc đó.",
          sources: [HACK_SOURCES.booklet_final_p6_deadline, HACK_SOURCES.update_1712_dates],
          scope: "due.build",
          scope_label: "Hạn nộp bài (Build Phase)",
          history: DEADLINE_HISTORY,
          unanswered_parts: ["Ngoại lệ nộp trễ hoặc mức trừ điểm khi nộp muộn"],
          recommended_action: "Nếu đội bạn chưa nộp, hãy nộp ngay; ngoại lệ chỉ BTC mới quyết định được.",
        });
        break;
      case "hack_submission":
        resp = scoped("submission.required_files", () =>
          base(mid, cid, HACK_HUSTLY_ID, {
            type: "conflict",
            basis: "source",
            answer:
              "**Chưa chắc chắn.** Booklet Final yêu cầu thư mục Drive gồm **Founder memo + video demo**, còn mô tả vòng Build Phase lại nhắc **pitch deck tối đa 10 slide**. Hai nguồn đang khác nhau về hồ sơ cần nộp.",
            sources: SCOPES["submission.required_files"].sources,
            scope: "submission.required_files",
            scope_label: SCOPES["submission.required_files"].label,
            recommended_action:
              "Chuẩn bị Founder memo và video theo Booklet Final; gửi câu hỏi để BTC chốt có cần pitch deck không.",
          })
        );
        break;
      case "hack_edit_after_submit":
        resp = scoped("submission.edit_after_submit", () =>
          base(mid, cid, HACK_HUSTLY_ID, {
            type: "insufficient_information",
            basis: "none",
            answer:
              "**Mình chưa tìm thấy nguồn nói về việc sửa link hay nộp lại sau khi đã nộp.** Hướng dẫn hồ sơ chỉ nói cách nộp lần đầu, nên mình không suy ra được câu trả lời.",
            sources: SCOPES["submission.edit_after_submit"].sources,
            scope: "submission.edit_after_submit",
            scope_label: SCOPES["submission.edit_after_submit"].label,
            recommended_action: "Gửi câu hỏi để BTC trả lời riêng về việc sửa link.",
          })
        );
        break;
      case "hack_penalty":
        resp = scoped("submission.penalty", () =>
          base(mid, cid, HACK_HUSTLY_ID, {
            type: "insufficient_information",
            basis: "none",
            answer:
              "**Chưa có nguồn về mức trừ điểm.** Phần đã biết: mô tả vòng Build Phase nhắc pitch deck tối đa 10 slide, nhưng hướng dẫn hồ sơ trong Booklet Final chỉ yêu cầu Founder memo + video.",
            sources: SCOPES["submission.penalty"].sources,
            scope: "submission.penalty",
            scope_label: SCOPES["submission.penalty"].label,
            unanswered_parts: ["Có bị trừ điểm khi vượt giới hạn hay nộp muộn không"],
            recommended_action: "Gửi câu hỏi để BTC nói rõ có chế tài hay không.",
          })
        );
        break;
      case "hack_team_size": {
        const asksFour = /\b4\s*nguoi|bon nguoi|4 thanh vien|4 people/.test(
          text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
        );
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "source",
          answer: asksFour
            ? "**Không hợp lệ.** Mỗi đội HACK@HUSTLY có 2–3 thành viên, mỗi người chỉ ở một đội."
            : "Mỗi đội HACK@HUSTLY gồm **2–3 thành viên**, mỗi người chỉ thuộc 1 đội.",
          sources: [HACK_SOURCES.booklet_team_size],
          scope: "team.size",
          scope_label: "Quy mô đội",
          recommended_action: asksFour ? "Tách thành đội 2–3 người trước khi nộp bài." : null,
        });
        break;
      }
      case "hack_coding":
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "source",
          answer:
            "**Không bắt buộc biết lập trình.** Đội được dùng mọi công cụ, kể cả AI, low-code, no-code. Nếu có viết code, code phải làm trong thời gian hackathon.",
          sources: [HACK_SOURCES.build_phase_rules_coding, HACK_SOURCES.booklet_p8_tools],
          scope: "rules.tools",
          scope_label: "Công cụ được dùng",
          recommended_action: "Ghép với một bạn có thể dựng prototype bằng công cụ no-code hoặc AI.",
        });
        break;
      case "hack_prizes":
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "source",
          answer:
            "Giải Nhất 2.000.000 VND, Nhì 1.000.000 VND, Ba 500.000 VND; mọi đội tham gia nhận chứng nhận và góp ý từ giám khảo.",
          sources: [HACK_SOURCES.prizes_official],
          scope: "prizes",
          scope_label: "Giải thưởng",
        });
        break;
      case "hack_demo_day":
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "official_notice",
          answer:
            "Top 8 công bố lúc 12:00 ngày 20/12/2026; Demo Day 15:00 cùng ngày trên Discord (Chat room 1).",
          sources: [HACK_SOURCES.demo_day_settings, HACK_SOURCES.update_1712_dates],
          scope: "demo_day",
          scope_label: "Demo Day",
        });
        break;
      case "hack_discord":
        resp = base(mid, cid, HACK_HUSTLY_ID, {
          type: "answered",
          basis: "official_notice",
          answer: "Link Discord mới nhất trong thông báo 17/12 là https://discord.gg/PN4sQfxEW.",
          sources: [HACK_SOURCES.discord_latest_update],
          scope: "comms.discord",
          scope_label: "Kênh Discord",
        });
        break;
      case "general_open_hackathons": {
        const openComps = ALL_COMPETITIONS.filter(
          (c) => c.status === "Open" || c.status === "Ongoing"
        ).slice(0, 5);
        resp = base(mid, cid, null, {
          type: "answered",
          basis: "source",
          answer:
            `Một số cuộc thi đang mở hoặc đang diễn ra trên Hustly:\n\n` +
            openComps
              .map(
                (c) =>
                  `- **${c.name}** (${c.type} · ${c.status})${
                    c.registration_deadline ? ` · Hạn ĐK: ${formatDateVN(c.registration_deadline)}` : ""
                  }`
              )
              .join("\n"),
          sources: [
            {
              id: "src-hustly-catalog",
              title: "Danh mục cuộc thi công khai — Hustlyspace",
              type: "catalog",
              url: null,
              page: null,
              excerpt: `Snapshot ${ALL_COMPETITIONS.length} cuộc thi.`,
              value: null,
              updated_at: null,
            },
          ],
          recommended_action: "Chọn một cuộc thi ở tiêu đề phía trên để hỏi chi tiết.",
        });
        break;
      }
      case "general_competition_lookup":
        if (matchedCompetition) {
          const mc = matchedCompetition;
          resp = base(mid, cid, mc.id, {
            type: "answered",
            basis: "source",
            answer: `**${mc.name}** · ${mc.status} (${mc.type}) · Hạn đăng ký: ${
              mc.registration_deadline ? formatDateVN(mc.registration_deadline) : "chưa công bố"
            } · Đội: ${
              mc.min_team_size && mc.max_team_size
                ? `${mc.min_team_size}–${mc.max_team_size} người`
                : "theo thể lệ BTC"
            }.`,
            sources: [
              {
                id: `src-comp-${mc.id.slice(0, 8)}`,
                title: `Trang cuộc thi — ${mc.name}`,
                type: "competition_settings",
                url: mc.registration_url || null,
                page: null,
                excerpt: mc.description.slice(0, 220),
                value: null,
                updated_at: null,
              },
            ],
          });
          break;
        }
        resp = undefined;
        break;
      default:
        resp = undefined;
    }

    if (!resp) {
      scope = `other.${mid}`;
      resp = base(mid, cid, effectiveCompetitionId || hackComp()?.id || null, {
        type: "insufficient_information",
        basis: "none",
        answer:
          "**Mình chưa tìm thấy thông tin này** trong trang cuộc thi, booklet và các thông báo hiện có, nên không trả lời để tránh đoán.",
        sources: [HACK_SOURCES.build_phase_settings, HACK_SOURCES.update_1712_dates],
        scope,
        scope_label: "Câu hỏi khác",
        recommended_action: "Gửi câu hỏi tới BTC; bạn sẽ nhận thông báo khi có câu trả lời.",
      });
    }

    db.messages.push({
      id: mid,
      conversation_id: cid,
      owner: ctx.user,
      role: "assistant",
      content: resp.answer,
      response: resp,
      scope,
      competition_id: resp.competition_id,
      user_question: text,
      issue_id: resp.issue?.id ?? null,
      created_at: new Date(Date.now() + 20).toISOString(),
    });
    saveDb(ctx.session, db);
    return { data: resp };
  },

  /**
   * Explicit "send to BTC" / "add my question to the group & follow".
   * Idempotent per message: retries and double clicks never inflate counts.
   */
  createIssueFromMessage(ctx: MockCtx, messageId: string): MockResult<Issue> {
    const db = loadDb(ctx.session);
    const msg = db.messages.find(
      (m) => m.id === messageId && m.owner === ctx.user && m.role === "assistant"
    );
    if (!msg || !msg.scope) {
      return {
        error: { status: 404, code: "MESSAGE_NOT_FOUND", message: "Không tìm thấy tin nhắn để gửi BTC." },
      };
    }
    const nowIso = new Date().toISOString();
    const compId = msg.competition_id || HACK_HUSTLY_ID;
    const question = msg.user_question || msg.content;
    const meta = SCOPES[msg.scope];

    let issue = db.issues.find(
      (i) =>
        i.competition_id === compId &&
        i.scope === msg.scope &&
        (i.status === "pending" || i.status === "under_review")
    );

    if (!issue) {
      if (findScopedIssue(db, compId, msg.scope)?.status === "resolved") {
        return {
          error: { status: 409, code: "ALREADY_RESOLVED", message: "BTC đã trả lời đúng phạm vi này." },
        };
      }
      issue = {
        id: nextId(db, "issue"),
        competition_id: compId,
        scope: msg.scope,
        scope_label: meta?.label ?? "Câu hỏi khác",
        title: meta?.title ?? (question.length > 90 ? `${question.slice(0, 90)}…` : question),
        summary:
          meta?.decision_brief ??
          "Thí sinh hỏi điều chưa có trong tài liệu công khai. Cần BTC trả lời chính thức.",
        decision_brief: meta?.decision_brief ?? "Nguồn hiện có không trả lời câu hỏi này. BTC cần trả lời hoặc từ chối nếu ngoài phạm vi.",
        category: meta?.category ?? "General Inquiry",
        status: "pending",
        priority: meta ? "high" : "medium",
        unique_user_count: 0,
        message_count: 0,
        follower_count: 0,
        asked_by_users: [],
        followers: [],
        attached_message_ids: [],
        notified_users: [],
        linked_conversations: {},
        related_questions: [],
        sources: meta?.sources ?? msg.response?.sources ?? [],
        suggested_answer: meta?.suggested_answer ?? null,
        official_answer: null,
        created_at: nowIso,
        updated_at: nowIso,
        resolved_at: null,
      };
      db.issues.unshift(issue);
      db.notifications.unshift({
        id: nextId(db, "notif"),
        recipient: "organizer",
        title: `Yêu cầu mới: ${issue.scope_label}`,
        body: issue.title,
        issue_id: issue.id,
        conversation_id: null,
        is_read: false,
        created_at: nowIso,
      });
    }

    const firstTimeForUser = !issue.followers.includes(ctx.user);
    if (!issue.attached_message_ids.includes(msg.id)) {
      issue.attached_message_ids.push(msg.id);
      issue.related_questions.push(question);
      issue.updated_at = nowIso;
    }
    if (!issue.asked_by_users.includes(ctx.user)) issue.asked_by_users.push(ctx.user);
    if (!issue.followers.includes(ctx.user)) issue.followers.push(ctx.user);
    issue.linked_conversations[ctx.user] = msg.conversation_id;
    msg.issue_id = issue.id;

    if (firstTimeForUser) {
      db.notifications.unshift({
        id: nextId(db, "notif"),
        recipient: ctx.user,
        title: "Đã gửi câu hỏi tới BTC",
        body: `“${issue.scope_label}” — bạn sẽ nhận thông báo khi BTC trả lời.`,
        issue_id: issue.id,
        conversation_id: msg.conversation_id,
        is_read: false,
        created_at: nowIso,
      });
    }

    saveDb(ctx.session, db);
    return { data: toPublicIssue(issue) };
  },

  listIssues(ctx: MockCtx, competitionId: string, status: string): Issue[] {
    const db = loadDb(ctx.session);
    return db.issues
      .filter((i) => {
        if (ctx.user !== "organizer" && !i.followers.includes(ctx.user)) return false;
        if (competitionId && i.competition_id !== competitionId) return false;
        if (status && i.status !== status) return false;
        return true;
      })
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .map(toPublicIssue);
  },

  getIssue(ctx: MockCtx, issueId: string): Issue | null {
    const db = loadDb(ctx.session);
    const issue = db.issues.find((i) => i.id === issueId);
    return issue ? toPublicIssue(issue) : null;
  },

  /** Notifications only — the user's question is NOT added to the group. */
  followIssue(ctx: MockCtx, issueId: string): MockResult<Issue> {
    const db = loadDb(ctx.session);
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return { error: { status: 404, code: "ISSUE_NOT_FOUND", message: "Không tìm thấy yêu cầu này." } };
    }
    if (!issue.followers.includes(ctx.user)) {
      const nowIso = new Date().toISOString();
      issue.followers.push(ctx.user);
      issue.updated_at = nowIso;
      const userConv = db.conversations
        .filter((c) => c.owner === ctx.user)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];
      if (userConv && !issue.linked_conversations[ctx.user]) {
        issue.linked_conversations[ctx.user] = userConv.id;
      }
      db.notifications.unshift({
        id: nextId(db, "notif"),
        recipient: ctx.user,
        title: "Đã đăng ký nhận thông báo",
        body: `Bạn sẽ được báo khi BTC trả lời “${issue.scope_label}”.`,
        issue_id: issue.id,
        conversation_id: issue.linked_conversations[ctx.user] || null,
        is_read: false,
        created_at: nowIso,
      });
    }
    saveDb(ctx.session, db);
    return { data: toPublicIssue(issue) };
  },

  markUnderReview(ctx: MockCtx, issueId: string): MockResult<Issue> {
    const db = loadDb(ctx.session);
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return { error: { status: 404, code: "ISSUE_NOT_FOUND", message: "Không tìm thấy yêu cầu." } };
    }
    if (issue.status === "pending") {
      issue.status = "under_review";
      issue.updated_at = new Date().toISOString();
    }
    saveDb(ctx.session, db);
    return { data: toPublicIssue(issue) };
  },

  resolveIssue(
    ctx: MockCtx,
    issueId: string,
    body: { official_answer: string; source_ids: string[] }
  ): MockResult<Issue> {
    const answer = body.official_answer.trim();
    if (!answer) {
      return {
        error: { status: 400, code: "INVALID_OFFICIAL_ANSWER", message: "Vui lòng nhập câu trả lời chính thức." },
      };
    }
    const db = loadDb(ctx.session);
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return { error: { status: 404, code: "ISSUE_NOT_FOUND", message: "Không tìm thấy yêu cầu." } };
    }
    if (issue.status === "resolved") {
      return { data: toPublicIssue(issue) }; // idempotent: no second notification
    }
    const nowIso = new Date().toISOString();
    issue.status = "resolved";
    issue.official_answer = answer;
    issue.resolved_at = nowIso;
    issue.updated_at = nowIso;
    if (Array.isArray(body.source_ids) && body.source_ids.length > 0) {
      const selected = issue.sources.filter((s) => body.source_ids.includes(s.id));
      if (selected.length > 0) issue.sources = selected;
    }
    for (const p of issue.followers as DemoUserRole[]) {
      if (issue.notified_users.includes(p)) continue;
      issue.notified_users.push(p);
      db.notifications.unshift({
        id: nextId(db, "notif"),
        recipient: p,
        title: `✓ BTC đã trả lời: ${issue.scope_label}`,
        body: answer,
        issue_id: issue.id,
        conversation_id: issue.linked_conversations[p] || null,
        is_read: false,
        created_at: nowIso,
      });
    }
    saveDb(ctx.session, db);
    return { data: toPublicIssue(issue) };
  },

  rejectIssue(ctx: MockCtx, issueId: string, reason: string): MockResult<Issue> {
    const trimmed = reason.trim();
    if (!trimmed) {
      return { error: { status: 400, code: "INVALID_REASON", message: "Vui lòng nhập lý do từ chối." } };
    }
    const db = loadDb(ctx.session);
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return { error: { status: 404, code: "ISSUE_NOT_FOUND", message: "Không tìm thấy yêu cầu." } };
    }
    const nowIso = new Date().toISOString();
    issue.status = "rejected";
    issue.rejected_reason = trimmed;
    issue.updated_at = nowIso;
    for (const p of issue.followers as DemoUserRole[]) {
      db.notifications.unshift({
        id: nextId(db, "notif"),
        recipient: p,
        title: `BTC đã từ chối: ${issue.scope_label}`,
        body: `Lý do: ${trimmed}`,
        issue_id: issue.id,
        conversation_id: issue.linked_conversations[p] || null,
        is_read: false,
        created_at: nowIso,
      });
    }
    saveDb(ctx.session, db);
    return { data: toPublicIssue(issue) };
  },

  listNotifications(ctx: MockCtx): Notification[] {
    const db = loadDb(ctx.session);
    return db.notifications
      .filter((n) => n.recipient === ctx.user)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map(toPublicNotification);
  },

  markNotificationRead(ctx: MockCtx, notificationId: string): Notification | null {
    const db = loadDb(ctx.session);
    const notif = db.notifications.find(
      (n) => n.id === notificationId && n.recipient === ctx.user
    );
    if (!notif) return null;
    notif.is_read = true;
    saveDb(ctx.session, db);
    return toPublicNotification(notif);
  },
};
