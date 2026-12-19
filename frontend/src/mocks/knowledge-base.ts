import type { Competition, Source } from "@/types/api";
import { HACK_HUSTLY_ID } from "@/lib/constants";

export type KnowledgeTopicKey =
  | "hack_deadline"
  | "hack_late"
  | "hack_submission"
  | "hack_edit_after_submit"
  | "hack_penalty"
  | "hack_team_size"
  | "hack_coding"
  | "hack_prizes"
  | "hack_demo_day"
  | "hack_discord"
  | "general_open_hackathons"
  | "general_competition_lookup"
  | "simulate_error"
  | "unknown";

export const HACK_SOURCES: Record<string, Source> = {
  // NOTE (mock only): booklet excerpts are manually reconciled facts from the
  // BTC notice of 17/12 and Booklet Final, not verbatim PDF quotes.
  booklet_old_p6_deadline: {
    id: "src-booklet-v1-p6-deadline",
    title: "Booklet (bản 16/12, đã thay thế) — Trang 6, 10",
    type: "booklet",
    url: null,
    page: 6,
    excerpt:
      "Bản đầu ghi hạn nộp bài 23:59 ngày 19/12/2026. Trường này đã được thay thế bởi Booklet Final.",
    value: "19/12/2026 — 23:59",
    updated_at: "2026-12-16T13:00:00.000Z",
  },
  booklet_final_p6_deadline: {
    id: "src-booklet-final-p6-deadline",
    title: "Booklet Final — Trang 6, 10",
    type: "booklet",
    url: null,
    page: 6,
    excerpt:
      "Hạn nộp bài vòng Build Phase: 21:00 ngày 19/12/2026 (giờ Việt Nam). Đăng ký đã đóng lúc 20:00 ngày 13/12.",
    value: "19/12/2026 — 21:00",
    updated_at: "2026-12-17T02:30:00.000Z",
  },
  build_phase_settings: {
    id: "src-build-phase-settings",
    title: "Build Phase — Cấu hình cuộc thi",
    type: "competition_settings",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt:
      "Pitch deck (tối đa 10 slide) cần được nộp trên hustly trước 21:00 ngày 19/12/2026. Bài nộp sau thời hạn sẽ không được tiếp nhận.",
    value: "19/12/2026 — 21:00",
    updated_at: "2026-12-17T02:23:54.776Z",
  },
  update_1712_dates: {
    id: "src-update-1712-dates",
    title: "Update 📢 HACK@HUSTLY | IMPORTANT DATES",
    type: "announcement",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt:
      "21:00 – 19/12/2026: Deadline nộp sản phẩm. 12:00 – 20/12/2026: Công bố kết quả vào vòng Demo Day. 15:00 – 20/12/2026: Demo Day tại Discord Chat room 1.",
    value: "19/12/2026 — 21:00",
    updated_at: "2026-12-17T02:34:53.457Z",
  },
  booklet_p5_submission: {
    id: "src-booklet-p5-submission",
    title: "Booklet Final — Trang 5–6",
    type: "booklet",
    url: null,
    page: 5,
    excerpt:
      "Thư mục Google Drive đúng 2 file: Founder memo (tối đa 1 trang A4, dòng đầu là link prototype và repo nếu có) và video demo tối đa 3 phút. Tên thư mục TÊNĐỘI_HACK@HUSTLY_2026, bật xem qua link, dán link qua form Hustly.",
    value: "Folder Drive: Founder memo + video demo",
    updated_at: "2026-12-16T13:00:00.000Z",
  },
  build_phase_submission: {
    id: "src-build-phase-submission",
    title: "Build Phase — Mô tả vòng thi trên Hustlyspace",
    type: "competition_settings",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt:
      "Pitch deck (tối đa 10 slide) cần được nộp trên hustly trước 21:00 ngày 19/12/2026. Hình thức cấu hình hệ thống: link.",
    value: "Pitch deck (tối đa 10 slide)",
    updated_at: "2026-12-17T02:23:54.776Z",
  },
  booklet_team_size: {
    id: "src-booklet-team-size",
    title: "Booklet & Cấu hình Hustlyspace",
    type: "competition_settings",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: 4,
    excerpt:
      "Đội 2–3 người. Mỗi người chỉ được ở 1 đội. Cấu hình hệ thống: minTeamSize = 2, maxTeamSize = 3.",
    value: "2–3 thành viên / đội",
    updated_at: "2026-12-17T02:23:54.776Z",
  },
  instagram_launch_team: {
    id: "src-instagram-launch-team",
    title: "Bài đăng Instagram @hustly.space (01/12/2026)",
    type: "social_post",
    url: "https://www.instagram.com/hustly.space/",
    page: null,
    excerpt:
      "Mỗi đội có 2–4 thành viên và cần ít nhất 1 thành viên ngoài lĩnh vực lập trình.",
    value: "2–4 thành viên / đội",
    updated_at: "2026-12-01T10:00:00.000Z",
  },
  build_phase_rules_coding: {
    id: "src-build-phase-rules-coding",
    title: "Build Phase — Quy định cuộc thi (Hustlyspace)",
    type: "competition_rules",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt:
      "Không bắt buộc phải code. Nếu có code, code phải được viết trong thời gian hackathon, từ kickoff đến hạn nộp. Được phép dùng mọi công cụ, kể cả AI và no-code. Không nộp dự án đã làm từ trước.",
    value: "Không bắt buộc biết lập trình (cho phép AI & no-code)",
    updated_at: "2026-12-17T02:23:54.776Z",
  },
  booklet_p8_tools: {
    id: "src-booklet-p8-tools",
    title: "HACK@HUSTLY Booklet — Trang 8",
    type: "booklet",
    url: "https://drive.google.com/file/d/1c0gS0M9x1d6NrGTUlyJoeAMXlENXf0Ih/view?usp=sharing",
    page: 8,
    excerpt:
      "Dù bạn là Developer, Designer hay Business Enthusiast đều có thể tham gia. Khuyến khích sử dụng công cụ AI, low-code, no-code để tạo sản phẩm vận hành thực tế.",
    value: "Hỗ trợ mọi nền tảng AI / No-code / Prototype",
    updated_at: "2026-12-16T13:00:00.000Z",
  },
  prizes_official: {
    id: "src-prizes-official",
    title: "Cơ cấu giải thưởng — Trang cuộc thi HACK@HUSTLY",
    type: "competition_settings",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt:
      "Giải Nhất: 2.000.000 VND + hustly Logo Takeover 01 tuần + Connection Day. Giải Nhì: 1.000.000 VND + Connection Day. Giải Ba: 500.000 VND + Connection Day. Tất cả đội thi nhận Certificate of Participation, Featured on hustly, Free Workshop và Judge Feedback.",
    value: "Tổng giải tiền mặt 3.500.000 VND + Đặc quyền cùng hustly",
    updated_at: "2026-12-17T02:23:54.776Z",
  },
  demo_day_settings: {
    id: "src-demo-day-settings",
    title: "Vòng Demo Day — Cấu hình Hustlyspace",
    type: "competition_settings",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt:
      "Top 8 đội xuất sắc nhất trình bày trực tuyến trên Discord hustly (15:00 – 17:00 ngày 20/12/2026). Mỗi đội có 5–7 phút demo theo hình thức tự chọn, sau đó là phần hỏi đáp cùng Ban Giám khảo.",
    value: "Top 8 · 15:00 ngày 20/12/2026 trên Discord (5–7 phút demo + Q&A)",
    updated_at: "2026-12-17T02:23:54.776Z",
  },
  discord_old_update: {
    id: "src-discord-old",
    title: "Update 02/12/2026 — Make sure to join our Discord",
    type: "announcement",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt: "Join our Discord now: https://discord.gg/FDp48sQzC",
    value: "discord.gg/FDp48sQzC",
    updated_at: "2026-12-02T16:36:35.017Z",
  },
  discord_latest_update: {
    id: "src-discord-latest",
    title: "Update 17/12/2026 — HACK@HUSTLY | IMPORTANT DATES",
    type: "announcement",
    url: "https://www.hustlyspace.com/c/6Egf9ne6yu",
    page: null,
    excerpt: "Link Discord chính thức mới nhất: https://discord.gg/PN4sQfxEW (Chat room 1 cho công bố Top 8 và Demo Day).",
    value: "discord.gg/PN4sQfxEW",
    updated_at: "2026-12-17T02:34:53.457Z",
  },
};

function normalizeVi(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

export function classifyQuestion(
  message: string,
  competitionId: string | null,
  competitions: Competition[]
): {
  topic: KnowledgeTopicKey;
  matchedCompetition: Competition | null;
} {
  const norm = normalizeVi(message);

  if (norm.includes("test error") || norm.includes("simulate error") || norm.includes("loi mang")) {
    return { topic: "simulate_error", matchedCompetition: null };
  }

  // Try matching a specific non-HACK competition mentioned in text
  const mentionsHack =
    norm.includes("hack@hustly") ||
    norm.includes("hack hustly") ||
    norm.includes("hustly") ||
    competitionId === HACK_HUSTLY_ID;

  // Check if user asks about another specific competition by name
  let matchedComp: Competition | null = null;
  if (competitionId) {
    matchedComp = competitions.find((c) => c.id === competitionId) || null;
  }
  if (!matchedComp || competitionId === null) {
    for (const comp of competitions) {
      if (comp.id === HACK_HUSTLY_ID) continue;
      const compNorm = normalizeVi(comp.name);
      const shortWords = compNorm.split(/\s+/).filter((w) => w.length >= 4);
      if (
        norm.includes(compNorm.slice(0, 18)) ||
        (norm.includes("mit") && compNorm.includes("mit")) ||
        (norm.includes("diamond challenge") && compNorm.includes("diamond challenge")) ||
        (norm.includes("blue ocean") && compNorm.includes("blue ocean")) ||
        (norm.includes("acsl") && compNorm.includes("acsl")) ||
        (shortWords.length >= 2 &&
          shortWords.slice(0, 3).every((w) => norm.includes(w)))
      ) {
        matchedComp = comp;
        break;
      }
    }
  }

  // General discovery question on Home page
  if (
    !competitionId &&
    !matchedComp &&
    (norm.includes("cuoc thi nao") ||
      norm.includes("hackathon nao") ||
      norm.includes("dang mo dang ky") ||
      norm.includes("dang mo don") ||
      norm.includes("tim cuoc thi"))
  ) {
    return { topic: "general_open_hackathons", matchedCompetition: null };
  }

  // If asking about a non-HACK competition
  if (matchedComp && matchedComp.id !== HACK_HUSTLY_ID) {
    return { topic: "general_competition_lookup", matchedCompetition: matchedComp };
  }

  // HACK@HUSTLY or default context intents
  if (
    mentionsHack ||
    !competitionId
  ) {
    // 0a. Editing / resubmitting after the first submission (its own scope)
    if (
      norm.includes("sua link") ||
      norm.includes("nop lai") ||
      norm.includes("thay file") ||
      norm.includes("doi link") ||
      norm.includes("cap nhat link") ||
      norm.includes("edit the link") ||
      norm.includes("resubmit")
    ) {
      return {
        topic: "hack_edit_after_submit",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 0b. Penalties / slide limits (never the same scope as required files)
    if (
      norm.includes("tru diem") ||
      norm.includes("bi phat") ||
      norm.includes("penalty") ||
      norm.includes("bao nhieu slide") ||
      norm.includes("vuot so slide")
    ) {
      return {
        topic: "hack_penalty",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 0c. "22h còn kịp không?" — after the 21:00 deadline
    if (
      /\b(22|23)\s*(h|gio|:00)/.test(norm) ||
      norm.includes("nop muon") ||
      norm.includes("nop tre")
    ) {
      return {
        topic: "hack_late",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 1. Deadline intent
    if (
      norm.includes("han nop") ||
      norm.includes("deadline") ||
      norm.includes("may gio nop") ||
      norm.includes("khi nao nop") ||
      norm.includes("21:00") ||
      norm.includes("23:59") ||
      norm.includes("19/12") ||
      norm.includes("thoi han nop") ||
      norm.includes("chot nop") ||
      (norm.includes("booklet") && (norm.includes("khac nhau") || norm.includes("website") || norm.includes("han")))
    ) {
      return {
        topic: "hack_deadline",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 2. Submission format / deliverables conflict intent
    if (
      norm.includes("nop nhung gi") ||
      norm.includes("phai nop") ||
      norm.includes("nop gi") ||
      norm.includes("chi can") ||
      norm.includes("can nop gi") ||
      norm.includes("nop bai nhu the nao") ||
      norm.includes("pitch deck") ||
      norm.includes("founder memo") ||
      norm.includes("google drive") ||
      norm.includes("san pham nop") ||
      norm.includes("dinh dang nop") ||
      norm.includes("deliverable") ||
      norm.includes("submit what")
    ) {
      return {
        topic: "hack_submission",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 3. Coding / no-code rules
    if (
      norm.includes("lap trinh") ||
      norm.includes("biet code") ||
      norm.includes("no-code") ||
      norm.includes("nocode") ||
      norm.includes("cong cu ai") ||
      norm.includes("dung ai") ||
      norm.includes("bat buoc code")
    ) {
      return {
        topic: "hack_coding",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 4. Team size conflict
    if (
      norm.includes("bao nhieu thanh vien") ||
      norm.includes("so thanh vien") ||
      norm.includes("team size") ||
      norm.includes("may nguoi") ||
      /\b\d\s*nguoi\b/.test(norm) ||
      norm.includes("doi thi") ||
      norm.includes("1 doi") ||
      norm.includes("mot doi")
    ) {
      return {
        topic: "hack_team_size",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 5. Prizes
    if (
      norm.includes("giai thuong") ||
      norm.includes("prize") ||
      norm.includes("tien thuong") ||
      norm.includes("chung nhan") ||
      norm.includes("certificate")
    ) {
      return {
        topic: "hack_prizes",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 6. Demo Day
    if (
      norm.includes("demo day") ||
      norm.includes("top 8") ||
      norm.includes("thuyet trinh") ||
      norm.includes("trinh bay") ||
      norm.includes("20/12")
    ) {
      return {
        topic: "hack_demo_day",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }

    // 7. Discord link
    if (norm.includes("discord") || norm.includes("kenh ho tro") || norm.includes("chat room")) {
      return {
        topic: "hack_discord",
        matchedCompetition:
          competitions.find((c) => c.id === HACK_HUSTLY_ID) || null,
      };
    }
  }

  return {
    topic: "unknown",
    matchedCompetition: matchedComp,
  };
}
