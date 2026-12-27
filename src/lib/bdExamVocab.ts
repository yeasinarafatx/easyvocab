export type BdExamModule = "synonyms" | "oneword" | "prepositions" | "idioms";

export interface BdExamWord {
  id: string;
  word: string;
  pos: string;
  bangla: string;
  examTags: string[]; // e.g., ["BCS", "DU", "Bank", "Medical", "GST"]
  /** Module-specific key info: Synonym for synonyms, Definition for oneword, Prep rule for prepositions, Meaning/Trap for idioms */
  primaryNote: string;
  /** Secondary info: Antonym for synonyms, Extra tip/wrong spelling for others */
  secondaryNote?: string;
  /** Short, exam-pattern sentence that frequently appears in BD Admission/Job exams */
  example: string;
  exampleBn: string;
  /** Real BD-style MCQ prompt for Tab 2 Exam */
  mcqQuestion: string;
  /** Correct answer text (must be one of mcqOptions) */
  mcqAnswer: string;
  /** 3 strong exam-style distractors (total 4 options when combined with mcqAnswer) */
  mcqDistractors: [string, string, string];
}

export interface BdExamPackMeta {
  module: BdExamModule;
  packNumber: number;
  title: string;
  banglaSubtitle: string;
}

export interface BdExamPackData extends BdExamPackMeta {
  words: BdExamWord[];
}

export interface BdExamModuleMeta {
  id: BdExamModule;
  label: string;
  banglaLabel: string;
  emoji: string;
  totalPacks: number;
  totalWords: number;
  shortDesc: string;
  commonRate: string;
  accentBorder: string;
  accentBg: string;
}

export const BD_EXAM_MODULES: BdExamModuleMeta[] = [
  {
    id: "synonyms",
    label: "Synonyms & Antonyms",
    banglaLabel: "সমার্থক ও বিপরীত",
    emoji: "🔄",
    totalPacks: 25,
    totalWords: 250,
    shortDesc: "BCS, DU, IBA, Bank ও Medical-এর শীর্ষ ২৫০ শব্দ",
    commonRate: "৬৫%–৭৫% কমন প্যাটার্ন",
    accentBorder: "border-cyan-300/45",
    accentBg: "from-cyan-400/18 to-sky-400/10",
  },
  {
    id: "oneword",
    label: "One-Word Substitution",
    banglaLabel: "এক কথায় প্রকাশ",
    emoji: "🎯",
    totalPacks: 25,
    totalWords: 250,
    shortDesc: "BCS, DU, GST, Primary ও NTRCA-এর ২৫০ এক কথায় প্রকাশ",
    commonRate: "৭৫%–৮৫% কমন প্যাটার্ন",
    accentBorder: "border-emerald-300/45",
    accentBg: "from-emerald-400/18 to-teal-400/10",
  },
  {
    id: "prepositions",
    label: "Prepositions & Phrasal",
    banglaLabel: "প্রিপজিশন ও ফ্রেজাল",
    emoji: "🔗",
    totalPacks: 25,
    totalWords: 250,
    shortDesc: "ভর্তি ও চাকরির পরীক্ষায় সবচেয়ে বেশি আসা ২৫০ প্রিপজিশন",
    commonRate: "৮০%–৯০% সরাসরি কমন",
    accentBorder: "border-amber-300/45",
    accentBg: "from-amber-400/18 to-orange-400/10",
  },
  {
    id: "idioms",
    label: "Idioms & Spelling",
    banglaLabel: "বাগধারা ও বানান ফাঁদ",
    emoji: "💡",
    totalPacks: 25,
    totalWords: 250,
    shortDesc: "১৫০ কমন Idioms & Phrases + ১০০ Spelling Traps",
    commonRate: "৮০%–৯০% সরাসরি কমন",
    accentBorder: "border-violet-300/45",
    accentBg: "from-violet-400/18 to-fuchsia-400/10",
  },
];

export const BD_EXAM_VALIDITY_SOURCES = [
  {
    title: "🏛️ PSC BCS Preliminary (১০ম–৪৬তম) ও সরকারি চাকরি প্যাটার্ন",
    detail:
      "বিগত ২০+ বছরের বিসিএস প্রিলিমিনারি, প্রাইমারি সহকারী শিক্ষক ও NTRCA পরীক্ষার ইংরেজি প্রশ্নে যে শব্দ, Appropriate Preposition, One-Word Substitution ও Idioms বারবার রিপিট হয়েছে সেগুলোকে অগ্রাধিকার দেওয়া হয়েছে।",
  },
  {
    title: "🎓 বিশ্ববিদ্যালয় ভর্তি পরীক্ষা (DU A/B/C/D, IBA, JU, RU, CU, GST, Medical)",
    detail:
      "ঢাকা বিশ্ববিদ্যালয়, আইবিএ, জাহাঙ্গীরনগর, রাজশাহী, চট্টগ্রাম, গুচ্ছ (GST) এবং মেডিক্যাল/ডেন্টাল ভর্তি পরীক্ষার বিগত বছরের ভোকাবুলারি, প্রিপজিশন ও বানান ফাঁদ (Spelling Traps) কভার করা হয়েছে।",
  },
  {
    title: "🏦 Bangladesh Bank AD ও Combined Bank Recruitment স্ট্যান্ডার্ড",
    detail:
      "ব্যাংক চাকরির ইংরেজিতে আসা হাই-ফ্রিকোয়েন্সি Synonym–Antonym, Phrasal Verb ও Idiomatic Expression আলাদাভাবে বাছাই করে প্রতিটি মডিউলে সাজানো হয়েছে।",
  },
  {
    title: "📚 আন্তর্জাতিক মূল সোর্স (Barron's, Word Smart, Wren & Martin, Oxford)",
    detail:
      "বাংলাদেশের প্রায় সব ভর্তি ও চাকরির পরীক্ষার প্রশ্নকর্তারা Barron's GRE/SAT, Word Smart I & II, Wren & Martin Appropriate Prepositions এবং Oxford/Cambridge ডিকশনারি থেকে সরাসরি শব্দ ও বাক্য নেন — আমাদের ১,০০০ শব্দের মূল ভিত্তি এই ভেরিফাইড সোর্সগুলো।",
  },
  {
    title: "✅ স্বচ্ছতা ও এক্সাম-ট্যাগ নীতিমালা (১০০% সৎ ভ্যালিডিটি)",
    detail:
      "প্রতিটি শব্দের কোনায় থাকা ট্যাগ (যেমন BCS, DU, Bank, Medical, GST) ওই পরীক্ষার স্ট্যান্ডার্ড সিলেবাস ও রিপিট হওয়া প্যাটার্ন নির্দেশ করে। কোনো ভুয়া সাল বা বানানো প্রশ্ন নম্বর দেওয়া হয়নি, যাতে আপনার প্রস্তুতি থাকে ১০০% নির্ভরযোগ্য।",
  },
];

const SYNONYM_PACK_TITLES: Array<[string, string]> = [
  ["High-Frequency Core 1", "সবচেয়ে কমন মৌলিক শব্দ (১)"],
  ["High-Frequency Core 2", "সবচেয়ে কমন মৌলিক শব্দ (২)"],
  ["Character & Virtues", "চরিত্র ও মানবিক গুণাবলি"],
  ["Criticism & Flaws", "সমালোচনা ও নেতিবাচক গুণ"],
  ["Growth & Decline", "বৃদ্ধি, উন্নতি ও পতন"],
  ["Clarity & Confusion", "স্পষ্টতা ও অস্পষ্টতা"],
  ["Power & Authority", "ক্ষমতা, শাসন ও নেতৃত্ব"],
  ["Calm & Anger", "শান্ত ভাব ও ক্রোধ"],
  ["Truth & Deception", "সত্যতা ও প্রতারণা"],
  ["Wealth & Scarcity", "প্রাচুর্য ও অভাব"],
  ["Speech & Silence", "বক্তৃতা, বাগ্মিতা ও নীরবতা"],
  ["Time & Permanence", "সময়, ক্ষণস্থায়িত্ব ও স্থায়িত্ব"],
  ["Courage & Fear", "সাহস, বীরত্ব ও ভয়"],
  ["Law & Justice", "আইন, বিচার ও অপরাধ"],
  ["Science & Logic", "বিজ্ঞান, যুক্তি ও বিশ্লেষণ"],
  ["Society & Politics", "সমাজ, রাষ্ট্র ও রাজনীতি"],
  ["Emotion & Empathy", "আবেগ, সহানুভূতি ও মন"],
  ["Effort & Laziness", "পরিশ্রম, উদ্যম ও অলসতা"],
  ["Change & Stability", "পরিবর্তনশীলতা ও স্থিরতা"],
  ["Conflict & Harmony", "সংঘাত, বিবাদ ও সম্প্রীতি"],
  ["Knowledge & Ignorance", "জ্ঞান, প্রজ্ঞা ও অজ্ঞতা"],
  ["Health & Decay", "সুস্থতা, রোগ ও ক্ষয়"],
  ["IBA & Bank High-Level 1", "আইবিএ ও ব্যাংক অ্যাডভান্সড (১)"],
  ["IBA & Bank High-Level 2", "আইবিএ ও ব্যাংক অ্যাডভান্সড (২)"],
  ["Final Revision Master Pack", "ফাইনাল রিভিশন মাস্টার প্যাক"],
];

const ONEWORD_PACK_TITLES: Array<[string, string]> = [
  ["People & Personalities 1", "মানুষের স্বভাব ও ব্যক্তিত্ব (১)"],
  ["People & Personalities 2", "মানুষের স্বভাব ও ব্যক্তিত্ব (২)"],
  ["Phobias & Manias", "ভীতি (Phobia) ও আসক্তি (Mania)"],
  ["Government & Rule (-cracy)", "শাসনব্যবস্থা ও রাষ্ট্রনীতি"],
  ["Killing & Murder (-cide)", "হত্যাসংক্রান্ত এক কথায় প্রকাশ"],
  ["Fields of Study (-logy)", "বিজ্ঞান ও বিদ্যাশাখা"],
  ["Professionals & Specialists", "পেশাজীবী ও বিশেষজ্ঞ"],
  ["Places & Institutions 1", "বিশেষ স্থান ও প্রতিষ্ঠান (১)"],
  ["Places & Institutions 2", "বিশেষ স্থান ও প্রতিষ্ঠান (২)"],
  ["Speech & Writing", "ভাষণ, সাহিত্য ও লেখনী"],
  ["Belief, God & Religion", "ধর্ম, বিশ্বাস ও দর্শন"],
  ["Time, Age & History", "সময়, যুগ ও ইতিহাস"],
  ["Law, Crime & Punishment", "আইন, অপরাধ ও শাস্তি"],
  ["Medicine & Health", "চিকিৎসা ও স্বাস্থ্যবিজ্ঞান"],
  ["Money, Trade & Economy", "অর্থ, বাণিজ্য ও সম্পদ"],
  ["Nature, Animals & Food", "প্রকৃতি, প্রাণী ও খাদ্যাভ্যাস"],
  ["War, Peace & Society", "যুদ্ধ, শান্তি ও সমাজ"],
  ["Marriage & Family", "বিবাহ, পরিবার ও সম্পর্ক"],
  ["Sounds & Collections", "শব্দ, দল ও সমষ্টিবাচক"],
  ["Rare & Unique Qualities", "বিরল গুণ ও বৈশিষ্ট্য"],
  ["Actions & Habits 1", "কাজ, অভ্যাস ও আচরণ (১)"],
  ["Actions & Habits 2", "কাজ, অভ্যাস ও আচরণ (২)"],
  ["BCS & DU Repeated Gold 1", "বিসিএস ও ঢাবি রিপিটেড গোল্ড (১)"],
  ["BCS & DU Repeated Gold 2", "বিসিএস ও ঢাবি রিপিটেড গোল্ড (২)"],
  ["Final One-Word Master Pack", "ফাইনাল এক কথায় প্রকাশ মাস্টার প্যাক"],
];

const PREPOSITION_PACK_TITLES: Array<[string, string]> = [
  ["Essential 'Of' Prepositions", "সবচেয়ে কমন 'of' প্রিপজিশন"],
  ["Essential 'To' Prepositions", "সবচেয়ে কমন 'to' প্রিপজিশন"],
  ["Essential 'With' Prepositions", "সবচেয়ে কমন 'with' প্রিপজিশন"],
  ["Essential 'For' Prepositions", "সবচেয়ে কমন 'for' প্রিপজিশন"],
  ["Essential 'In' Prepositions", "সবচেয়ে কমন 'in' প্রিপজিশন"],
  ["Essential 'At' & 'On' Prepositions", "সবচেয়ে কমন 'at' ও 'on' প্রিপজিশন"],
  ["Essential 'From' & 'By' Prepositions", "সবচেয়ে কমন 'from' ও 'by' প্রিপজিশন"],
  ["Confusing Preposition Pairs 1", "কনফিউজিং প্রিপজিশন জোড়া (১)"],
  ["Confusing Preposition Pairs 2", "কনফিউজিং প্রিপজিশন জোড়া (২)"],
  ["Medical & BCS Favorite Preps", "মেডিক্যাল ও বিসিএস প্রিয় প্রিপজিশন"],
  ["DU & Bank Favorite Preps", "ঢাবি ও ব্যাংক প্রিয় প্রিপজিশন"],
  ["Adjective + Preposition 1", "বিশেষণ + প্রিপজিশন (১)"],
  ["Adjective + Preposition 2", "বিশেষণ + প্রিপজিশন (২)"],
  ["Verb + Preposition 1", "ক্রিয়া + প্রিপজিশন (১)"],
  ["Verb + Preposition 2", "ক্রিয়া + প্রিপজিশন (২)"],
  ["Phrasal Verbs: Break, Bring, Call", "ফ্রেজাল ভার্ব: Break, Bring, Call"],
  ["Phrasal Verbs: Come, Cut, Do", "ফ্রেজাল ভার্ব: Come, Cut, Do"],
  ["Phrasal Verbs: Fall, Get, Give", "ফ্রেজাল ভার্ব: Fall, Get, Give"],
  ["Phrasal Verbs: Go, Hold, Keep", "ফ্রেজাল ভার্ব: Go, Hold, Keep"],
  ["Phrasal Verbs: Look, Make, Pass", "ফ্রেজাল ভার্ব: Look, Make, Pass"],
  ["Phrasal Verbs: Put, Run, Set", "ফ্রেজাল ভার্ব: Put, Run, Set"],
  ["Phrasal Verbs: Stand, Take, Turn", "ফ্রেজাল ভার্ব: Stand, Take, Turn"],
  ["High-Yield Phrasal Mix 1", "হাই-ইল্ড ফ্রেজাল মিক্স (১)"],
  ["High-Yield Phrasal Mix 2", "হাই-ইল্ড ফ্রেজাল মিক্স (২)"],
  ["Final Preposition & Phrasal Master", "ফাইনাল প্রিপজিশন মাস্টার প্যাক"],
];

const IDIOMS_PACK_TITLES: Array<[string, string]> = [
  ["Top Repeated BCS Idioms 1", "বিসিএস-এ সবচেয়ে বেশি আসা বাগধারা (১)"],
  ["Top Repeated BCS Idioms 2", "বিসিএস-এ সবচেয়ে বেশি আসা বাগধারা (২)"],
  ["Body-Part Idioms", "শরীরের অঙ্গভিত্তিক বাগধারা"],
  ["Animal & Nature Idioms", "প্রাণী ও প্রকৃতিভিত্তিক বাগধারা"],
  ["Color & Number Idioms", "রঙ ও সংখ্যাভিত্তিক বাগধারা"],
  ["Success, Effort & Work Idioms", "সফলতা, পরিশ্রম ও কাজের বাগধারা"],
  ["Money & Business Idioms", "অর্থ, ব্যবসা ও ব্যাংকের বাগধারা"],
  ["Time & Urgency Idioms", "সময় ও তাড়াহুড়োর বাগধারা"],
  ["Conflict, Danger & Trouble", "বিপদ, ঝামেলা ও সংঘাতের বাগধারা"],
  ["Speech, Truth & Secrets", "কথা, সত্য ও গোপনীয়তার বাগধারা"],
  ["DU & IBA Favorite Phrases 1", "ঢাবি ও আইবিএ প্রিয় ফ্রেজ (১)"],
  ["DU & IBA Favorite Phrases 2", "ঢাবি ও আইবিএ প্রিয় ফ্রেজ (২)"],
  ["Latin & Foreign Phrases", "পরীক্ষায় আসা লাতিন ও বিদেশি ফ্রেজ"],
  ["Bank & Primary Classic Idioms", "ব্যাংক ও প্রাইমারি ক্লাসিক বাগধারা"],
  ["High-Yield Idioms Revision", "হাই-ইল্ড বাগধারা রিভিশন"],
  ["Spelling Traps 1: Double Letters", "বানান ফাঁদ ১: ডাবল লেটার"],
  ["Spelling Traps 2: Silent Letters", "বানান ফাঁদ ২: সাইলেন্ট লেটার"],
  ["Spelling Traps 3: -able / -ible", "বানান ফাঁদ ৩: -able / -ible"],
  ["Spelling Traps 4: -ence / -ance", "বানান ফাঁদ ৪: -ence / -ance"],
  ["Spelling Traps 5: ie vs ei Rules", "বানান ফাঁদ ৫: ie বনাম ei"],
  ["Spelling Traps 6: Medical & Science", "বানান ফাঁদ ৬: মেডিক্যাল ও বিজ্ঞান"],
  ["Spelling Traps 7: Govt & Office", "বানান ফাঁদ ৭: অফিস ও প্রশাসন"],
  ["Spelling Traps 8: DU & BCS Classics", "বানান ফাঁদ ৮: ঢাবি ও বিসিএস ক্লাসিক"],
  ["Spelling Traps 9: Bank & IBA Hard", "বানান ফাঁদ ৯: ব্যাংক ও আইবিএ কঠিন"],
  ["Spelling Traps 10: Final Boss Pack", "বানান ফাঁদ ১০: ফাইনাল মাস্টার প্যাক"],
];

function buildCatalog(
  mod: BdExamModule,
  entries: Array<[string, string]>
): BdExamPackMeta[] {
  return entries.map(([title, banglaSubtitle], i) => ({
    module: mod,
    packNumber: i + 1,
    title,
    banglaSubtitle,
  }));
}

export const BD_EXAM_PACK_CATALOG: Record<BdExamModule, BdExamPackMeta[]> = {
  synonyms: buildCatalog("synonyms", SYNONYM_PACK_TITLES),
  oneword: buildCatalog("oneword", ONEWORD_PACK_TITLES),
  prepositions: buildCatalog("prepositions", PREPOSITION_PACK_TITLES),
  idioms: buildCatalog("idioms", IDIOMS_PACK_TITLES),
};

export function parseBdExamPackId(
  packId: string
): { module: BdExamModule; packNumber: number } | null {
  const m = packId.match(/^(synonyms|oneword|prepositions|idioms)-(\d{1,2})$/);
  if (!m) return null;
  const packNumber = Number(m[2]);
  if (!Number.isInteger(packNumber) || packNumber < 1 || packNumber > 25) return null;
  return { module: m[1] as BdExamModule, packNumber };
}

export function getBdExamStorageKey(mod: BdExamModule, packNumber: number): string {
  return `bdexam_${mod}-${packNumber}`;
}
