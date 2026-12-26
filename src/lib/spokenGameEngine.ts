import type { Word } from "@/lib/dataLoader";

export type GameRoundType = "tiles" | "chat" | "fill";

export interface GameRound {
  uid: string;
  itemIndex: number;
  type: GameRoundType;
  word: Word;
  // For "tiles" (Word-Tile Sentence Builder)
  correctTokens?: string[];
  shuffledTokens?: { id: string; text: string }[];
  // For "chat" (WhatsApp-style Chat Reply)
  chatPrompt?: string;
  chatPromptBn?: string;
  chatOptions?: { text: string; bangla: string; isCorrect: boolean }[];
  // For "fill" (Smart Blank Fill)
  fillBefore?: string;
  fillAfter?: string;
  fillAnswer?: string;
  fillChoices?: string[];
  // Retry indicator when a missed round returns at the end
  isRetry?: boolean;
}

const GRAMMAR_FAMILIES: string[][] = [
  ["what", "where", "when", "who", "why", "how"],
  ["am", "is", "are", "was", "were"],
  ["do", "does", "did", "don't", "didn't"],
  ["can", "could", "will", "would", "should", "won't"],
  ["have", "has", "had", "need", "want", "like"],
  ["my", "your", "his", "her", "our", "their"],
  ["in", "on", "at", "to", "for", "from", "with"],
  ["always", "usually", "sometimes", "never", "already", "just"],
  ["really", "very", "maybe", "actually", "honestly", "because"],
];

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  let s = deterministicHash(seed) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function tokenizeSentence(sentence: string): string[] {
  return sentence
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .filter(Boolean);
}

function cleanWordForCompare(token: string): string {
  return token.toLowerCase().replace(/[^a-z']/g, "");
}

function matchCase(choice: string, original: string): string {
  if (!original) return choice;
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return choice.charAt(0).toUpperCase() + choice.slice(1);
  }
  return choice;
}

function buildTilesRound(word: Word, index: number, levelId: string): GameRound {
  const tokens = tokenizeSentence(word.word);
  let shuffled = seededShuffle(
    tokens.map((text, idx) => ({ id: `${index}-${idx}-${text}`, text })),
    `${levelId}-tiles-${index}`
  );

  // Ensure the shuffled order isn't identical to the answer when sentence has 2+ words
  if (tokens.length >= 2 && shuffled.every((t, idx) => t.text === tokens[idx])) {
    shuffled = [...shuffled.slice(1), shuffled[0]];
  }

  return {
    uid: `tiles-${index}`,
    itemIndex: index,
    type: "tiles",
    word,
    correctTokens: tokens,
    shuffledTokens: shuffled,
  };
}

function buildChatRound(word: Word, index: number, allWords: Word[], levelId: string): GameRound {
  const correctReply = word.qaSampleReplies?.[0] || word.word;
  const correctReplyBn = word.qaSampleRepliesBn?.[0] || word.bangla;

  const distractorPool: { text: string; bangla: string }[] = [];
  const seen = new Set<string>([correctReply.toLowerCase().trim()]);

  for (let offset = 1; offset < allWords.length; offset += 1) {
    const other = allWords[(index + offset * 3) % allWords.length];
    const candidate = other?.qaSampleReplies?.[0] || other?.word || "";
    const candidateBn = other?.qaSampleRepliesBn?.[0] || other?.bangla || "";
    const key = candidate.toLowerCase().trim();
    if (candidate && !seen.has(key)) {
      seen.add(key);
      distractorPool.push({ text: candidate, bangla: candidateBn });
    }
    if (distractorPool.length >= 2) break;
  }

  const options = seededShuffle(
    [
      { text: correctReply, bangla: correctReplyBn, isCorrect: true },
      ...distractorPool.map((d) => ({ ...d, isCorrect: false })),
    ],
    `${levelId}-chat-${index}`
  );

  return {
    uid: `chat-${index}`,
    itemIndex: index,
    type: "chat",
    word,
    chatPrompt: word.qaPrompt || word.word,
    chatPromptBn: word.qaPromptBn || word.bangla,
    chatOptions: options,
  };
}

function buildFillRound(word: Word, index: number, allWords: Word[], levelId: string): GameRound {
  const tokens = tokenizeSentence(word.word);
  let targetIdx = 0;
  let matchedFamily: string[] | null = null;

  // Prefer blanking a meaningful grammar anchor word (WH-word, auxiliary, core verb)
  for (let i = 0; i < tokens.length; i += 1) {
    const clean = cleanWordForCompare(tokens[i]);
    const fam = GRAMMAR_FAMILIES.find((group) => group.includes(clean));
    if (fam) {
      targetIdx = i;
      matchedFamily = fam;
      break;
    }
  }

  // If no grammar anchor matched, pick the longest content word
  if (!matchedFamily && tokens.length > 1) {
    let bestLen = 0;
    for (let i = 0; i < tokens.length; i += 1) {
      const len = cleanWordForCompare(tokens[i]).length;
      if (len > bestLen) {
        bestLen = len;
        targetIdx = i;
      }
    }
  }

  const rawAnswer = tokens[targetIdx] || word.word;
  const trailingPunctMatch = rawAnswer.match(/[?!.,]+$/);
  const trailingPunct = trailingPunctMatch ? trailingPunctMatch[0] : "";
  const cleanAnswer = trailingPunct ? rawAnswer.slice(0, -trailingPunct.length) : rawAnswer;
  const cleanAnswerLower = cleanWordForCompare(cleanAnswer);

  const beforeTokens = tokens.slice(0, targetIdx);
  const afterTokens = tokens.slice(targetIdx + 1);
  const fillBefore = beforeTokens.join(" ");
  const fillAfter = `${trailingPunct}${afterTokens.length > 0 ? ` ${afterTokens.join(" ")}` : ""}`.trim();

  const distractors: string[] = [];
  const used = new Set<string>([cleanAnswerLower]);

  if (matchedFamily) {
    const familyShuffled = seededShuffle(matchedFamily, `${levelId}-fam-${index}`);
    for (const candidate of familyShuffled) {
      if (!used.has(candidate)) {
        used.add(candidate);
        distractors.push(matchCase(candidate, cleanAnswer));
      }
      if (distractors.length >= 2) break;
    }
  }

  // Fallback distractors from other sentences in this pack
  if (distractors.length < 2) {
    for (let offset = 1; offset < allWords.length && distractors.length < 2; offset += 1) {
      const otherTokens = tokenizeSentence(allWords[(index + offset) % allWords.length].word);
      for (const ot of otherTokens) {
        const cleanOt = ot.replace(/[?!.,]+$/, "");
        const lowerOt = cleanWordForCompare(cleanOt);
        if (lowerOt.length >= 2 && !used.has(lowerOt)) {
          used.add(lowerOt);
          distractors.push(matchCase(cleanOt, cleanAnswer));
          break;
        }
      }
    }
  }

  const choices = seededShuffle([cleanAnswer, ...distractors.slice(0, 2)], `${levelId}-fill-${index}`);

  return {
    uid: `fill-${index}`,
    itemIndex: index,
    type: "fill",
    word,
    fillBefore,
    fillAfter,
    fillAnswer: cleanAnswer,
    fillChoices: choices,
  };
}

/**
 * Generates a balanced, addictive 10-round Duolingo/Busuu/Babbel-inspired lesson
 * rotating seamlessly between Sentence Tiles, Chat Reply, and Smart Blank Fill.
 */
export function buildSpokenGameRounds(words: Word[], levelId: string): GameRound[] {
  const pattern: GameRoundType[] = [
    "tiles",
    "chat",
    "fill",
    "tiles",
    "chat",
    "fill",
    "tiles",
    "chat",
    "fill",
    "tiles",
  ];

  return words.map((word, index) => {
    const kind = pattern[index % pattern.length];
    const tokenCount = tokenizeSentence(word.word).length;

    if (kind === "tiles" && tokenCount >= 2) {
      return buildTilesRound(word, index, levelId);
    }
    if (kind === "chat" && word.qaPrompt && word.qaSampleReplies?.length) {
      return buildChatRound(word, index, words, levelId);
    }
    if (tokenCount >= 2) {
      return buildFillRound(word, index, words, levelId);
    }
    return buildChatRound(word, index, words, levelId);
  });
}
