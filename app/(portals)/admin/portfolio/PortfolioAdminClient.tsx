"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import type { PortfolioCategory } from "@/components/portfolio/data";
import { PortfolioModal } from "@/components/portfolio/PortfolioModal";
import { BTN, BTN_PRIMARY, EmptyNote, FilterTabs, Tag } from "@/components/portals/ListTools";
import { cn } from "@/lib/utils";
import { ProjectForm, type Project } from "./ProjectForm";

const ARROW =
  "flex h-10 w-10 items-center justify-center rounded-lg text-[var(--txt2)] hover:bg-[var(--elevated)] disabled:opacity-30";

export function PortfolioAdminClient() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [categories, setCategories] = useState<PortfolioCategory[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const [preview, setPreview] = useState<Project | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        fetch("/api/admin/portfolio"),
        fetch("/api/admin/categories"),
      ]);
      if (!p.ok || !c.ok) throw new Error();
      setProjects(await p.json());
      setCategories(await c.json());
      setState("ready");
    } catch {
      setState((s) => (s === "ready" ? s : "failed"));
      toast.error("Could not load the projects. Check your connection.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = projects.filter((p) =>
    filter === "all" ? true : filter === "hidden" ? !p.visible : p.categoryId === filter
  );

  /** Puts one project where another one is now. */
  function moveTo(id: string, targetId: string): Project[] {
    const from = projects.findIndex((p) => p.id === id);
    const to = projects.findIndex((p) => p.id === targetId);
    if (from < 0 || to < 0 || from === to) return projects;
    const next = [...projects];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setProjects(next);
    return next;
  }

  async function saveOrder(list: Project[]) {
    const res = await fetch("/api/admin/portfolio/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: list.map((p) => p.id) }),
    }).catch(() => null);
    if (!res?.ok) {
      toast.error("The new order was not saved.");
      load();
    }
  }

  async function setVisible(p: Project) {
    setBusy(p.id);
    const res = await fetch(`/api/admin/portfolio/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visible: !p.visible }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      toast.error("Not changed. Please try again.");
      return;
    }
    setProjects((all) => all.map((x) => (x.id === p.id ? { ...x, visible: !p.visible } : x)));
    toast.success(p.visible ? "Hidden from the website" : "Shown on the website");
  }

  if (state !== "ready") {
    return (
      <div className="portal-content">
        {state === "loading" ? (
          <p role="status" className="py-16 text-center text-sm text-[var(--txt2)]">
            Loading projects…
          </p>
        ) : (
          <EmptyNote title="The projects did not load">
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
        <ProjectForm
          key={editing === "new" ? "new" : editing.id}
          project={editing === "new" ? null : editing}
          categories={categories}
          firstOrder={Math.min(0, ...projects.map((p) => p.sortOrder)) - 1}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      </div>
    );
  }

  return (
    <div className="portal-content">
      <div className="mb-4 flex flex-col-reverse gap-3 md:flex-row md:items-center md:justify-between">
        <FilterTabs
          label="Filter projects"
          value={filter}
          onChange={setFilter}
          tabs={[
            { key: "all", label: "All", count: projects.length },
            ...categories.map((c) => ({
              key: c.id,
              label: c.name,
              count: projects.filter((p) => p.categoryId === c.id).length,
            })),
            { key: "hidden", label: "Hidden", count: projects.filter((p) => !p.visible).length },
          ]}
        />
        <button
          type="button"
          onClick={() => setEditing("new")}
          className={cn(BTN_PRIMARY, "self-end md:self-auto")}
        >
          <Plus size={15} aria-hidden="true" /> Add project
        </button>
      </div>

      {shown.length === 0 ? (
        <EmptyNote
          title={projects.length ? "Nothing here" : "No projects yet"}
          body={projects.length ? "Try another filter." : "Add your first one."}
        />
      ) : (
        <>
          <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {shown.map((p, i) => {
              const photo = p.images.find((x) => x.isThumbnail) ?? p.images[0];
              return (
                <li
                  key={p.id}
                  draggable
                  onDragStart={() => setDragging(p.id)}
                  onDragOver={(e) => {
                    if (!dragging) return;
                    e.preventDefault();
                    if (dragging !== p.id) moveTo(dragging, p.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    saveOrder(projects);
                  }}
                  className={cn(
                    "flex gap-3 px-3 py-3 sm:items-center sm:gap-4 sm:px-5",
                    (dragging === p.id || busy === p.id) && "opacity-50"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setPreview(p)}
                    aria-label={`Preview ${p.title}`}
                    className="relative h-20 w-16 flex-shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--elevated)]"
                  >
                    {photo && (
                      <Image
                        fill
                        src={photo.thumbnailUrl || photo.url}
                        alt=""
                        draggable={false}
                        className="object-cover"
                        sizes="64px"
                      />
                    )}
                  </button>
                  <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-[var(--txt)]">
                        {p.title}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--txt2)]">
                        {[
                          p.category?.name,
                          `${p.images.length} photo${p.images.length === 1 ? "" : "s"}`,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                        {!p.visible && <Tag>Hidden</Tag>}
                      </p>
                    </div>
                    <div className="mt-2 flex flex-shrink-0 items-center gap-2 sm:mt-0">
                      <button type="button" onClick={() => setEditing(p)} className={BTN}>
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy === p.id}
                        onClick={() => setVisible(p)}
                        className={BTN}
                      >
                        {p.visible ? "Hide" : "Show"}
                      </button>
                      <span className="ml-auto flex sm:ml-0">
                        <button
                          type="button"
                          disabled={i === 0}
                          aria-label={`Move ${p.title} up`}
                          onClick={() => saveOrder(moveTo(p.id, shown[i - 1].id))}
                          className={ARROW}
                        >
                          <ArrowUp size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={i === shown.length - 1}
                          aria-label={`Move ${p.title} down`}
                          onClick={() => saveOrder(moveTo(p.id, shown[i + 1].id))}
                          className={ARROW}
                        >
                          <ArrowDown size={16} aria-hidden="true" />
                        </button>
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[13px] text-[var(--txt2)]">
            The website shows projects in this order. The first eight of each category are on the
            homepage.
          </p>
        </>
      )}
      <PortfolioModal item={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
