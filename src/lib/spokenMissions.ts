export interface MissionWrongOption {
  en: string;
  bn: string;
}

export interface MissionStep {
  id: number;
  /** What the real-life partner says in English */
  partnerEn: string;
  /** Bangla translation of partner's line (tap to reveal) */
  partnerBn: string;
  /** Clear Bangla cue telling the learner what they need to say */
  goalBn: string;
  /** The natural English phrase the learner should reply/master */
  replyEn: string;
  /** Crisp Bangla meaning of the learner's reply */
  replyBn: string;
  /** IPA pronunciation guide for replyEn */
  phonetic: string;
  /** 2 realistic wrong/distractor English options for Story Roleplay & Speed Reflex */
  wrongOptions: [MissionWrongOption, MissionWrongOption];
  /** Short 1-line Bangla usage tip */
  tipBn: string;
}

export interface RealLifeMissionMeta {
  id: number;
  slug: string;
  title: string;
  banglaSubtitle: string;
  emoji: string;
  partnerName: string;
  partnerRoleBn: string;
  partnerEmoji: string;
  sceneIntroBn: string;
  category: string;
}

export const REAL_LIFE_MISSIONS: RealLifeMissionMeta[] = [
  {
    id: 1,
    slug: "mission-1",
    title: "First Meeting & Intro",
    banglaSubtitle: "প্রথম পরিচয় ও কথা শুরু",
    emoji: "🤝",
    partnerName: "Alex",
    partnerRoleBn: "নতুন পরিচিত বন্ধু",
    partnerEmoji: "🙂",
    sceneIntroBn: "একটা সেমিনারে নতুন একজনের সাথে আপনার প্রথম দেখা হলো।",
    category: "Daily",
  },
  {
    id: 2,
    slug: "mission-2",
    title: "At a Restaurant",
    banglaSubtitle: "রেস্টুরেন্টে অর্ডার ও বিল",
    emoji: "🍽️",
    partnerName: "Waiter",
    partnerRoleBn: "রেস্টুরেন্ট ওয়েটার",
    partnerEmoji: "🧑‍🍳",
    sceneIntroBn: "আপনি বন্ধুর সাথে রেস্টুরেন্টে খেতে বসেছেন।",
    category: "Daily",
  },
  {
    id: 3,
    slug: "mission-3",
    title: "Shopping & Bargaining",
    banglaSubtitle: "শপিং ও দামদর",
    emoji: "🛒",
    partnerName: "Salesperson",
    partnerRoleBn: "দোকানদার",
    partnerEmoji: "🛍️",
    sceneIntroBn: "আপনি শপিং মলে একটি শার্ট ও জুতা কিনতে এসেছেন।",
    category: "Daily",
  },
  {
    id: 4,
    slug: "mission-4",
    title: "Sports & Coaching",
    banglaSubtitle: "কোচ ও প্লেয়ারের মাঠের কথা",
    emoji: "⚽",
    partnerName: "Head Coach",
    partnerRoleBn: "ফুটবল / স্পোর্টস কোচ",
    partnerEmoji: "🏅",
    sceneIntroBn: "মাঠে প্র্যাকটিস সেশন চলছে — কোচ ও প্লেয়ারদের সাথে ইংরেজিতে কথা বলুন।",
    category: "Sports",
  },
  {
    id: 5,
    slug: "mission-5",
    title: "Transport & Directions",
    banglaSubtitle: "রাস্তা জিজ্ঞেস ও গাড়ি ভাড়া",
    emoji: "🚕",
    partnerName: "Driver",
    partnerRoleBn: "রাইড ড্রাইভার / পথচারী",
    partnerEmoji: "🚖",
    sceneIntroBn: "আপনি নতুন শহরে স্টেশন ও হোটেলের রাস্তা খুঁজে নিচ্ছেন।",
    category: "Travel",
  },
  {
    id: 6,
    slug: "mission-6",
    title: "Phone Call & Texting",
    banglaSubtitle: "ফোন কল ও মেসেজ",
    emoji: "📱",
    partnerName: "Caller",
    partnerRoleBn: "ফোন কলার",
    partnerEmoji: "📞",
    sceneIntroBn: "আপনার ফোনে গুরুত্বপূর্ণ একটা কল এসেছে।",
    category: "Daily",
  },
  {
    id: 7,
    slug: "mission-7",
    title: "Friends & Small Talk",
    banglaSubtitle: "বন্ধুদের সাথে আড্ডা",
    emoji: "☕",
    partnerName: "Sam",
    partnerRoleBn: "কফি শপে বন্ধু",
    partnerEmoji: "😄",
    sceneIntroBn: "অনেকদিন পর বন্ধুর সাথে কফি শপে আড্ডা দিচ্ছেন।",
    category: "Social",
  },
  {
    id: 8,
    slug: "mission-8",
    title: "University & Classroom",
    banglaSubtitle: "ক্লাস, টিচার ও ক্যাম্পাস",
    emoji: "🎓",
    partnerName: "Professor",
    partnerRoleBn: "বিশ্ববিদ্যালয় শিক্ষক",
    partnerEmoji: "👨‍🏫",
    sceneIntroBn: "ক্লাসরুমে টিচারের সাথে অ্যাসাইনমেন্ট ও লেকচার নিয়ে কথা হচ্ছে।",
    category: "Study",
  },
  {
    id: 9,
    slug: "mission-9",
    title: "Job Interview",
    banglaSubtitle: "চাকরির ইন্টারভিউ",
    emoji: "💼",
    partnerName: "HR Manager",
    partnerRoleBn: "ইন্টারভিউয়ার",
    partnerEmoji: "👔",
    sceneIntroBn: "আপনার স্বপ্নের চাকরির ফাইনাল ইন্টারভিউ বোর্ডে বসে আছেন।",
    category: "Career",
  },
  {
    id: 10,
    slug: "mission-10",
    title: "Office & Zoom Meeting",
    banglaSubtitle: "অফিস ও অনলাইন মিটিং",
    emoji: "🧑‍💻",
    partnerName: "Team Lead",
    partnerRoleBn: "টিম লিডার",
    partnerEmoji: "💻",
    sceneIntroBn: "সকালের অনলাইন টিম মিটিংয়ে কাজের আপডেট দিচ্ছেন।",
    category: "Career",
  },
  {
    id: 11,
    slug: "mission-11",
    title: "Bank & Customer Support",
    banglaSubtitle: "ব্যাংক ও কাস্টমার কেয়ার",
    emoji: "🏦",
    partnerName: "Officer",
    partnerRoleBn: "ব্যাংক / সাপোর্ট অফিসার",
    partnerEmoji: "🧾",
    sceneIntroBn: "আপনার কার্ড ও অ্যাকাউন্টের কাজে ব্যাংক অফিসে এসেছেন।",
    category: "Daily",
  },
  {
    id: 12,
    slug: "mission-12",
    title: "Hotel Check-in",
    banglaSubtitle: "হোটেল বুকিং ও চেক-ইন",
    emoji: "🏨",
    partnerName: "Receptionist",
    partnerRoleBn: "হোটেল রিসেপশনিস্ট",
    partnerEmoji: "🛎️",
    sceneIntroBn: "ভ্রমণে এসে হোটেলে চেক-ইন ও রুমের খোঁজ নিচ্ছেন।",
    category: "Travel",
  },
  {
    id: 13,
    slug: "mission-13",
    title: "Airport & Immigration",
    banglaSubtitle: "এয়ারপোর্ট ও ইমিগ্রেশন",
    emoji: "✈️",
    partnerName: "Officer",
    partnerRoleBn: "ইমিগ্রেশন অফিসার",
    partnerEmoji: "👮‍♂️",
    sceneIntroBn: "বিদেশ যাত্রায় এয়ারপোর্ট চেক-ইন ও ইমিগ্রেশন কাউন্টারে দাঁড়িয়ে আছেন।",
    category: "Travel",
  },
  {
    id: 14,
    slug: "mission-14",
    title: "Making Plans & Saying No",
    banglaSubtitle: "প্ল্যান করা ও ভদ্রভাবে না বলা",
    emoji: "🗓️",
    partnerName: "Rafi",
    partnerRoleBn: "সহকর্মী / বন্ধু",
    partnerEmoji: "📅",
    sceneIntroBn: "সপ্তাহান্তের প্ল্যান ঠিক করা এবং ব্যস্ত থাকলে ভদ্রভাবে না বলা।",
    category: "Social",
  },
  {
    id: 15,
    slug: "mission-15",
    title: "Emergency & Asking Help",
    banglaSubtitle: "জরুরি সাহায্য চাওয়া",
    emoji: "🆘",
    partnerName: "Help Desk",
    partnerRoleBn: "হেল্প ডেস্ক অফিসার",
    partnerEmoji: "🚨",
    sceneIntroBn: "ফোন বা ব্যাগ হারিয়ে গেলে কিংবা জরুরি বিপদে সাহায্য চাওয়া।",
    category: "Daily",
  },
  {
    id: 16,
    slug: "mission-16",
    title: "Gym & Fitness Training",
    banglaSubtitle: "জিম ও ফিটনেস কোচিং",
    emoji: "🏋️",
    partnerName: "Trainer",
    partnerRoleBn: "ফিটনেস ট্রেইনার",
    partnerEmoji: "💪",
    sceneIntroBn: "জিমে ওয়ার্কআউট, ফর্ম ও ডায়েট নিয়ে ট্রেইনারের সাথে কথা।",
    category: "Sports",
  },
  {
    id: 17,
    slug: "mission-17",
    title: "Freelancing & Client Call",
    banglaSubtitle: "বিদেশি ক্লায়েন্টের সাথে কথা",
    emoji: "💻",
    partnerName: "Client",
    partnerRoleBn: "আন্তর্জাতিক ক্লায়েন্ট",
    partnerEmoji: "🌍",
    sceneIntroBn: "Upwork/Fiverr-এর বিদেশি ক্লায়েন্টের সাথে প্রজেক্ট মিটিং করছেন।",
    category: "Career",
  },
  {
    id: 18,
    slug: "mission-18",
    title: "IELTS Speaking Practice",
    banglaSubtitle: "আইইএলটিএস স্পিকিং টেস্ট",
    emoji: "🗣️",
    partnerName: "Examiner",
    partnerRoleBn: "IELTS এক্সামিনার",
    partnerEmoji: "🎙️",
    sceneIntroBn: "IELTS Speaking টেস্টের রিয়েল প্রশ্নের সাবলীল উত্তর দিচ্ছেন।",
    category: "Study",
  },
  {
    id: 19,
    slug: "mission-19",
    title: "Online Order & Delivery",
    banglaSubtitle: "অনলাইন অর্ডার ও রিফান্ড",
    emoji: "📦",
    partnerName: "Support",
    partnerRoleBn: "ডেলিভারি / সাপোর্ট টিম",
    partnerEmoji: "🚚",
    sceneIntroBn: "ভুল প্রোডাক্ট বা দেরিতে ডেলিভারি নিয়ে সাপোর্টে কথা বলছেন।",
    category: "Daily",
  },
  {
    id: 20,
    slug: "mission-20",
    title: "Networking & Events",
    banglaSubtitle: "সেমিনার ও নেটওয়ার্কিং",
    emoji: "🎉",
    partnerName: "Guest",
    partnerRoleBn: "ইন্ডাস্ট্রি প্রফেশনাল",
    partnerEmoji: "🤝",
    sceneIntroBn: "একটি প্রফেশনাল ইভেন্টে নতুন মানুষদের সাথে নেটওয়ার্কিং করছেন।",
    category: "Career",
  },
];

export const TOTAL_REAL_LIFE_MISSIONS = REAL_LIFE_MISSIONS.length;
export const STEPS_PER_MISSION = 10;

export function getMissionMetaById(id: number): RealLifeMissionMeta | undefined {
  return REAL_LIFE_MISSIONS.find((m) => m.id === id);
}
