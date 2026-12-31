"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Panel } from "@/components/portals/Dash";
import { BTN_PRIMARY, Tag } from "@/components/portals/ListTools";
import { cn, formatDateTime } from "@/lib/utils";
import { MAX_ORDER_MESSAGE, type OrderMessage } from "@/lib/order-messages";

/** The conversation between the customer and us, on the order it is about. */
export function OrderMessages({
  orderId,
  messages,
  viewer,
  canSend = true,
}: {
  orderId: string;
  /** Null when they could not be loaded. */
  messages: OrderMessage[] | null;
  viewer: "admin" | "client";
  canSend?: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const isMine = (m: OrderMessage) => m.fromCustomer === (viewer === "client");
  const newest = messages?.at(-1)?.id;
  const unread = messages?.findLast((m) => !m.isRead && !isMine(m))?.id;

  // Start at the newest message, without moving the page itself.
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [newest]);

  // Read only once someone is really looking: the page may be in a background tab.
  useEffect(() => {
    if (!unread) return;
    const markRead = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", markRead);
      fetch(`/api/orders/${orderId}/messages`, { method: "PATCH" }).catch(() => {});
    };
    document.addEventListener("visibilitychange", markRead);
    markRead();
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [orderId, unread]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: null }));
        toast.error(error || "Could not send. Please try again.");
        return;
      }
      setText("");
      toast.success("Message sent");
      router.refresh();
    } catch {
      toast.error("Could not send. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div id="messages" className="scroll-mt-4">
      <Panel title="Messages">
        <div className="border-t border-[var(--border)] p-4 sm:px-5">
          {messages === null ? (
            <p className="text-sm text-[#B91C1C]">
              Messages could not be loaded. Reload the page to try again.
            </p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-[var(--txt2)]">
              {viewer === "client"
                ? "Ask us anything about this order. We answer here and by email."
                : "No messages yet. The customer also gets what you write by email."}
            </p>
          ) : (
            <ul
              ref={list}
              tabIndex={0}
              aria-label="Messages on this order"
              className="max-h-[380px] space-y-3 overflow-y-auto"
            >
              {messages.map((m) => (
                <li key={m.id} className={cn("flex", isMine(m) ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "min-w-0 max-w-[85%] rounded-xl px-3.5 py-2.5",
                      isMine(m) ? "bg-[#E8F0FE]" : "bg-[var(--elevated)]"
                    )}
                  >
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[var(--txt2)]">
                      <span className="font-semibold">
                        {viewer === "client"
                          ? m.fromCustomer
                            ? "You"
                            : "GenX Digitizing"
                          : m.name}
                      </span>
                      <span suppressHydrationWarning>{formatDateTime(m.at)}</span>
                      {m.isRequest && <Tag tone="amber">Change request</Tag>}
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-[var(--txt)]">
                      {m.text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {canSend ? (
            <form onSubmit={send} className="mt-4">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                maxLength={MAX_ORDER_MESSAGE}
                aria-label={viewer === "client" ? "Message to us" : "Message to the customer"}
                placeholder={viewer === "client" ? "Write to us" : "Write to the customer"}
                className="input resize-none"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className={`${BTN_PRIMARY} mt-2`}
              >
                {sending ? "Sending" : "Send message"}
              </button>
            </form>
          ) : (
            <p className="mt-3 text-[13px] text-[var(--txt2)]">
              This customer has no account yet. Write from the Email page instead.
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}
