"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { X } from "lucide-react";
import {
  SUB_CATEGORIES,
  type PortfolioCategory,
  type PortfolioImage,
  type PortfolioItem,
} from "@/components/portfolio/data";
import { Panel } from "@/components/portals/Dash";
import { BTN_PRIMARY, ConfirmButton, Tag } from "@/components/portals/ListTools";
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
import { cn } from "@/lib/utils";

export type Project = PortfolioItem & { keywords?: string[] };

const ALL_PLACES = new Set(Object.values(SUB_CATEGORIES).flat());

const kindOf = (img: PortfolioImage) =>
  img.isSewout ? "sewout" : img.isBefore ? "before" : "design";

/** The photo on the card comes first, the way the website reads it. */
function mainFirst(images: PortfolioImage[]) {
  const main = images.find((i) => i.isThumbnail);
  return main ? [main, ...images.filter((i) => i !== main)] : images;
}

export function ProjectForm({
  project,
  categories,
  firstOrder,
  onClose,
  onSaved,
}: {
  project: Project | null;
  categories: PortfolioCategory[];
  /** Sort position that puts a new project at the top. */
  firstOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    title: project?.title ?? "",
    slug: project?.slug ?? "",
    description: project?.description ?? "",
    categoryId: project?.categoryId ?? "",
    visible: project?.visible ?? true,
    tags: project?.tags ?? [],
  });
  const [photos, setPhotos] = useState<PortfolioImage[]>(() => mainFirst(project?.images ?? []));
  /** Raw text while typing, so a comma is not eaten; parsed on save. */
  const [keywordsText, setKeywordsText] = useState((project?.keywords ?? []).join(", "));
  const [uploads, setUploads] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedWarning(dirty);

  const set = (part: Partial<typeof form>) => {
    setDirty(true);
    setForm((f) => ({ ...f, ...part }));
  };
  const changePhotos = (fn: (all: PortfolioImage[]) => PortfolioImage[]) => {
    setDirty(true);
    setPhotos(fn);
  };

  const placesOf = (id: string) =>
    SUB_CATEGORIES[categories.find((c) => c.id === id)?.slug ?? ""] ?? [];
  const places = placesOf(form.categoryId);
  const keywords = parseKeywords(keywordsText);

  function pickCategory(id: string) {
    const next = placesOf(id);
    // Drop choices the new category does not offer; keep ones added elsewhere.
    set({
      categoryId: id,
      tags: form.tags.filter((t) => next.includes(t) || !ALL_PLACES.has(t)),
    });
  }

  function setKind(img: PortfolioImage, kind: string) {
    changePhotos((all) =>
      kind === "main"
        ? [img, ...all.filter((x) => x !== img)]
        : all.map((x) =>
            x === img ? { ...x, isBefore: kind === "before", isSewout: kind === "sewout" } : x
          )
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (photos.length === 0) {
      toast.error("Add at least one photo");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/portfolio${project ? `/${project.id}` : ""}`, {
        method: project ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          title: form.title.trim(),
          slug: slugify(form.slug || form.title),
          keywords: parseKeywords(keywordsText),
          images: photos.map((p, i) => ({ ...p, isThumbnail: i === 0 })),
          ...(project ? {} : { sortOrder: firstOrder }),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "The project was not saved. Please try again.");
      }
      toast.success(project ? "Changes saved" : "Project added");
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
    if (!project) return;
    setSaving(true);
    const res = await fetch(`/api/admin/portfolio/${project.id}`, { method: "DELETE" }).catch(
      () => null
    );
    if (res?.ok) {
      toast.success("Project deleted");
      onSaved();
    } else {
      toast.error("The project was not deleted. Please try again.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      <FormBar dirty={dirty} onClose={onClose}>
        <button
          type="submit"
          disabled={saving || uploads > 0 || (Boolean(project) && !dirty)}
          className={BTN_PRIMARY}
        >
          {uploads > 0
            ? "Uploading…"
            : saving
              ? "Saving…"
              : project
                ? "Save changes"
                : "Add project"}
        </button>
      </FormBar>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel title="Photos">
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">
            <p className="mb-3 text-[13px] text-[var(--txt2)]">
              The main photo is on the card. All of them show when a visitor opens the project.
            </p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              {photos.map((img, i) => (
                <li key={img.id ?? img.url}>
                  <div
                    className={cn(
                      "relative aspect-square overflow-hidden rounded-lg border bg-[var(--elevated)]",
                      i === 0 ? "border-2 border-[#2563EB]" : "border-[var(--border)]"
                    )}
                  >
                    <Image
                      fill
                      src={img.url}
                      alt={`Photo ${i + 1}`}
                      className="object-cover"
                      sizes="(max-width: 640px) 50vw, 240px"
                    />
                    {i === 0 && (
                      <span className="absolute left-1.5 top-1.5">
                        <Tag tone="blue">Main</Tag>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => changePhotos((all) => all.filter((x) => x !== img))}
                      aria-label={`Remove photo ${i + 1}`}
                      className="absolute right-1.5 top-1.5 flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-[#111827] shadow-sm hover:text-[#B91C1C]"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <select
                    aria-label={`What photo ${i + 1} shows`}
                    value={kindOf(img)}
                    onChange={(e) => setKind(img, e.target.value)}
                    className={cn(INPUT, "mt-1.5 px-2 text-[13px]")}
                  >
                    <option value="design">Design</option>
                    <option value="before">Before</option>
                    <option value="sewout">Real sew-out</option>
                    {i > 0 && <option value="main">Use as main photo</option>}
                  </select>
                </li>
              ))}
              <li>
                <PhotoDrop
                  multiple
                  label="Add photos"
                  onBusy={(on) => setUploads((n) => n + (on ? 1 : -1))}
                  onUploaded={(added) =>
                    changePhotos((all) => [
                      ...all,
                      ...added.map((p, k) => ({
                        ...p,
                        alt: `${form.title || "Photo"} ${all.length + k + 1}`,
                        sortOrder: 0,
                        isBefore: false,
                        isSewout: false,
                      })),
                    ])
                  }
                  className="aspect-square flex-col"
                />
              </li>
            </ul>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Details">
            <div className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
              <ShowSwitch on={form.visible} onChange={(visible) => set({ visible })} />
              <Field label="Title">
                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    set({
                      title: e.target.value,
                      // A shared link must keep working after a new title.
                      ...(project ? {} : { slug: slugify(e.target.value) }),
                    })
                  }
                  className={INPUT}
                />
              </Field>
              <Field label="Category">
                <select
                  required
                  value={form.categoryId}
                  onChange={(e) => pickCategory(e.target.value)}
                  className={INPUT}
                >
                  <option value="">Choose one</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              {places.length > 0 && (
                <Chips
                  label="Used for"
                  options={places.map((p) => ({ value: p, label: p }))}
                  isOn={(p) => form.tags.includes(p)}
                  onPick={(p) =>
                    set({
                      tags: form.tags.includes(p)
                        ? form.tags.filter((t) => t !== p)
                        : [...form.tags, p],
                    })
                  }
                />
              )}
              <Field label="Description">
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) => set({ description: e.target.value })}
                  className={TEXTAREA}
                />
              </Field>
            </div>
          </Panel>

          <Fold
            title="Google"
            summary={
              keywords.length
                ? `${keywords.length} search ${keywords.length === 1 ? "phrase" : "phrases"}`
                : "No search phrases yet"
            }
          >
            <Field label="Search phrases, with commas between">
              <textarea
                rows={3}
                value={keywordsText}
                onChange={(e) => {
                  setDirty(true);
                  setKeywordsText(e.target.value);
                }}
                placeholder="cap embroidery, puff 3D logo"
                className={TEXTAREA}
              />
            </Field>
            <Field
              label="Name in links"
              hint={project && "Links you shared before stop working if you change it."}
            >
              <input
                value={form.slug}
                onChange={(e) => set({ slug: e.target.value })}
                className={INPUT}
              />
            </Field>
          </Fold>

          {project && (
            <ConfirmButton
              label="Delete project"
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
