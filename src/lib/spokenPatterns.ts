import { isEnglishTranscriptMatch } from "@/lib/speechMatch";

export interface SpokenPatternPackMeta {
  level: number;
  title: string;
  banglaSubtitle: string;
  tag: string;
}

export const ZERO_TO_SPOKEN_PACKS: SpokenPatternPackMeta[] = [
  { level: 1, title: "Survival & Polite Basics", banglaSubtitle: "কথা শুরু ও ভদ্রভাবে বলা", tag: "Start Here" },
  { level: 2, title: "Greetings & Small Talk", banglaSubtitle: "হ্যালো ও কুশল বিনিময়", tag: "Basics" },
  { level: 3, title: "WH Questions 1: What", banglaSubtitle: "কী দিয়ে প্রশ্ন ও উত্তর", tag: "WH-Q" },
  { level: 4, title: "WH Questions 2: Where & When", banglaSubtitle: "কোথায় ও কখন জানতে চাওয়া", tag: "WH-Q" },
  { level: 5, title: "WH Questions 3: Who & Why", banglaSubtitle: "কে ও কেন প্রশ্ন করা", tag: "WH-Q" },
  { level: 6, title: "WH Questions 4: How", banglaSubtitle: "কীভাবে, কতক্ষণ ও কত দাম", tag: "WH-Q" },
  { level: 7, title: "Yes/No: Are & Is", banglaSubtitle: "সহজ হ্যাঁ/না প্রশ্ন (১)", tag: "Questions" },
  { level: 8, title: "Yes/No: Do & Did", banglaSubtitle: "সহজ হ্যাঁ/না প্রশ্ন (২)", tag: "Questions" },
  { level: 9, title: "Can & Could (Help)", banglaSubtitle: "সাহায্য ও অনুমতি চাওয়া", tag: "Polite" },
  { level: 10, title: "About Yourself", banglaSubtitle: "নিজের পরিচয় দেওয়া", tag: "Intro" },
  { level: 11, title: "Have & Need", banglaSubtitle: "কী আছে ও কী দরকার", tag: "Core" },
  { level: 12, title: "Want & Like", banglaSubtitle: "চাওয়া ও পছন্দ-অপছন্দ", tag: "Core" },
  { level: 13, title: "Right Now (I am ...ing)", banglaSubtitle: "এখন কী করছি বলা", tag: "Present" },
  { level: 14, title: "Daily Habits", banglaSubtitle: "প্রতিদিনের অভ্যাস বলা", tag: "Routine" },
  { level: 15, title: "Simple Past 1", banglaSubtitle: "আগে কী করেছি (সহজ অতীত)", tag: "Past" },
  { level: 16, title: "Simple Past 2 (Didn't)", banglaSubtitle: "কী হয়নি ও ব্যাখ্যা দেওয়া", tag: "Past" },
  { level: 17, title: "Future & Plans", banglaSubtitle: "সামনে কী করবো বলা", tag: "Future" },
  { level: 18, title: "Feelings & Health", banglaSubtitle: "মন-মেজাজ ও শরীর কেমন", tag: "Feelings" },
  { level: 19, title: "Opinions & Agreeing", banglaSubtitle: "মতামত দেওয়া ও একমত হওয়া", tag: "Smart" },
  { level: 20, title: "Smart Daily Replies", banglaSubtitle: "কথা চালিয়ে যাওয়ার স্মার্ট উত্তর", tag: "Master" },
];

export interface QaCheckWord {
  word: string;
  qaSampleReplies?: string[];
  qaAcceptPrefixes?: string[];
}

function normalizeQaText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Smart Q&A Roleplay matcher:
 * Accepts ANY sample reply (fuzzy) OR any natural user-invented reply that
 * follows the target sentence pattern (e.g. "I am playing cricket" for "What are you doing?").
 */
export function isQaReplyMatch(transcript: string, item: QaCheckWord): boolean {
  const norm = normalizeQaText(transcript);
  if (!norm) return false;

  const samples = item.qaSampleReplies ?? [];
  for (const sample of samples) {
    if (isEnglishTranscriptMatch(transcript, sample)) {
      return true;
    }
  }

  if (isEnglishTranscriptMatch(transcript, item.word)) {
    return true;
  }

  const prefixes = item.qaAcceptPrefixes ?? [];
  const wordCount = norm.split(" ").filter(Boolean).length;

  for (const rawPrefix of prefixes) {
    const prefix = normalizeQaText(rawPrefix);
    if (!prefix) continue;

    // Exact match or starts with / contains the target structure
    if (norm === prefix) return true;
    if (norm.startsWith(`${prefix} `) || norm.includes(` ${prefix} `) || norm.startsWith(prefix)) {
      // If prefix is a single short word like "yes" or "no" or "i am", allow natural phrases
      if (prefix.length >= 4 || wordCount >= 2) {
        return true;
      }
    }
  }

  return false;
}
