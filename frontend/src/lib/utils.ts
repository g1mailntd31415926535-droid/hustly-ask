import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Competition, CompetitionUiMeta, Source } from "@/types/api";
import rawUiMeta from "@/data/competition-ui-meta.json";
import { HACK_HUSTLY_ID } from "./constants";
import { formatSourceValueVN } from "./date";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TYPE_DISPLAY_MAP: Record<string, string> = {
  Hackathon: "Hackathon",
  CaseCompetition: "Case Competition",
  PitchStartup: "Pitch / Startup",
  DebateMUN: "Debate / MUN",
  ResearchPaper: "Research / Paper",
};

export function normalizeCompetitionType(rawType: string): string {
  return TYPE_DISPLAY_MAP[rawType] || rawType;
}

/**
 * Snapshot dates from public Hustlyspace data keep raw status="Open" on past events.
 * Compute accurate display status from dates while preserving HACK@HUSTLY as Ongoing.
 */
export function computeDisplayStatus(comp: Competition): string {
  if (comp.id === HACK_HUSTLY_ID) return "Ongoing";
  const refNow = new Date("2026-12-19T00:00:00Z").getTime();
  const start = comp.start_date ? new Date(comp.start_date).getTime() : null;
  const end = comp.end_date ? new Date(comp.end_date).getTime() : null;
  const dl = comp.registration_deadline
    ? new Date(comp.registration_deadline).getTime()
    : null;
  if (start && start > refNow && (!dl || dl > refNow)) return "Upcoming";
  if (dl && dl > refNow) return "Open";
  if (end && end >= refNow) return "Ongoing";
  return "Completed";
}

export function normalizeCompetitionForDisplay(comp: Competition): Competition {
  return {
    ...comp,
    type: normalizeCompetitionType(comp.type),
    status: computeDisplayStatus(comp),
  };
}

const CATEGORY_VI_MAP: Record<string, string> = {
  due: "Hạn nộp bài",
  registration: "Hạn đăng ký",
  register: "Cách đăng ký",
  format: "Hồ sơ nộp bài",
  method: "Cách thức nộp",
  team: "Quy mô đội thi",
  code: "Lập trình & AI",
  video: "Video demo",
  memo: "Founder Memo",
  speaker: "Diễn giả",
  host: "Ban tổ chức",
  place: "Địa điểm / Hình thức",
  fee: "Lệ phí",
  prize: "Giải thưởng",
  time: "Lịch trình",
  result: "Công bố kết quả",
  demo: "Demo Day",
  rubric: "Tiêu chí chấm điểm",
  eligibility: "Đối tượng tham gia",
  prototype: "Prototype",
  pool: "Hạn ghép đội",
  kickoff: "Kickoff",
  repo: "Repository",
  about: "Tổng quan",
  judges: "Ban giám khảo",
  duration: "Thời lượng thi",
  presentation: "Thời lượng trình bày",
  ownership: "Bản quyền sản phẩm",
  directions: "Đề bài",
  folder: "Thư mục nộp bài",
  other: "Câu hỏi khác",
};

export function formatCategoryLabel(category: string): string {
  return CATEGORY_VI_MAP[category.toLowerCase()] || category;
}

/**
 * Picks two sources with DISTINCT values for side-by-side conflict comparison,
 * ensuring Source A and Source B never display identical values when 3+ sources exist.
 */
export function pickConflictPair(sources: Source[]): {
  sourceA: Source | null;
  sourceB: Source | null;
  additional: Source[];
} {
  if (!sources || sources.length === 0) {
    return { sourceA: null, sourceB: null, additional: [] };
  }
  const sourceA = sources[0];
  const normA = formatSourceValueVN(sourceA.value).toLowerCase();
  const distinctIdx = sources.findIndex(
    (s, idx) =>
      idx > 0 && formatSourceValueVN(s.value).toLowerCase() !== normA
  );
  const idxB = distinctIdx !== -1 ? distinctIdx : sources.length > 1 ? 1 : -1;
  const sourceB = idxB !== -1 ? sources[idxB] : null;
  const additional = sources.filter((_, idx) => idx !== 0 && idx !== idxB);
  return { sourceA, sourceB, additional };
}

const uiMetaRecord = rawUiMeta as Record<string, CompetitionUiMeta>;

export function getCompetitionUiMeta(comp: Competition): CompetitionUiMeta {
  const existing = uiMetaRecord[comp.id];
  if (existing) return existing;

  const isStudentOrg = /(club|clb|university|đại học|hội sinh viên|đoàn|student|school)/i.test(
    comp.host_name
  );

  return {
    host_type: isStudentOrg ? "Student Organization" : "Company / Corporate",
    view_count: Math.max(120, comp.participant_count * 12),
    team_count: Math.max(1, Math.round(comp.participant_count / 3)),
    short_code: null,
    open_to: ["UniversityStudent"],
    parent_categories: comp.categories.slice(0, 2),
    accent_color: "blue",
  };
}

export function formatViewCount(views: number): string {
  if (views >= 1000) {
    const val = (views / 1000).toFixed(views >= 10000 ? 1 : 1);
    return `${val.replace(/\.0$/, "")}K`;
  }
  return String(views);
}

export function formatParticipantType(code: string): string {
  switch (code) {
    case "HighSchoolStudent":
      return "High School Student";
    case "UniversityStudent":
      return "University Student";
    case "Professional":
      return "Professional";
    default:
      return code;
  }
}

export function formatTeamSize(
  min: number | null | undefined,
  max: number | null | undefined
): string | null {
  if (min && max) {
    return min === max ? `Team ${min}` : `Team ${min}–${max}`;
  }
  if (max) return `Up to ${max}`;
  if (min) return `Min ${min}`;
  return null;
}

export function getStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "open":
      return "bg-[#16a34a] text-white border-[#15803d]";
    case "ongoing":
      return "bg-amber-500 text-white border-amber-600";
    case "upcoming":
      return "bg-blue-600 text-white border-blue-700";
    case "completed":
      return "bg-zinc-700/80 text-zinc-200 border-zinc-600";
    default:
      return "bg-zinc-700 text-zinc-100 border-zinc-600";
  }
}

export function getIssueStatusMeta(status: string): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "pending":
      return {
        label: "Đã gửi",
        badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      };
    case "under_review":
      return {
        label: "BTC đang xem",
        badgeClass: "bg-blue-500/15 text-blue-300 border-blue-500/35",
      };
    case "resolved":
      return {
        label: "Đã xác minh",
        badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
      };
    case "rejected":
      return {
        label: "BTC đã từ chối",
        badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/35",
      };
    case "stale":
    case "needs_recheck":
      return {
        label: "Cần kiểm tra lại",
        badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      };
    default:
      return {
        label: status,
        badgeClass: "bg-zinc-500/15 text-zinc-300 border-zinc-500/35",
      };
  }
}

export function getPriorityMeta(priority: string): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (priority) {
    case "critical":
      return {
        label: "Khẩn cấp",
        badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/35",
        dotClass: "bg-rose-400",
      };
    case "high":
      return {
        label: "Ưu tiên cao",
        badgeClass: "bg-orange-500/15 text-orange-300 border-orange-500/35",
        dotClass: "bg-orange-400",
      };
    case "medium":
      return {
        label: "Trung bình",
        badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/35",
        dotClass: "bg-sky-400",
      };
    default:
      return {
        label: "Thấp",
        badgeClass: "bg-zinc-500/15 text-zinc-300 border-zinc-500/35",
        dotClass: "bg-zinc-400",
      };
  }
}
