import { supabase } from "@/lib/supabase";

export interface HeroVideoConfig {
  videoUrl: string;
  title: string;
}

export type OfferCountdownTheme = "amber" | "rose" | "emerald";

export interface OfferCountdownConfig {
  enabled: boolean;
  badge: string;
  title: string;
  subtitle: string;
  endsAt: string;
  ctaText: string;
  ctaHref: string;
  theme: OfferCountdownTheme;
}

export const DEFAULT_OFFER_COUNTDOWN: OfferCountdownConfig = {
  enabled: false,
  badge: "🔥 স্পেশাল অফার",
  title: "লাইফটাইম প্রিমিয়াম মাত্র ৪৯৯ টাকায়!",
  subtitle: "অফার শেষ হওয়ার আগেই সব ১০০+ লেভেল ও ২০০০+ শব্দ আনলক করুন।",
  endsAt: "",
  ctaText: "এখনই অফার নিন →",
  ctaHref: "/payment",
  theme: "amber",
};

export interface LandingFaqItem {
  id?: string;
  question: string;
  answer: string;
  video_url?: string | null;
  video_title?: string | null;
  sort_order?: number;
  visible?: boolean;
}

export const DEFAULT_HERO_VIDEO: HeroVideoConfig = {
  videoUrl: "https://www.youtube.com/watch?v=bNAsFteCeJE",
  title: "বিস্তারিত জানতে ভিডিওটি দেখুন",
};

export const DEFAULT_LANDING_FAQS: LandingFaqItem[] = [
  {
    question: "অ্যাপটি কি ফ্রিতে ব্যবহার করা যাবে?",
    answer: "হ্যাঁ, প্রতিটি মডিউলের 'Level 1' (এক্সাম মোডসহ) সবার জন্য একদম ফ্রি।",
    sort_order: 1,
    visible: true,
  },
  {
    question: "পেমেন্ট করার পদ্ধতি কী?",
    answer: "বিকাশ বা নগদের 'Send Money' অপশন ব্যবহার করে পেমেন্ট করে TrxID সাবমিট করলেই সাথে সাথে অটো-ভেরিফাই হয়ে Instant Access চালু হয়ে যাবে।",
    sort_order: 2,
    visible: true,
  },
  {
    question: "৪৯৯ টাকা কি প্রতি মাসে দিতে হবে?",
    answer: "না, এটি এককালীন পেমেন্ট। একবার কিনলে লাইফটাইম অ্যাক্সেস পাবেন।",
    sort_order: 3,
    visible: true,
  },
  {
    question: "কতক্ষণ পর প্রিমিয়াম অ্যাক্সেস পাবো?",
    answer: "পেমেন্ট করে TrxID সাবমিট করার সাথে সাথেই (১ সেকেন্ডের মধ্যে) আপনার অ্যাকাউন্ট অটোমেটিক অ্যাক্টিভেট হয়ে Instant Premium Access পেয়ে যাবেন!",
    sort_order: 4,
    visible: true,
  },
  {
    question: "রিফান্ড পলিসি আছে কি?",
    answer: "ডিজিটাল প্রোডাক্ট হওয়ায় কোনো রিফান্ড নেই। কেনার আগে ফ্রি লেভেলগুলো ট্রাই করে নিন।",
    sort_order: 5,
    visible: true,
  },
  {
    question: "৪৯৯ টাকার অফারটি কতদিন থাকবে?",
    answer: "এটি সীমিত সময়ের 'Early Bird' অফার। অফার শেষ হলে মূল্য আবার ৳৯৯৯ হবে।",
    sort_order: 6,
    visible: true,
  },
];

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts an 11-character YouTube video ID from any standard YouTube URL
 * (watch?v=, youtu.be/, shorts/, embed/, live/) or raw ID.
 */
export function extractYouTubeVideoId(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const candidate = url.pathname.split("/").filter(Boolean)[0] ?? "";
      return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
    }

    if (host.endsWith("youtube.com") || host === "youtube-nocookie.com") {
      const vParam = url.searchParams.get("v");
      if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;

      const segments = url.pathname.split("/").filter(Boolean);
      if (segments.length >= 2 && ["embed", "shorts", "live", "v"].includes(segments[0])) {
        const candidate = segments[1];
        return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function fetchLandingContent(): Promise<{
  heroVideo: HeroVideoConfig;
  offerCountdown: OfferCountdownConfig;
  faqs: LandingFaqItem[];
}> {
  let heroVideo = DEFAULT_HERO_VIDEO;
  let offerCountdown = DEFAULT_OFFER_COUNTDOWN;
  let faqs = DEFAULT_LANDING_FAQS;

  try {
    const [settingsRes, faqsRes] = await Promise.all([
      supabase
        .from("site_settings")
        .select("key, value")
        .in("key", ["hero_video", "offer_countdown"]),
      supabase
        .from("landing_faqs")
        .select("id, question, answer, video_url, video_title, sort_order, visible")
        .eq("visible", true)
        .order("sort_order", { ascending: true }),
    ]);

    if (!settingsRes.error && Array.isArray(settingsRes.data)) {
      for (const row of settingsRes.data as Array<{ key: string; value: unknown }>) {
        if (row.key === "hero_video" && row.value && typeof row.value === "object") {
          const val = row.value as Partial<HeroVideoConfig>;
          const videoUrl =
            typeof val.videoUrl === "string" && val.videoUrl.trim()
              ? val.videoUrl.trim()
              : DEFAULT_HERO_VIDEO.videoUrl;
          const title =
            typeof val.title === "string" && val.title.trim()
              ? val.title.trim()
              : DEFAULT_HERO_VIDEO.title;
          if (extractYouTubeVideoId(videoUrl)) {
            heroVideo = { videoUrl, title };
          }
        } else if (row.key === "offer_countdown" && row.value && typeof row.value === "object") {
          const val = row.value as Partial<OfferCountdownConfig>;
          const theme: OfferCountdownTheme =
            val.theme === "rose" || val.theme === "emerald" || val.theme === "amber"
              ? val.theme
              : "amber";
          offerCountdown = {
            enabled: Boolean(val.enabled),
            badge: typeof val.badge === "string" ? val.badge.trim() : DEFAULT_OFFER_COUNTDOWN.badge,
            title: typeof val.title === "string" ? val.title.trim() : DEFAULT_OFFER_COUNTDOWN.title,
            subtitle: typeof val.subtitle === "string" ? val.subtitle.trim() : "",
            endsAt: typeof val.endsAt === "string" ? val.endsAt.trim() : "",
            ctaText:
              typeof val.ctaText === "string" && val.ctaText.trim()
                ? val.ctaText.trim()
                : DEFAULT_OFFER_COUNTDOWN.ctaText,
            ctaHref:
              typeof val.ctaHref === "string" && val.ctaHref.trim()
                ? val.ctaHref.trim()
                : DEFAULT_OFFER_COUNTDOWN.ctaHref,
            theme,
          };
        }
      }
    }

    if (!faqsRes.error && Array.isArray(faqsRes.data) && faqsRes.data.length > 0) {
      faqs = faqsRes.data as LandingFaqItem[];
    }
  } catch {
    // Tables may not be created yet or offline — fall back cleanly to defaults.
  }

  return { heroVideo, offerCountdown, faqs };
}
