"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { FileText, Plus } from "lucide-react";
import {
  BTN,
  BTN_PRIMARY,
  ConfirmButton,
  EmptyNote,
  FilterTabs,
  SearchBox,
  Tag,
} from "@/components/portals/ListTools";
import { cn, formatDate } from "@/lib/utils";
import { PostForm, type PostRow } from "./PostForm";

interface Comment {
  id: string;
  author_name: string;
  content: string;
  is_approved: boolean;
  created_at: string;
  blog_posts?: { title?: string } | null;
}

const CATEGORIES = [
  "General",
  "Digitizing 101",
  "Vector Art",
  "Patches",
  "Tutorials",
  "Industry News",
  "Case Studies",
];

const LIST =
  "divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]";

async function send(url: string, method: string, body?: unknown): Promise<boolean> {
  const res = await fetch(url, {
    method,
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch(() => null);
  if (!res?.ok) toast.error("Not changed. Please try again.");
  return Boolean(res?.ok);
}

export default function AdminBlogClient() {
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [view, setView] = useState("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<PostRow | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        fetch("/api/admin/blog"),
        fetch("/api/admin/blog/comments"),
      ]);
      if (!p.ok) throw new Error();
      setPosts((await p.json()).posts ?? []);
      if (c.ok) setComments((await c.json()).comments ?? []);
      else toast.error("The comments did not load.");
      setState("ready");
    } catch {
      setState((s) => (s === "ready" ? s : "failed"));
      toast.error("Could not load the blog. Check your connection.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(id: string, run: () => Promise<boolean>, done: string) {
    setBusy(id);
    if (await run()) {
      toast.success(done);
      await load();
    }
    setBusy(null);
  }

  if (state !== "ready") {
    return (
      <div className="portal-content">
        {state === "loading" ? (
          <p role="status" className="py-16 text-center text-sm text-[var(--txt2)]">
            Loading posts…
          </p>
        ) : (
          <EmptyNote title="The posts did not load">
            <button type="button" onClick={load} className={BTN}>
              Try again
            </button>
          </EmptyNote>
        )}
      </div>
    );
  }

  if (editing) {
    return (
      <div className="portal-content">
        <PostForm
          key={editing === "new" ? "new" : editing.id}
          post={editing === "new" ? null : editing}
          categories={[
            ...new Set([...posts.map((p) => p.category ?? ""), ...CATEGORIES].filter(Boolean)),
          ]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      </div>
    );
  }

  const waiting = comments.filter((c) => !c.is_approved).length;
  const words = search.trim().toLowerCase();
  const shown = posts.filter(
    (p) =>
      (view === "all" || p.published === (view === "published")) &&
      (!words || `${p.title} ${p.description} ${p.category}`.toLowerCase().includes(words))
  );

  return (
    <div className="portal-content">
      <div className="mb-4 flex flex-col-reverse gap-3 md:flex-row md:items-center md:justify-between">
        <FilterTabs
          label="Show"
          value={view}
          onChange={setView}
          tabs={[
            { key: "all", label: "Posts", count: posts.length },
            {
              key: "published",
              label: "Published",
              count: posts.filter((p) => p.published).length,
            },
            { key: "drafts", label: "Drafts", count: posts.filter((p) => !p.published).length },
            {
              key: "comments",
              label: waiting ? `Comments, ${waiting} to check` : "Comments",
              count: waiting ? undefined : comments.length,
            },
          ]}
        />
        <button
          type="button"
          onClick={() => setEditing("new")}
          className={cn(BTN_PRIMARY, "self-end md:self-auto")}
        >
          <Plus size={15} aria-hidden="true" /> New post
        </button>
      </div>

      {view === "comments" ? (
        comments.length === 0 ? (
          <EmptyNote title="No comments yet" body="Reader comments wait here for your OK." />
        ) : (
          <ul className={LIST}>
            {comments.map((c) => (
              <li key={c.id} className={cn("px-4 py-3.5 sm:px-5", busy === c.id && "opacity-50")}>
                <div className="md:flex md:items-start md:justify-between md:gap-6">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-[var(--txt)]">
                      {c.author_name}
                      {!c.is_approved && <Tag tone="amber">Waiting</Tag>}
                    </p>
                    <p className="text-[13px] text-[var(--txt2)]">
                      {formatDate(c.created_at)}
                      {c.blog_posts?.title && `, on ${c.blog_posts.title}`}
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--txt)]">
                      {c.content}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-shrink-0 gap-2 md:mt-0">
                    <button
                      type="button"
                      disabled={busy === c.id}
                      onClick={() =>
                        act(
                          c.id,
                          () =>
                            send("/api/admin/blog/comments", "PUT", {
                              id: c.id,
                              is_approved: !c.is_approved,
                            }),
                          c.is_approved ? "Comment hidden" : "Comment is on the website"
                        )
                      }
                      className={BTN}
                    >
                      {c.is_approved ? "Hide" : "Approve"}
                    </button>
                    <ConfirmButton
                      label="Delete"
                      ask="Delete for good"
                      disabled={busy === c.id}
                      onConfirm={() =>
                        act(
                          c.id,
                          () => send(`/api/admin/blog/comments?id=${c.id}`, "DELETE"),
                          "Comment deleted"
                        )
                      }
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {posts.length > 5 && (
            <div className="mb-4">
              <SearchBox value={search} onChange={setSearch} placeholder="Search posts" />
            </div>
          )}
          {shown.length === 0 ? (
            <EmptyNote
              title={posts.length ? "Nothing here" : "No posts yet"}
              body={posts.length ? "Try another word or filter." : "Write your first one."}
            />
          ) : (
            <ul className={LIST}>
              {shown.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    "px-4 py-3.5 sm:px-5 md:flex md:items-center md:gap-5",
                    busy === p.id && "opacity-50"
                  )}
                >
                  <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
                    <div className="relative flex h-16 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--elevated)] sm:h-20 sm:w-32">
                      {p.hero_image ? (
                        <Image
                          fill
                          src={p.hero_image}
                          alt=""
                          className="object-cover"
                          sizes="128px"
                        />
                      ) : (
                        <FileText size={20} aria-hidden="true" className="text-[var(--txt3)]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-snug text-[var(--txt)]">
                        {p.title}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--txt2)]">
                        {[p.category, formatDate(p.created_at)].filter(Boolean).join(", ")}
                        {!p.published && <Tag>Draft</Tag>}
                      </p>
                      <p className="mt-1 hidden text-[13px] text-[var(--txt2)] md:line-clamp-1">
                        {p.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-shrink-0 gap-2 md:mt-0">
                    <button type="button" onClick={() => setEditing(p)} className={BTN}>
                      Edit
                    </button>
                    {p.published && (
                      <a
                        href={`/blog/${p.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`View ${p.title} on the website`}
                        className={BTN}
                      >
                        View
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busy === p.id}
                      onClick={() =>
                        act(
                          p.id,
                          () =>
                            send("/api/admin/blog", "PUT", { id: p.id, published: !p.published }),
                          p.published ? "Taken off the website" : "Published"
                        )
                      }
                      className={BTN}
                    >
                      {p.published ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
