"use client";

import { useState, useRef, useCallback } from "react";
import {
  Send,
  Paperclip,
  Mic,
  Smile,
  X,
  Zap,
  FileText,
  Loader2,
  Square,
  Plus,
  Reply,
} from "lucide-react";
import { toast } from "sonner";
import { useChat } from "./ChatProvider";
import { OrderSelector } from "./OrderSelector";
import { QUICK_REPLIES, SAVED_RESPONSES } from "./config";

const EMOJIS = [
  "😊",
  "👍",
  "🎉",
  "🧵",
  "✨",
  "🔥",
  "💯",
  "🙏",
  "❤️",
  "😂",
  "🤩",
  "👋",
  "💪",
  "⭐",
  "📎",
  "🎯",
  "⚡",
  "🪡",
  "✏️",
  "🧢",
];

const ACCEPTED_FILES =
  ".dst,.emb,.pes,.jef,.xxx,.vip,.hus,.exp,.jpg,.jpeg,.png,.webp,.gif,.svg,.avif,.ai,.eps,.pdf,.zip,.rar";

interface MessageInputProps {
  showQuickReplies?: boolean;
}

export function MessageInput({ showQuickReplies = false }: MessageInputProps) {
  const {
    sendMessage,
    startTyping,
    activeConversationId,
    replyTo,
    setReplyTo,
    isUploading,
    uploadProgress,
    isRecording,
    startRecording,
    stopRecording,
    recordingTime,
    clientOrders,
    currentUserRole,
  } = useChat();

  const [text, setText] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSend = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed && files.length === 0) return;

    await sendMessage(trimmed, files.length > 0 ? files : undefined);
    setText("");
    setFiles([]);
    setShowEmoji(false);
    setShowQuick(false);
    inputRef.current?.focus();
  }, [text, files, sendMessage]);

  const handleVoiceToggle = useCallback(async () => {
    if (isRecording) {
      const blob = await stopRecording();
      if (blob) {
        await sendMessage("", undefined, blob);
      }
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording, sendMessage]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addIncomingFiles(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  const addIncomingFiles = (incoming: File[]) => {
    const existingPrints = new Set(files.map((f) => `${f.name}::${f.size}::${f.lastModified}`));
    const validFiles: File[] = [];
    for (const f of incoming) {
      if (f.size > 250 * 1024 * 1024) {
        toast.error(`${f.name} is too large. Maximum 250MB per file.`);
        continue;
      }
      const fp = `${f.name}::${f.size}::${f.lastModified}`;
      if (existingPrints.has(fp)) {
        toast.error(`${f.name} already added`);
        continue;
      }
      existingPrints.add(fp);
      validFiles.push(f);
    }
    if (validFiles.length > 0) {
      setFiles((prev) => [...prev, ...validFiles]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) {
      addIncomingFiles(Array.from(e.dataTransfer.files));
    }
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const insertQuickReply = (content: string) => {
    setText(content);
    setShowQuick(false);
    inputRef.current?.focus();
  };

  const formatRecordingTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <div className="safe-area-bottom sticky bottom-2 z-10 border-t border-[var(--border)] bg-[var(--surface)] lg:relative lg:pb-0">
      {/* Files preview */}
      <>
        {files.length > 0 && (
          <div
            className="flex flex-wrap gap-2 px-4 pt-3" data-anim="fade"
          >
            {files.map((file, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border2)] bg-[var(--elevated)] px-2.5 py-1.5 text-[11px] text-[#374151]"
              >
                <FileText size={12} />
                <span className="max-w-[100px] truncate">{file.name}</span>
                <span className="text-[10px] text-[#4B5563]">
                  {(file.size / 1024).toFixed(0)} KB
                </span>
                <button
                  onClick={() => removeFile(i)}
                  aria-label={`Remove ${file.name}`}
                  className="flex h-4 w-4 cursor-pointer items-center justify-center rounded border-none bg-transparent text-[#4B5563] hover:bg-[var(--border3)] hover:text-[#1F2937]"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        )}
      </>

      {/* Upload progress bar */}
      <>
        {isUploading && (
          <div
            className="flex items-center gap-3 border-b border-[#2563EB]/15 bg-[#2563EB]/5 px-4 py-2.5" data-anim="fade"
          >
            <Loader2 size={14} className="flex-shrink-0 animate-spin text-[#2563EB]" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#2563EB]">Uploading file...</span>
                <span className="text-[11px] font-bold tabular-nums text-[#2563EB]">
                  {uploadProgress}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--elevated)]">
                <div
                  className="h-full rounded-full bg-[#2563EB] transition-[width] duration-300 ease-out"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-[#4B5563]">
                Please wait while your file uploads...
              </p>
            </div>
          </div>
        )}
      </>

      {/* Recording indicator */}
      <>
        {isRecording && (
          <div
            className="flex items-center gap-3 border-b border-[#DC2626]/15 bg-[#DC2626]/5 px-4 py-2" data-anim="fade"
          >
            <div className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#DC2626]" />
            <span className="text-[12px] font-semibold text-[#DC2626]">
              Recording {formatRecordingTime(recordingTime)}
            </span>
            <span className="text-[11px] text-[#4B5563]">Speak now — click stop when done</span>
          </div>
        )}
      </>

      {/* Quick replies panel */}
      <>
        {showQuick && (
          <div
            className="overflow-hidden border-b border-[var(--border)]" data-anim="fade"
          >
            <div className="flex max-h-[200px] flex-col gap-2 overflow-y-auto px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
                Quick Replies
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REPLIES.map((qr) => (
                  <button
                    key={qr.id}
                    onClick={() => insertQuickReply(qr.content)}
                    className="max-w-[200px] cursor-pointer truncate rounded-lg border border-[var(--border2)] bg-[var(--elevated)] px-2.5 py-1.5 text-left text-[11px] text-[#374151] transition-all hover:border-[#2563EB]/30 hover:text-[#1F2937]"
                    title={qr.content}
                  >
                    <span className="font-semibold text-[#2563EB]">{qr.label}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
                Saved Responses
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SAVED_RESPONSES.map((sr) => (
                  <button
                    key={sr.id}
                    onClick={() => insertQuickReply(sr.content)}
                    className="max-w-[200px] cursor-pointer truncate rounded-lg border border-[var(--border2)] bg-[var(--elevated)] px-2.5 py-1.5 text-left text-[11px] text-[#374151] transition-all hover:border-[#2563EB]/30 hover:text-[#1F2937]"
                    title={sr.content}
                  >
                    <span className="font-semibold text-[#0E7490]">{sr.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </>

      {/* Emoji picker */}
      <>
        {showEmoji && (
          <div
            className="overflow-hidden border-b border-[var(--border)]" data-anim="fade"
          >
            <div className="flex flex-wrap gap-1.5 px-4 py-2.5">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => {
                    setText((t) => t + emoji);
                    setShowEmoji(false);
                    inputRef.current?.focus();
                  }}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent text-lg transition-colors hover:bg-[var(--border)]"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}
      </>

      {/* Reply preview — compact premium bar */}
      <>
        {replyTo && (
          <div
            className="bg-[rgb(var(--elevated-rgb)/0.8)] overflow-hidden border-b border-[var(--border)]" data-anim="fade"
          >
            <div className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
              <div className="h-8 w-1 flex-shrink-0 rounded-full bg-[#2563EB]" />
              <div className="min-w-0 flex-1 overflow-hidden">
                <p className="truncate text-[10px] font-bold text-[#2563EB]">
                  Replying to {replyTo.senderName}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#374151]">{replyTo.content}</p>
              </div>
              <button
                onClick={() => setReplyTo(null)}
                className="flex h-7 w-7 flex-shrink-0 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent text-[#4B5563] transition-all hover:bg-[var(--border)] hover:text-[#1F2937]"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}
      </>

      {/* Input bar */}
      <div
        className="flex min-w-0 items-center gap-1 px-1 py-0.5 sm:px-2 sm:py-1"
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={handleDrop}
      >
        {/* Toolbar */}
        <div className="flex items-center gap-0.5">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILES}
            multiple
            className="hidden"
            onChange={handleFileChange}
          />
          {/* Paperclip — clients only (admin uses + menu) */}
          {currentUserRole === "client" && (
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-[#4B5563] transition-all hover:bg-[var(--border)] hover:text-[#1F2937] disabled:cursor-not-allowed disabled:opacity-40"
              title="Attach files"
            >
              {isUploading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Paperclip size={18} />
              )}
            </button>
          )}
          {currentUserRole !== "client" && <OrderSelector orders={clientOrders} />}
          {currentUserRole !== "client" && showQuickReplies && (
            <div className="relative">
              <button
                onClick={() => setShowPlusMenu((v) => !v)}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-none bg-transparent transition-all ${showPlusMenu ? "rotate-45 bg-[#2563EB]/10 text-[#2563EB]" : "text-[#4B5563] hover:bg-[var(--border)] hover:text-[#1F2937]"}`}
                title="More options"
              >
                <Plus size={20} />
              </button>
              {/* Dropup menu — 2 options only */}
              <>
                {showPlusMenu && (
                  <div
                    className="absolute bottom-full left-0 z-20 mb-2 flex min-w-[160px] flex-col gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg" data-anim="fade-up"
                  >
                    <button
                      onClick={() => {
                        fileInputRef.current?.click();
                        setShowPlusMenu(false);
                      }}
                      disabled={isUploading}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border-none bg-transparent px-3 py-2.5 text-left text-xs font-medium text-[#374151] transition-all hover:bg-[var(--elevated)] hover:text-[#1F2937] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isUploading ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Paperclip size={14} />
                      )}
                      <span>Attach Files</span>
                    </button>
                    {showQuickReplies && (
                      <button
                        onClick={() => {
                          setShowPlusMenu(false);
                          setShowQuick((v) => !v);
                        }}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border-none bg-transparent px-3 py-2.5 text-left text-xs font-medium transition-all ${showQuick ? "bg-[#2563EB]/10 text-[#2563EB]" : "text-[#374151] hover:bg-[var(--elevated)] hover:text-[#1F2937]"}`}
                      >
                        <Zap size={14} />
                        <span>Quick Replies</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            </div>
          )}
        </div>

        {/* Text input — premium pill */}
        <div className="flex flex-1 items-center gap-1 rounded-xl border border-[var(--border2)] bg-[var(--elevated)] px-1.5 py-0.5 transition-all focus-within:border-[#2563EB]/40 focus-within:ring-1 focus-within:ring-[#2563EB]/10 sm:px-2 sm:py-1">
          <button
            onClick={() => {
              setShowEmoji((v) => !v);
              setShowQuick(false);
            }}
            className="flex h-6 w-6 flex-shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-[#4B5563] transition-colors hover:text-[#1F2937]"
            title="Emoji"
          >
            <Smile size={16} />
          </button>
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value && activeConversationId) startTyping(activeConversationId);
            }}
            onKeyDown={handleKey}
            placeholder={isRecording ? "Recording..." : isUploading ? "Uploading..." : "Message"}
            disabled={isRecording || isUploading}
            className="flex-1 border-none bg-transparent px-1 text-[13px] text-[#1F2937] outline-none placeholder:text-[#4B5563] disabled:opacity-50"
          />
          <button
            onClick={handleVoiceToggle}
            className={`flex h-6 w-6 flex-shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent transition-all ${
              isRecording ? "text-[#DC2626]" : "text-[#4B5563] hover:text-[#1F2937]"
            }`}
            title={isRecording ? "Stop" : "Mic"}
          >
            {isRecording ? <Square size={12} /> : <Mic size={15} />}
          </button>
        </div>

        {/* Send button */}
        <button
          onClick={handleSend}
          aria-label="Send message"
          disabled={(!text.trim() && files.length === 0) || isUploading}
          className="flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded-xl border-none bg-[#2563EB] text-white shadow-[0_1px_4px_rgba(109,40,217,0.25)] transition-all hover:bg-[#1D4ED8] hover:shadow-[0_2px_8px_rgba(109,40,217,0.3)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:shadow-none"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}
