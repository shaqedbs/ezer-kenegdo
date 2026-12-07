import type {
  DafKesherQuestion,
  MultipleChoiceQuestion,
  OpenQuestion,
} from '../types/material';

export type MivdakMode = 'grade_b_10_mc' | 'grade_d_6mc_4open' | 'grade_d_20_mc';

export interface BuiltMivdak {
  mcQuestions: MultipleChoiceQuestion[];
  openQuestions: OpenQuestion[];
}

function deterministicShuffle<T>(items: T[], seedInput: number): T[] {
  const arr = [...items];
  let seed = seedInput >>> 0 || 12345;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Builds a Mivdak whose questions and correct answers match Daf Kesher 100% verbatim,
 * while shuffling question order and randomizing option positions (א-ד).
 */
export function buildMatchingMivdak(
  dafKesherQuestions: DafKesherQuestion[],
  mode: MivdakMode,
  seed = 770,
): BuiltMivdak {
  // Shuffle so order differs from Daf Kesher
  let shuffled = deterministicShuffle(dafKesherQuestions, seed);
  // Ensure order is not identical if >= 2 items
  if (
    shuffled.length >= 2 &&
    shuffled.every((q, idx) => q.question === dafKesherQuestions[idx].question)
  ) {
    shuffled = [...shuffled.slice(1), shuffled[0]];
  }

  const mcTarget =
    mode === 'grade_b_10_mc'
      ? Math.min(10, shuffled.length)
      : mode === 'grade_d_6mc_4open'
        ? Math.min(6, shuffled.length)
        : Math.min(20, shuffled.length);

  const mcSlice = shuffled.slice(0, mcTarget);
  const openSlice =
    mode === 'grade_d_6mc_4open' ? shuffled.slice(mcTarget, mcTarget + 4) : [];

  const mcQuestions: MultipleChoiceQuestion[] = mcSlice.map((item, idx) => {
    const rawOptions: Array<{ text: string; isCorrect: boolean }> = [
      { text: item.answer, isCorrect: true },
      { text: item.distractors[0], isCorrect: false },
      { text: item.distractors[1], isCorrect: false },
      { text: item.distractors[2], isCorrect: false },
    ];

    // Note: if any distractor says "תשובות א' וב' נכונות" or "כל התשובות נכונות", keep it at index 3 (ד')
    const comboIndex = rawOptions.findIndex(
      (o) =>
        !o.isCorrect &&
        (o.text.includes('תשובות') || o.text.includes('כל התשובות') || o.text.includes('אף תשובה')),
    );

    let ordered: Array<{ text: string; isCorrect: boolean }>;
    if (comboIndex !== -1) {
      const comboOpt = rawOptions[comboIndex];
      const others = deterministicShuffle(
        rawOptions.filter((_, i) => i !== comboIndex),
        seed + idx * 37,
      );
      ordered = [...others, comboOpt];
    } else {
      ordered = deterministicShuffle(rawOptions, seed + idx * 37);
    }

    const correctIndex = ordered.findIndex((o) => o.isCorrect) as
      | 0
      | 1
      | 2
      | 3;

    return {
      id: `mivdak-mc-${idx + 1}`,
      question: item.question, // 100% verbatim!
      options: [
        ordered[0].text,
        ordered[1].text,
        ordered[2].text,
        ordered[3].text,
      ],
      correctIndex,
    };
  });

  const openQuestions: OpenQuestion[] = openSlice.map((item, idx) => ({
    id: `mivdak-open-${idx + 1}`,
    question: item.question, // 100% verbatim!
    sampleAnswer: item.answer, // 100% verbatim!
    lines: 2,
  }));

  return { mcQuestions, openQuestions };
}
