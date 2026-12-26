export type IeltsModule = "reading" | "listening";

export type IeltsQuestionType = "tfng" | "ynng" | "mcq" | "fill" | "match";

export type IeltsQuestion = {
  /** Global question number 1..40 */
  number: number;
  type: IeltsQuestionType;
  /** Question stem or sentence with `___` for fill-in-the-blank */
  prompt: string;
  /** Optional choices for MCQ or MATCH */
  options?: string[];
  /** Primary canonical answer shown on review screen */
  answer: string;
  /** Additional accepted answers (e.g., ["14", "fourteen"], ["TRUE", "T"]) */
  acceptedAnswers?: string[];
  /** Concise Bangla + English explanation shown after submission */
  explanation: string;
};

export type IeltsQuestionGroup = {
  id: string;
  /** e.g. "Questions 1–6" */
  rangeLabel: string;
  /** Official IELTS instruction, e.g. "Write ONE WORD AND/OR A NUMBER for each answer." */
  instruction: string;
  type: IeltsQuestionType;
  /** Optional shared option box for MATCH groups (e.g. List of Headings A–G) */
  sharedOptions?: string[];
  questions: IeltsQuestion[];
};

export type IeltsReadingPassage = {
  part: 1 | 2 | 3;
  title: string;
  subtitle?: string;
  /** Paragraphs labeled A, B, C... or plain paragraphs */
  paragraphs: Array<{
    label?: string;
    text: string;
  }>;
  groups: IeltsQuestionGroup[];
};

export type IeltsReadingTest = {
  testId: string;
  title: string;
  durationMinutes: number;
  passages: IeltsReadingPassage[];
};

export type IeltsListeningPart = {
  part: 1 | 2 | 3 | 4;
  title: string;
  context: string;
  /** Relative R2 key, e.g. audio/ielts/test_01/part_1.mp3 */
  audioFile: string;
  /** Structured multi-speaker script (used both for R2 TTS generation & post-submit transcript!) */
  transcript: Array<{
    speaker: string;
    voice: "gb-female" | "gb-male" | "au-female" | "au-male" | "us-female" | "us-male";
    text: string;
  }>;
  groups: IeltsQuestionGroup[];
};

export type IeltsListeningTest = {
  testId: string;
  title: string;
  durationMinutes: number;
  parts: IeltsListeningPart[];
};

export type IeltsMockTestMeta = {
  id: number;
  slug: string; // "test-1" .. "test-5"
  fileKey: string; // "test_01" .. "test_05"
  title: string;
  banglaSubtitle: string;
  isFree: boolean;
  readingTopics: string[];
  listeningTopics: string[];
};

export const IELTS_MOCK_TESTS: IeltsMockTestMeta[] = [
  {
    id: 1,
    slug: "test-1",
    fileKey: "test_01",
    title: "Academic Mock Test 01",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · ফ্রি ডেমো",
    isFree: true,
    readingTopics: ["Urban Rewilding", "Deep-Sea Hydrothermal Vents", "Decision Fatigue"],
    listeningTopics: ["Library Membership", "Botanical Garden Tour", "Marine Plastic Study", "History of Timekeeping"],
  },
  {
    id: 2,
    slug: "test-2",
    fileKey: "test_02",
    title: "Academic Mock Test 02",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Vertical Farming", "Silk Road Cartography", "Bilingual Brain Plasticity"],
    listeningTopics: ["Sports Club Registration", "Coastal Wildlife Reserve", "Renewable Grid Seminar", "Architecture of Acoustics"],
  },
  {
    id: 3,
    slug: "test-3",
    fileKey: "test_03",
    title: "Academic Mock Test 03",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Mycelium Biomaterials", "Ancient Polynesians", "Algorithmic Bias"],
    listeningTopics: ["Apartment Rental Inquiry", "City Museum Audio Guide", "Urban Heat Island Project", "Evolution of Glassmaking"],
  },
  {
    id: 4,
    slug: "test-4",
    fileKey: "test_04",
    title: "Academic Mock Test 04",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Bio-Luminescent Lighting", "History of Typography", "Sleep & Memory Consolidation"],
    listeningTopics: ["Community Cycling Event", "Heritage Railway Tour", "Micro-Finance Case Study", "Arctic Permafrost Thaw"],
  },
  {
    id: 5,
    slug: "test-5",
    fileKey: "test_05",
    title: "Academic Mock Test 05",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Autonomous Shipping", "Lost Cities of the Amazon", "Economics of Attention"],
    listeningTopics: ["Volunteer Orientation", "National Observatory Visit", "Coral Restoration Paper", "Science of Fermentation"],
  },
];

export function getIeltsMockMetaBySlug(slug: string): IeltsMockTestMeta | undefined {
  return IELTS_MOCK_TESTS.find((t) => t.slug === slug);
}

/**
 * Official IELTS Academic Reading Band Score Conversion (40 Questions)
 */
export function calculateAcademicReadingBand(correct: number): number {
  if (correct >= 39) return 9.0;
  if (correct >= 37) return 8.5;
  if (correct >= 35) return 8.0;
  if (correct >= 33) return 7.5;
  if (correct >= 30) return 7.0;
  if (correct >= 27) return 6.5;
  if (correct >= 23) return 6.0;
  if (correct >= 19) return 5.5;
  if (correct >= 15) return 5.0;
  if (correct >= 13) return 4.5;
  if (correct >= 10) return 4.0;
  if (correct >= 8) return 3.5;
  if (correct >= 6) return 3.0;
  if (correct >= 4) return 2.5;
  return correct > 0 ? 2.0 : 0.0;
}

/**
 * Official IELTS Listening Band Score Conversion (40 Questions)
 */
export function calculateListeningBand(correct: number): number {
  if (correct >= 39) return 9.0;
  if (correct >= 37) return 8.5;
  if (correct >= 35) return 8.0;
  if (correct >= 32) return 7.5;
  if (correct >= 30) return 7.0;
  if (correct >= 26) return 6.5;
  if (correct >= 23) return 6.0;
  if (correct >= 18) return 5.5;
  if (correct >= 16) return 5.0;
  if (correct >= 13) return 4.5;
  if (correct >= 11) return 4.0;
  if (correct >= 8) return 3.5;
  if (correct >= 6) return 3.0;
  if (correct >= 4) return 2.5;
  return correct > 0 ? 2.0 : 0.0;
}

export function calculateIeltsBand(module: IeltsModule, correct: number): number {
  return module === "reading"
    ? calculateAcademicReadingBand(correct)
    : calculateListeningBand(correct);
}

function normalizeAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[-–—]/g, " ")
    .replace(/[.,!?;:()"]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Smart IELTS answer checker supporting case-insensitivity, punctuation normalization,
 * T/F/NG shorthand, and multiple accepted spellings/numbers.
 */
export function isIeltsAnswerCorrect(question: IeltsQuestion, userRaw: string | undefined): boolean {
  if (!userRaw || !userRaw.trim()) return false;
  const userNorm = normalizeAnswer(userRaw);

  const candidates = [question.answer, ...(question.acceptedAnswers ?? [])];
  for (const c of candidates) {
    if (normalizeAnswer(c) === userNorm) return true;
  }

  // Support shorthand for TFNG / YNNG
  if (question.type === "tfng") {
    const canon = normalizeAnswer(question.answer);
    if (canon === "true" && userNorm === "t") return true;
    if (canon === "false" && userNorm === "f") return true;
    if (canon === "not given" && (userNorm === "ng" || userNorm === "notgiven")) return true;
  }
  if (question.type === "ynng") {
    const canon = normalizeAnswer(question.answer);
    if (canon === "yes" && userNorm === "y") return true;
    if (canon === "no" && userNorm === "n") return true;
    if (canon === "not given" && (userNorm === "ng" || userNorm === "notgiven")) return true;
  }

  // Support MCQ/MATCH where user picked "A" and canonical is "A. Something" or vice-versa
  if (question.type === "mcq" || question.type === "match") {
    const firstLetter = (s: string) => s.trim().match(/^([a-z0-9]+)(?:[.)\s]|$)/i)?.[1]?.toLowerCase() ?? "";
    const uLetter = firstLetter(userRaw);
    const cLetter = firstLetter(question.answer);
    if (uLetter && cLetter && uLetter === cLetter) return true;
  }

  return false;
}

export function formatBand(band: number): string {
  return band.toFixed(1);
}
