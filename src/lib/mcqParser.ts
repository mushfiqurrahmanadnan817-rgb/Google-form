import { OptionKey, QuizQuestion } from '../types/quiz';

const BENGALI_TO_OPTION_KEY: Record<string, OptionKey> = {
  ক: 'A',
  খ: 'B',
  গ: 'C',
  ঘ: 'D',
  a: 'A',
  b: 'B',
  c: 'C',
  d: 'D',
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
};

function mapOptionToken(raw: string): OptionKey | null {
  const cleaned = raw.trim();
  return BENGALI_TO_OPTION_KEY[cleaned] || null;
}

/**
 * Deterministic client-side parser for formatted Bengali & English MCQ lists.
 * Supports unlimited questions without AI rate limits or 20-question caps.
 */
export function parseFormattedMcqText(rawInput: string): {
  questions: QuizQuestion[];
  explicitAnswerCount: number;
} {
  const text = rawInput.replace(/\r\n/g, '\n').trim();
  if (!text) return { questions: [], explicitAnswerCount: 0 };

  const lines = text.split('\n');
  const questions: QuizQuestion[] = [];
  let explicitAnswerCount = 0;

  let currentStem = '';
  let currentOptions: Partial<Record<OptionKey, string>> = {};
  let currentCorrectKey: OptionKey | null = null;
  let currentExplanation = '';

  const flushCurrent = () => {
    const stem = currentStem.trim();
    const keys: OptionKey[] = ['A', 'B', 'C', 'D'];
    const validOptions = keys
      .map((key) => ({ key, text: (currentOptions[key] || '').trim() }))
      .filter((opt) => opt.text.length > 0);

    if (stem && validOptions.length >= 2) {
      // Pad to 4 options only if at least 2 exist; prefer keeping exact parsed 4
      const finalOptions =
        validOptions.length === 4
          ? validOptions
          : keys.map((key, idx) => ({
              key,
              text:
                currentOptions[key]?.trim() ||
                validOptions[idx]?.text ||
                `অপশন ${key}`,
            }));

      if (currentCorrectKey) {
        explicitAnswerCount += 1;
      }

      questions.push({
        id: questions.length + 1,
        question: stem,
        options: finalOptions,
        correctKey: currentCorrectKey || 'A',
        topic: 'সাধারণ',
        explanation:
          currentExplanation.trim() ||
          'প্রদত্ত প্রশ্ন তালিকা থেকে সংযুক্ত করা হয়েছে।',
      });
    }

    currentStem = '';
    currentOptions = {};
    currentCorrectKey = null;
    currentExplanation = '';
  };

  // Matches: "প্রশ্ন 1.", "প্রশ্ন ১:", "1.", "1)", "১.", "Q1.", "Q. 1:"
  const questionStartRe =
    /^(?:প্রশ্ন\s*[0-9০-৯]+[.:)\-]*\s*|[Qq](?:\.|uestion)?\s*[0-9]+[.:)\-]+\s*|[0-9০-৯]+[.)\-:]\s+)(.+)$/;

  // Matches single option at line start (with optional leading * marking correct)
  const singleOptionRe =
    /^(\*)?\s*\(?([A-Da-dকখগঘ])\)?[.:)\-]\s*(.+)$/;

  // Matches answer lines: "উত্তর: B", "সঠিক উত্তরঃ খ", "Ans: (B)", "Answer: B. Text"
  const answerLineRe =
    /^(?:সঠিক\s*)?(?:উত্তর|Answer|Ans|Correct(?:\s*Answer)?)\s*[:ঃ=\-]\s*\(?([A-Da-dকখগঘ])\)?(?:[.)\s].*)?$/i;

  // Matches explanation lines
  const explanationRe = /^(?:ব্যাখ্যা|Explanation|Note)\s*[:ঃ=\-]\s*(.+)$/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Check answer line
    const ansMatch = line.match(answerLineRe);
    if (ansMatch && currentStem) {
      const key = mapOptionToken(ansMatch[1]);
      if (key) currentCorrectKey = key;
      continue;
    }

    // Check explanation line
    const expMatch = line.match(explanationRe);
    if (expMatch && currentStem) {
      currentExplanation = expMatch[1].trim();
      continue;
    }

    // Check inline multiple options on the same line (e.g. "A. One  B. Two  C. Three  D. Four")
    const inlineMatches = [
      ...line.matchAll(
        /(?:^|\s)(\*)?\(?([A-Da-dকখগঘ])\)?[.:)]\s+([^]*?)(?=(?:\s+(?:\*)?\(?[A-Da-dকখগঘ]\)?[.:)]\s+)|$)/g
      ),
    ];
    if (inlineMatches.length >= 2 && currentStem) {
      for (const m of inlineMatches) {
        const key = mapOptionToken(m[2]);
        if (!key) continue;
        let optText = m[3].trim();
        const isStarred =
          Boolean(m[1]) ||
          optText.endsWith('*') ||
          optText.startsWith('*');
        optText = optText.replace(/^\*+|\*+$/g, '').trim();
        if (isStarred) currentCorrectKey = key;
        currentOptions[key] = optText;
      }
      continue;
    }

    // Check single option line
    const optMatch = line.match(singleOptionRe);
    if (optMatch && currentStem) {
      const key = mapOptionToken(optMatch[2]);
      if (key) {
        let optText = optMatch[3].trim();
        const isStarred =
          Boolean(optMatch[1]) ||
          optText.endsWith('*') ||
          optText.startsWith('*');
        optText = optText.replace(/^\*+|\*+$/g, '').trim();
        if (isStarred) currentCorrectKey = key;
        currentOptions[key] = optText;
        continue;
      }
    }

    // Check new question start
    const qMatch = line.match(questionStartRe);
    if (qMatch) {
      if (currentStem && Object.keys(currentOptions).length >= 2) {
        flushCurrent();
      } else if (currentStem && Object.keys(currentOptions).length === 0) {
        // Previous line wasn't a complete question; reset to this question
        currentStem = '';
      }
      currentStem = qMatch[1].trim();
      continue;
    }

    // Continuation line
    const optKeys = Object.keys(currentOptions) as OptionKey[];
    if (currentStem && optKeys.length === 0) {
      currentStem = `${currentStem} ${line}`;
    } else if (!currentStem) {
      // Support unnumbered question followed by A/B/C/D options
      currentStem = line;
    }
  }

  flushCurrent();
  return { questions, explicitAnswerCount };
}
