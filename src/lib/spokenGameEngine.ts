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

function randomShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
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

function buildTilesRound(word: Word, index: number): GameRound {
  const tokens = tokenizeSentence(word.word);
  let shuffled = randomShuffle(
    tokens.map((text, idx) => ({ id: `${index}-${idx}-${text}`, text }))
  );

  // Ensure the shuffled order isn't identical to the answer when sentence has 2+ words
  if (tokens.length >= 2 && shuffled.every((t, idx) => t.text === tokens[idx])) {
    shuffled = [...shuffled.slice(1), shuffled[0]];
  }

  return {
    uid: `tiles-${index}-${Math.random().toString(36).slice(2, 7)}`,
    itemIndex: index,
    type: "tiles",
    word,
    correctTokens: tokens,
    shuffledTokens: shuffled,
  };
}

function buildChatRound(word: Word, index: number, allWords: Word[]): GameRound {
  const correctReply = word.qaSampleReplies?.[0] || word.word;
  const correctReplyBn = word.qaSampleRepliesBn?.[0] || word.bangla;

  const distractorPool: { text: string; bangla: string }[] = [];
  const seen = new Set<string>([correctReply.toLowerCase().trim()]);

  const shuffledOthers = randomShuffle(
    allWords.filter((_, idx) => idx !== index)
  );
  for (const other of shuffledOthers) {
    const candidate = other?.qaSampleReplies?.[0] || other?.word || "";
    const candidateBn = other?.qaSampleRepliesBn?.[0] || other?.bangla || "";
    const key = candidate.toLowerCase().trim();
    if (candidate && !seen.has(key)) {
      seen.add(key);
      distractorPool.push({ text: candidate, bangla: candidateBn });
    }
    if (distractorPool.length >= 2) break;
  }

  const options = randomShuffle([
    { text: correctReply, bangla: correctReplyBn, isCorrect: true },
    ...distractorPool.map((d) => ({ ...d, isCorrect: false })),
  ]);

  return {
    uid: `chat-${index}-${Math.random().toString(36).slice(2, 7)}`,
    itemIndex: index,
    type: "chat",
    word,
    chatPrompt: word.qaPrompt || word.word,
    chatPromptBn: word.qaPromptBn || word.bangla,
    chatOptions: options,
  };
}

function buildFillRound(word: Word, index: number, allWords: Word[]): GameRound {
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
    const familyShuffled = randomShuffle(matchedFamily);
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
    const shuffledOthers = randomShuffle(allWords.filter((_, idx) => idx !== index));
    for (const other of shuffledOthers) {
      if (distractors.length >= 2) break;
      const otherTokens = randomShuffle(tokenizeSentence(other.word));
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

  const choices = randomShuffle([cleanAnswer, ...distractors.slice(0, 2)]);

  return {
    uid: `fill-${index}-${Math.random().toString(36).slice(2, 7)}`,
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
 * Re-shuffles a missed round's options or word tiles before placing it in the
 * Mistake Retry Loop so learners cannot memorize option positions.
 */
export function reshuffleGameRound(round: GameRound, retryCount: number): GameRound {
  const nextUid = `${round.uid}-retry-${retryCount}`;
  if (round.type === "tiles" && round.shuffledTokens && round.correctTokens) {
    let shuffled = randomShuffle(round.shuffledTokens);
    if (
      round.correctTokens.length >= 2 &&
      shuffled.every((t, idx) => t.text === round.correctTokens?.[idx])
    ) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    return { ...round, uid: nextUid, shuffledTokens: shuffled, isRetry: true };
  }
  if (round.type === "chat" && round.chatOptions) {
    return { ...round, uid: nextUid, chatOptions: randomShuffle(round.chatOptions), isRetry: true };
  }
  if (round.type === "fill" && round.fillChoices) {
    return { ...round, uid: nextUid, fillChoices: randomShuffle(round.fillChoices), isRetry: true };
  }
  return { ...round, uid: nextUid, isRetry: true };
}

/**
 * Generates a freshly shuffled 10-round interactive lesson rotating between
 * Sentence Tiles, Chat Reply, and Smart Blank Fill so every attempt tests real recall.
 */
export function buildSpokenGameRounds(words: Word[], _levelId?: string): GameRound[] {
  void _levelId;
  const pattern = randomShuffle<GameRoundType>([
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
  ]);

  const indexedWords = randomShuffle(words.map((word, index) => ({ word, index })));

  return indexedWords.map(({ word, index }, pos) => {
    const kind = pattern[pos % pattern.length];
    const tokenCount = tokenizeSentence(word.word).length;

    if (kind === "tiles" && tokenCount >= 2) {
      return buildTilesRound(word, index);
    }
    if (kind === "chat" && word.qaPrompt && word.qaSampleReplies?.length) {
      return buildChatRound(word, index, words);
    }
    if (tokenCount >= 2) {
      return buildFillRound(word, index, words);
    }
    return buildChatRound(word, index, words);
  });
}
