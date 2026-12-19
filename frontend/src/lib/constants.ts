import type { DemoUserRole } from "@/types/api";

export const HACK_HUSTLY_ID = "1bc0393a-5b01-4608-9a4d-13d2ec9d479e";
export const HACK_HUSTLY_SHORT_CODE = "6Egf9ne6yu";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export const POLLING_INTERVAL_MS = 5000;

export interface DemoUserProfile {
  id: DemoUserRole;
  label: string;
  shortLabel: string;
  roleTitle: string;
  avatarText: string;
  badgeColor: string;
  description: string;
}

export const DEMO_USERS: Record<DemoUserRole, DemoUserProfile> = {
  participant_a: {
    id: "participant_a",
    label: "Participant A",
    shortLabel: "Thí sinh A",
    roleTitle: "Simulated Participant",
    avatarText: "PA",
    badgeColor: "bg-blue-500/20 text-blue-300 border-blue-500/40",
    description: "Thí sinh tham gia HACK@HUSTLY (tài khoản mô phỏng A)",
  },
  participant_b: {
    id: "participant_b",
    label: "Participant B",
    shortLabel: "Thí sinh B",
    roleTitle: "Simulated Participant",
    avatarText: "PB",
    badgeColor: "bg-violet-500/20 text-violet-300 border-violet-500/40",
    description: "Thí sinh thứ hai dùng để kiểm thử gom nhóm câu hỏi tương tự",
  },
  organizer: {
    id: "organizer",
    label: "Organizer",
    shortLabel: "BTC / Organizer",
    roleTitle: "Simulated Organizer",
    avatarText: "BTC",
    badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    description: "Ban Tổ Chức HACK@HUSTLY — quản lý AI Inbox & xác minh thông tin",
  },
};

/** Handled locally: opens the user's own request status (real API data). */
export const MY_REQUESTS_PROMPT = "Mình đã gửi câu hỏi chưa?";

export const SUGGESTED_QUESTIONS_HACK = [
  "Chưa biết code có thi được không?",
  "Đội 4 người có hợp lệ không?",
  "Cần nộp những gì?",
  "Hạn nộp bài là khi nào?",
  MY_REQUESTS_PROMPT,
];

export const SUGGESTED_QUESTIONS_GENERAL = [
  "Mình mới vào, nên bắt đầu từ đâu?",
  "Có cuộc thi nào đáng tham gia cho sinh viên năm 2 không?",
  "Mình muốn tìm đồng đội thì làm thế nào?",
  "Cuộc thi Hackathon nào còn mở đơn và có giải thưởng?",
];

export const PARENT_CATEGORIES = [
  "Technology & Engineering",
  "Business & Economics",
  "Creativity & Media",
  "Policy, Law & Society",
  "Entrepreneurship & Innovation",
  "Science & Research",
  "Sustainability & Environment",
  "Education & Leadership",
];

export const COMPETITION_TYPES = [
  "Hackathon",
  "Case Competition",
  "Pitch / Startup",
  "Debate / MUN",
  "Research / Paper",
];

export const STATUS_OPTIONS = ["Upcoming", "Open", "Ongoing", "Completed"];

export const HOST_TYPE_OPTIONS = [
  "Student Organization",
  "Company / Corporate",
];
