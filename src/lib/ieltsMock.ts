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

export type IeltsMapFeature = {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  style?: "road" | "water" | "park" | "building" | "entrance";
};

export type IeltsMapPin = {
  letter: string;
  x: number;
  y: number;
};

export type IeltsMapDiagramData = {
  title: string;
  kind?: "map" | "plan" | "diagram";
  compass?: boolean;
  features: IeltsMapFeature[];
  pins: IeltsMapPin[];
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
  /** Optional authentic Cambridge-style Visual Map / Floor Plan / Diagram */
  mapDiagram?: IeltsMapDiagramData;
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
  slug: string; // "test-1" .. "test-30"
  fileKey: string; // "test_01" .. "test_30"
  title: string;
  banglaSubtitle: string;
  isFree: boolean;
  hasMap?: boolean;
  readingTopics: string[];
  listeningTopics: string[];
};

export const IELTS_MAP_TEST_IDS = new Set([1, 3, 6, 9, 12, 15, 18, 22, 26, 28, 30]);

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
  {
    id: 6,
    slug: "test-6",
    fileKey: "test_06",
    title: "Academic Mock Test 06",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Geothermal Energy Cities", "History of Salt Trade", "Mirror Neurons & Empathy"],
    listeningTopics: ["University Gym Membership", "Heritage Harbour Walk", "Solar Desalination Study", "Evolution of Bridges"],
  },
  {
    id: 7,
    slug: "test-7",
    fileKey: "test_07",
    title: "Academic Mock Test 07",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Lab-Grown Timber", "Medieval Automata", "Placebo Effect Science"],
    listeningTopics: ["Language Course Inquiry", "City Zoo Night Safari", "Urban Pollinators Thesis", "History of Papermaking"],
  },
  {
    id: 8,
    slug: "test-8",
    fileKey: "test_08",
    title: "Academic Mock Test 08",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Tidal Lagoon Power", "Inca Rope Bridges", "Cognitive Load Theory"],
    listeningTopics: ["Car Rental Booking", "Eco-Park Trail Guide", "Zero-Waste Packaging Study", "Origins of Musical Notation"],
  },
  {
    id: 9,
    slug: "test-9",
    fileKey: "test_09",
    title: "Academic Mock Test 09",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["3D-Printed Earth Homes", "Ancient Roman Concrete", "Psychology of Nostalgia"],
    listeningTopics: ["Art Workshop Registration", "Historic Lighthouse Tour", "Smart Traffic Flow Project", "Biology of Bird Migration"],
  },
  {
    id: 10,
    slug: "test-10",
    fileKey: "test_10",
    title: "Academic Mock Test 10",
    banglaSubtitle: "ক্যামব্রিজ ১৮–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Kelp Forest Farming", "History of Refrigeration", "Paradox of Choice"],
    listeningTopics: ["Student Housing Office", "Science Centre Exhibition", "Battery Recycling Seminar", "Ancient Water Clocks"],
  },
  {
    id: 11,
    slug: "test-11",
    fileKey: "test_11",
    title: "Academic Mock Test 11",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Atmospheric Water Harvesters", "Phoenician Purple Dye", "Human Echolocation"],
    listeningTopics: ["Photography Club Sign-up", "National Theatre Backstage", "Reforestation Drone Study", "History of Silk Weaving"],
  },
  {
    id: 12,
    slug: "test-12",
    fileKey: "test_12",
    title: "Academic Mock Test 12",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Floating Solar Farms", "Lost Library of Timbuktu", "Science of Habit Loops"],
    listeningTopics: ["Swimming Lesson Booking", "Botanic Conservatory Guide", "Green Cement Research", "Geology of Caves"],
  },
  {
    id: 13,
    slug: "test-13",
    fileKey: "test_13",
    title: "Academic Mock Test 13",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Algae Biofuels", "Antikythera Mechanism", "Digital Minimalism"],
    listeningTopics: ["Conference Registration", "Maritime Museum Tour", "Urban Farming Economics", "Physics of Wind Turbines"],
  },
  {
    id: 14,
    slug: "test-14",
    fileKey: "test_14",
    title: "Academic Mock Test 14",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Hyperloop Freight Systems", "History of Spices", "Flow State Neuroscience"],
    listeningTopics: ["Music School Inquiry", "Mountain National Park", "Plastic-Eating Enzymes", "Evolution of Maps"],
  },
  {
    id: 15,
    slug: "test-15",
    fileKey: "test_15",
    title: "Academic Mock Test 15",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Passive Cooling Architecture", "Indus Valley Drainage", "Social Contagion Theory"],
    listeningTopics: ["Charity Run Registration", "Historic Castle Audio Tour", "Ocean Acoustics Study", "Chemistry of Natural Dyes"],
  },
  {
    id: 16,
    slug: "test-16",
    fileKey: "test_16",
    title: "Academic Mock Test 16",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Hydrogen Aviation", "Maya Astronomy", "Metacognition in Learning"],
    listeningTopics: ["Dental Clinic Appointment", "Wetland Reserve Briefing", "Circular Fashion Study", "History of Printing Press"],
  },
  {
    id: 17,
    slug: "test-17",
    fileKey: "test_17",
    title: "Academic Mock Test 17",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Self-Healing Asphalt", "Viking Navigation Stones", "Economics of Remote Work"],
    listeningTopics: ["Cookery Class Booking", "City Aquarium Tour", "Microgrid Energy Paper", "Evolution of Pottery"],
  },
  {
    id: 18,
    slug: "test-18",
    fileKey: "test_18",
    title: "Academic Mock Test 18",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Agrivoltaics Farming", "History of Vaccination", "Procrastination Psychology"],
    listeningTopics: ["Travel Insurance Inquiry", "University Campus Tour", "Glacier Melt Modeling", "History of Compass"],
  },
  {
    id: 19,
    slug: "test-19",
    fileKey: "test_19",
    title: "Academic Mock Test 19",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Biodegradable Electronics", "Ancient Persian Qanats", "Creativity & Wandering Mind"],
    listeningTopics: ["Co-working Space Inquiry", "Sculpture Park Guide", "Noise Pollution Study", "Science of Bioluminescence"],
  },
  {
    id: 20,
    slug: "test-20",
    fileKey: "test_20",
    title: "Academic Mock Test 20",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Carbon Capture Concrete", "History of Cryptography", "Future of Human Longevity"],
    listeningTopics: ["Summer Camp Enrollment", "Planetarium Show Guide", "Seagrass Carbon Sink Study", "Architecture of Domes"],
  },
  {
    id: 21,
    slug: "test-21",
    fileKey: "test_21",
    title: "Academic Mock Test 21",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Kinetic Pavements", "Nabataean Water Engineering", "Science of Humour"],
    listeningTopics: ["Bicycle Repair Workshop", "Regional Art Gallery Tour", "Urban Wetland Filtration", "History of Glass Lenses"],
  },
  {
    id: 22,
    slug: "test-22",
    fileKey: "test_22",
    title: "Academic Mock Test 22",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Sand Batteries", "History of Paper Currency", "Olfactory Memory Science"],
    listeningTopics: ["Community Garden Plot", "Historic Steamship Museum", "Smart Irrigation Sensors", "Evolution of Writing Systems"],
  },
  {
    id: 23,
    slug: "test-23",
    fileKey: "test_23",
    title: "Academic Mock Test 23",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Bio-Concrete Cracks", "Silk Road Caravanserais", "Psychology of Risk Taking"],
    listeningTopics: ["Chess Club Membership", "Cliffside Bird Sanctuary", "Thermal Drone Wildlife Study", "History of Navigation Charts"],
  },
  {
    id: 24,
    slug: "test-24",
    fileKey: "test_24",
    title: "Academic Mock Test 24",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Transparent Wood", "Ancient Egyptian Obelisks", "Music & Spatial Reasoning"],
    listeningTopics: ["Film Festival Volunteering", "Old Town Walking Trail", "Microplastics in Soil Study", "Engineering of Aqueducts"],
  },
  {
    id: 25,
    slug: "test-25",
    fileKey: "test_25",
    title: "Academic Mock Test 25",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Wave Energy Converters", "History of Mechanical Looms", "Confirmation Bias Research"],
    listeningTopics: ["Sailing Course Inquiry", "Botanical Spice House Tour", "Vertical Wind Tunnel Paper", "Biology of Coral Symbiosis"],
  },
  {
    id: 26,
    slug: "test-26",
    fileKey: "test_26",
    title: "Academic Mock Test 26",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Perovskite Solar Cells", "Phoenician Shipwrecks", "Sleep Deprivation & Judgment"],
    listeningTopics: ["Bookshop Reading Group", "Geological Park Visitor Guide", "Biochar Soil Carbon Study", "History of Time Zones"],
  },
  {
    id: 27,
    slug: "test-27",
    fileKey: "test_27",
    title: "Academic Mock Test 27",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Modular Timber Skyscrapers", "Medieval Guild Systems", "Psychology of Grit"],
    listeningTopics: ["Tennis Court Booking", "Industrial Heritage Mill Tour", "Acoustic Bat Monitoring", "Science of Ice Cores"],
  },
  {
    id: 28,
    slug: "test-28",
    fileKey: "test_28",
    title: "Academic Mock Test 28",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Direct Air Carbon Capture", "Ancient Greek Theatre Acoustics", "Gamification in Education"],
    listeningTopics: ["Theatre Ticket Subscription", "Island Nature Reserve Guide", "Smart Grid Demand Study", "History of Clocks & Pendulums"],
  },
  {
    id: 29,
    slug: "test-29",
    fileKey: "test_29",
    title: "Academic Mock Test 29",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Precision Fermentation Food", "Inca Quipu Knot Records", "Empathy in Healthcare AI"],
    listeningTopics: ["Pottery Studio Membership", "Historic Canal Boat Tour", "Urban Tree Canopy Cooling", "Evolution of Architectural Arches"],
  },
  {
    id: 30,
    slug: "test-30",
    fileKey: "test_30",
    title: "Academic Mock Test 30",
    banglaSubtitle: "ক্যামব্রিজ ১৬–২০ স্ট্যান্ডার্ড · একাডেমিক",
    isFree: false,
    readingTopics: ["Solid-State Batteries", "History of Botanical Illustration", "Collective Intelligence"],
    listeningTopics: ["Evening Astronomy Course", "National Science Archive Tour", "Mangrove Coastal Defense", "Physics of Musical Strings"],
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
