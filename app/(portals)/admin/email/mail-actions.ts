import { toast } from "sonner";
import { pack } from "@/lib/email/packed";
import { hasBlank } from "@/lib/email/quick-replies";

/** Must match MAX_BYTES in app/api/admin/email/upload. */
const MAX_BYTES = 4 * 1024 * 1024;

export interface AttachFile {
  key: string;
  filename: string;
  size: number;
  content_type: string;
  path?: string;
  status: "uploading" | "ready" | "error";
  error?: string;
}

export type UpdateFiles = (change: (files: AttachFile[]) => AttachFile[]) => void;

export function uploadFiles(list: FileList | null, update: UpdateFiles) {
  for (const file of Array.from(list ?? [])) {
    if (file.size > MAX_BYTES) {
      toast.error(`"${file.name}" is too large. The limit is 4 MB for each file.`);
      continue;
    }
    const key = crypto.randomUUID();
    const patch = (p: Partial<AttachFile>) =>
      update((files) => files.map((f) => (f.key === key ? { ...f, ...p } : f)));
    update((files) => [
      ...files,
      {
        key,
        filename: file.name,
        size: file.size,
        content_type: file.type || "application/octet-stream",
        status: "uploading",
      },
    ]);
    const form = new FormData();
    form.append("file", file);
    fetch("/api/admin/email/upload", { method: "POST", body: form })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.path) throw new Error(d.error || "Upload failed");
        patch({ status: "ready", path: d.path });
      })
      .catch((e: Error) => {
        patch({ status: "error", error: "Upload failed" });
        toast.error(`Could not upload "${file.name}": ${e.message}`);
      });
  }
}

export interface Outgoing {
  to: string;
  from: string;
  subject: string;
  /** What the person typed. */
  text: string;
  /** What is sent, when it differs from the typed text (a reply adds the quote). */
  message?: string;
  files: AttachFile[];
  inReplyTo?: string;
  references?: string;
  threadId?: string;
}

const attachmentsOf = (files: AttachFile[]) =>
  files.map(({ path, filename, content_type, size }) => ({ path, filename, content_type, size }));

/** Checks and sends. Shows the reason and returns null when it was not sent. */
export async function sendMail(
  m: Outgoing
): Promise<{ id: string; attachments: string | null } | null> {
  const problem = !m.to.trim()
    ? "Add an email address to send to."
    : !m.subject.trim()
      ? "Add a subject."
      : !m.text.trim()
        ? "Write a message first."
        : hasBlank(m.text)
          ? "Fill in the blank (___) before you send."
          : m.files.some((f) => f.status === "uploading")
            ? "A file is still uploading. Try again in a moment."
            : m.files.some((f) => f.status === "error")
              ? "Remove the file that did not upload."
              : null;
  if (problem) {
    toast.error(problem);
    return null;
  }
  const attachments = attachmentsOf(m.files);
  try {
    const res = await fetch("/api/admin/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        pack({
          to: m.to.trim(),
          from: m.from,
          subject: m.subject.trim(),
          message: m.message ?? m.text.trim(),
          inReplyTo: m.inReplyTo,
          references: m.references,
          threadId: m.threadId,
          attachments,
        })
      ),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      // Our own server always gives a reason. Without one, the request was
      // stopped before it got there.
      toast.error(`Not sent. ${data.error ?? `The server refused it (error ${res.status}).`}`);
      return null;
    }
    return {
      id: data.id ?? crypto.randomUUID(),
      attachments: attachments.length ? JSON.stringify(attachments) : null,
    };
  } catch {
    toast.error("Could not reach the server. Look in Sent before you send it again.");
    return null;
  }
}
