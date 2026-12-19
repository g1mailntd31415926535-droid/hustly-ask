/**
 * Shared TypeScript API Contract — Hustly Ask Frontend & Backend
 * Base URL: NEXT_PUBLIC_API_URL (default: http://localhost:8000/api/v1)
 *
 * IMPORTANT: Do not rename or invent API contract fields.
 */

export type DemoUserRole = "participant_a" | "participant_b" | "organizer";

/** Demo sign-in (two fixed accounts mapped onto demo roles). */
export interface DemoAccount {
  email: string;
  role: DemoUserRole;
  display_name: string;
}

export interface HostedRoundBody {
  name: string;
  description?: string;
  start_date?: string | null;
  end_date?: string | null;
  submission_deadline?: string | null;
}

/** Body of POST /competitions (organizer adds an event to this demo session). */
export interface HostedCompetitionBody {
  name: string;
  host_name: string;
  type: string;
  description: string;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  registration_deadline?: string | null;
  registration_url?: string | null;
  min_team_size?: number | null;
  max_team_size?: number | null;
  categories?: string[];
  rounds?: HostedRoundBody[];
  prizes?: { name: string; description?: string }[];
}

export interface Competition {
  id: string;
  name: string;
  description: string;
  host_name: string;
  type: string;
  status: string;
  location: string | null;
  cover_url: string | null;
  logo_url: string | null;
  start_date: string | null;
  end_date: string | null;
  registration_deadline: string | null;
  registration_url: string | null;
  min_team_size: number | null;
  max_team_size: number | null;
  participant_count: number;
  categories: string[];
  rounds: Round[];
  prizes: Prize[];
  updates: Update[];
  /** Set only for events an organizer added in this demo session. */
  added_at?: string | null;
  added_by?: string | null;
}

export interface Round {
  id: string;
  name: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  submission_deadline: string | null;
}

export interface Prize {
  name: string;
  description: string;
}

export interface Update {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

export interface Source {
  id: string;
  title: string;
  type: string;
  url: string | null;
  page: number | null;
  excerpt: string;
  value: string | null;
  updated_at: string | null;
  /** How far the excerpt is the source's own wording (summary = structured, not verbatim). */
  excerpt_kind?: "summary" | "pdf_text" | "source_text";
  /** Prepared real captures (PDF crop / page screenshot) with verbatim quotes. */
  evidence?: EvidenceCapture[];
}

export interface EvidenceCapture {
  id: string;
  kind: "pdf" | "web";
  label: string | null;
  primary: boolean;
  status: "ok" | "stale" | "missing";
  quote: string | null;
  quote_origin: string | null;
  page: number | null;
  image_url: string | null;
  width: number | null;
  height: number | null;
  /** [x, y, w, h] as fractions of the image. */
  highlights: number[][];
  captured_at: string | null;
  source_url: string | null;
  document_title: string | null;
  document_version: string | null;
}

export interface DecisionOption {
  id: string;
  label: string;
  detail: string | null;
  source_ids: string[];
  draft: string;
}

export interface IssueActivity {
  action: string;
  label: string;
  actor: string;
  at: string;
}

export type ChatResponseType =
  | "answered"
  | "conflict"
  | "insufficient_information"
  | "pending_verification"
  | "verified";

/** Căn cứ của phần trả lời chính (CONTRACT_V2 §2). */
export type ChatBasis = "source" | "official_notice" | "btc_verified" | "none";

/** Đính chính đã biết (không phải xung đột đang mở). */
export interface AnswerHistoryEntry {
  label: string;
  previous_value: string;
  previous_source: string;
  current_value: string;
  current_source: string;
  note: string;
}

export interface ChatResponse {
  message_id: string;
  conversation_id: string;
  competition_id: string | null;
  type: ChatResponseType;
  answer: string;
  sources: Source[];
  recommended_action: string | null;
  issue: Issue | null;
  // ---- CONTRACT_V2 (additive; optional so older backends still parse) ----
  basis?: ChatBasis;
  scope?: string | null;
  scope_label?: string | null;
  /** Only non-null when type === "verified": exact scope the organizer approved. */
  verified_scope_label?: string | null;
  history?: AnswerHistoryEntry[];
  unanswered_parts?: string[];
  /** One entry per idea of a multi-part question, each with its own status. */
  parts?: AnswerPart[];
}

export interface AnswerPart {
  scope: string | null;
  scope_label: string;
  type: ChatResponseType;
  answer: string;
  basis?: ChatBasis;
  source_ids?: string[];
  issue_id?: string | null;
  issue_status?: string | null;
  question?: string | null;
}

export type IssueStatus =
  | "pending"
  | "under_review"
  | "resolved"
  | "rejected"
  | "stale";
export type IssuePriority = "low" | "medium" | "high" | "critical";

export interface Issue {
  id: string;
  /** Caller already has a question in this group (backend flag). */
  viewer_has_joined?: boolean;
  /** Caller follows this issue (backend flag). */
  viewer_is_following?: boolean;
  competition_id: string;
  title: string;
  summary: string;
  category: string;
  status: IssueStatus;
  priority: IssuePriority;
  unique_user_count: number;
  message_count: number;
  follower_count: number;
  related_questions: string[];
  sources: Source[];
  suggested_answer: string | null;
  official_answer: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  // ---- CONTRACT_V2 (additive) ----
  scope?: string | null;
  scope_label?: string | null;
  /** 1–2 câu: BTC cần quyết định điều gì. */
  decision_brief?: string | null;
  decision_options?: DecisionOption[];
  decision_basis_ids?: string[];
  activity?: IssueActivity[];
  /** Số câu hỏi đã được chuyển vào nhóm. */
  question_count?: number;
}

/** GET /competitions/{id}/corrections (CONTRACT_V2 §4). */
export interface CompetitionCorrection {
  id: string;
  scope: string;
  scope_label: string;
  round_name: string | null;
  conclusion: string;
  resolved_at: string;
  organizer_label: string;
  source_titles: string[];
  status: "current" | "needs_recheck";
  previous: Array<{ conclusion: string; resolved_at: string; status: string }>;
}

export interface DemoSessionResponse {
  session_id: string;
}

export interface Conversation {
  id: string;
  title: string;
  competition_id: string | null;
  updated_at: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  response: ChatResponse | null;
  created_at: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  issue_id: string;
  conversation_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface PaginatedCompetitions {
  items: Competition[];
  total: number;
  page: number;
  page_size: number;
}

export interface ChatRequestBody {
  competition_id: string | null;
  conversation_id: string | null;
  message: string;
}

export interface CreateIssueRequestBody {
  message_id: string;
}

export interface UpdateIssueStatusBody {
  status: "under_review";
}

export interface ResolveIssueBody {
  official_answer: string;
  source_ids: string[];
  option_id?: string | null;
}

export interface RejectIssueBody {
  reason: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

export interface DemoResetResponse {
  ok: true;
}

export interface HealthResponse {
  status: "ok";
}

/**
 * Frontend-only display metadata (not sent over or expected from the API).
 */
export interface CompetitionUiMeta {
  host_type: "Student Organization" | "Company / Corporate";
  view_count: number;
  team_count: number;
  short_code: string | null;
  open_to: string[];
  parent_categories: string[];
  accent_color: string;
}
