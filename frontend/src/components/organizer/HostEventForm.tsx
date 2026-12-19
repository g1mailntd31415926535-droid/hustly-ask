"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { useCreateCompetition } from "@/hooks/use-api";
import { ApiError } from "@/lib/api-client";
import type { Competition, HostedCompetitionBody } from "@/types/api";

const TYPES: { value: string; label: string }[] = [
  { value: "Conference", label: "Sự kiện / Hội thảo" },
  { value: "Workshop", label: "Workshop" },
  { value: "Hackathon", label: "Hackathon" },
  { value: "CaseCompetition", label: "Case Competition" },
  { value: "PitchStartup", label: "Pitch / Startup" },
  { value: "ResearchPaper", label: "Research / Paper" },
  { value: "DebateMUN", label: "Debate / MUN" },
];

interface Row {
  name: string;
  start: string;
  end: string;
  description: string;
}

const EMPTY_ROW: Row = { name: "", start: "", end: "", description: "" };

const field =
  "h-10 w-full rounded-lg border border-white/12 bg-[#101217] px-3 text-[14px] text-white outline-none transition-colors placeholder:text-zinc-600 focus:border-blue-400/70 focus:ring-2 focus:ring-blue-400/20";

function Label({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <span className="mb-1 block text-[13px] font-medium text-zinc-300">
      {children}
      {required && <span className="ml-0.5 text-rose-300">*</span>}
    </span>
  );
}

export function HostEventForm({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (c: Competition) => void;
}) {
  const create = useCreateCompetition();
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [type, setType] = useState("Conference");
  const [location, setLocation] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [deadline, setDeadline] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [benefits, setBenefits] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !create.isPending && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, create.isPending]);

  if (!open || typeof document === "undefined") return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 3) return setError("Nhập tên sự kiện (ít nhất 3 ký tự).");
    if (!host.trim()) return setError("Nhập đơn vị tổ chức.");
    if (description.trim().length < 10) return setError("Mô tả cần ít nhất 10 ký tự.");
    if (start && end && end < start) return setError("Thời gian kết thúc đang trước thời gian bắt đầu.");
    if (url && !/^https:\/\//.test(url.trim())) return setError("Link đăng ký cần bắt đầu bằng https://");
    const body: HostedCompetitionBody = {
      name: name.trim(),
      host_name: host.trim(),
      type,
      description: description.trim(),
      location: location.trim() || null,
      start_date: start || null,
      end_date: end || null,
      registration_deadline: deadline || null,
      registration_url: url.trim() || null,
      rounds: rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          name: r.name.trim(),
          description: r.description.trim(),
          start_date: r.start || null,
          end_date: r.end || null,
        })),
      prizes: benefits.trim() ? [{ name: "Quyền lợi", description: benefits.trim() }] : [],
    };
    try {
      const created = await create.mutateAsync(body);
      onCreated(created);
      setName(""); setHost(""); setLocation(""); setStart(""); setEnd(""); setDeadline("");
      setUrl(""); setDescription(""); setBenefits(""); setRows([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Chưa lưu được sự kiện. Thử lại.");
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/70 px-3 py-6 backdrop-blur-sm sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && !create.isPending && onClose()}
    >
      <form
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="host-event-title"
        className="w-full max-w-[680px] rounded-2xl border border-white/10 bg-[#171a21] shadow-2xl shadow-black/50"
      >
        <div className="flex items-start gap-3 border-b border-white/10 px-5 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
            <CalendarPlus className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="host-event-title" className="text-[17px] font-semibold text-white">
              Thêm sự kiện
            </h2>
            <p className="mt-0.5 text-[13px] text-zinc-400">
              Hustly Ask dùng ngay thông tin này để trả lời thí sinh.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[calc(100dvh-210px)] space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <Label required>Tên sự kiện</Label>
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
            <label className="block">
              <Label required>Đơn vị tổ chức</Label>
              <input className={field} value={host} onChange={(e) => setHost(e.target.value)} />
            </label>
            <label className="block">
              <Label>Loại</Label>
              <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <Label>Địa điểm</Label>
              <input className={field} value={location} onChange={(e) => setLocation(e.target.value)} />
            </label>
            <label className="block">
              <Label>Hạn đăng ký</Label>
              <input type="datetime-local" className={field} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </label>
            <label className="block">
              <Label>Bắt đầu</Label>
              <input type="datetime-local" className={field} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="block">
              <Label>Kết thúc</Label>
              <input type="datetime-local" className={field} value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
            <label className="block sm:col-span-2">
              <Label>Link đăng ký</Label>
              <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </label>
            <label className="block sm:col-span-2">
              <Label required>Mô tả</Label>
              <textarea
                rows={4}
                className={field + " h-auto py-2 leading-6"}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label className="block sm:col-span-2">
              <Label>Quyền lợi / giải thưởng</Label>
              <textarea
                rows={2}
                className={field + " h-auto py-2 leading-6"}
                value={benefits}
                onChange={(e) => setBenefits(e.target.value)}
              />
            </label>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-medium text-zinc-300">Lịch trình</span>
              <button
                type="button"
                disabled={rows.length >= 6}
                onClick={() => setRows((r) => [...r, { ...EMPTY_ROW }])}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-medium text-blue-300 hover:bg-blue-500/10 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm mốc
              </button>
            </div>
            {rows.length === 0 && (
              <p className="rounded-lg border border-dashed border-white/10 px-3 py-2.5 text-[13px] text-zinc-500">
                Không bắt buộc. Thời gian bắt đầu/kết thúc ở trên đã đủ cho một sự kiện một buổi.
              </p>
            )}
            <div className="space-y-2">
              {rows.map((r, i) => (
                <div key={i} className="grid gap-2 rounded-xl border border-white/10 p-2.5 sm:grid-cols-[1fr_170px_170px_auto]">
                  <input
                    className={field}
                    placeholder="Tên mốc (VD: Keynote)"
                    value={r.name}
                    onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  />
                  <input
                    type="datetime-local"
                    aria-label="Bắt đầu mốc"
                    className={field}
                    value={r.start}
                    onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))}
                  />
                  <input
                    type="datetime-local"
                    aria-label="Kết thúc mốc"
                    className={field}
                    value={r.end}
                    onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))}
                  />
                  <button
                    type="button"
                    aria-label="Xóa mốc"
                    onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <input
                    className={field + " sm:col-span-4"}
                    placeholder="Mô tả ngắn (không bắt buộc)"
                    value={r.description}
                    onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))}
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[13px] text-rose-200">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-5 py-3">
          <p className="mr-auto text-[12px] text-zinc-500">
            Chỉ lưu trong lượt demo này. Trang Hustly thật không bị sửa.
          </p>
          <button
            type="button"
            onClick={onClose}
            disabled={create.isPending}
            className="rounded-lg border border-white/15 px-3.5 py-2 text-[13px] font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={create.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-[13px] font-semibold text-zinc-950 hover:opacity-90 disabled:opacity-60"
          >
            {create.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Thêm sự kiện
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
