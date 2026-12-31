"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  SUB_CATEGORIES,
  type PortfolioCategory,
  type PortfolioImage,
  type PortfolioItem,
} from "@/components/portfolio/data";
import { PortfolioModal } from "@/components/portfolio/PortfolioModal";
import { Panel } from "@/components/portals/Dash";
import { BTN, BTN_PRIMARY, BTN_QUIET, ConfirmButton, Tag } from "@/components/portals/ListTools";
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
  type UploadedPhoto,
} from "@/components/portals/FormParts";
import { cn } from "@/lib/utils";

export type Project = PortfolioItem & { keywords?: string[] };

const ALL_PLACES = new Set(Object.values(SUB_CATEGORIES).flat());

const kindOf = (img: PortfolioImage) =>
  img.isSewout ? "sewout" : img.isBefore ? "before" : "design";

const KINDS = [
  { value: "design", label: "Design" },
  { value: "before", label: "Before" },
  { value: "sewout", label: "Real sew-out" },
];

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
  const [active, setActive] = useState(0);
  const [preview, setPreview] = useState(false);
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

  const at = Math.min(active, photos.length - 1);
  const photo = photos[at];

  function setKind(kind: string) {
    changePhotos((all) =>
      all.map((x, i) =>
        i === at ? { ...x, isBefore: kind === "before", isSewout: kind === "sewout" } : x
      )
    );
  }

  /** Puts the open photo at another place. The first place is the main photo. */
  function move(to: number) {
    changePhotos((all) => {
      const next = all.filter((_, i) => i !== at);
      next.splice(to, 0, all[at]);
      return next;
    });
    setActive(to);
  }

  function addPhotos(added: UploadedPhoto[]) {
    setActive(photos.length);
    changePhotos((all) => [
      ...all,
      ...added.map((p, k) => ({
        ...p,
        alt: `${form.title || "Photo"} ${all.length + k + 1}`,
        sortOrder: 0,
        isBefore: false,
        isSewout: false,
      })),
    ]);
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
    <>
      <form onSubmit={save}>
        <FormBar dirty={dirty} onClose={onClose}>
          <button
            type="button"
            disabled={photos.length === 0}
            onClick={() => setPreview(true)}
            className={BTN}
          >
            Preview
          </button>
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
          <Panel title={photos.length ? `Photos (${photos.length})` : "Photos"}>
            <div className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
              {photo && (
                <>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--elevated)]">
                    <Image
                      fill
                      src={photo.url}
                      alt={`Photo ${at + 1}`}
                      className="object-contain"
                      sizes="(max-width: 1024px) 100vw, 640px"
                    />
                    {at === 0 && (
                      <span className="absolute left-2 top-2">
                        <Tag tone="blue">Main photo, shown on the card</Tag>
                      </span>
                    )}
                  </div>
                  <Chips
                    label={`Photo ${at + 1} of ${photos.length} shows`}
                    options={KINDS}
                    isOn={(k) => k === kindOf(photo)}
                    onPick={setKind}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {at > 0 && (
                      <button type="button" onClick={() => move(0)} className={BTN}>
                        Make main
                      </button>
                    )}
                    {photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={at === 0}
                          onClick={() => move(at - 1)}
                          aria-label="Move photo earlier"
                          className={BTN}
                        >
                          <ArrowLeft size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={at === photos.length - 1}
                          onClick={() => move(at + 1)}
                          aria-label="Move photo later"
                          className={BTN}
                        >
                          <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => changePhotos((all) => all.filter((_, i) => i !== at))}
                      className={cn(BTN_QUIET, "ml-auto")}
                    >
                      Remove photo
                    </button>
                  </div>
                </>
              )}
              <ul
                className={cn(
                  "grid gap-2",
                  photo ? "grid-cols-4 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6" : "grid-cols-1"
                )}
              >
                {photos.map((img, i) => (
                  <li key={img.id ?? img.url}>
                    <button
                      type="button"
                      aria-label={`Open photo ${i + 1}`}
                      aria-pressed={i === at}
                      onClick={() => setActive(i)}
                      className={cn(
                        "relative block aspect-square w-full overflow-hidden rounded-lg border-2 bg-[var(--elevated)]",
                        i === at
                          ? "border-[#2563EB]"
                          : "border-[var(--border)] hover:border-[var(--border3)]"
                      )}
                    >
                      <Image
                        fill
                        src={img.thumbnailUrl || img.url}
                        alt=""
                        className="object-cover"
                        sizes="120px"
                      />
                    </button>
                  </li>
                ))}
                <li>
                  <PhotoDrop
                    multiple
                    label={photo ? "Add" : "Add photos. The first one is shown on the card."}
                    onBusy={(on) => setUploads((n) => n + (on ? 1 : -1))}
                    onUploaded={addPhotos}
                    className={cn("flex-col gap-1", photo ? "aspect-square p-1" : "aspect-[4/3]")}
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
              title="Search phrases and link"
              summary={keywords.join(", ") || "No search phrases yet"}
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
      <PortfolioModal
        item={
          preview
            ? {
                colors: 1,
                outputFormat: "",
                turnaround: "",
                designSize: "",
                accent: "",
                featured: false,
                sortOrder: 0,
                ...project,
                ...form,
                id: project?.id ?? "new",
                category: categories.find((c) => c.id === form.categoryId),
                images: photos,
              }
            : null
        }
        onClose={() => setPreview(false)}
      />
    </>
  );
}
