"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

interface Setting {
  available: boolean;
  optedIn: boolean;
  number: string;
}

/**
 * Customer's own switch for WhatsApp order updates. Renders nothing until the
 * server says updates can really be sent, so it never offers a dead feature.
 */
export function WhatsAppUpdates() {
  const [setting, setSetting] = useState<Setting | null>(null);
  const [number, setNumber] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/client/whatsapp")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: Setting | null) => {
        if (!s?.available) return;
        setSetting(s);
        setNumber(s.number);
      })
      .catch(() => {});
  }, []);

  if (!setting) return null;

  async function save(optIn: boolean) {
    setSaving(true);
    try {
      const res = await fetch("/api/client/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optIn, number }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save. Please try again.");
      setSetting({ available: true, optedIn: optIn, number: optIn ? number : "" });
      if (!optIn) setNumber("");
      toast.success(optIn ? "WhatsApp updates are on" : "WhatsApp updates are off");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="wa-heading"
      className="mx-3 mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:mx-4 sm:p-5 md:mx-auto md:w-full md:max-w-[852px]"
    >
      <h2 id="wa-heading" className="font-syne text-[15px] font-bold text-[var(--txt)]">
        Order updates on WhatsApp
      </h2>
      {setting.optedIn ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-[var(--txt2)]">
            On for <strong className="text-[var(--txt)]">{setting.number}</strong>.
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => save(false)}
            className="min-h-[44px] rounded-lg border border-[var(--border2)] px-4 text-[13px] font-semibold text-[var(--txt)] hover:bg-[var(--elevated)] disabled:opacity-50"
          >
            Turn off
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(true);
          }}
        >
          <p className="mb-3 mt-1 text-[13px] text-[var(--txt2)]">
            Get a message when we receive your order, when it is ready and when your payment
            arrives. By turning this on you agree to these messages. You can stop them here at any
            time.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="tel"
              required
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              autoComplete="tel"
              aria-label="WhatsApp number with country code"
              placeholder="+1 830 210 2135"
              className="input flex-1"
            />
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-lg bg-[#2563EB] px-5 text-[13px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              {saving ? "Saving" : "Turn on"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
