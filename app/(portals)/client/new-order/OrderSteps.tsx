"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { CouponInput } from "@/components/marketing/CouponInput";
import { Chips, Field, Fold, INPUT, TEXTAREA } from "@/components/portals/FormParts";
import { bestPlan } from "@/lib/upsell";
import { formatCurrency, sizeText } from "@/lib/utils";
import {
  ArtworkPicker,
  BIG_BUTTON,
  CARD,
  FORMATS,
  Missing,
  SizePicker,
  SpeedPicker,
  UploadBar,
  readyIn,
  serviceLabel,
  type Tier,
} from "./OrderParts";

/** What the customer fills in, kept in one place so going back loses nothing. */
export interface Draft {
  tier: Tier | null;
  designName: string;
  files: File[];
  width: string;
  height: string;
  notes: string;
  turn: string;
  format: string;
  extras: string[];
  quantity: string;
  stitchCount: string;
  colors: string;
  instructions: string;
}

interface StepProps {
  draft: Draft;
  set: (change: Partial<Draft>) => void;
  onNext: () => void;
}

export function StepDesign({
  tiers,
  draft,
  set,
  onNext,
  total,
}: StepProps & { tiers: Tier[]; total: number }) {
  const [missing, setMissing] = useState<string | null>(null);
  return (
    <form
      noValidate
      className={CARD}
      onSubmit={(e) => {
        e.preventDefault();
        const problem = !draft.tier
          ? "Choose a size first."
          : !draft.designName.trim()
            ? "Give your design a name."
            : null;
        setMissing(problem);
        if (!problem) onNext();
      }}
    >
      <SizePicker
        tiers={tiers}
        value={draft.tier?.id ?? null}
        onPick={(tier) => {
          setMissing(null);
          set({ tier });
        }}
        cost={(t) => formatCurrency(Number(t.price))}
      />
      <Field label="Design name">
        <input
          value={draft.designName}
          onChange={(e) => {
            setMissing(null);
            set({ designName: e.target.value });
          }}
          placeholder="School logo"
          className={INPUT}
        />
      </Field>
      <Missing>{missing}</Missing>
      <button type="submit" className={BIG_BUTTON}>
        Continue{draft.tier ? `, ${formatCurrency(total)}` : ""}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

export function StepArtwork({ draft, set, onNext }: StepProps) {
  const [missing, setMissing] = useState<string | null>(null);
  const more = [
    draft.extras.length > 0 && `Also ${draft.extras.join(", ")}`,
    Number(draft.quantity) > 1 && `Quantity ${draft.quantity}`,
    (draft.stitchCount || draft.colors || draft.instructions) && "Details added",
  ].filter(Boolean);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const problem = !draft.files.length
          ? "Add your artwork first."
          : !draft.width !== !draft.height
            ? "Enter both width and height, or leave both empty."
            : null;
        setMissing(problem);
        if (!problem) onNext();
      }}
    >
      <div className={CARD}>
        <ArtworkPicker
          files={draft.files}
          onChange={(files) => {
            setMissing(null);
            set({ files });
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Width, inches">
            <input
              type="number"
              step="0.1"
              min="0"
              inputMode="decimal"
              value={draft.width}
              onChange={(e) => set({ width: e.target.value })}
              placeholder="3.5"
              className={INPUT}
            />
          </Field>
          <Field label="Height, inches">
            <input
              type="number"
              step="0.1"
              min="0"
              inputMode="decimal"
              value={draft.height}
              onChange={(e) => set({ height: e.target.value })}
              placeholder="3.5"
              className={INPUT}
            />
          </Field>
        </div>
        <Field label="Where does it go?">
          <textarea
            value={draft.notes}
            onChange={(e) => set({ notes: e.target.value })}
            rows={2}
            placeholder="Left chest on a polo"
            className={TEXTAREA}
          />
        </Field>
        <SpeedPicker
          value={draft.turn}
          onChange={(turn) => set({ turn })}
          isBig={!!draft.tier?.is_big_design}
        />
        <Field label="File format" hint="DST works with most machines.">
          <select
            value={draft.format}
            onChange={(e) =>
              set({
                format: e.target.value,
                extras: draft.extras.filter((f) => f !== e.target.value),
              })
            }
            className={INPUT}
          >
            {FORMATS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </Field>
      </div>
      <Fold
        title="More options"
        summary={more.join(", ") || "Extra formats, quantity, colors, instructions"}
      >
        <Chips
          label="Extra formats, free"
          options={FORMATS.filter((f) => f !== draft.format).map((f) => ({ value: f, label: f }))}
          isOn={(f) => draft.extras.includes(f)}
          onPick={(f) =>
            set({
              extras: draft.extras.includes(f)
                ? draft.extras.filter((x) => x !== f)
                : [...draft.extras, f],
            })
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Quantity">
            <input
              type="number"
              min="1"
              inputMode="numeric"
              value={draft.quantity}
              onChange={(e) => set({ quantity: e.target.value })}
              className={INPUT}
            />
          </Field>
          <Field label="Thread colors">
            <input
              type="number"
              min="1"
              inputMode="numeric"
              value={draft.colors}
              onChange={(e) => set({ colors: e.target.value })}
              className={INPUT}
            />
          </Field>
          <Field label="Stitch count">
            <input
              type="number"
              min="0"
              inputMode="numeric"
              value={draft.stitchCount}
              onChange={(e) => set({ stitchCount: e.target.value })}
              className={INPUT}
            />
          </Field>
        </div>
        <Field label="Special instructions">
          <textarea
            value={draft.instructions}
            onChange={(e) => set({ instructions: e.target.value })}
            rows={2}
            placeholder="Match thread colors to the logo"
            className={TEXTAREA}
          />
        </Field>
      </Fold>
      <Missing>{missing}</Missing>
      <button type="submit" className={BIG_BUTTON}>
        Check your order <ArrowRight size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

export function StepConfirm({
  draft,
  qty,
  total,
  coupon,
  planPrices,
  busy,
  progress,
  onCancelUpload,
  onPlace,
}: {
  draft: Draft;
  qty: number;
  total: number;
  coupon: any;
  planPrices: Record<string, number> | null;
  busy: boolean;
  progress: number;
  onCancelUpload: () => void;
  onPlace: () => void;
}) {
  const tier = draft.tier;
  if (!tier) return null;
  const { appliedCoupon, discount } = coupon;
  const off = appliedCoupon && discount > 0 ? discount * qty : 0;
  const toPay = Math.max(0, total - off);

  // Plan credits are one per standard design; big designs use more, so no
  // comparison is offered for them.
  const plan =
    planPrices && !tier.is_big_design && Number(tier.credit_cost || 1) === 1
      ? bestPlan(qty, Number(tier.price), planPrices)
      : null;
  const cheaperPlan = plan && plan.extra === 0 && plan.monthlyCost < toPay ? plan : null;

  const rows: [string, string][] = [
    ["Design", draft.designName],
    ["Service", `${serviceLabel(tier.category)}, ${tier.label}`],
    ["Size", draft.width && draft.height ? sizeText(draft.width, draft.height) : ""],
    ["Artwork", `${draft.files.length} ${draft.files.length === 1 ? "file" : "files"}`],
    ["Placement", draft.notes],
    ["Format", [draft.format, ...draft.extras].join(", ")],
    ["Ready in", `About ${readyIn(draft.turn, !!tier.is_big_design)}`],
    ["Thread colors", draft.colors],
    ["Stitch count", draft.stitchCount],
    ["Instructions", draft.instructions],
    ["Quantity", qty > 1 ? `${qty} at ${formatCurrency(Number(tier.price))} each` : ""],
  ];

  return (
    <div className="space-y-4">
      <div className={CARD}>
        <dl className="divide-y divide-[var(--border)] text-sm">
          {rows
            .filter(([, value]) => value)
            .map(([name, value]) => (
              <div key={name} className="flex gap-4 py-2.5 first:pt-0">
                <dt className="w-24 flex-shrink-0 text-[var(--txt2)]">{name}</dt>
                <dd className="min-w-0 flex-1 whitespace-pre-line break-words font-medium text-[var(--txt)]">
                  {value}
                </dd>
              </div>
            ))}
        </dl>
        <CouponInput
          value={coupon.couponCode}
          onChange={coupon.setCouponCode}
          onApply={coupon.applyCoupon}
          onRemove={coupon.removeCoupon}
          appliedCoupon={appliedCoupon}
          discount={discount}
          isApplying={coupon.isApplying}
          error={coupon.error}
        />
        <div className="border-t border-[var(--border)] pt-4">
          {off > 0 && (
            <p className="num mb-1 flex justify-between text-sm text-[#15803D]">
              <span>Coupon {appliedCoupon.code}</span>
              <span>-{formatCurrency(off)}</span>
            </p>
          )}
          <p className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-[var(--txt)]">Total</span>
            <span className="num text-2xl font-bold text-[var(--txt)]">
              {formatCurrency(toPay)}
            </span>
          </p>
          <p className="mt-1 text-[13px] text-[var(--txt2)]">
            Nothing to pay now. Changes are free.
          </p>
        </div>
      </div>
      {cheaperPlan && !busy && (
        <p className="rounded-xl border border-dashed border-[var(--border3)] p-4 text-sm text-[var(--txt2)]">
          The {cheaperPlan.label} plan covers {cheaperPlan.included} standard designs for{" "}
          <strong className="text-[var(--txt)]">
            {formatCurrency(cheaperPlan.monthlyCost)} a month
          </strong>
          , {formatCurrency(toPay - cheaperPlan.monthlyCost)} less than this order.{" "}
          <a
            href="/client/subscribe"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#2563EB]"
          >
            See the plan
          </a>
        </p>
      )}
      {busy && progress > 0 && <UploadBar progress={progress} onCancel={onCancelUpload} />}
      <button type="button" onClick={onPlace} disabled={busy} className={BIG_BUTTON}>
        {busy ? "Placing your order…" : `Place order, ${formatCurrency(toPay)}`}
      </button>
    </div>
  );
}
