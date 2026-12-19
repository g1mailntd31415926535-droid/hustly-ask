import competitionsRaw from "@/data/competitions.json";
import { HACK_HUSTLY_ID } from "@/lib/constants";
import { formatDateVN } from "@/lib/date";
import type {
  ChatResponse,
  Competition,
  Conversation,
  DemoUserRole,
  Issue,
  Message,
  Notification,
  Source,
} from "@/types/api";
import {
  classifyQuestion,
  HACK_SOURCES,
  type KnowledgeTopicKey,
} from "./knowledge-base";

const STORAGE_KEY = "hustly_ask_mock_db_v1";

interface InternalIssue extends Issue {
  topic_key: string;
  asked_by_users: string[];
  followers: string[];
  linked_conversations: Partial<Record<DemoUserRole, string>>;
  rejected_reason?: string | null;
}

interface InternalConversation extends Conversation {
  owner: DemoUserRole;
}

interface InternalMessage extends Message {
  conversation_id: string;
  owner: DemoUserRole;
  topic_key?: string;
  competition_id: string | null;
  user_question?: string;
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

function createInitialDb(): MockDatabase {
  return {
    seq: 100,
    issues: [
      {
        id: "issue-submission-format",
        topic_key: "hack_submission",
        competition_id: HACK_HUSTLY_ID,
        title:
          "Định dạng bài nộp vòng Build Phase: Folder Google Drive (Memo + Video) hay Pitch Deck 10 slide trên Hustly?",
        summary:
          "Booklet trang 5–6 yêu cầu nộp link folder Google Drive chứa Founder Memo và Video demo, trong khi mô tả vòng Build Phase trên website Hustlyspace lại ghi nộp Pitch deck (tối đa 10 slide) trực tiếp trên nền tảng.",
        category: "Submission",
        status: "pending",
        priority: "high",
        unique_user_count: 14,
        message_count: 19,
        follower_count: 17,
        asked_by_users: Array.from({ length: 14 }, (_, i) => `seed_u_${i + 1}`),
        followers: Array.from({ length: 17 }, (_, i) => `seed_f_${i + 1}`),
        linked_conversations: {},
        related_questions: [
          "Đội em nộp link Google Drive chứa memo + video hay phải nộp Pitch deck 10 slide trên web Hustly vậy ạ?",
          "Booklet không nhắc tới Pitch deck 10 slide nhưng mục Build Phase trên web lại ghi bắt buộc?",
          "Nộp link GitHub/deploy chung trong folder Google Drive có hợp lệ không?",
        ],
        sources: [
          HACK_SOURCES.booklet_p5_submission,
          HACK_SOURCES.build_phase_submission,
          HACK_SOURCES.update_1712_dates,
        ],
        suggested_answer:
          "Các đội nộp 01 link thư mục Google Drive (mở quyền xem công khai) thông qua mục nộp bài vòng Build Phase trên Hustlyspace, bên trong bao gồm: Founder Memo, Video demo sản phẩm và (khuyến khích) Pitch deck tóm tắt tối đa 10 slide cùng link demo sản phẩm.",
        official_answer: null,
        created_at: "2026-12-17T06:15:00.000Z",
        updated_at: "2026-12-18T11:42:00.000Z",
        resolved_at: null,
      },
      {
        id: "issue-team-size",
        topic_key: "hack_team_size",
        competition_id: HACK_HUSTLY_ID,
        title: "Số lượng thành viên hợp lệ mỗi đội: 2–3 người hay 2–4 người?",
        summary:
          "Cấu hình trên Hustlyspace và Booklet quy định mỗi đội gồm 2–3 thành viên, nhưng bài đăng ra mắt cuộc thi trên Instagram ngày 01/12 ghi 2–4 thành viên và yêu cầu ít nhất 1 thành viên ngoài lập trình.",
        category: "Team Rules",
        status: "under_review",
        priority: "medium",
        unique_user_count: 8,
        message_count: 11,
        follower_count: 9,
        asked_by_users: Array.from({ length: 8 }, (_, i) => `seed_t_${i + 1}`),
        followers: Array.from({ length: 9 }, (_, i) => `seed_tf_${i + 1}`),
        linked_conversations: {},
        related_questions: [
          "Một đội HACK@HUSTLY tối đa 3 người hay 4 người vậy BTC?",
          "Trên Instagram thấy ghi 2-4 bạn nhưng web chỉ cho tạo team 3 người?",
        ],
        sources: [
          HACK_SOURCES.booklet_team_size,
          HACK_SOURCES.instagram_launch_team,
        ],
        suggested_answer:
          "Quy định chính thức của HACK@HUSTLY là mỗi đội gồm 2–3 thành viên (theo Booklet Final và cấu hình hệ thống Hustlyspace). Mỗi thí sinh chỉ được tham gia tối đa 01 đội. Không bắt buộc cơ cấu ngành học.",
        official_answer: null,
        created_at: "2026-12-17T04:10:00.000Z",
        updated_at: "2026-12-18T09:20:00.000Z",
        resolved_at: null,
      },
      {
        id: "issue-discord-link",
        topic_key: "hack_discord",
        competition_id: HACK_HUSTLY_ID,
        title: "Link Discord chính thức nào còn hoạt động cho HACK@HUSTLY?",
        summary:
          "Có 3 đường dẫn mời Discord khác nhau xuất hiện trên thông tin cuộc thi, thông báo ngày 02/12 và thông báo ngày 17/12 khiến thí sinh nhầm lẫn kênh công bố Top 8 và Demo Day.",
        category: "Communication",
        status: "resolved",
        priority: "low",
        unique_user_count: 11,
        message_count: 14,
        follower_count: 11,
        asked_by_users: Array.from({ length: 11 }, (_, i) => `seed_d_${i + 1}`),
        followers: Array.from({ length: 11 }, (_, i) => `seed_df_${i + 1}`),
        linked_conversations: {},
        related_questions: [
          "Link Discord nào mới vào được phòng Demo Day ạ?",
          "Em bấm link Discord ở thông báo cũ bị hết hạn rồi.",
        ],
        sources: [
          HACK_SOURCES.discord_latest_update,
          HACK_SOURCES.discord_old_update,
        ],
        suggested_answer:
          "Vui lòng sử dụng link Discord chính thức cập nhật ngày 17/12: https://discord.gg/PN4sQfxEW.",
        official_answer:
          "Kênh Discord chính thức và còn hiệu lực duy nhất của HACK@HUSTLY là https://discord.gg/PN4sQfxEW. Buổi công bố Top 8 (12:00 ngày 20/12) và Demo Day (15:00 ngày 20/12) đều diễn ra tại Chat room 1 trên máy chủ này.",
        created_at: "2026-12-17T03:00:00.000Z",
        updated_at: "2026-12-17T08:15:00.000Z",
        resolved_at: "2026-12-17T08:15:00.000Z",
      },
    ],
    conversations: [],
    messages: [],
    notifications: [
      {
        id: "notif-seed-discord-a",
        recipient: "participant_a",
        title: "BTC đã xác minh: Link Discord chính thức HACK@HUSTLY",
        body: "Kênh Discord chính thức còn hiệu lực là https://discord.gg/PN4sQfxEW (Chat room 1 cho Top 8 & Demo Day).",
        issue_id: "issue-discord-link",
        conversation_id: null,
        is_read: true,
        created_at: "2026-12-17T08:15:00.000Z",
      },
      {
        id: "notif-seed-discord-b",
        recipient: "participant_b",
        title: "BTC đã xác minh: Link Discord chính thức HACK@HUSTLY",
        body: "Kênh Discord chính thức còn hiệu lực là https://discord.gg/PN4sQfxEW (Chat room 1 cho Top 8 & Demo Day).",
        issue_id: "issue-discord-link",
        conversation_id: null,
        is_read: true,
        created_at: "2026-12-17T08:15:00.000Z",
      },
      {
        id: "notif-seed-org-1",
        recipient: "organizer",
        title: "Phát hiện xung đột thông tin nộp bài (14 thí sinh ảnh hưởng)",
        body: "Booklet trang 5–6 và cấu hình vòng Build Phase đang mô tả khác nhau về định dạng bài nộp. Cần BTC xác minh.",
        issue_id: "issue-submission-format",
        conversation_id: null,
        is_read: false,
        created_at: "2026-12-18T11:42:00.000Z",
      },
    ],
  };
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function loadDb(): MockDatabase {
  if (!isBrowser()) return createInitialDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDb();
      saveDb(initial);
      return initial;
    }
    return JSON.parse(raw) as MockDatabase;
  } catch {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
}

function saveDb(db: MockDatabase): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function nextId(db: MockDatabase, prefix: string): string {
  db.seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${db.seq}`;
}

function toPublicIssue(issue: InternalIssue): Issue {
  return {
    id: issue.id,
    competition_id: issue.competition_id,
    title: issue.title,
    summary: issue.summary,
    category: issue.category,
    status: issue.status,
    priority: issue.priority,
    unique_user_count: issue.unique_user_count,
    message_count: issue.message_count,
    follower_count: issue.follower_count,
    related_questions: [...issue.related_questions],
    sources: [...issue.sources],
    suggested_answer: issue.suggested_answer,
    official_answer: issue.official_answer,
    created_at: issue.created_at,
    updated_at: issue.updated_at,
    resolved_at: issue.resolved_at,
  };
}

function toPublicConversation(conv: InternalConversation): Conversation {
  return {
    id: conv.id,
    title: conv.title,
    competition_id: conv.competition_id,
    updated_at: conv.updated_at,
  };
}

function toPublicMessage(msg: InternalMessage, db: MockDatabase): Message {
  let response = msg.response;
  if (response?.issue) {
    const latest = db.issues.find((i) => i.id === response!.issue!.id);
    if (latest) {
      const pubIssue = toPublicIssue(latest);
      let updatedType = response.type;
      let updatedAnswer = response.answer;
      if (latest.status === "resolved" && latest.official_answer) {
        updatedType = "verified";
        updatedAnswer = latest.official_answer;
      } else if (
        (latest.status === "pending" || latest.status === "under_review") &&
        response.type === "pending_verification"
      ) {
        updatedAnswer = `Đã có ${pubIssue.unique_user_count} người cùng thắc mắc về vấn đề này. Câu hỏi đã được chuyển đến BTC và đang chờ xác nhận. Bạn sẽ nhận được thông báo khi có câu trả lời chính thức.`;
      }
      response = {
        ...response,
        type: updatedType,
        answer: updatedAnswer,
        issue: pubIssue,
      };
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

export const mockStore = {
  reset(): void {
    const fresh = createInitialDb();
    saveDb(fresh);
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
    const safeSize = Math.max(1, Math.min(200, pageSize));
    const start = (safePage - 1) * safeSize;
    const items = filtered.slice(start, start + safeSize);

    return {
      items,
      total: filtered.length,
      page: safePage,
      page_size: safeSize,
    };
  },

  getCompetition(id: string): Competition | null {
    return ALL_COMPETITIONS.find((c) => c.id === id) || null;
  },

  listConversations(user: DemoUserRole): Conversation[] {
    const db = loadDb();
    return db.conversations
      .filter((c) => c.owner === user)
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .map(toPublicConversation);
  },

  getConversationMessages(
    user: DemoUserRole,
    conversationId: string
  ): Message[] | null {
    const db = loadDb();
    const conv = db.conversations.find(
      (c) => c.id === conversationId && c.owner === user
    );
    if (!conv) return null;
    return db.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      .map((m) => toPublicMessage(m, db));
  },

  sendChat(
    user: DemoUserRole,
    body: {
      competition_id: string | null;
      conversation_id: string | null;
      message: string;
    }
  ): { error?: { status: number; code: string; message: string }; data?: ChatResponse } {
    const text = body.message.trim();
    if (!text) {
      return {
        error: {
          status: 400,
          code: "EMPTY_MESSAGE",
          message: "Vui lòng nhập câu hỏi trước khi gửi.",
        },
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
            "Hệ thống Hustly Ask tạm thời bận trong lúc truy xuất tài liệu. Câu hỏi của bạn đã được giữ lại — vui lòng bấm Thử lại.",
        },
      };
    }

    const db = loadDb();
    const nowIso = new Date().toISOString();

    const effectiveCompetitionId =
      body.competition_id || matchedCompetition?.id || null;

    // Resolve or create conversation
    let conv = body.conversation_id
      ? db.conversations.find(
          (c) => c.id === body.conversation_id && c.owner === user
        )
      : undefined;

    if (!conv) {
      conv = {
        id: nextId(db, "conv"),
        owner: user,
        title: text.length > 58 ? `${text.slice(0, 58)}…` : text,
        competition_id: effectiveCompetitionId,
        updated_at: nowIso,
      };
      db.conversations.push(conv);
    } else {
      conv.updated_at = nowIso;
    }

    // Store user message
    const userMsg: InternalMessage = {
      id: nextId(db, "msg-u"),
      conversation_id: conv.id,
      owner: user,
      role: "user",
      content: text,
      response: null,
      competition_id: effectiveCompetitionId,
      created_at: nowIso,
    };
    db.messages.push(userMsg);

    const assistantMsgId = nextId(db, "msg-a");
    let chatResp: ChatResponse;

    const existingIssueForTopic = db.issues.find(
      (i) =>
        i.topic_key === topic &&
        i.status !== "rejected"
    );

    // Build response by topic
    if (topic === "hack_deadline") {
      const sources: Source[] = [
        HACK_SOURCES.booklet_p6_deadline,
        HACK_SOURCES.build_phase_settings,
        HACK_SOURCES.update_1712_dates,
      ];

      if (existingIssueForTopic) {
        if (
          existingIssueForTopic.status === "resolved" &&
          existingIssueForTopic.official_answer
        ) {
          chatResp = {
            message_id: assistantMsgId,
            conversation_id: conv.id,
            competition_id: HACK_HUSTLY_ID,
            type: "verified",
            answer: existingIssueForTopic.official_answer,
            sources: existingIssueForTopic.sources,
            recommended_action:
              "Hãy hoàn tất nộp bài theo đúng mốc thời gian chính thức đã được Ban Tổ Chức xác minh.",
            issue: toPublicIssue(existingIssueForTopic),
          };
        } else {
          // Group into the existing active deadline issue — deduplicate unique users!
          existingIssueForTopic.message_count += 1;
          existingIssueForTopic.updated_at = nowIso;
          existingIssueForTopic.linked_conversations[user] = conv.id;
          if (!existingIssueForTopic.related_questions.includes(text)) {
            existingIssueForTopic.related_questions.push(text);
          }
          if (!existingIssueForTopic.asked_by_users.includes(user)) {
            existingIssueForTopic.asked_by_users.push(user);
            existingIssueForTopic.unique_user_count =
              existingIssueForTopic.asked_by_users.length;
          }
          if (!existingIssueForTopic.followers.includes(user)) {
            existingIssueForTopic.followers.push(user);
            existingIssueForTopic.follower_count =
              existingIssueForTopic.followers.length;
          }

          const pubIssue = toPublicIssue(existingIssueForTopic);
          chatResp = {
            message_id: assistantMsgId,
            conversation_id: conv.id,
            competition_id: HACK_HUSTLY_ID,
            type: "pending_verification",
            answer: `Đã có ${pubIssue.unique_user_count} người cùng thắc mắc về vấn đề này. Câu hỏi đã được chuyển đến BTC và đang chờ xác nhận. Bạn sẽ nhận được thông báo khi có câu trả lời chính thức.`,
            sources,
            recommended_action:
              "Tạm thời chuẩn bị hoàn tất bài nộp trước 21:00 ngày 19/12/2026 (mốc sớm hơn) trong lúc chờ BTC xác minh.",
            issue: pubIssue,
          };
        }
      } else {
        // First time asked (before verification request submitted): return CONFLICT!
        chatResp = {
          message_id: assistantMsgId,
          conversation_id: conv.id,
          competition_id: HACK_HUSTLY_ID,
          type: "conflict",
          answer:
            "Mình phát hiện **thông tin hạn nộp bài vòng Build Phase chưa thống nhất** giữa Booklet (23:59 ngày 19/12/2026) và cấu hình cuộc thi / cập nhật mới nhất trên Hustlyspace (21:00 ngày 19/12/2026). Bạn có thể gửi yêu cầu để BTC xác minh chính thức và thông báo lại cho tất cả đội thi.",
          sources,
          recommended_action:
            "Lên kế hoạch nộp bài trước 21:00 ngày 19/12/2026 để tránh rủi ro hệ thống đóng cổng sớm trong lúc chờ BTC xác minh.",
          issue: null,
        };
      }
    } else if (topic === "hack_submission") {
      const subIssue = existingIssueForTopic!;
      if (subIssue && subIssue.status === "resolved" && subIssue.official_answer) {
        chatResp = {
          message_id: assistantMsgId,
          conversation_id: conv.id,
          competition_id: HACK_HUSTLY_ID,
          type: "verified",
          answer: subIssue.official_answer,
          sources: subIssue.sources,
          recommended_action:
            "Kiểm tra quyền xem công khai (Anyone with the link) trước khi gửi bài nộp.",
          issue: toPublicIssue(subIssue),
        };
      } else {
        if (subIssue) {
          subIssue.message_count += 1;
          subIssue.updated_at = nowIso;
          subIssue.linked_conversations[user] = conv.id;
          if (!subIssue.related_questions.includes(text)) {
            subIssue.related_questions.push(text);
          }
          if (!subIssue.asked_by_users.includes(user)) {
            subIssue.asked_by_users.push(user);
            subIssue.unique_user_count = subIssue.asked_by_users.length;
          }
        }
        chatResp = {
          message_id: assistantMsgId,
          conversation_id: conv.id,
          competition_id: HACK_HUSTLY_ID,
          type: "conflict",
          answer:
            "Hiện có **sự khác biệt về hồ sơ cần nộp** giữa Booklet trang 5–6 (Folder Google Drive gồm Founder Memo + Video demo) và mô tả vòng Build Phase trên Hustlyspace (Pitch deck tối đa 10 slide nộp trên hustly). Vấn đề này đã được ghi nhận để BTC làm rõ.",
          sources: [
            HACK_SOURCES.booklet_p5_submission,
            HACK_SOURCES.build_phase_submission,
          ],
          recommended_action:
            "Chuẩn bị sẵn Founder Memo, Video demo và một Pitch deck ngắn (≤10 slide) trong cùng thư mục Google Drive bật chế độ công khai.",
          issue: subIssue ? toPublicIssue(subIssue) : null,
        };
      }
    } else if (topic === "hack_team_size") {
      const teamIssue = existingIssueForTopic;
      if (teamIssue && teamIssue.status === "resolved" && teamIssue.official_answer) {
        chatResp = {
          message_id: assistantMsgId,
          conversation_id: conv.id,
          competition_id: HACK_HUSTLY_ID,
          type: "verified",
          answer: teamIssue.official_answer,
          sources: teamIssue.sources,
          recommended_action: null,
          issue: toPublicIssue(teamIssue),
        };
      } else if (teamIssue) {
        teamIssue.message_count += 1;
        teamIssue.updated_at = nowIso;
        teamIssue.linked_conversations[user] = conv.id;
        if (!teamIssue.related_questions.includes(text)) {
          teamIssue.related_questions.push(text);
        }
        if (!teamIssue.asked_by_users.includes(user)) {
          teamIssue.asked_by_users.push(user);
          teamIssue.unique_user_count = teamIssue.asked_by_users.length;
        }
        if (!teamIssue.followers.includes(user)) {
          teamIssue.followers.push(user);
          teamIssue.follower_count = teamIssue.followers.length;
        }
        const pub = toPublicIssue(teamIssue);
        chatResp = {
          message_id: assistantMsgId,
          conversation_id: conv.id,
          competition_id: HACK_HUSTLY_ID,
          type: "pending_verification",
          answer: `Đã có ${pub.unique_user_count} người cùng thắc mắc về vấn đề này. Câu hỏi đã được chuyển đến BTC và đang chờ xác nhận (đang đối chiếu quy định 2–3 thành viên trên Booklet/Website và bài đăng Instagram 2–4 thành viên). Bạn sẽ nhận được thông báo khi có câu trả lời chính thức.`,
          sources: teamIssue.sources,
          recommended_action:
            "Hiện tại hệ thống Hustlyspace giới hạn đội tối đa 3 người (2–3 thành viên/đội).",
          issue: pub,
        };
      } else {
        chatResp = {
          message_id: assistantMsgId,
          conversation_id: conv.id,
          competition_id: HACK_HUSTLY_ID,
          type: "answered",
          answer: "Mỗi đội HACK@HUSTLY gồm **2–3 thành viên**, mỗi người chỉ thuộc 1 đội.",
          sources: [HACK_SOURCES.booklet_team_size],
          recommended_action: null,
          issue: null,
        };
      }
    } else if (topic === "hack_coding") {
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: HACK_HUSTLY_ID,
        type: "answered",
        answer:
          "**Không bắt buộc phải biết lập trình.** Theo thể lệ vòng Build Phase của HACK@HUSTLY:\n\n- Các đội **được phép sử dụng mọi công cụ**, bao gồm công cụ AI, low-code và no-code để xây dựng sản phẩm vận hành thực tế.\n- Nếu đội có viết code, mã nguồn phải được tạo trong thời gian hackathon (từ Kickoff đến hạn nộp).\n- Không được nộp dự án đã làm từ trước.",
        sources: [
          HACK_SOURCES.build_phase_rules_coding,
          HACK_SOURCES.booklet_p8_tools,
        ],
        recommended_action:
          "Bạn có thể kết hợp thành viên Business/Design với công cụ AI hoặc no-code để dựng prototype hoàn chỉnh.",
        issue: null,
      };
    } else if (topic === "hack_prizes") {
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: HACK_HUSTLY_ID,
        type: "answered",
        answer:
          "Cơ cấu giải thưởng chính thức của **HACK@HUSTLY**:\n\n- **Winner (Giải Nhất):** 2.000.000 VND + hustly Logo Takeover 01 tuần + Connection Day cùng team hustly.\n- **Giải Nhì:** 1.000.000 VND + Connection Day.\n- **Giải Ba:** 500.000 VND + Connection Day.\n- **Tất cả đội tham gia:** Certificate of Participation, Featured on hustly, Free Workshop và Judge Feedback.",
        sources: [HACK_SOURCES.prizes_official],
        recommended_action: null,
        issue: null,
      };
    } else if (topic === "hack_demo_day") {
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: HACK_HUSTLY_ID,
        type: "answered",
        answer:
          "**Demo Day HACK@HUSTLY** diễn ra trực tuyến trên Discord hustly (Chat room 1) vào **15:00 – 17:00 ngày 20/12/2026** (Top 8 được công bố lúc 12:00 cùng ngày).\n\nMỗi đội trong Top 8 có phần demo sản phẩm và hỏi đáp trực tiếp cùng Ban Giám khảo; kết quả chung cuộc được công bố ngay sau phần trình bày.",
        sources: [
          HACK_SOURCES.demo_day_settings,
          HACK_SOURCES.update_1712_dates,
        ],
        recommended_action:
          "Tham gia sẵn Discord chính thức và chuẩn bị kịch bản demo trực tiếp ngắn gọn trong 5 phút.",
        issue: null,
      };
    } else if (topic === "hack_discord") {
      const discordIssue = existingIssueForTopic!;
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: HACK_HUSTLY_ID,
        type: "verified",
        answer:
          discordIssue?.official_answer ||
          "Link Discord chính thức của HACK@HUSTLY là https://discord.gg/PN4sQfxEW.",
        sources: discordIssue?.sources || [HACK_SOURCES.discord_latest_update],
        recommended_action:
          "Tất cả thành viên trong đội đều nên tham gia máy chủ Discord này để theo dõi thông báo Top 8 & Demo Day.",
        issue: discordIssue ? toPublicIssue(discordIssue) : null,
      };
    } else if (topic === "general_open_hackathons") {
      const openComps = ALL_COMPETITIONS.filter(
        (c) => c.status === "Open" || c.status === "Ongoing"
      ).slice(0, 5);
      const listLines = openComps
        .map(
          (c) =>
            `- **${c.name}** (${c.type} · ${c.status}) — ĐVTC: ${c.host_name}${
              c.registration_deadline
                ? ` · Hạn ĐK: ${formatDateVN(c.registration_deadline)}`
                : ""
            }`
        )
        .join("\n");
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: null,
        type: "answered",
        answer: `Hiện tại trên Hustlyspace có **${
          ALL_COMPETITIONS.filter((c) => c.status === "Open").length
        } cuộc thi đang mở đăng ký** và **${
          ALL_COMPETITIONS.filter((c) => c.status === "Ongoing").length
        } cuộc thi đang diễn ra**. Một số cuộc thi nổi bật:\n\n${listLines}`,
        sources: [
          {
            id: "src-hustly-catalog",
            title: "Danh mục cuộc thi công khai — Hustlyspace",
            type: "catalog",
            url: "https://www.hustlyspace.com/",
            page: null,
            excerpt: `Tổng hợp ${ALL_COMPETITIONS.length} cuộc thi đã kiểm duyệt trên nền tảng Hustlyspace.`,
            value: `${ALL_COMPETITIONS.length} cuộc thi`,
            updated_at: "2026-12-18T12:00:00.000Z",
          },
        ],
        recommended_action:
          "Bạn có thể chọn trực tiếp một cuộc thi ở thanh ngữ cảnh phía trên để hỏi chi tiết về thể lệ và deadline.",
        issue: null,
      };
    } else if (topic === "general_competition_lookup" && matchedCompetition) {
      const teamText =
        matchedCompetition.min_team_size && matchedCompetition.max_team_size
          ? `${matchedCompetition.min_team_size}–${matchedCompetition.max_team_size} thành viên`
          : "Theo thể lệ BTC";
      const dlText = matchedCompetition.registration_deadline
        ? formatDateVN(matchedCompetition.registration_deadline)
        : "Chưa công bố";
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: matchedCompetition.id,
        type: "answered",
        answer: `Thông tin tổng quan về **${matchedCompetition.name}**:\n\n- **Đơn vị tổ chức:** ${matchedCompetition.host_name}\n- **Trạng thái:** ${matchedCompetition.status} (${matchedCompetition.type})\n- **Hạn đăng ký:** ${dlText}\n- **Quy mô đội:** ${teamText}\n- **Địa điểm:** ${matchedCompetition.location || "Trực tuyến / Quốc tế"}\n\n${matchedCompetition.description.slice(0, 260)}${matchedCompetition.description.length > 260 ? "…" : ""}`,
        sources: [
          {
            id: `src-comp-${matchedCompetition.id.slice(0, 8)}`,
            title: `Trang cuộc thi — ${matchedCompetition.name}`,
            type: "competition_settings",
            url: matchedCompetition.registration_url || null,
            page: null,
            excerpt: matchedCompetition.description.slice(0, 220),
            value: `Hạn ĐK: ${dlText}`,
            updated_at: matchedCompetition.start_date || null,
          },
        ],
        recommended_action:
          "Nếu bạn cần xác minh chi tiết không có trên trang cuộc thi, hãy đặt câu hỏi cụ thể hơn để gửi tới BTC.",
        issue: null,
      };
    } else {
      // INSUFFICIENT_INFORMATION -> allows participant to request organizer verification!
      chatResp = {
        message_id: assistantMsgId,
        conversation_id: conv.id,
        competition_id: effectiveCompetitionId || HACK_HUSTLY_ID,
        type: "insufficient_information",
        answer:
          "Mình đã tra cứu Booklet, cấu hình các vòng thi và các thông báo chính thức hiện có nhưng **chưa tìm thấy đủ thông tin để trả lời chính xác câu hỏi này**. Để tránh cung cấp thông tin suy đoán, bạn có thể gửi yêu cầu để Ban Tổ Chức xác minh và phản hồi chính thức.",
        sources: [
          HACK_SOURCES.build_phase_settings,
          HACK_SOURCES.update_1712_dates,
        ],
        recommended_action:
          "Bấm \"Gửi yêu cầu xác minh tới BTC\" bên dưới để hệ thống chuyển câu hỏi vào AI Inbox của Ban Tổ Chức.",
        issue: null,
      };
    }

    // Store assistant message
    const assistantMsg: InternalMessage = {
      id: assistantMsgId,
      conversation_id: conv.id,
      owner: user,
      role: "assistant",
      content: chatResp.answer,
      response: chatResp,
      topic_key: topic,
      competition_id: chatResp.competition_id,
      user_question: text,
      created_at: new Date(Date.now() + 20).toISOString(),
    };
    db.messages.push(assistantMsg);
    saveDb(db);

    return { data: chatResp };
  },

  createIssueFromMessage(
    user: DemoUserRole,
    messageId: string
  ): { error?: { status: number; code: string; message: string }; data?: Issue } {
    const db = loadDb();
    const msg = db.messages.find((m) => m.id === messageId);
    if (!msg) {
      return {
        error: {
          status: 404,
          code: "MESSAGE_NOT_FOUND",
          message: "Không tìm thấy tin nhắn tương ứng để tạo yêu cầu xác minh.",
        },
      };
    }

    const nowIso = new Date().toISOString();
    const topicKey = (msg.topic_key || `custom-${messageId}`) as KnowledgeTopicKey | string;
    const questionText = msg.user_question || msg.content;
    const compId = msg.competition_id || HACK_HUSTLY_ID;

    // Check if an active issue for this topic already exists -> deduplicate!
    let issue = db.issues.find(
      (i) => i.topic_key === topicKey && i.status !== "rejected"
    );

    if (issue) {
      issue.updated_at = nowIso;
      issue.linked_conversations[user] = msg.conversation_id;
      if (!issue.asked_by_users.includes(user)) {
        issue.asked_by_users.push(user);
        issue.unique_user_count = issue.asked_by_users.length;
      }
      if (!issue.followers.includes(user)) {
        issue.followers.push(user);
        issue.follower_count = issue.followers.length;
      }
      if (!issue.related_questions.includes(questionText)) {
        issue.related_questions.push(questionText);
      }
    } else if (topicKey === "hack_deadline") {
      issue = {
        id: "issue-deadline-hackhustly",
        topic_key: "hack_deadline",
        competition_id: HACK_HUSTLY_ID,
        title:
          "Hạn nộp bài vòng Build Phase là 21:00 hay 23:59 ngày 19/12/2026?",
        summary:
          "Phát hiện xung đột thời hạn nộp bài giữa HACK@HUSTLY Booklet trang 6 (23:59 ngày 19/12/2026) và cấu hình vòng Build Phase / Update ngày 17/12 trên Hustlyspace (21:00 ngày 19/12/2026). Cần BTC chốt thời hạn chính thức để thí sinh không bị nộp trễ.",
        category: "Deadline",
        status: "pending",
        priority: "critical",
        unique_user_count: 1,
        message_count: 1,
        follower_count: 1,
        asked_by_users: [user],
        followers: [user],
        linked_conversations: { [user]: msg.conversation_id },
        related_questions: [questionText],
        sources: [
          HACK_SOURCES.booklet_p6_deadline,
          HACK_SOURCES.build_phase_settings,
          HACK_SOURCES.update_1712_dates,
        ],
        suggested_answer:
          "Hạn nộp bài chính thức của vòng Build Phase là 21:00 ngày 19/12/2026 (giờ Việt Nam), thống nhất theo cấu hình hệ thống Hustlyspace và thông báo IMPORTANT DATES ngày 17/12. Mốc 23:59 tại Booklet trang 6 là bản cũ đã được đính chính.",
        official_answer: null,
        created_at: nowIso,
        updated_at: nowIso,
        resolved_at: null,
      };
      db.issues.unshift(issue);
    } else {
      issue = {
        id: nextId(db, "issue"),
        topic_key: topicKey,
        competition_id: compId,
        title:
          questionText.length > 90
            ? `${questionText.slice(0, 90)}…`
            : questionText,
        summary:
          "Thí sinh đặt câu hỏi chưa có thông tin đầy đủ trong Booklet, mô tả vòng thi hoặc các thông báo công khai. Cần Ban Tổ Chức xác minh và bổ sung câu trả lời chính thức.",
        category: "General Inquiry",
        status: "pending",
        priority: "medium",
        unique_user_count: 1,
        message_count: 1,
        follower_count: 1,
        asked_by_users: [user],
        followers: [user],
        linked_conversations: { [user]: msg.conversation_id },
        related_questions: [questionText],
        sources: msg.response?.sources || [],
        suggested_answer: null,
        official_answer: null,
        created_at: nowIso,
        updated_at: nowIso,
        resolved_at: null,
      };
      db.issues.unshift(issue);
    }

    const pubIssue = toPublicIssue(issue);

    // Update the originating assistant message to pending_verification
    if (msg.response) {
      msg.response = {
        ...msg.response,
        type: "pending_verification",
        answer: `Đã có ${pubIssue.unique_user_count} người cùng thắc mắc về vấn đề này. Câu hỏi đã được chuyển đến BTC và đang chờ xác nhận. Bạn sẽ nhận được thông báo khi có câu trả lời chính thức.`,
        issue: pubIssue,
      };
    }

    // Notify organizer & requesting participant
    db.notifications.unshift({
      id: nextId(db, "notif"),
      recipient: "organizer",
      title: `Yêu cầu xác minh mới: ${issue.category}`,
      body: issue.title,
      issue_id: issue.id,
      conversation_id: null,
      is_read: false,
      created_at: nowIso,
    });

    db.notifications.unshift({
      id: nextId(db, "notif"),
      recipient: user,
      title: "Đã chuyển câu hỏi tới Ban Tổ Chức",
      body: `Hustly Ask đang theo dõi vấn đề "${issue.title}" và sẽ thông báo ngay khi BTC xác minh.`,
      issue_id: issue.id,
      conversation_id: msg.conversation_id,
      is_read: false,
      created_at: nowIso,
    });

    saveDb(db);
    return { data: pubIssue };
  },

  listIssues(competitionId: string, status: string): Issue[] {
    const db = loadDb();
    return db.issues
      .filter((i) => {
        if (competitionId && i.competition_id !== competitionId) return false;
        if (status && i.status !== status) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .map(toPublicIssue);
  },

  getIssue(issueId: string): Issue | null {
    const db = loadDb();
    const issue = db.issues.find((i) => i.id === issueId);
    return issue ? toPublicIssue(issue) : null;
  },

  followIssue(
    user: DemoUserRole,
    issueId: string
  ): { error?: { status: number; code: string; message: string }; data?: Issue } {
    const db = loadDb();
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return {
        error: {
          status: 404,
          code: "ISSUE_NOT_FOUND",
          message: "Không tìm thấy yêu cầu xác minh này.",
        },
      };
    }
    const nowIso = new Date().toISOString();
    if (!issue.followers.includes(user)) {
      issue.followers.push(user);
      issue.follower_count = issue.followers.length;
      issue.updated_at = nowIso;

      // Link latest conversation of this user if available
      const userConv = db.conversations
        .filter((c) => c.owner === user)
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        )[0];
      if (userConv && !issue.linked_conversations[user]) {
        issue.linked_conversations[user] = userConv.id;
      }

      db.notifications.unshift({
        id: nextId(db, "notif"),
        recipient: user,
        title: "Đang theo dõi tiến trình xác minh",
        body: `Bạn sẽ nhận được thông báo ngay khi BTC công bố kết quả cho: "${issue.title}"`,
        issue_id: issue.id,
        conversation_id: issue.linked_conversations[user] || null,
        is_read: false,
        created_at: nowIso,
      });
    }

    saveDb(db);
    return { data: toPublicIssue(issue) };
  },

  markUnderReview(
    issueId: string
  ): { error?: { status: number; code: string; message: string }; data?: Issue } {
    const db = loadDb();
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return {
        error: {
          status: 404,
          code: "ISSUE_NOT_FOUND",
          message: "Không tìm thấy yêu cầu xác minh.",
        },
      };
    }
    issue.status = "under_review";
    issue.updated_at = new Date().toISOString();
    saveDb(db);
    return { data: toPublicIssue(issue) };
  },

  resolveIssue(
    issueId: string,
    body: { official_answer: string; source_ids: string[] }
  ): { error?: { status: number; code: string; message: string }; data?: Issue } {
    const answer = body.official_answer.trim();
    if (!answer) {
      return {
        error: {
          status: 400,
          code: "INVALID_OFFICIAL_ANSWER",
          message: "Vui lòng nhập nội dung câu trả lời chính thức trước khi công bố.",
        },
      };
    }

    const db = loadDb();
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return {
        error: {
          status: 404,
          code: "ISSUE_NOT_FOUND",
          message: "Không tìm thấy yêu cầu xác minh.",
        },
      };
    }

    const nowIso = new Date().toISOString();
    issue.status = "resolved";
    issue.official_answer = answer;
    issue.resolved_at = nowIso;
    issue.updated_at = nowIso;

    if (Array.isArray(body.source_ids) && body.source_ids.length > 0) {
      const selected = issue.sources.filter((s) =>
        body.source_ids.includes(s.id)
      );
      if (selected.length > 0) {
        // Put verified primary sources first while preserving conflict trail
        const rest = issue.sources.filter(
          (s) => !body.source_ids.includes(s.id)
        );
        issue.sources = [...selected, ...rest];
      }
    }

    // Notify all demo participants who followed or asked about this issue
    const demoParticipants: DemoUserRole[] = ["participant_a", "participant_b"];
    for (const p of demoParticipants) {
      const involved =
        issue.followers.includes(p) ||
        issue.asked_by_users.includes(p) ||
        issue.id === "issue-submission-format" ||
        issue.id === "issue-team-size";
      if (involved) {
        db.notifications.unshift({
          id: nextId(db, "notif"),
          recipient: p,
          title: `✓ BTC đã xác minh: ${issue.title}`,
          body: answer,
          issue_id: issue.id,
          conversation_id: issue.linked_conversations[p] || null,
          is_read: false,
          created_at: nowIso,
        });
      }
    }

    saveDb(db);
    return { data: toPublicIssue(issue) };
  },

  rejectIssue(
    issueId: string,
    reason: string
  ): { error?: { status: number; code: string; message: string }; data?: Issue } {
    const trimmed = reason.trim();
    if (!trimmed) {
      return {
        error: {
          status: 400,
          code: "INVALID_REASON",
          message: "Vui lòng nhập lý do từ chối yêu cầu.",
        },
      };
    }
    const db = loadDb();
    const issue = db.issues.find((i) => i.id === issueId);
    if (!issue) {
      return {
        error: {
          status: 404,
          code: "ISSUE_NOT_FOUND",
          message: "Không tìm thấy yêu cầu xác minh.",
        },
      };
    }

    const nowIso = new Date().toISOString();
    issue.status = "rejected";
    issue.rejected_reason = trimmed;
    issue.official_answer = `Yêu cầu bị từ chối bởi BTC: ${trimmed}`;
    issue.updated_at = nowIso;

    const demoParticipants: DemoUserRole[] = ["participant_a", "participant_b"];
    for (const p of demoParticipants) {
      if (issue.followers.includes(p) || issue.asked_by_users.includes(p)) {
        db.notifications.unshift({
          id: nextId(db, "notif"),
          recipient: p,
          title: `Cập nhật từ BTC: ${issue.title}`,
          body: `Yêu cầu xác minh không được chấp nhận. Lý do: ${trimmed}`,
          issue_id: issue.id,
          conversation_id: issue.linked_conversations[p] || null,
          is_read: false,
          created_at: nowIso,
        });
      }
    }

    saveDb(db);
    return { data: toPublicIssue(issue) };
  },

  listNotifications(user: DemoUserRole): Notification[] {
    const db = loadDb();
    return db.notifications
      .filter((n) => n.recipient === user)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .map(toPublicNotification);
  },

  markNotificationRead(
    user: DemoUserRole,
    notificationId: string
  ): Notification | null {
    const db = loadDb();
    const notif = db.notifications.find(
      (n) => n.id === notificationId && n.recipient === user
    );
    if (!notif) return null;
    notif.is_read = true;
    saveDb(db);
    return toPublicNotification(notif);
  },
};
