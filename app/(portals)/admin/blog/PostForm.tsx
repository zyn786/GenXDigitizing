"use client";

import { useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  ChevronDown,
  Italic,
  List,
  Plus,
  X,
} from "lucide-react";
import BlogContent from "@/components/blog/BlogContent";
import type { BlogPost } from "@/lib/blog-data";
import { Panel } from "@/components/portals/Dash";
import { BTN, BTN_PRIMARY, ConfirmButton, Tag } from "@/components/portals/ListTools";
import {
  Chips,
  Field,
  Fold,
  FormBar,
  INPUT,
  PhotoDrop,
  ShowSwitch,
  TEXTAREA,
  parseKeywords,
  slugify,
  useUnsavedWarning,
} from "@/components/portals/FormParts";
import { listLines, wrapSelection, type Edit } from "@/lib/text-edit";
import { cn } from "@/lib/utils";

type Section = BlogPost["sections"][number];

/** A row as the database returns it. */
export interface PostRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  category: string | null;
  keywords: string[] | null;
  emoji: string | null;
  accent_color: string | null;
  hero_image: string | null;
  published: boolean;
  content: Partial<Pick<BlogPost, "sections" | "faqs" | "internalLinks" | "cta">> | string | null;
  created_at: string;
}

const LAYOUTS = [
  { value: "text-only", label: "No photo" },
  { value: "image-top", label: "Above text" },
  { value: "image-left", label: "Left" },
  { value: "image-right", label: "Right" },
  { value: "comparison", label: "Before and after" },
  { value: "image-grid-2", label: "2 in a row" },
  { value: "image-grid-3", label: "3 in a row" },
  { value: "image-grid-4", label: "4 in a row" },
];
const hasOne = (layout: string) => ["image-top", "image-left", "image-right"].includes(layout);
const hasMany = (layout: string) => layout === "comparison" || layout.startsWith("image-grid");

/** Posts without a saved layout show their photo on top, as the website does. */
const layoutOf = (s: Section) => s.layout || (s.image ? "image-top" : "text-only");
const photosOf = (s: Section) => {
  const layout = layoutOf(s);
  return hasOne(layout) ? [s.image] : hasMany(layout) ? (s.images ?? []) : [];
};

const CTA = { text: "Get a Free Quote", href: "/contact", label: "Upload Design" };

function contentOf(post: PostRow | null) {
  let raw = post?.content ?? {};
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw) ?? {};
    } catch {
      raw = {};
    }
  }
  return raw as Exclude<PostRow["content"], string | null>;
}

const swap = <T,>(list: T[], a: number, b: number) => {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};
const without = <T,>(list: T[], i: number) => list.filter((_, k) => k !== i);
const replace = <T,>(list: T[], i: number, part: Partial<T>) =>
  list.map((x, k) => (k === i ? { ...x, ...part } : x));

function Photo({ src, onRemove, wide }: { src: string; onRemove: () => void; wide?: boolean }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--elevated)]",
        wide ? "aspect-[16/9]" : "aspect-[4/3]"
      )}
    >
      <Image fill src={src} alt="" className="object-cover" sizes="420px" />
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove photo"
        className="absolute right-1.5 top-1.5 flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-[#111827] shadow-sm hover:text-[#B91C1C]"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Text with buttons for bold, italic and lists, so nobody has to know the signs. */
function TextBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  function run(edit: (text: string, from: number, to: number) => Edit) {
    const el = box.current;
    if (!el) return;
    const next = edit(value, el.selectionStart, el.selectionEnd);
    onChange(next.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.from, next.to);
    });
  }
  const tools = [
    {
      name: "Bold",
      icon: Bold,
      edit: (t: string, a: number, b: number) => wrapSelection(t, a, b, "**"),
    },
    {
      name: "Italic",
      icon: Italic,
      edit: (t: string, a: number, b: number) => wrapSelection(t, a, b, "*"),
    },
    { name: "List", icon: List, edit: listLines },
  ];
  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border2)] focus-within:border-[#2563EB]">
      <div className="flex gap-1 border-b border-[var(--border)] bg-[var(--elevated)] p-1">
        {tools.map(({ name, icon: Icon, edit }) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            title={name}
            // Keeps the selected words selected.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(edit)}
            className="flex h-10 w-10 items-center justify-center rounded-md text-[var(--txt2)] hover:bg-[var(--surface)] hover:text-[var(--txt)]"
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      <textarea
        ref={box}
        rows={6}
        aria-label="Text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(TEXTAREA, "rounded-none border-0")}
      />
    </div>
  );
}

/** One line per item; a tap opens it for editing. */
function ItemRow({
  open,
  onToggle,
  title,
  note,
  photo,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  title: string;
  note?: string;
  photo?: string;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--elevated)] sm:px-5"
      >
        {photo && !open && (
          <span className="relative h-10 w-14 flex-shrink-0 overflow-hidden rounded-md border border-[var(--border)]">
            <Image fill src={photo} alt="" className="object-cover" sizes="56px" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[var(--txt)]">{title}</span>
          {note && !open && (
            <span className="block truncate text-[13px] text-[var(--txt2)]">{note}</span>
          )}
        </span>
        <ChevronDown
          size={17}
          aria-hidden="true"
          className={cn(
            "flex-shrink-0 text-[var(--txt2)] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
      {open && <div className="space-y-4 px-4 pb-5 pt-1 sm:px-5">{children}</div>}
    </li>
  );
}

const AREA = "divide-y divide-[var(--border)] border-t border-[var(--border)]";

export function PostForm({
  post,
  categories,
  onClose,
  onSaved,
}: {
  post: PostRow | null;
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(() => {
    const content = contentOf(post);
    return {
      title: post?.title ?? "",
      slug: post?.slug ?? "",
      description: post?.description ?? "",
      category: post?.category ?? "General",
      heroImage: post?.hero_image ?? "",
      published: post?.published ?? false,
      sections: content.sections?.length ? content.sections : [{ heading: "", body: "" }],
      faqs: content.faqs ?? [],
      links: content.internalLinks ?? [],
      cta: { ...CTA, ...content.cta },
    };
  });
  const [keywordsText, setKeywordsText] = useState((post?.keywords ?? []).join(", "));
  const [openPart, setOpenPart] = useState<number | null>(post ? null : 0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [uploads, setUploads] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  useUnsavedWarning(dirty);

  const busy = (on: boolean) => setUploads((n) => n + (on ? 1 : -1));
  const change = (fn: (f: typeof form) => Partial<typeof form>) => {
    setDirty(true);
    setForm((f) => ({ ...f, ...fn(f) }));
  };
  const set = (part: Partial<typeof form>) => change(() => part);
  const setSection = (i: number, fn: (s: Section) => Partial<Section>) =>
    change((f) => ({ sections: f.sections.map((s, k) => (k === i ? { ...s, ...fn(s) } : s)) }));

  /** Empty questions, links and parts are left out of what is saved. */
  const content = {
    ...contentOf(post),
    sections: form.sections.filter(
      (s) => s.heading?.trim() || s.body?.trim() || s.image || s.images?.length
    ),
    faqs: form.faqs.filter((f) => f.q.trim() && f.a.trim()),
    internalLinks: form.links.filter((l) => l.text.trim() && l.href.trim()),
    cta: form.cta,
  };
  const slug = slugify(form.slug || form.title);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const half = form.faqs.findIndex((f) => !f.q.trim() !== !f.a.trim());
    if (half >= 0) {
      setOpenFaq(half);
      toast.error("Every question needs an answer");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/blog", {
        method: post ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(post && { id: post.id }),
          title: form.title.trim(),
          slug,
          description: form.description.trim(),
          category: form.category.trim() || "General",
          heroImage: form.heroImage || null,
          published: form.published,
          keywords: parseKeywords(keywordsText),
          content,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "The post was not saved. Please try again.");
      }
      toast.success(
        form.published ? "Saved. The website shows it within a minute." : "Saved as a draft"
      );
      onSaved();
    } catch (err) {
      toast.error(
        err instanceof TypeError
          ? "Not saved. Check your connection and try again."
          : (err as Error).message
      );
      setSaving(false);
    }
  }

  async function remove() {
    if (!post) return;
    setSaving(true);
    const res = await fetch(`/api/admin/blog?id=${post.id}`, { method: "DELETE" }).catch(
      () => null
    );
    if (res?.ok) {
      toast.success("Post deleted");
      onSaved();
    } else {
      toast.error("The post was not deleted. Please try again.");
      setSaving(false);
    }
  }

  if (preview) {
    const words = content.sections.map((s) => s.body || "").join(" ");
    return (
      <div>
        <button type="button" onClick={() => setPreview(false)} className={cn(BTN, "mb-4")}>
          <ArrowLeft size={15} aria-hidden="true" /> Keep editing
        </button>
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">
          <BlogContent
            showBack={false}
            post={{
              slug,
              title: form.title || "Untitled",
              description: form.description,
              date: (post?.created_at ?? new Date().toISOString()).split("T")[0],
              category: form.category || "General",
              readTime: `${Math.max(1, Math.ceil(words.split(/\s+/).length / 200))} min read`,
              keywords: parseKeywords(keywordsText),
              hero: {
                emoji: post?.emoji || "📝",
                color: post?.accent_color || "#2563EB",
                image: form.heroImage || undefined,
              },
              ...content,
            }}
          />
        </div>
      </div>
    );
  }

  const pad = "space-y-4 px-4 pb-4 sm:px-5 sm:pb-5";
  const google = form.description.trim();

  return (
    <form onSubmit={save}>
      <FormBar dirty={dirty} onClose={onClose}>
        <button type="button" onClick={() => setPreview(true)} className={BTN}>
          Preview
        </button>
        <button
          type="submit"
          disabled={saving || uploads > 0 || (Boolean(post) && !dirty)}
          className={BTN_PRIMARY}
        >
          {uploads > 0
            ? "Uploading…"
            : saving
              ? "Saving…"
              : form.published
                ? post?.published
                  ? "Save"
                  : "Publish"
                : "Save draft"}
        </button>
      </FormBar>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Panel title="Title and description">
            <div className={pad}>
              <Field label="Title">
                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    set({
                      title: e.target.value,
                      // A published address must not change under its links.
                      ...(post ? {} : { slug: slugify(e.target.value) }),
                    })
                  }
                  className={cn(INPUT, "font-semibold")}
                />
              </Field>
              <Field label="Short description">
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => set({ description: e.target.value })}
                  className={TEXTAREA}
                />
              </Field>
            </div>
          </Panel>

          <Panel title="Article">
            <ol className={AREA}>
              {form.sections.map((s, i) => {
                const layout = layoutOf(s);
                const photos = photosOf(s).filter(Boolean) as string[];
                return (
                  <ItemRow
                    key={i}
                    open={openPart === i}
                    onToggle={() => setOpenPart(openPart === i ? null : i)}
                    title={`${i + 1}. ${s.heading?.trim() || "No heading"}`}
                    note={s.body?.replace(/[*\n]+/g, " ").trim() || "No text yet"}
                    photo={photos[0]}
                  >
                    <Field label="Heading">
                      <input
                        value={s.heading ?? ""}
                        onChange={(e) => setSection(i, () => ({ heading: e.target.value }))}
                        className={INPUT}
                      />
                    </Field>
                    <div>
                      <p className="mb-1.5 text-[13px] font-medium text-[var(--txt)]">Text</p>
                      <TextBox
                        value={s.body ?? ""}
                        onChange={(body) => setSection(i, () => ({ body }))}
                      />
                    </div>
                    <Chips
                      label="Photo"
                      options={LAYOUTS}
                      isOn={(v) => v === layout}
                      onPick={(value) => setSection(i, () => ({ layout: value }))}
                    />
                    {(hasOne(layout) || hasMany(layout)) && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {hasOne(layout)
                          ? s.image && (
                              <Photo
                                src={s.image}
                                onRemove={() => setSection(i, () => ({ image: "" }))}
                              />
                            )
                          : (s.images ?? []).map(
                              (url, k) =>
                                url && (
                                  <Photo
                                    key={url + k}
                                    src={url}
                                    onRemove={() =>
                                      setSection(i, (x) => ({ images: without(x.images ?? [], k) }))
                                    }
                                  />
                                )
                            )}
                        <PhotoDrop
                          multiple={hasMany(layout)}
                          label={
                            hasMany(layout) ? "Add photos" : s.image ? "Replace" : "Choose photo"
                          }
                          onBusy={busy}
                          onUploaded={(added) =>
                            setSection(i, (x) =>
                              hasMany(layout)
                                ? {
                                    images: [
                                      ...(x.images ?? []).filter(Boolean),
                                      ...added.map((p) => p.url),
                                    ],
                                  }
                                : { image: added[0].url }
                            )
                          }
                          className="aspect-[4/3] flex-col"
                        />
                      </div>
                    )}
                    {layout === "comparison" && photos.length < 2 && (
                      <p className="text-[13px] text-[#C2410C]">
                        Add two photos: first before, then after.
                      </p>
                    )}
                    {form.sections.length > 1 && (
                      <div className="flex items-center gap-2">
                        {(
                          [
                            [-1, "up", ArrowUp],
                            [1, "down", ArrowDown],
                          ] as const
                        ).map(([step, word, Icon]) => (
                          <button
                            key={word}
                            type="button"
                            disabled={!form.sections[i + step]}
                            aria-label={`Move part ${i + 1} ${word}`}
                            onClick={() => {
                              change((f) => ({ sections: swap(f.sections, i, i + step) }));
                              setOpenPart(i + step);
                            }}
                            className={BTN}
                          >
                            <Icon size={15} aria-hidden="true" />
                          </button>
                        ))}
                        <span className="ml-auto">
                          <ConfirmButton
                            label="Remove part"
                            ask="Remove"
                            onConfirm={() => {
                              change((f) => ({ sections: without(f.sections, i) }));
                              setOpenPart(null);
                            }}
                          />
                        </span>
                      </div>
                    )}
                  </ItemRow>
                );
              })}
            </ol>
            <div className="border-t border-[var(--border)] px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => {
                  change((f) => ({
                    sections: [...f.sections, { heading: "", body: "", layout: "text-only" }],
                  }));
                  setOpenPart(form.sections.length);
                }}
                className={BTN}
              >
                <Plus size={15} aria-hidden="true" /> Add part
              </button>
            </div>
          </Panel>

          <Panel title="Questions and answers">
            {form.faqs.length > 0 && (
              <ul className={AREA}>
                {form.faqs.map((f, i) => (
                  <ItemRow
                    key={i}
                    open={openFaq === i}
                    onToggle={() => setOpenFaq(openFaq === i ? null : i)}
                    title={f.q.trim() || "New question"}
                    note={f.a}
                  >
                    <Field label="Question">
                      <input
                        value={f.q}
                        onChange={(e) =>
                          change((x) => ({ faqs: replace(x.faqs, i, { q: e.target.value }) }))
                        }
                        className={INPUT}
                      />
                    </Field>
                    <Field label="Answer">
                      <textarea
                        rows={3}
                        value={f.a}
                        onChange={(e) =>
                          change((x) => ({ faqs: replace(x.faqs, i, { a: e.target.value }) }))
                        }
                        className={TEXTAREA}
                      />
                    </Field>
                    <ConfirmButton
                      label="Remove question"
                      ask="Remove"
                      onConfirm={() => {
                        change((x) => ({ faqs: without(x.faqs, i) }));
                        setOpenFaq(null);
                      }}
                    />
                  </ItemRow>
                ))}
              </ul>
            )}
            <div className="border-t border-[var(--border)] px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => {
                  change((f) => ({ faqs: [...f.faqs, { q: "", a: "" }] }));
                  setOpenFaq(form.faqs.length);
                }}
                className={BTN}
              >
                <Plus size={15} aria-hidden="true" /> Add question
              </button>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Publish">
            <div className={pad}>
              <ShowSwitch on={form.published} onChange={(published) => set({ published })} />
              <Field label="Category">
                <input
                  list="post-categories"
                  value={form.category}
                  onChange={(e) => set({ category: e.target.value })}
                  className={INPUT}
                />
                <datalist id="post-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
            </div>
          </Panel>

          <Panel title="Main photo">
            <div className={cn(pad, "space-y-2")}>
              {form.heroImage && (
                <Photo wide src={form.heroImage} onRemove={() => set({ heroImage: "" })} />
              )}
              <PhotoDrop
                label={form.heroImage ? "Replace photo" : "Choose a wide photo"}
                onBusy={busy}
                onUploaded={([p]) => set({ heroImage: p.url })}
              />
            </div>
          </Panel>

          <Panel title="On Google">
            <div className={pad}>
              <div className="rounded-lg border border-[var(--border)] p-3">
                <p className="truncate text-[12.5px] text-[var(--txt2)]">
                  genxdigitizing.com/blog/{slug || "…"}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[17px] leading-snug text-[#1A0DAB]">
                  {form.title || "Your title"}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--txt2)]">
                  {google
                    ? google.length > 160
                      ? `${google.slice(0, 157).trimEnd()}…`
                      : google
                    : "Your short description"}
                </p>
              </div>
              {google.length > 160 && <Tag tone="amber">Description is a little long</Tag>}
            </div>
          </Panel>

          <Fold
            title="Address and search phrases"
            summary={`${parseKeywords(keywordsText).length} phrases`}
          >
            <Field label="Search phrases, with commas between">
              <textarea
                rows={3}
                value={keywordsText}
                onChange={(e) => {
                  setDirty(true);
                  setKeywordsText(e.target.value);
                }}
                className={TEXTAREA}
              />
            </Field>
            <Field
              label="Web address"
              hint={post?.published && "Old links stop working if you change it."}
            >
              <input
                value={form.slug}
                onChange={(e) => set({ slug: e.target.value })}
                className={INPUT}
              />
            </Field>
          </Fold>

          <Fold
            title="Links to your pages"
            summary={
              form.links
                .map((l) => l.text)
                .filter(Boolean)
                .join(", ") || "None"
            }
          >
            {form.links.map((l, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-2">
                  {(["text", "href"] as const).map((key) => (
                    <input
                      key={key}
                      aria-label={`Link ${i + 1} ${key === "text" ? "words" : "page"}`}
                      placeholder={key === "text" ? "Words to click" : "/services"}
                      value={l[key]}
                      onChange={(e) =>
                        change((f) => ({ links: replace(f.links, i, { [key]: e.target.value }) }))
                      }
                      className={INPUT}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label={`Remove link ${i + 1}`}
                  onClick={() => change((f) => ({ links: without(f.links, i) }))}
                  className="flex h-11 w-10 flex-shrink-0 items-center justify-center rounded-lg text-[var(--txt2)] hover:bg-[var(--elevated)] hover:text-[#B91C1C]"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => change((f) => ({ links: [...f.links, { text: "", href: "" }] }))}
              className={BTN}
            >
              <Plus size={15} aria-hidden="true" /> Add link
            </button>
          </Fold>

          <Fold title="Button at the end" summary={form.cta.label || "None"}>
            {(
              [
                ["text", "Line above the button"],
                ["label", "Button words"],
                ["href", "Page it opens"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  value={form.cta[key] ?? ""}
                  onChange={(e) => change((f) => ({ cta: { ...f.cta, [key]: e.target.value } }))}
                  className={INPUT}
                />
              </Field>
            ))}
          </Fold>

          {post && (
            <ConfirmButton
              label="Delete post"
              ask="Delete for good"
              disabled={saving}
              onConfirm={remove}
            />
          )}
        </div>
      </div>
    </form>
  );
}
