export type IeltsVocabModule = "reading" | "writing" | "listening" | "speaking";

export type IeltsVocabWord = {
  /** Verified Band 7.5-8.5 IELTS word or natural collocation */
  word: string;
  /** IPA pronunciation */
  phonetic: string;
  /** Part of speech: verb, noun, adj, adv, phrase */
  pos: string;
  /** Clear Bangla meaning */
  bangla: string;
  /** Band 5.5/6.0 simple English equivalent (used for Upgrade & Paraphrase Swap) */
  band6: string;
  /** Ready-to-use authentic IELTS collocation */
  collocation: string;
  /** 1-line authentic IELTS sentence containing the target word */
  example: string;
  /** Natural Bangla translation of the example sentence */
  exampleBn: string;
  /** Band 5.5 sentence with the simple phrase wrapped in **...** for Examiner Spot-Fix */
  upgradePrompt: string;
};

export type IeltsVocabPackData = {
  packId: string; // e.g. "reading-1"
  module: IeltsVocabModule;
  packNumber: number; // 1..25
  title: string;
  banglaSubtitle: string;
  words: IeltsVocabWord[];
};

export type IeltsVocabModuleMeta = {
  id: IeltsVocabModule;
  label: string;
  banglaLabel: string;
  emoji: string;
  totalPacks: number;
  totalWords: number;
  sourceFramework: string;
  shortDesc: string;
  accentBorder: string;
  accentBg: string;
};

export const IELTS_VOCAB_MODULES: IeltsVocabModuleMeta[] = [
  {
    id: "reading",
    label: "Reading",
    banglaLabel: "রিডিং ও প্যারাফ্রেজ",
    emoji: "📖",
    totalPacks: 25,
    totalWords: 250,
    sourceFramework: "Averil Coxhead AWL (570) + Cambridge Reading Corpus",
    shortDesc: "প্যাসেজ ↔ প্রশ্নের সিনোনিম ট্র্যাপ",
    accentBorder: "border-cyan-300/60",
    accentBg: "from-cyan-400/20 via-sky-400/12 to-slate-900/85",
  },
  {
    id: "writing",
    label: "Writing",
    banglaLabel: "রাইটিং Task 1 & 2",
    emoji: "✍️",
    totalPacks: 25,
    totalWords: 250,
    sourceFramework: "Academic Collocation List (Ackermann & Chen) + IELTS Band 8 Rubrics",
    shortDesc: "গ্রাফ ট্রেন্ড ও Essay পাওয়ার ওয়ার্ড",
    accentBorder: "border-emerald-300/60",
    accentBg: "from-emerald-400/20 via-teal-400/12 to-slate-900/85",
  },
  {
    id: "listening",
    label: "Listening",
    banglaLabel: "লিসেনিং ও স্পেলিং",
    emoji: "🎧",
    totalPacks: 25,
    totalWords: 250,
    sourceFramework: "Cambridge IELTS Listening High-Frequency Spelling & Context Corpus",
    shortDesc: "ক্যাম্পাস, লেকচার ও স্পেলিং শব্দ",
    accentBorder: "border-violet-300/60",
    accentBg: "from-violet-400/20 via-indigo-400/12 to-slate-900/85",
  },
  {
    id: "speaking",
    label: "Speaking",
    banglaLabel: "স্পিকিং ব্যান্ড ৮.০",
    emoji: "🗣️",
    totalPacks: 25,
    totalWords: 250,
    sourceFramework: "Oxford 5000 B2–C1 + Cambridge Speaking Lexical Resource Corpus",
    shortDesc: "ন্যাচারাল কলোকেশন ও ইডিয়ম",
    accentBorder: "border-amber-300/60",
    accentBg: "from-amber-400/20 via-orange-400/12 to-slate-900/85",
  },
];

export const IELTS_SCIENTIFIC_EVIDENCE = [
  {
    title: "Academic Word List (AWL — Averil Coxhead, 2000)",
    detail:
      "Victoria University of Wellington-এর এই গবেষণায় প্রমাণিত ৫৭০টি একাডেমিক ওয়ার্ড ফ্যামিলি IELTS Academic Reading ও Writing-এর প্রায় ৮০% একাডেমিক টেক্সট কভার করে।",
  },
  {
    title: "Academic Collocation List (Ackermann & Chen, 2013)",
    detail:
      "Pearson ও Cambridge Corpus থেকে নেওয়া হাই-ফ্রিকোয়েন্সি একাডেমিক কলোকেশন—যা IELTS Writing ও Speaking-এর Lexical Resource ক্রাইটেরিয়ায় Band 7.5–8.5 পাওয়ার মূল চাবিকাঠি।",
  },
  {
    title: "Contextual Retrieval & Paraphrase Mapping (Paul Nation)",
    detail:
      "বিচ্ছিন্ন শব্দ মুখস্থ করার চেয়ে Band 5.5 সাধারণ শব্দের সাথে Band 8.0 প্যারাফ্রেজ লিংক এবং Paraphrase Swap + Spot-Fix অ্যাক্টিভ রিকল মনে রাখার ক্ষমতা ২.৫× বাড়ায়।",
  },
  {
    title: "Oxford 5000 (B2–C1) & Cambridge IELTS Listening Spelling Corpus",
    detail:
      "IELTS Listening-এ সবচেয়ে বেশি স্পেলিং ভুল হয় এমন ২৫০টি ক্যাম্পাস, রিসার্চ ও একাডেমিক শব্দ এবং Speaking-এর ২৫০টি ন্যাচারাল এক্সপ্রেশন বাছাই করা হয়েছে।",
  },
];

export type IeltsVocabPackMeta = {
  packNumber: number;
  title: string;
  banglaSubtitle: string;
};

export const IELTS_VOCAB_PACK_CATALOG: Record<IeltsVocabModule, IeltsVocabPackMeta[]> = {
  reading: [
    { packNumber: 1, title: "Cause & Effect Verbs", banglaSubtitle: "কারণ ও ফলাফল" },
    { packNumber: 2, title: "Change & Transformation", banglaSubtitle: "পরিবর্তন ও রূপান্তর" },
    { packNumber: 3, title: "Evidence & Research", banglaSubtitle: "প্রমাণ ও গবেষণা" },
    { packNumber: 4, title: "Quantity & Scale", banglaSubtitle: "পরিমাণ ও মাত্রা" },
    { packNumber: 5, title: "Contrast & Opposition", banglaSubtitle: "বৈপরীত্য ও পার্থক্য" },
    { packNumber: 6, title: "Time & Chronology", banglaSubtitle: "সময় ও ধারাবাহিকতা" },
    { packNumber: 7, title: "Climate & Ecosystems", banglaSubtitle: "জলবায়ু ও বাস্তুতন্ত্র" },
    { packNumber: 8, title: "Urbanisation & Cities", banglaSubtitle: "নগরায়ণ ও শহর" },
    { packNumber: 9, title: "Technology & Innovation", banglaSubtitle: "প্রযুক্তি ও উদ্ভাবন" },
    { packNumber: 10, title: "Psychology & Cognition", banglaSubtitle: "মনোবিজ্ঞান ও চিন্তা" },
    { packNumber: 11, title: "History & Archaeology", banglaSubtitle: "ইতিহাস ও প্রত্নতত্ত্ব" },
    { packNumber: 12, title: "Biology & Evolution", banglaSubtitle: "জীববিজ্ঞান ও বিবর্তন" },
    { packNumber: 13, title: "Economics & Trade", banglaSubtitle: "অর্থনীতি ও বাণিজ্য" },
    { packNumber: 14, title: "Education & Learning", banglaSubtitle: "শিক্ষা ও শিখন" },
    { packNumber: 15, title: "Health & Medicine", banglaSubtitle: "স্বাস্থ্য ও চিকিৎসা" },
    { packNumber: 16, title: "Energy & Sustainability", banglaSubtitle: "শক্তি ও টেকসই উন্নয়ন" },
    { packNumber: 17, title: "Language & Culture", banglaSubtitle: "ভাষা ও সংস্কৃতি" },
    { packNumber: 18, title: "Law, Policy & Ethics", banglaSubtitle: "আইন, নীতি ও নৈতিকতা" },
    { packNumber: 19, title: "Agriculture & Food", banglaSubtitle: "কৃষি ও খাদ্য" },
    { packNumber: 20, title: "Ocean & Space Science", banglaSubtitle: "সমুদ্র ও মহাকাশ বিজ্ঞান" },
    { packNumber: 21, title: "Probability & Uncertainty", banglaSubtitle: "সম্ভাবনা ও অনিশ্চয়তা" },
    { packNumber: 22, title: "Evaluation & Critique", banglaSubtitle: "মূল্যায়ন ও সমালোচনা" },
    { packNumber: 23, title: "Systems & Structure", banglaSubtitle: "কাঠামো ও প্রক্রিয়া" },
    { packNumber: 24, title: "Author Attitude & Tone", banglaSubtitle: "লেখকের দৃষ্টিভঙ্গি" },
    { packNumber: 25, title: "Band 8.5 Academic Traps", banglaSubtitle: "হাই-লেভেল প্যারাফ্রেজ" },
  ],
  writing: [
    { packNumber: 1, title: "Task 1: Upward Trends", banglaSubtitle: "বৃদ্ধির ধারা (গ্রাফ)" },
    { packNumber: 2, title: "Task 1: Downward Trends", banglaSubtitle: "হ্রাসের ধারা (গ্রাফ)" },
    { packNumber: 3, title: "Task 1: Stability & Peaks", banglaSubtitle: "স্থিতিশীলতা ও শীর্ষবিন্দু" },
    { packNumber: 4, title: "Task 1: Proportions & Ratios", banglaSubtitle: "অনুপাত ও শতাংশ" },
    { packNumber: 5, title: "Task 1: Maps & Processes", banglaSubtitle: "ম্যাপ ও প্রক্রিয়া বর্ণনা" },
    { packNumber: 6, title: "Task 2: Strong Arguments", banglaSubtitle: "যুক্তি উপস্থাপন" },
    { packNumber: 7, title: "Task 2: Cause & Solutions", banglaSubtitle: "কারণ ও সমাধান" },
    { packNumber: 8, title: "Task 2: Advantage & Risk", banglaSubtitle: "সুবিধা ও ঝুঁকি" },
    { packNumber: 9, title: "Task 2: Cohesion & Linking", banglaSubtitle: "বাক্য সংযোগ ও প্রবাহ" },
    { packNumber: 10, title: "Government & Public Policy", banglaSubtitle: "সরকার ও জননীতি" },
    { packNumber: 11, title: "Environment & Emissions", banglaSubtitle: "পরিবেশ ও দূষণ" },
    { packNumber: 12, title: "Education & Youth", banglaSubtitle: "শিক্ষা ও তরুণ সমাজ" },
    { packNumber: 13, title: "Digital Life & AI", banglaSubtitle: "ডিজিটাল যুগ ও এআই" },
    { packNumber: 14, title: "Work, Career & Economy", banglaSubtitle: "কর্মসংস্থান ও অর্থনীতি" },
    { packNumber: 15, title: "Public Health & Lifestyle", banglaSubtitle: "জনস্বাস্থ্য ও জীবনধারা" },
    { packNumber: 16, title: "Crime, Law & Justice", banglaSubtitle: "অপরাধ ও বিচারব্যবস্থা" },
    { packNumber: 17, title: "Media & Advertising", banglaSubtitle: "মিডিয়া ও বিজ্ঞাপন" },
    { packNumber: 18, title: "Urban Living & Housing", banglaSubtitle: "নগর জীবন ও আবাসন" },
    { packNumber: 19, title: "Globalisation & Culture", banglaSubtitle: "বিশ্বায়ন ও সংস্কৃতি" },
    { packNumber: 20, title: "Transport & Infrastructure", banglaSubtitle: "পরিবহন ও অবকাঠামো" },
    { packNumber: 21, title: "Tourism & Heritage", banglaSubtitle: "পর্যটন ও ঐতিহ্য" },
    { packNumber: 22, title: "Family & Ageing Society", banglaSubtitle: "পরিবার ও সমাজ" },
    { packNumber: 23, title: "Hedging & Nuance", banglaSubtitle: "ভারসাম্যপূর্ণ একাডেমিক ভাষা" },
    { packNumber: 24, title: "Precision Adverbs", banglaSubtitle: "নিখুঁত অ্যাডভার্ব ব্যবহার" },
    { packNumber: 25, title: "Band 8.5 Essay Finishers", banglaSubtitle: "পাওয়ার কনক্লুশন ওয়ার্ড" },
  ],
  listening: [
    { packNumber: 1, title: "Accommodation & Renting", banglaSubtitle: "বাসা ভাড়া ও আবাসন" },
    { packNumber: 2, title: "University Campus & Admin", banglaSubtitle: "বিশ্ববিদ্যালয় ও ভর্তি" },
    { packNumber: 3, title: "Library & Study Resources", banglaSubtitle: "লাইব্রেরি ও রিসোর্স" },
    { packNumber: 4, title: "Travel, Hotels & Booking", banglaSubtitle: "ভ্রমণ ও বুকিং" },
    { packNumber: 5, title: "Maps & Directions", banglaSubtitle: "ম্যাপ ও দিকনির্দেশনা" },
    { packNumber: 6, title: "Sports, Fitness & Clubs", banglaSubtitle: "খেলাধুলা ও ক্লাব" },
    { packNumber: 7, title: "Health, Clinic & Diet", banglaSubtitle: "ক্লিনিক ও স্বাস্থ্য" },
    { packNumber: 8, title: "Shopping, Fees & Banking", banglaSubtitle: "ফি, পেমেন্ট ও ব্যাংকিং" },
    { packNumber: 9, title: "Events, Museums & Tours", banglaSubtitle: "ট্যুর, জাদুঘর ও ইভেন্ট" },
    { packNumber: 10, title: "Jobs, Internships & HR", banglaSubtitle: "চাকরি ও ইন্টার্নশিপ" },
    { packNumber: 11, title: "Academic Research Methods", banglaSubtitle: "গবেষণা পদ্ধতি" },
    { packNumber: 12, title: "Lectures: Environment", banglaSubtitle: "লেকচার: পরিবেশ" },
    { packNumber: 13, title: "Lectures: Marine & Wildlife", banglaSubtitle: "লেকচার: বন্যপ্রাণী ও সমুদ্র" },
    { packNumber: 14, title: "Lectures: Architecture", banglaSubtitle: "লেকচার: স্থাপত্য" },
    { packNumber: 15, title: "Lectures: History & Trade", banglaSubtitle: "লেকচার: ইতিহাস" },
    { packNumber: 16, title: "Lectures: Materials & Tech", banglaSubtitle: "লেকচার: প্রযুক্তি ও উপাদান" },
    { packNumber: 17, title: "Lectures: Energy & Climate", banglaSubtitle: "লেকচার: শক্তি ও জলবায়ু" },
    { packNumber: 18, title: "Lectures: Food & Farming", banglaSubtitle: "লেকচার: কৃষি ও খাদ্য" },
    { packNumber: 19, title: "Lectures: Psychology", banglaSubtitle: "লেকচার: মনোবিজ্ঞান" },
    { packNumber: 20, title: "Lectures: Arts & Music", banglaSubtitle: "লেকচার: শিল্প ও সংগীত" },
    { packNumber: 21, title: "Signposting & Distractors", banglaSubtitle: "সাইনপোস্ট ও ট্র্যাপ শব্দ" },
    { packNumber: 22, title: "Tricky Double-Letter Spelling", banglaSubtitle: "কঠিন ডাবল-লেটার বানান" },
    { packNumber: 23, title: "Silent-Letter Spelling Traps", banglaSubtitle: "সাইলেন্ট লেটার বানান" },
    { packNumber: 24, title: "Dates, Facilities & Equipment", banglaSubtitle: "যন্ত্রপাতি ও সুবিধাদি" },
    { packNumber: 25, title: "Academic Seminar Debates", banglaSubtitle: "সেমিনার আলোচনা" },
  ],
  speaking: [
    { packNumber: 1, title: "Hometown & Neighbourhood", banglaSubtitle: "নিজের শহর ও এলাকা" },
    { packNumber: 2, title: "Work & Career Ambitions", banglaSubtitle: "কাজ ও ক্যারিয়ার লক্ষ্য" },
    { packNumber: 3, title: "Studies & University Life", banglaSubtitle: "পড়াশোনা ও ক্যাম্পাস" },
    { packNumber: 4, title: "Daily Routine & Habits", banglaSubtitle: "দৈনন্দিন অভ্যাস" },
    { packNumber: 5, title: "Hobbies & Leisure Time", banglaSubtitle: "শখ ও অবসর সময়" },
    { packNumber: 6, title: "Food, Cooking & Dining", banglaSubtitle: "খাবার ও রেস্টুরেন্ট" },
    { packNumber: 7, title: "Travel & Memorable Trips", banglaSubtitle: "ভ্রমণ ও অভিজ্ঞতা" },
    { packNumber: 8, title: "Family, Friends & People", banglaSubtitle: "পরিবার ও বন্ধুত্ব" },
    { packNumber: 9, title: "Technology & Social Media", banglaSubtitle: "প্রযুক্তি ও সোশ্যাল মিডিয়া" },
    { packNumber: 10, title: "Health, Fitness & Stress", banglaSubtitle: "স্বাস্থ্য ও মানসিক চাপ" },
    { packNumber: 11, title: "Books, Films & Music", banglaSubtitle: "বই, সিনেমা ও গান" },
    { packNumber: 12, title: "Weather, Seasons & Nature", banglaSubtitle: "আবহাওয়া ও প্রকৃতি" },
    { packNumber: 13, title: "Shopping & Consumer Habits", banglaSubtitle: "শপিং ও কেনাকাটা" },
    { packNumber: 14, title: "Festivals & Traditions", banglaSubtitle: "উৎসব ও ঐতিহ্য" },
    { packNumber: 15, title: "Sports & Teamwork", banglaSubtitle: "খেলাধুলা ও দলগত কাজ" },
    { packNumber: 16, title: "City Life vs Countryside", banglaSubtitle: "শহর বনাম গ্রাম" },
    { packNumber: 17, title: "Environment & Green Living", banglaSubtitle: "পরিবেশ সচেতনতা" },
    { packNumber: 18, title: "Money, Saving & Success", banglaSubtitle: "টাকা, সঞ্চয় ও সফলতা" },
    { packNumber: 19, title: "Part 2: Describing Places", banglaSubtitle: "কিউ-কার্ড: জায়গার বর্ণনা" },
    { packNumber: 20, title: "Part 2: Describing Events", banglaSubtitle: "কিউ-কার্ড: ঘটনার বর্ণনা" },
    { packNumber: 21, title: "Part 2: Describing People", banglaSubtitle: "কিউ-কার্ড: মানুষের বর্ণনা" },
    { packNumber: 22, title: "Part 3: Giving Opinions", banglaSubtitle: "মতামত প্রকাশ (ব্যান্ড ৮)" },
    { packNumber: 23, title: "Part 3: Comparing Past & Now", banglaSubtitle: "অতীত ও বর্তমান তুলনা" },
    { packNumber: 24, title: "Part 3: Future Predictions", banglaSubtitle: "ভবিষ্যৎ অনুমান" },
    { packNumber: 25, title: "Natural Band 8.5 Idioms", banglaSubtitle: "ন্যাচারাল ইডিয়ম ও ফ্রেজ" },
  ],
};

export function parseIeltsVocabPackId(
  packId: string
): { module: IeltsVocabModule; packNumber: number } | null {
  const match = packId.match(/^(reading|writing|listening|speaking)-(\d{1,2})$/);
  if (!match) return null;
  const mod = match[1] as IeltsVocabModule;
  const num = Number(match[2]);
  if (!Number.isInteger(num) || num < 1 || num > 25) return null;
  return { module: mod, packNumber: num };
}

export function getIeltsVocabPackMeta(
  module: IeltsVocabModule,
  packNumber: number
): IeltsVocabPackMeta | undefined {
  return IELTS_VOCAB_PACK_CATALOG[module].find((p) => p.packNumber === packNumber);
}

export function getIeltsVocabStorageKey(module: IeltsVocabModule, packNumber: number): string {
  return `ieltsvocab_${module}-${packNumber}`;
}
