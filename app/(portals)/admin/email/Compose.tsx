"use client";

import { useId, useRef, useState } from "react";
import { ArrowLeft, Loader2, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { BTN, BTN_PRIMARY } from "@/components/portals/ListTools";
import { QUICK_REPLIES } from "@/lib/email/quick-replies";
import { PendingAttachChip } from "./Attachments";
import { sendMail, uploadFiles, type AttachFile, type UpdateFiles } from "./mail-actions";

const FROM = [
  ["support@genxdigitizing.com", "Support"],
  ["orders@genxdigitizing.com", "Orders"],
  ["billing@genxdigitizing.com", "Billing"],
];

const FIELD =
  "box-border min-h-[44px] w-full rounded-lg border border-[var(--border2)] bg-[var(--surface)] px-3 text-sm text-[var(--txt)] outline-none focus:border-[#2563EB]";

/** Text box, ready text, files and Send. Shared by a new email and a reply. */
export function Writer({
  text,
  onText,
  files,
  onFiles,
  sending,
  onSend,
  label,
  rows,
  children,
}: {
  text: string;
  onText: (text: string) => void;
  files: AttachFile[];
  onFiles: UpdateFiles;
  sending: boolean;
  onSend: () => void;
  label: string;
  rows: number;
  children?: React.ReactNode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <textarea
        value={text}
        rows={rows}
        aria-label={label}
        placeholder={label}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !sending) {
            e.preventDefault();
            onSend();
          }
        }}
        className={`${FIELD} block resize-y py-2.5 leading-relaxed`}
      />
      {files.length > 0 && (
        <div className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
          {files.map((a) => (
            <PendingAttachChip
              key={a.key}
              a={a}
              onRemove={() => onFiles((list) => list.filter((f) => f.key !== a.key))}
            />
          ))}
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSend}
          disabled={sending}
          title="Ctrl + Enter"
          className={BTN_PRIMARY}
        >
          {sending ? (
            <Loader2 size={15} aria-hidden="true" className="animate-spin" />
          ) : (
            <Send size={15} aria-hidden="true" />
          )}
          {sending ? "Sending" : "Send"}
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            uploadFiles(e.target.files, onFiles);
            e.target.value = "";
          }}
        />
        <button type="button" onClick={() => picker.current?.click()} className={BTN}>
          <Paperclip size={15} aria-hidden="true" /> Attach
        </button>
        <select
          aria-label="Add ready text"
          value=""
          onChange={(e) => {
            const ready = QUICK_REPLIES[Number(e.target.value)].text;
            onText(text.trim() ? `${text.trimEnd()}\n\n${ready}` : ready);
          }}
          className={`${BTN} max-w-[150px] cursor-pointer`}
        >
          <option value="" disabled>
            Ready text
          </option>
          {QUICK_REPLIES.map((r, i) => (
            <option key={r.label} value={i}>
              {r.label}
            </option>
          ))}
        </select>
        {children}
      </div>
    </>
  );
}

export interface NewEmail {
  to: string;
  subject: string;
  text: string;
  from: string;
  files: AttachFile[];
}
export const blankEmail = (over: Partial<NewEmail> = {}): NewEmail => ({
  to: "",
  subject: "",
  text: "",
  from: FROM[0][0],
  files: [],
  ...over,
});

export function Compose({
  mail,
  onChange,
  onBack,
  onDiscard,
  onSent,
}: {
  mail: NewEmail;
  onChange: (change: (mail: NewEmail) => NewEmail) => void;
  /** Leaves the draft as it is. */
  onBack: () => void;
  onDiscard: () => void;
  onSent: () => void;
}) {
  const id = useId();
  const [sending, setSending] = useState(false);
  const set = (patch: Partial<NewEmail>) => onChange((m) => ({ ...m, ...patch }));

  async function send() {
    setSending(true);
    const sent = await sendMail(mail);
    setSending(false);
    if (!sent) return;
    toast.success(`Email sent to ${mail.to.trim()}`);
    onSent();
  }

  return (
    <div className="flex-1 p-4 sm:p-5 lg:overflow-y-auto">
      <div className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to the list"
          className={`${BTN} lg:hidden`}
        >
          <ArrowLeft size={16} aria-hidden="true" />
        </button>
        <h2 className="font-syne text-lg font-bold text-[var(--txt)]">New email</h2>
      </div>
      <div className="max-w-[720px] space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div>
            <label
              htmlFor={`${id}-to`}
              className="mb-1 block text-[13px] font-medium text-[var(--txt2)]"
            >
              To
            </label>
            <input
              id={`${id}-to`}
              type="text"
              inputMode="email"
              autoComplete="off"
              value={mail.to}
              onChange={(e) => set({ to: e.target.value })}
              placeholder="name@example.com"
              className={FIELD}
            />
          </div>
          <div>
            <label
              htmlFor={`${id}-from`}
              className="mb-1 block text-[13px] font-medium text-[var(--txt2)]"
            >
              From
            </label>
            <select
              id={`${id}-from`}
              value={mail.from}
              onChange={(e) => set({ from: e.target.value })}
              className={FIELD}
            >
              {FROM.map(([address, name]) => (
                <option key={address} value={address}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label
            htmlFor={`${id}-subject`}
            className="mb-1 block text-[13px] font-medium text-[var(--txt2)]"
          >
            Subject
          </label>
          <input
            id={`${id}-subject`}
            type="text"
            value={mail.subject}
            onChange={(e) => set({ subject: e.target.value })}
            className={FIELD}
          />
        </div>
        <Writer
          label="Write your message"
          rows={11}
          text={mail.text}
          onText={(text) => set({ text })}
          files={mail.files}
          onFiles={(change) => onChange((m) => ({ ...m, files: change(m.files) }))}
          sending={sending}
          onSend={send}
        >
          <button type="button" onClick={onDiscard} disabled={sending} className={`${BTN} ml-auto`}>
            Discard
          </button>
        </Writer>
      </div>
    </div>
  );
}
