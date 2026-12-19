"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  History,
  Inbox,
  ListChecks,
  Minus,
  SquarePen,
  X,
} from "lucide-react";
import {
  DEMO_USERS,
  HACK_HUSTLY_ID,
  MY_REQUESTS_PROMPT,
  SUGGESTED_QUESTIONS_GENERAL,
  SUGGESTED_QUESTIONS_HACK,
} from "@/lib/constants";
import { formatRelativeTimeVN } from "@/lib/date";
import { cn, getIssueStatusMeta } from "@/lib/utils";
import { ApiError } from "@/lib/api-client";
import {
  useCompetitions,
  useConversationMessages,
  useConversations,
  useCreateIssue,
  useFollowIssue,
  useIssues,
  useNotifications,
  useSendChat,
} from "@/hooks/use-api";
import { useAssistantStore } from "@/store/assistant-store";
import { useDemoStore } from "@/store/demo-store";
import { useSessionStore } from "@/store/session-store";
import { useToast } from "@/components/providers/ToastProvider";
import { HustlyMark } from "@/components/layout/HustlyLogo";
import { ErrorResponseCard, ResponseCard } from "./ResponseCard";

interface LocalFailedAttempt {
  prompt: string;
  errorMessage: string;
}

/** First n characters of an answer, with an unfinished **bold** closed so the
 * partial Markdown never shows stray asterisks. */
function partialAnswer(text: string, n: number) {
  const part = text.slice(0, n);
  return (part.match(/\*\*/g)?.length ?? 0) % 2 ? `${part}**` : part;
}

export function FloatingAssistant() {
  const {
    isOpen,
    showHistory,
    activeConversationId,
    contextCompetitionId,
    contextCompetitionName,
    draftPrompt,
    toggleAssistant,
    closeAssistant,
    setShowHistory,
    setActiveConversationId,
    setContextCompetition,
    startNewConversation,
    clearDraftPrompt,
  } = useAssistantStore();

  const demoUser = useDemoStore((s) => s.demoUser);
  const sessionId = useSessionStore((s) => s.sessionId);
  const isOrganizer = demoUser === "organizer";
  // In the organizer workspace the launcher stays small, bottom-left and never
  // shows the first-visit hint, so it cannot cover content or the publish bar.
  const onOrganizerPage = (usePathname() || "").startsWith("/organizer");
  const { pushToast } = useToast();

  const [showNudge, setShowNudge] = useState(false);
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      !localStorage.getItem("hustly-ask-nudge-seen")
    ) {
      const t = setTimeout(() => setShowNudge(true), 1200);
      return () => clearTimeout(t);
    }
  }, []);
  const dismissNudge = () => {
    setShowNudge(false);
    localStorage.setItem("hustly-ask-nudge-seen", "1");
  };
  // Opening the assistant by any route counts as having seen the nudge.
  useEffect(() => {
    if (isOpen && showNudge) {
      setShowNudge(false);
      localStorage.setItem("hustly-ask-nudge-seen", "1");
    }
  }, [isOpen, showNudge]);

  const [input, setInput] = useState("");
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<string | null>(
    null
  );
  const [failedAttempt, setFailedAttempt] = useState<LocalFailedAttempt | null>(
    null
  );
  const [submittingMessageId, setSubmittingMessageId] = useState<string | null>(
    null
  );
  const [followingIssueId, setFollowingIssueId] = useState<string | null>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [showMyRequests, setShowMyRequests] = useState(false);
  const [isSlow, setIsSlow] = useState(false);

  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const lastMessageRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setContextMenuOpen(false);
      }
    }
    if (contextMenuOpen) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [contextMenuOpen]);

  const { data: conversations = [] } = useConversations();
  const {
    data: messages = [],
    isLoading: isLoadingMessages,
    error: messagesError,
  } = useConversationMessages(activeConversationId);
  const { data: notifications = [] } = useNotifications();
  const { data: userIssues = [] } = useIssues();
  const { data: compsData } = useCompetitions({ q: "", page: 1, page_size: 25 });

  const followedIssueIds = new Set(userIssues.map((i) => i.id));

  const sendChat = useSendChat();
  const createIssue = useCreateIssue();
  const followIssue = useFollowIssue();

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const selectableCompetitions = compsData?.items ?? [];

  // A remembered conversation that no longer exists in this session (e.g.
  // after Reset Demo) is dropped instead of spinning forever.
  useEffect(() => {
    if (
      messagesError instanceof ApiError &&
      (messagesError.status === 404 || messagesError.status === 403)
    ) {
      setActiveConversationId(null);
    }
  }, [messagesError, setActiveConversationId]);

  // Never continue a conversation that belongs to another competition than
  // the page/context the user is on now (no context bleed after refresh).
  useEffect(() => {
    if (!activeConversationId || !contextCompetitionId) return;
    const conv = conversations.find((c) => c.id === activeConversationId);
    if (conv && conv.competition_id && conv.competition_id !== contextCompetitionId) {
      setActiveConversationId(null);
    }
  }, [activeConversationId, contextCompetitionId, conversations, setActiveConversationId]);

  // A fresh answer is revealed character by character. While it types, the
  // view follows the text only as long as the user stays at the bottom: any
  // scroll up hands control back to the user until they return to the end.
  const [typing, setTyping] = useState<{ id: string; n: number } | null>(null);
  const followRef = useRef(true);
  const typingAnswer = typing
    ? messages.find((m) => m.response?.message_id === typing.id)?.response
        ?.answer
    : undefined;
  const typingLen = typingAnswer?.length ?? 0;
  const typingId = typing?.id;
  useEffect(() => {
    if (!typingId || !typingLen) return;
    // Time based, so a throttled tab still finishes on time: ~70 characters
    // a second for short replies, long ones done in about 5 s.
    const perMs = Math.max(0.07, typingLen / 5000);
    const start = performance.now();
    const iv = setInterval(() => {
      const n = Math.min(
        typingLen,
        Math.floor((performance.now() - start) * perMs) + 1
      );
      if (n >= typingLen) {
        clearInterval(iv);
        setTyping(null);
      } else {
        setTyping((t) => (t && t.id === typingId ? { ...t, n } : t));
      }
    }, 24);
    return () => clearInterval(iv);
  }, [typingId, typingLen]);
  const wasTypingRef = useRef(false);
  useLayoutEffect(() => {
    const body = scrollBodyRef.current;
    const active = Boolean(typing && typingLen);
    // Follow while typing, and once more when the sources and actions appear.
    if (body && followRef.current && (active || wasTypingRef.current)) {
      body.scrollTop = body.scrollHeight;
    }
    wasTypingRef.current = active;
  }, [typing, typingLen]);
  const onBodyScroll = () => {
    const body = scrollBodyRef.current;
    if (!body) return;
    followRef.current =
      body.scrollHeight - body.scrollTop - body.clientHeight < 48;
  };

  // Scroll to the START of the newest turn (never to the very bottom), so the
  // first line of a long answer stays visible. Polls that do not add messages
  // never move the scroll position.
  const lastMessageId = messages.length
    ? messages[messages.length - 1].id
    : null;
  useLayoutEffect(() => {
    if (!isOpen || showHistory) return;
    const target = lastMessageRef.current;
    const body = scrollBodyRef.current;
    if (!body) return;
    if (!target) {
      body.scrollTo({ top: 0 });
      return;
    }
    const top =
      target.getBoundingClientRect().top -
      body.getBoundingClientRect().top +
      body.scrollTop -
      8;
    body.scrollTo({ top: Math.max(0, top) });
  }, [isOpen, showHistory, lastMessageId, optimisticUserMsg, failedAttempt]);

  // Focus management: composer on open, launcher on close; Escape closes.
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const t = setTimeout(() => textareaRef.current?.focus(), 60);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          const dialogOpen = document.querySelector('[aria-modal="true"]');
          if (!dialogOpen) closeAssistant();
        }
      };
      document.addEventListener("keydown", onKey);
      return () => {
        clearTimeout(t);
        document.removeEventListener("keydown", onKey);
      };
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
  }, [isOpen, closeAssistant]);

  // Tell the user when the server is slow instead of an endless spinner.
  useEffect(() => {
    if (!sendChat.isPending) {
      setIsSlow(false);
      return;
    }
    const t = setTimeout(() => setIsSlow(true), 8000);
    return () => clearTimeout(t);
  }, [sendChat.isPending]);

  useEffect(() => {
    if (isOpen && draftPrompt) {
      const promptToRun = draftPrompt;
      clearDraftPrompt();
      void handleSend(promptToRun);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, draftPrompt]);

  // Role / session switch: the store already swapped the conversation; only
  // local, unsent UI state has to go.
  useEffect(() => {
    setOptimisticUserMsg(null);
    setFailedAttempt(null);
    setShowMyRequests(false);
  }, [demoUser, sessionId]);

  async function handleSend(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || sendChat.isPending) return;

    setFailedAttempt(null);
    setShowMyRequests(false);
    setOptimisticUserMsg(text);
    setInput("");
    setTyping(null);
    followRef.current = true;

    try {
      const res = await sendChat.mutateAsync({
        competition_id: contextCompetitionId,
        conversation_id: activeConversationId,
        message: text,
      });
      setActiveConversationId(res.conversation_id);
      setTyping({ id: res.message_id, n: 0 });
      setOptimisticUserMsg(null);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Không thể kết nối máy chủ. Thử gửi lại câu hỏi.";
      setOptimisticUserMsg(null);
      setInput(text);
      setFailedAttempt({ prompt: text, errorMessage: msg });
    }
  }

  async function handleRequestVerification(messageId: string) {
    setSubmittingMessageId(messageId);
    try {
      const created = await createIssue.mutateAsync(messageId);
      pushToast({
        tone: "success",
        title:
          created.unique_user_count > 1
            ? "Đã thêm câu hỏi của bạn vào nhóm đang chờ BTC"
            : "Đã gửi câu hỏi tới BTC",
        description: `Trạng thái: ${getIssueStatusMeta(created.status).label} · ${created.unique_user_count} người đã hỏi · ${created.follower_count} người theo dõi. Bạn sẽ nhận thông báo khi BTC trả lời.`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Chưa thể gửi yêu cầu xác minh",
        description:
          err instanceof ApiError
            ? err.message
            : "Vui lòng thử lại sau giây lát.",
      });
    } finally {
      setSubmittingMessageId(null);
    }
  }

  async function handleFollowIssue(issueId: string) {
    setFollowingIssueId(issueId);
    try {
      const updated = await followIssue.mutateAsync(issueId);
      pushToast({
        tone: "success",
        title: "Đã đăng ký nhận thông báo",
        description: `Câu hỏi của bạn không được thêm vào nhóm. Bạn là một trong ${updated.follower_count} người sẽ nhận thông báo khi BTC trả lời.`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Không thể bật theo dõi",
        description:
          err instanceof ApiError
            ? err.message
            : "Vui lòng thử lại sau giây lát.",
      });
    } finally {
      setFollowingIssueId(null);
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const isHackContext = contextCompetitionId === HACK_HUSTLY_ID;
  const welcomeCopy = isOrganizer
    ? "Bạn đang ở vai BTC (mô phỏng). Câu hỏi của thí sinh được gom nhóm trong AI Inbox để BTC trả lời một lần cho nhiều người."
    : contextCompetitionName
    ? `Chào bạn! Mình trả lời câu hỏi về ${contextCompetitionName} dựa trên trang cuộc thi, booklet và thông báo của BTC, luôn kèm nguồn. Điều gì chưa có nguồn, mình sẽ nói rõ và giúp bạn gửi câu hỏi tới BTC.`
    : "Chào bạn! Mình là Hustly Ask. Mình giúp bạn hiểu thể lệ, hạn nộp, đội thi của các cuộc thi trên Hustly dựa trên thông tin đã công bố, luôn kèm nguồn. Điều gì chưa có nguồn, mình sẽ nói rõ thay vì đoán.";

  const suggestedQuestions = isHackContext
    ? SUGGESTED_QUESTIONS_HACK
    : contextCompetitionName
    ? [
        `Hạn đăng ký của ${contextCompetitionName} là khi nào?`,
        `Quy mô đội thi của ${contextCompetitionName}?`,
        `${contextCompetitionName} có những vòng thi nào?`,
      ]
    : SUGGESTED_QUESTIONS_GENERAL;

  const myRequests = isOrganizer ? [] : userIssues;

  const userProfile = DEMO_USERS[demoUser];

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Mobile backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={closeAssistant}
              className="fixed inset-0 z-50 bg-black/65 sm:hidden"
            />

            {/* Chat Panel — Matte Hustlyspace dark surface, crisp 1px structural framing */}
            <motion.section
              role="dialog"
              aria-label="Hustly Ask"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "fixed z-50 flex flex-col overflow-hidden border border-white/[0.12] bg-[#121419] shadow-[0_24px_64px_rgba(0,0,0,0.72)]",
                // Mobile bottom sheet
                "inset-x-0 bottom-0 h-[86dvh] rounded-t-2xl",
                // Desktop panel (416px wide, compact & unobtrusive)
                "sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(640px,calc(100dvh-160px))] sm:w-[416px] sm:rounded-2xl"
              )}
            >
              {/* Compact Native Header */}
              <header className="shrink-0 border-b border-white/[0.08] bg-[#15181e] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-[#1c2028] text-white">
                      <HustlyMark className="h-4 w-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-[14px] font-bold tracking-tight text-white">
                          Hustly Ask
                        </h2>
                        <span className="text-[11px] text-zinc-500">
                          {userProfile.label}
                        </span>
                      </div>
                      {/* Inline Custom Competition Context Switcher (no native OS caret artifacts) */}
                      <div ref={contextMenuRef} className="relative mt-0.5">
                        <button
                          type="button"
                          onClick={() => setContextMenuOpen((v) => !v)}
                          aria-haspopup="listbox"
                          aria-expanded={contextMenuOpen}
                          className="inline-flex max-w-[225px] items-center gap-1 text-[11.5px] font-medium text-zinc-400 transition-colors hover:text-zinc-200"
                        >
                          <span className="truncate">
                            {contextCompetitionName ||
                              (contextCompetitionId === HACK_HUSTLY_ID
                                ? "HACK@HUSTLY"
                                : "Tất cả cuộc thi")}
                          </span>
                          <ChevronDown
                            className={cn(
                              "h-3 w-3 shrink-0 text-zinc-500 transition-transform duration-150",
                              contextMenuOpen && "rotate-180"
                            )}
                          />
                        </button>

                        {contextMenuOpen && (
                          <div
                            role="listbox"
                            className="absolute left-0 top-6 z-30 max-h-56 w-[260px] overflow-y-auto rounded-xl border border-white/[0.12] bg-[#181b22] py-1 shadow-2xl"
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={contextCompetitionId === null}
                              onClick={() => {
                                setContextCompetition(null, null);
                                setContextMenuOpen(false);
                              }}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.06]"
                            >
                              <span className="truncate">Tất cả cuộc thi</span>
                              {contextCompetitionId === null && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-white" />
                              )}
                            </button>
                            {!selectableCompetitions.some(
                              (c) => c.id === HACK_HUSTLY_ID
                            ) && (
                              <button
                                type="button"
                                role="option"
                                aria-selected={
                                  contextCompetitionId === HACK_HUSTLY_ID
                                }
                                onClick={() => {
                                  setContextCompetition(
                                    HACK_HUSTLY_ID,
                                    "HACK@HUSTLY"
                                  );
                                  setContextMenuOpen(false);
                                }}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.06]"
                              >
                                <span className="truncate">HACK@HUSTLY</span>
                                {contextCompetitionId === HACK_HUSTLY_ID && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-white" />
                                )}
                              </button>
                            )}
                            {selectableCompetitions.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                role="option"
                                aria-selected={contextCompetitionId === c.id}
                                onClick={() => {
                                  setContextCompetition(c.id, c.name);
                                  setContextMenuOpen(false);
                                }}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.06]"
                              >
                                <span className="truncate">{c.name}</span>
                                {contextCompetitionId === c.id && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-white" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Minimal Icon Controls */}
                  <div className="flex items-center gap-0.5">
                    {!isOrganizer && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowHistory(false);
                          setShowMyRequests((v) => !v);
                        }}
                        title="Câu hỏi đã gửi BTC"
                        aria-label="Câu hỏi đã gửi BTC"
                        aria-pressed={showMyRequests}
                        className={cn(
                          "relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-white",
                          showMyRequests && "bg-white/[0.1] text-white"
                        )}
                      >
                        <ListChecks className="h-4 w-4" />
                        {myRequests.length > 0 && (
                          <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-sky-400" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowHistory(!showHistory)}
                      title="Lịch sử hội thoại"
                      aria-label="Lịch sử hội thoại"
                      className={cn(
                        "inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-white",
                        showHistory && "bg-white/[0.1] text-white"
                      )}
                    >
                      <History className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        startNewConversation();
                        setFailedAttempt(null);
                        setOptimisticUserMsg(null);
                        setShowMyRequests(false);
                      }}
                      title="Hội thoại mới"
                      aria-label="Hội thoại mới"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-white"
                    >
                      <SquarePen className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={closeAssistant}
                      title="Thu gọn"
                      aria-label="Thu gọn Hustly Ask"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-white"
                    >
                      <Minus className="hidden h-4 w-4 sm:block" />
                      <X className="h-4 w-4 sm:hidden" />
                    </button>
                  </div>
                </div>
              </header>

              {/* Conversation Body OR History Drawer */}
              <div
                ref={scrollBodyRef}
                onScroll={onBodyScroll}
                tabIndex={0}
                aria-label="Nội dung hội thoại Hustly Ask"
                className="relative flex-1 overflow-y-auto px-4 py-4 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/25"
              >
                {showHistory ? (
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-xs font-semibold text-zinc-300">
                        Hội thoại gần đây ({conversations.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowHistory(false)}
                        className="text-xs font-medium text-zinc-400 transition-colors hover:text-white"
                      >
                        Quay lại
                      </button>
                    </div>

                    {conversations.length === 0 ? (
                      <div className="border-t border-white/[0.08] py-10 text-center">
                        <p className="text-xs font-medium text-zinc-300">
                          Chưa có cuộc hội thoại nào
                        </p>
                        <p className="mt-1 text-[11.5px] text-zinc-500">
                          Đặt câu hỏi đầu tiên cho {userProfile.label} để lưu lịch sử.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                        {conversations.map((conv) => (
                          <button
                            key={conv.id}
                            type="button"
                            onClick={() => {
                              setActiveConversationId(conv.id);
                              if (conv.competition_id) {
                                const found = selectableCompetitions.find(
                                  (c) => c.id === conv.competition_id
                                );
                                setContextCompetition(
                                  conv.competition_id,
                                  found?.name ||
                                    (conv.competition_id === HACK_HUSTLY_ID
                                      ? "HACK@HUSTLY"
                                      : null)
                                );
                              }
                            }}
                            className={cn(
                              "flex w-full flex-col gap-1 px-2 py-3 text-left transition-colors hover:bg-white/[0.04]",
                              conv.id === activeConversationId &&
                                "bg-white/[0.06]"
                            )}
                          >
                            <p className="line-clamp-1 text-[12.5px] font-semibold text-white">
                              {conv.title}
                            </p>
                            <div className="flex items-center justify-between text-[11px] text-zinc-500">
                              <span>
                                {conv.competition_id === HACK_HUSTLY_ID
                                  ? "HACK@HUSTLY"
                                  : conv.competition_id
                                  ? "Cuộc thi cụ thể"
                                  : "Tất cả cuộc thi"}
                              </span>
                              <span>
                                {formatRelativeTimeVN(conv.updated_at)}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {showMyRequests && (
                      <MyRequestsPanel
                        issues={myRequests}
                        onClose={() => setShowMyRequests(false)}
                      />
                    )}

                    {/* Clean Editorial Welcome & Suggested Prompts List */}
                    {messages.length === 0 &&
                      !optimisticUserMsg &&
                      !isLoadingMessages &&
                      !showMyRequests && (
                        <div className="space-y-5 pt-1">
                          <p className="text-[14px] leading-[1.65] text-zinc-200">
                            {welcomeCopy}
                          </p>

                          {isOrganizer ? (
                            <Link
                              href="/organizer"
                              onClick={closeAssistant}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:opacity-90"
                            >
                              <Inbox className="h-3.5 w-3.5" />
                              <span>Mở AI Inbox</span>
                            </Link>
                          ) : (
                            <div>
                              <p className="mb-1.5 text-[11.5px] font-medium text-zinc-500">
                                Người mới hay hỏi
                              </p>
                              <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                                {suggestedQuestions.map((q) => (
                                  <button
                                    key={q}
                                    type="button"
                                    onClick={() =>
                                      q === MY_REQUESTS_PROMPT
                                        ? setShowMyRequests(true)
                                        : void handleSend(q)
                                    }
                                    className="group flex w-full items-center justify-between gap-3 py-2.5 text-left text-[13px] text-zinc-300 transition-colors hover:text-white"
                                  >
                                    <span className="leading-snug">{q}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-300" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    {isLoadingMessages && activeConversationId && (
                      <div className="py-8 text-center text-xs text-zinc-500">
                        Đang tải hội thoại...
                      </div>
                    )}

                    {/* Message Stream */}
                    {messages.map((msg, idx) => (
                      <div
                        key={msg.id}
                        ref={
                          idx === messages.length - 1 &&
                          !optimisticUserMsg &&
                          !failedAttempt
                            ? lastMessageRef
                            : undefined
                        }
                        className={cn(
                          "flex flex-col",
                          msg.role === "user" ? "items-end" : "items-start"
                        )}
                      >
                        {msg.role === "user" ? (
                          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-white px-3.5 py-2 text-[13px] font-medium leading-[1.5] text-[#111318]">
                            {msg.content}
                          </div>
                        ) : msg.response ? (
                          <div
                            className={cn(
                              "w-full",
                              typing?.id === msg.response.message_id &&
                                "rc-typing"
                            )}
                          >
                            <ResponseCard
                              response={
                                typing?.id === msg.response.message_id
                                  ? {
                                      ...msg.response,
                                      answer: partialAnswer(
                                        msg.response.answer,
                                        typing.n
                                      ),
                                    }
                                  : msg.response
                              }
                              onRequestVerification={(mId) =>
                                void handleRequestVerification(mId)
                              }
                              onFollowIssue={(iId) =>
                                void handleFollowIssue(iId)
                              }
                              onSelectCompetition={(id, name) =>
                                setContextCompetition(id, name)
                              }
                              onAskFollowUp={(q) => void handleSend(q)}
                              canAct={!isOrganizer}
                              isFollowing={
                                demoUser !== "organizer" &&
                                Boolean(
                                  msg.response.issue &&
                                    followedIssueIds.has(msg.response.issue.id)
                                )
                              }
                              isSubmittingIssue={
                                submittingMessageId === msg.response.message_id
                              }
                              isFollowingIssue={
                                followingIssueId === msg.response.issue?.id
                              }
                            />
                          </div>
                        ) : (
                          <div className="max-w-[92%] rounded-xl border border-white/[0.08] bg-[#181b20] px-3.5 py-2.5 text-[13px] text-zinc-100">
                            {msg.content}
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Optimistic User Turn + Restraint Monochrome Loading Line */}
                    {optimisticUserMsg && (
                      <div ref={lastMessageRef} className="space-y-3">
                        <div className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-white px-3.5 py-2 text-[13px] font-medium leading-[1.5] text-[#111318]">
                            {optimisticUserMsg}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 py-1 text-xs text-zinc-400">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-400" />
                          <span aria-live="polite">
                            {isSlow
                              ? "Máy chủ đang phản hồi chậm (có thể đang khởi động lại). Mình sẽ dừng chờ sau 35 giây và cho bạn thử lại."
                              : "Đang đối chiếu nguồn tài liệu..."}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Error Card */}
                    {failedAttempt && (
                      <div ref={lastMessageRef}>
                      <ErrorResponseCard
                        errorMessage={failedAttempt.errorMessage}
                        failedPrompt={failedAttempt.prompt}
                        isRetrying={sendChat.isPending}
                        onRetry={(p) => void handleSend(p)}
                      />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Clean Minimal Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
                className="shrink-0 border-t border-white/[0.08] bg-[#15181e] p-3"
              >
                <div className="flex items-end gap-2 rounded-xl border border-white/[0.12] bg-[#0f1116] px-3 py-2 transition-colors focus-within:border-white/30">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      isOrganizer
                        ? "Thử hỏi như thí sinh (vai BTC)..."
                        : "Hỏi về hạn nộp, hồ sơ, đội thi..."
                    }
                    aria-label="Nhập câu hỏi cho Hustly Ask"
                    className="max-h-24 flex-1 resize-none bg-transparent py-0.5 text-[13px] leading-snug text-white outline-none placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || sendChat.isPending}
                    aria-label="Gửi câu hỏi"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#111318] transition-opacity hover:opacity-90 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4 stroke-[2.25]" />
                  </button>
                </div>
              </form>
            </motion.section>
          </>
        )}
      </AnimatePresence>

      {/* First-visit nudge so newcomers know the AI guide is there */}
      {!isOpen && showNudge && !isOrganizer && !onOrganizerPage && (
        <div className="fixed bottom-[86px] right-5 z-50 max-w-[250px] rounded-2xl border border-white/15 bg-[#101216] p-3 pr-7 text-[13px] leading-snug text-zinc-200 shadow-[0_8px_28px_rgba(0,0,0,0.6)]">
          <button
            type="button"
            aria-label="Ẩn gợi ý"
            onClick={dismissNudge}
            className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="text-left"
            onClick={() => {
              dismissNudge();
              toggleAssistant();
            }}
          >
            👋 Mới đến? Hỏi mình về thể lệ, hạn nộp, đội thi bằng lời của bạn. Mình trả lời kèm nguồn, chỗ nào chưa rõ sẽ giúp bạn hỏi BTC.
          </button>
        </div>
      )}

      {/* Sculptural Matte Obsidian Launcher matching native Hustlyspace button (12_your_competition.png) */}
      <motion.button
        ref={launcherRef}
        type="button"
        onClick={toggleAssistant}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.14 }}
        aria-label={isOpen ? "Đóng Hustly Ask" : "Mở Hustly Ask"}
        aria-expanded={isOpen}
        className={cn(
          "fixed z-50 items-center justify-center rounded-full border border-white/20 bg-[#101216] text-white shadow-[0_8px_28px_rgba(0,0,0,0.6)] transition-colors hover:border-white/40 hover:bg-[#171a21]",
          onOrganizerPage && !isOpen
            ? "bottom-24 left-3 h-11 w-11 sm:bottom-4 sm:left-16"
            : "bottom-5 right-5 h-[58px] w-[58px]",
          isOpen ? "hidden sm:flex" : "flex"
        )}
      >
        {isOpen ? (
          <X className="h-5 w-5 text-zinc-200" />
        ) : (
          <HustlyMark className="h-6 w-7 text-white" />
        )}

        {/* Quiet status dot or unread counter — zero animated radar ping */}
        {!isOpen && unreadCount > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-[#14161a]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : !isOpen ? (
          <span
            aria-hidden="true"
            className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#101216]"
          />
        ) : null}
      </motion.button>
    </>
  );
}

function MyRequestsPanel({
  issues,
  onClose,
}: {
  issues: import("@/types/api").Issue[];
  onClose: () => void;
}) {
  const open = issues.filter(
    (i) => i.status === "pending" || i.status === "under_review"
  );
  return (
    <section
      aria-label="Câu hỏi đã gửi BTC"
      className="rounded-xl border border-white/[0.1] bg-[#181b20] p-3.5 text-[12.5px]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-zinc-200">
          {issues.length === 0
            ? "Bạn chưa gửi câu hỏi nào tới BTC"
            : `Bạn đang theo dõi ${issues.length} yêu cầu · ${open.length} đang mở`}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] text-zinc-400 hover:text-white"
        >
          Đóng
        </button>
      </div>
      {issues.length === 0 ? (
        <p className="mt-1.5 leading-relaxed text-zinc-400">
          Chưa có yêu cầu đang mở. Khi câu trả lời ghi “Chưa đủ thông tin” hoặc
          “Thông tin chưa thống nhất”, bấm nút gửi BTC ngay dưới câu trả lời.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-white/[0.06]">
          {issues.map((i) => {
            const meta = getIssueStatusMeta(i.status);
            return (
              <li key={i.id} className="py-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 leading-snug text-zinc-200">
                    {i.scope_label ? (
                      <span className="text-zinc-400">{i.scope_label}: </span>
                    ) : null}
                    {i.title}
                  </p>
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                      meta.badgeClass
                    )}
                  >
                    {meta.label}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
                  {i.unique_user_count} người đã hỏi · {i.follower_count} người
                  theo dõi · cập nhật {formatRelativeTimeVN(i.updated_at)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
