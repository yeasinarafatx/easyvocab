function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[a.length][b.length];
}

function normalizeEnglish(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/[^a-z0-9\s'-]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^(a|an|the)\s+/, "");
}

function compactEnglish(value: string): string {
  return value.replace(/[\s'-]/g, "");
}

export function isEnglishTranscriptMatch(transcript: string, targetWord: string): boolean {
  const normalizedTranscript = normalizeEnglish(transcript);
  const normalizedTarget = normalizeEnglish(targetWord);

  if (!normalizedTranscript || !normalizedTarget) return false;
  if (normalizedTranscript === normalizedTarget) return true;

  const compactTranscript = compactEnglish(normalizedTranscript);
  const compactTarget = compactEnglish(normalizedTarget);
  if (compactTranscript === compactTarget) return true;
  if (normalizedTranscript.includes(normalizedTarget)) return true;

  const targetWords = normalizedTarget.split(" ").filter(Boolean);
  if (targetWords.length === 1) {
    const spokenTokens = normalizedTranscript.split(" ").filter(Boolean);
    const limit =
      compactTarget.length <= 5
        ? 1
        : compactTarget.length <= 9
          ? 2
          : Math.min(4, Math.ceil(compactTarget.length * 0.28));

    if (
      spokenTokens.some((tok) => {
        const c = compactEnglish(tok);
        return (
          Math.abs(c.length - compactTarget.length) <= limit &&
          levenshteinDistance(c, compactTarget) <= limit
        );
      })
    ) {
      return true;
    }
  }

  const distance = levenshteinDistance(compactTranscript, compactTarget);
  const maxLen = Math.max(compactTranscript.length, compactTarget.length);
  const dynamicLimit = Math.max(1, Math.min(5, Math.ceil(maxLen * 0.28)));

  if (maxLen <= 5) return distance <= 1;
  if (maxLen <= 9) return distance <= 2;
  return distance <= dynamicLimit;
}

/**
 * Normalizes Bangla text phonetically so common Bengali STT spelling variations
 * (ি/ী, ু/ূ, শ/ষ/স, ন/ণ, ড়/র, ৎ/ত, dropped chandrabindu, etc.) match cleanly.
 */
export function normalizeBanglaPhonetic(value: string): string {
  return value
    .normalize("NFC")
    .trim()
    .replace(/[।,?!.;:'"()\[\]{}\-—–/]/g, " ")
    .replace(/\u200c|\u200d/g, "") // strip ZWNJ/ZWJ
    .replace(/ঁ/g, "") // STT often omits chandrabindu
    .replace(/ী/g, "ি")
    .replace(/ঈ/g, "ই")
    .replace(/ূ/g, "ু")
    .replace(/ঊ/g, "উ")
    .replace(/ণ/g, "ন")
    .replace(/[শষ]/g, "স")
    .replace(/ৎ/g, "ত")
    .replace(/ং/g, "ঙ")
    .replace(/[ড়ঢ়]/g, "র")
    .replace(/য়/g, "য়")
    .replace(/ো/g, "ো")
    .replace(/\s+/g, " ")
    .trim();
}

function matchSingleBanglaTarget(spokenNorm: string, targetNorm: string): boolean {
  if (!spokenNorm || !targetNorm) return false;
  if (spokenNorm === targetNorm) return true;
  if (spokenNorm.includes(targetNorm)) return true;

  const compactSpoken = spokenNorm.replace(/\s+/g, "");
  const compactTarget = targetNorm.replace(/\s+/g, "");
  if (compactSpoken === compactTarget) return true;

  const targetTokens = targetNorm.split(" ").filter(Boolean);
  const spokenTokens = spokenNorm.split(" ").filter(Boolean);

  // Single-word Bangla target: compare against each spoken token + whole string
  if (targetTokens.length === 1) {
    const tLen = compactTarget.length;
    const limit = tLen <= 3 ? 0 : tLen <= 5 ? 1 : tLen <= 8 ? 2 : Math.min(4, Math.ceil(tLen * 0.3));

    if (
      spokenTokens.some(
        (tok) =>
          Math.abs(tok.length - tLen) <= limit &&
          levenshteinDistance(tok, compactTarget) <= limit
      )
    ) {
      return true;
    }

    const dist = levenshteinDistance(compactSpoken, compactTarget);
    const maxLen = Math.max(compactSpoken.length, tLen);
    return maxLen >= 4 && dist <= limit;
  }

  // Multi-word Bangla meaning / phrase: check token overlap + compact distance
  let matchedTokens = 0;
  for (const tTok of targetTokens) {
    const tLimit = tTok.length <= 3 ? 0 : tTok.length <= 6 ? 1 : 2;
    const found = spokenTokens.some(
      (sTok) =>
        sTok === tTok ||
        (Math.abs(sTok.length - tTok.length) <= tLimit &&
          levenshteinDistance(sTok, tTok) <= tLimit)
    );
    if (found) matchedTokens += 1;
  }

  if (matchedTokens / targetTokens.length >= 0.65) {
    return true;
  }

  const dist = levenshteinDistance(compactSpoken, compactTarget);
  const maxLen = Math.max(compactSpoken.length, compactTarget.length);
  return maxLen >= 5 && dist <= Math.max(1, Math.min(5, Math.ceil(maxLen * 0.28)));
}

export function isBanglaTranscriptMatch(transcript: string, targetBangla: string): boolean {
  const spokenNorm = normalizeBanglaPhonetic(transcript);
  if (!spokenNorm) return false;

  // Support slash/comma-separated multiple Bangla meanings if present
  const candidates = targetBangla
    .split(/[\/,;]+/)
    .map((part) => normalizeBanglaPhonetic(part))
    .filter(Boolean);

  if (candidates.length === 0) return false;

  return candidates.some((cand) => matchSingleBanglaTarget(spokenNorm, cand));
}
