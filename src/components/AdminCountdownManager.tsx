"use client";

import { useEffect, useState } from "react";
import OfferCountdownBanner from "@/components/OfferCountdownBanner";
import {
  DEFAULT_OFFER_COUNTDOWN,
  type OfferCountdownConfig,
  type OfferCountdownTheme,
} from "@/lib/landingContent";
import { supabase } from "@/lib/supabase";

function isoToLocalInputValue(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function localInputValueToIso(localVal: string): string {
  if (!localVal) return "";
  const date = new Date(localVal);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

const PRESET_EVENTS: Array<{
  label: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaText: string;
  theme: OfferCountdownTheme;
}> = [
  {
    label: "🔥 স্পেশাল অফার",
    badge: "🔥 স্পেশাল অফার",
    title: "লাইফটাইম প্রিমিয়াম মাত্র ৪৯৯ টাকায়!",
    subtitle: "সীমিত সময়ের মধ্যে সব ১০০+ লেভেল ও ২০০০+ শব্দ আনলক করুন।",
    ctaText: "এখনই অফার নিন →",
    theme: "amber",
  },
  {
    label: "⚡ Black Friday Sale",
    badge: "⚡ Black Friday Sale",
    title: "ব্ল্যাক ফ্রাইডে মেগা সেল — ৫০% ছাড়!",
    subtitle: "অফার শেষ হলে প্রাইস আবার ৳৯৯৯ হয়ে যাবে।",
    ctaText: "সেল মিস করবেন না →",
    theme: "rose",
  },
  {
    label: "🎉 ফ্ল্যাশ সেল",
    badge: "🎉 ফ্ল্যাশ সেল",
    title: "আজকের জন্য স্পেশাল ডিসকাউন্ট!",
    subtitle: "একবার পেমেন্টেই লাইফটাইম অ্যাক্সেস + প্রিমিয়াম রিসোর্স।",
    ctaText: "অফার আনলক করুন →",
    theme: "emerald",
  },
];

export default function AdminCountdownManager() {
  const [config, setConfig] = useState<OfferCountdownConfig>(DEFAULT_OFFER_COUNTDOWN);
  const [localEndsAt, setLocalEndsAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let active = true;
    void supabase
      .from("site_settings")
      .select("value")
      .eq("key", "offer_countdown")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data?.value && typeof data.value === "object") {
          const val = data.value as Partial<OfferCountdownConfig>;
          const merged: OfferCountdownConfig = {
            enabled: Boolean(val.enabled),
            badge: val.badge ?? DEFAULT_OFFER_COUNTDOWN.badge,
            title: val.title ?? DEFAULT_OFFER_COUNTDOWN.title,
            subtitle: val.subtitle ?? "",
            endsAt: val.endsAt ?? "",
            ctaText: val.ctaText ?? DEFAULT_OFFER_COUNTDOWN.ctaText,
            ctaHref: val.ctaHref ?? "/payment",
            theme:
              val.theme === "rose" || val.theme === "emerald" || val.theme === "amber"
                ? val.theme
                : "amber",
          };
          setConfig(merged);
          setLocalEndsAt(isoToLocalInputValue(merged.endsAt));
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const applyQuickDuration = (hoursFromNow: number) => {
    const target = new Date(Date.now() + hoursFromNow * 3600 * 1000);
    const iso = target.toISOString();
    setLocalEndsAt(isoToLocalInputValue(iso));
    setConfig((prev) => ({ ...prev, endsAt: iso, enabled: true }));
    setMsg("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");

    const endsAtIso = localInputValueToIso(localEndsAt);
    if (config.enabled && !endsAtIso) {
      setMsg("❌ কাউন্টডাউন চালু রাখতে শেষ হওয়ার তারিখ ও সময় সিলেক্ট করুন।");
      return;
    }

    const payload: OfferCountdownConfig = {
      ...config,
      badge: config.badge.trim(),
      title: config.title.trim() || DEFAULT_OFFER_COUNTDOWN.title,
      subtitle: config.subtitle.trim(),
      ctaText: config.ctaText.trim() || DEFAULT_OFFER_COUNTDOWN.ctaText,
      ctaHref: config.ctaHref.trim() || "/payment",
      endsAt: endsAtIso,
    };

    setSaving(true);
    try {
      const { error } = await supabase.from("site_settings").upsert(
        {
          key: "offer_countdown",
          value: payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );
      if (error) throw error;
      setConfig(payload);
      setMsg(
        payload.enabled
          ? "✅ কাউন্টডাউন সেভ ও ল্যান্ডিং পেজে লাইভ হয়েছে!"
          : "✅ কাউন্টডাউন বন্ধ করা হয়েছে (ল্যান্ডিং পেজে আর দেখাবে না)।"
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "সেভ করা যায়নি";
      setMsg(`❌ ${message}`);
    } finally {
      setSaving(false);
    }
  };

  const previewConfig: OfferCountdownConfig = {
    ...config,
    endsAt: localInputValueToIso(localEndsAt) || config.endsAt,
  };

  return (
    <section className="rounded-3xl border border-amber-300/25 bg-slate-900/75 p-5 shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-amber-200 sm:text-xl">
            ⏳ অফার / সেল কাউন্টডাউন (Offer Countdown)
          </h2>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">
            স্পেশাল অফার, Black Friday বা ফ্ল্যাশ সেলের জন্য ল্যান্ডিং পেজে লাইভ কাউন্টডাউন চালু বা বন্ধ করুন। সময় শেষ হলে অটোমেটিক হাইড হয়ে যাবে।
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-extrabold text-white sm:text-sm">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => {
              setConfig((prev) => ({ ...prev, enabled: e.target.checked }));
              setMsg("");
            }}
            className="h-4 w-4 accent-amber-400"
          />
          <span>{config.enabled ? "🟢 চালু আছে" : "⚪ বন্ধ আছে"}</span>
        </label>
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-slate-400">লোড হচ্ছে...</p>
      ) : (
        <form onSubmit={handleSave} className="mt-5 space-y-4">
          {/* Quick Presets */}
          <div>
            <p className="text-xs font-bold text-slate-300">কুইক টেমপ্লেট (১ ক্লিকে সেট করুন):</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESET_EVENTS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({
                      ...prev,
                      badge: preset.badge,
                      title: preset.title,
                      subtitle: preset.subtitle,
                      ctaText: preset.ctaText,
                      theme: preset.theme,
                    }));
                    setMsg("");
                  }}
                  className="cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:border-amber-300/45 hover:bg-amber-400/15"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                ব্যাজ / ইভেন্ট নাম
              </label>
              <input
                type="text"
                value={config.badge}
                onChange={(e) => setConfig((prev) => ({ ...prev, badge: e.target.value }))}
                placeholder="🔥 স্পেশাল অফার"
                className="w-full rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                থিম কালার
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "amber", label: "🟡 গোল্ড" },
                    { id: "rose", label: "🔴 সেল রেড" },
                    { id: "emerald", label: "🟢 এমারেল্ড" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, theme: t.id }))}
                    className={`cursor-pointer truncate rounded-xl border px-2 py-2 text-[11px] font-bold transition sm:px-2.5 sm:text-xs ${
                      config.theme === t.id
                        ? "border-amber-300/70 bg-amber-400/20 text-white"
                        : "border-white/15 bg-slate-950/60 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">
              মূল শিরোনাম (Headline)
            </label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="লাইফটাইম প্রিমিয়াম মাত্র ৪৯৯ টাকায়!"
              className="w-full rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">
              সাবটাইটেল (ঐচ্ছিক)
            </label>
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => setConfig((prev) => ({ ...prev, subtitle: e.target.value }))}
              placeholder="অফার শেষ হওয়ার আগেই সব ১০০+ লেভেল আনলক করুন।"
              className="w-full rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                অফার শেষ হওয়ার তারিখ ও সময়
              </label>
              <input
                type="datetime-local"
                value={localEndsAt}
                onChange={(e) => {
                  setLocalEndsAt(e.target.value);
                  setConfig((prev) => ({ ...prev, endsAt: localInputValueToIso(e.target.value) }));
                }}
                className="w-full min-w-0 max-w-full rounded-xl border border-white/15 bg-slate-950/75 px-3 py-2.5 text-sm text-white focus:border-amber-300/60 focus:outline-none sm:px-3.5"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { label: "+৬ ঘণ্টা", hrs: 6 },
                  { label: "+২৪ ঘণ্টা", hrs: 24 },
                  { label: "+৩ দিন", hrs: 72 },
                  { label: "+৭ দিন", hrs: 168 },
                ].map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => applyQuickDuration(d.hrs)}
                    className="cursor-pointer rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-400/20"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-200">
                বাটনের লেখা (CTA Text)
              </label>
              <input
                type="text"
                value={config.ctaText}
                onChange={(e) => setConfig((prev) => ({ ...prev, ctaText: e.target.value }))}
                placeholder="এখনই অফার নিন →"
                className="w-full rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
              />
            </div>
          </div>

          {/* Live Preview */}
          <div className="pt-2">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              লাইভ প্রিভিউ (ল্যান্ডিং পেজে যেমন দেখাবে):
            </p>
            <OfferCountdownBanner config={previewConfig} preview />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-xl bg-gradient-to-r from-amber-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a] transition hover:brightness-105 disabled:opacity-60"
            >
              {saving ? "সেভ হচ্ছে..." : "কাউন্টডাউন সেভ করুন"}
            </button>
            {msg ? <p className="text-xs font-bold text-slate-200 sm:text-sm">{msg}</p> : null}
          </div>
        </form>
      )}
    </section>
  );
}
