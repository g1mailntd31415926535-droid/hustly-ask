"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  History,
  Minus,
  SquarePen,
  X,
} from "lucide-react";
import {
  DEMO_USERS,
  HACK_HUSTLY_ID,
  SUGGESTED_QUESTIONS_GENERAL,
  SUGGESTED_QUESTIONS_HACK,
} from "@/lib/constants";
import { formatRelativeTimeVN } from "@/lib/date";
import { cn } from "@/lib/utils";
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
import { useToast } from "@/components/providers/ToastProvider";
import { HustlyMark } from "@/components/layout/HustlyLogo";
import { ErrorResponseCard, ResponseCard } from "./ResponseCard";

interface LocalFailedAttempt {
  prompt: string;
  errorMessage: string;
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
  const { pushToast } = useToast();

  const [showNudge, setShowNudge] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined" && !localStorage.getItem("hustly-ask-nudge-seen")) {
      const t = setTimeout(() => setShowNudge(true), 1200);
      return () => clearTimeout(t);
    }
  }, []);
  const dismissNudge = () => {
    setShowNudge(false);
    localStorage.setItem("hustly-ask-nudge-seen", "1");
  };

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

  const messagesEndRef = useRef<HTMLDivElement>(null);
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
  const { data: messages = [], isLoading: isLoadingMessages } =
    useConversationMessages(activeConversationId);
  const { data: notifications = [] } = useNotifications();
  const { data: userIssues = [] } = useIssues();
  const { data: compsData } = useCompetitions({ q: "", page: 1, page_size: 25 });

  const followedIssueIds = new Set(userIssues.map((i) => i.id));

  const sendChat = useSendChat();
  const createIssue = useCreateIssue();
  const followIssue = useFollowIssue();

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const selectableCompetitions = compsData?.items ?? [];

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, messages.length, optimisticUserMsg, failedAttempt]);

  useEffect(() => {
    if (isOpen && draftPrompt) {
      const promptToRun = draftPrompt;
      clearDraftPrompt();
      void handleSend(promptToRun);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, draftPrompt]);

  useEffect(() => {
    setActiveConversationId(null);
    setOptimisticUserMsg(null);
    setFailedAttempt(null);
  }, [demoUser, setActiveConversationId]);

  async function handleSend(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || sendChat.isPending) return;

    setFailedAttempt(null);
    setOptimisticUserMsg(text);
    setInput("");

    try {
      const res = await sendChat.mutateAsync({
        competition_id: contextCompetitionId,
        conversation_id: activeConversationId,
        message: text,
      });
      setActiveConversationId(res.conversation_id);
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
        title: "Đã gửi yêu cầu xác minh tới BTC",
        description: `Vấn đề "${created.title}" đã vào AI Inbox của Ban Tổ Chức.`,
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
        title: "Đang theo dõi tiến trình xác minh",
        description: `Bạn nằm trong số ${updated.follower_count} người nhận thông báo khi BTC trả lời.`,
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
  const welcomeCopy = contextCompetitionName
    ? `Chào bạn! Mình có thể giúp bạn tìm hiểu thông tin về ${contextCompetitionName} hoặc kiểm tra những điều bạn chưa chắc chắn.`
    : "Chào bạn! Mình là Hustly Ask, trợ lý AI đi cùng bạn trên hustlyspace. Mới vào chưa biết gì cũng không sao: mình có thể gợi ý cuộc thi hợp với bạn, đánh giá cái nào đáng tham gia, chỉ cách tìm đồng đội và trả lời mọi câu hỏi về cuộc thi.";

  const suggestedQuestions = isHackContext
    ? SUGGESTED_QUESTIONS_HACK
    : contextCompetitionName
    ? [
        `Hạn đăng ký của ${contextCompetitionName} là khi nào?`,
        `Quy mô đội thi của ${contextCompetitionName}?`,
        `${contextCompetitionName} có những vòng thi nào?`,
      ]
    : SUGGESTED_QUESTIONS_GENERAL;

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
                "sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(640px,calc(100dvh-124px))] sm:w-[416px] sm:rounded-2xl"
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
              <div className="relative flex-1 overflow-y-auto px-4 py-4">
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
                    {/* Clean Editorial Welcome & Suggested Prompts List */}
                    {messages.length === 0 &&
                      !optimisticUserMsg &&
                      !isLoadingMessages && (
                        <div className="space-y-5 pt-1">
                          <p className="text-[14px] leading-[1.65] text-zinc-200">
                            {welcomeCopy}
                          </p>

                          <div>
                            <p className="mb-1.5 text-[11.5px] font-medium text-zinc-500">
                              Câu hỏi thường gặp
                            </p>
                            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                              {suggestedQuestions.map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => void handleSend(q)}
                                  className="group flex w-full items-center justify-between gap-3 py-2.5 text-left text-[13px] text-zinc-300 transition-colors hover:text-white"
                                >
                                  <span className="leading-snug">{q}</span>
                                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-300" />
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                    {isLoadingMessages && activeConversationId && (
                      <div className="py-8 text-center text-xs text-zinc-500">
                        Đang tải hội thoại...
                      </div>
                    )}

                    {/* Message Stream */}
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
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
                          <div className="w-full">
                            <ResponseCard
                              response={msg.response}
                              onRequestVerification={(mId) =>
                                void handleRequestVerification(mId)
                              }
                              onFollowIssue={(iId) =>
                                void handleFollowIssue(iId)
                              }
                              onSelectCompetition={(id, name) =>
                                setContextCompetition(id, name)
                              }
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
                      <>
                        <div className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-white px-3.5 py-2 text-[13px] font-medium leading-[1.5] text-[#111318]">
                            {optimisticUserMsg}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 py-1 text-xs text-zinc-400">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-400" />
                          <span>Đang đối chiếu nguồn tài liệu...</span>
                        </div>
                      </>
                    )}

                    {/* Error Card */}
                    {failedAttempt && (
                      <ErrorResponseCard
                        errorMessage={failedAttempt.errorMessage}
                        failedPrompt={failedAttempt.prompt}
                        isRetrying={sendChat.isPending}
                        onRetry={(p) => void handleSend(p)}
                      />
                    )}

                    <div ref={messagesEndRef} />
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
                    placeholder="Hỏi về hạn nộp, thể lệ, đội thi..."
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
      {!isOpen && showNudge && (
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
            👋 Mới đến hustlyspace? Hỏi mình bất cứ điều gì: cuộc thi nào hợp với bạn, tìm đồng đội ở đâu, giải thưởng ra sao…
          </button>
        </div>
      )}

      {/* Sculptural Matte Obsidian Launcher matching native Hustlyspace button (12_your_competition.png) */}
      <motion.button
        type="button"
        onClick={toggleAssistant}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.14 }}
        aria-label={isOpen ? "Đóng Hustly Ask" : "Mở Hustly Ask"}
        aria-expanded={isOpen}
        className={cn(
          "fixed bottom-5 right-5 z-50 h-[58px] w-[58px] items-center justify-center rounded-full border border-white/20 bg-[#101216] text-white shadow-[0_8px_28px_rgba(0,0,0,0.6)] transition-colors hover:border-white/40 hover:bg-[#171a21]",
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
