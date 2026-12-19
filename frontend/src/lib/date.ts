/**
 * Date & Time formatting utilities — always displayed in Asia/Ho_Chi_Minh (ICT, UTC+7)
 */

const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

export function formatDateVN(iso: string | null | undefined): string {
  if (!iso) return "Chưa cập nhật";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Chưa cập nhật";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateTimeVN(iso: string | null | undefined): string {
  if (!iso) return "Chưa cập nhật";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Chưa cập nhật";
  const time = new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  const date = formatDateVN(iso);
  return `${time} · ${date}`;
}

export function formatDateRangeVN(
  start: string | null | undefined,
  end: string | null | undefined
): string {
  if (!start && !end) return "TBA";
  if (start && end) return `${formatDateVN(start)} – ${formatDateVN(end)}`;
  return formatDateVN(start || end);
}

export function getCalendarPartsVN(iso: string | null | undefined): {
  month: string;
  day: string;
  year: string;
} {
  if (!iso) return { month: "TBA", day: "—", year: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { month: "TBA", day: "—", year: "" };
  const month = new Intl.DateTimeFormat("en-US", {
    timeZone: VN_TIMEZONE,
    month: "short",
  })
    .format(d)
    .toUpperCase();
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: VN_TIMEZONE,
    day: "2-digit",
  }).format(d);
  const year = new Intl.DateTimeFormat("en-US", {
    timeZone: VN_TIMEZONE,
    year: "numeric",
  }).format(d);
  return { month, day, year };
}

export function formatRelativeTimeVN(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffMs = Date.now() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return "vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 14) return `${diffDay} ngày trước`;
  return formatDateVN(iso);
}

export function getDeadlineBadge(
  deadlineIso: string | null | undefined,
  status: string
): { label: string; tone: "green" | "amber" | "red" | "muted" } {
  if (status === "Completed") {
    return { label: "Ended", tone: "muted" };
  }
  if (!deadlineIso) {
    return status === "Ongoing"
      ? { label: "Ongoing", tone: "amber" }
      : { label: "Open now", tone: "green" };
  }
  const dl = new Date(deadlineIso).getTime();
  const now = Date.now();
  const diffDays = Math.ceil((dl - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return status === "Ongoing"
      ? { label: "Build Phase · Ongoing", tone: "amber" }
      : { label: "Applications closed", tone: "muted" };
  }
  if (diffDays === 0) return { label: "Closes today", tone: "red" };
  if (diffDays <= 5) return { label: `${diffDays}d left to apply`, tone: "amber" };
  if (diffDays <= 45) return { label: `${diffDays}d left to apply`, tone: "green" };
  const months = Math.max(1, Math.round(diffDays / 30));
  return { label: `${months} months left to apply`, tone: "green" };
}

const ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Formats extracted source values cleanly for UI display:
 * ISO 8601 timestamps become "DD/MM/YYYY — HH:mm (ICT)" in Asia/Ho_Chi_Minh;
 * plain values (team size, deliverable format, etc.) pass through unchanged.
 */
export function formatSourceValueVN(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (ISO_DATETIME_RE.test(trimmed)) {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      const date = formatDateVN(trimmed);
      const time = new Intl.DateTimeFormat("vi-VN", {
        timeZone: VN_TIMEZONE,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(d);
      return `${date} — ${time}`;
    }
  }
  return trimmed;
}
