import type {
  MaterialDocument,
  MaterialType,
  TargetPagesMode,
} from '../types/material';

/**
 * Standard A4 paper dimensions and printable area constants.
 * 1 mm = 3.7795275591 CSS px at 96 DPI.
 * 1 mm = 56.6929133858 twips in Word (.docx).
 */
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const A4_WIDTH_TWIPS = 11906;
export const A4_HEIGHT_TWIPS = 16838;

/**
 * With 10mm @page margins, printable A4 height is 277mm (~1046.9px at 96dpi).
 * We keep a small safety margin (270mm = ~1020px) so trailing margins or
 * browser rounding never push an empty sliver onto page 2.
 */
export const A4_SINGLE_PAGE_SAFE_HEIGHT_PX = 1018;
export const A4_TWO_PAGES_SAFE_HEIGHT_PX = 2036;

export function getDefaultTargetPages(
  materialType: MaterialType,
): TargetPagesMode {
  switch (materialType) {
    case 'worksheet':
    case 'summary':
    case 'quiz':
    case 'wordsearch':
    case 'crossword':
    case 'life_skills':
      return 1;
    case 'daf_kesher_bundle':
    case 'escape_room_print':
    case 'escape_room_digital':
    case 'games_cards':
    case 'lesson_plan':
    default:
      return 'auto';
  }
}

export function resolveTargetPages(doc: MaterialDocument): TargetPagesMode {
  return doc.printOptions.targetPages ?? getDefaultTargetPages(doc.materialType);
}

export interface DocxFitProfile {
  marginTopBottomTwips: number;
  marginLeftRightTwips: number;
  fontSizePt: number;
  lineSpacingTwips: number;
  spacingScale: number;
  logoWidthPx: number;
  logoHeightPx: number;
  openLinesCap?: number;
}

/**
 * Estimates approximate vertical "line units" of a document to tune Word (.docx)
 * margins, paragraph spacing, and font size so a 1-page A4 document never spills
 * over by a few lines onto page 2.
 */
export function estimateContentLineUnits(doc: MaterialDocument): number {
  const p = doc.payload;
  let units = 7; // header + title + subtitle

  switch (p.type) {
    case 'worksheet': {
      if (p.instructions) units += 2;
      if (p.sourceNote) units += 1;
      for (const sec of p.sections) {
        units += 2.2;
        if (sec.kind === 'word_bank_cloze') {
          units += 2.5 + sec.paragraphs.length * 2.4;
        } else if (sec.kind === 'multiple_choice') {
          const factor = doc.printOptions.twoColumns ? 0.55 : 1;
          units += sec.questions.length * 5.2 * factor;
        } else if (sec.kind === 'open_questions') {
          for (const q of sec.questions) {
            units += 1.6 + (q.lines ?? 2) * 1.4;
          }
        } else if (sec.kind === 'true_false') {
          units += sec.items.length * 1.6;
        } else if (sec.kind === 'matching') {
          units += sec.pairs.length * 1.7;
        } else if (sec.kind === 'embedded_wordsearch') {
          units += (sec.size || 10) * 1.15 + 3;
        } else if (sec.kind === 'challenge_box') {
          units += 3.5;
        }
      }
      break;
    }
    case 'summary': {
      if (p.intro) units += 2.5;
      for (const s of p.sections) {
        units += 2 + s.bullets.length * 1.5;
      }
      if (p.keyTerms.length) units += 2 + p.keyTerms.length * 1.4;
      if (p.reviewQuestions.length) units += 2 + p.reviewQuestions.length * 1.6;
      break;
    }
    case 'quiz': {
      units += 2;
      const factor = doc.printOptions.twoColumns ? 0.55 : 1;
      units += p.questions.length * 5.2 * factor;
      break;
    }
    case 'wordsearch': {
      units += 2 + (p.gridSize || 10) * 1.45 + 4;
      if (p.bonusQuestion) units += 3;
      break;
    }
    case 'crossword': {
      units += 2 + 16 + p.entries.length * 1.3;
      break;
    }
    case 'life_skills': {
      units += 3 + Math.ceil(p.shortStoryOrScenario.length / 85) * 1.2;
      units += 2 + p.valuesHighlights.length * 1.3;
      units += p.guidedQuestions.length * 4.2 + 3;
      break;
    }
    case 'daf_kesher_bundle': {
      units += 2 + p.topicHeadings.length * 4 + p.questionsWithAnswers.length * 1.6 + 3;
      break;
    }
    default:
      units += 28;
      break;
  }

  return units;
}

export function computeDocxFitProfile(doc: MaterialDocument): DocxFitProfile {
  const baseFont = doc.printOptions.fontSizePt || 12;
  const target = resolveTargetPages(doc);

  // Default comfortable A4 layout
  if (target === 'auto') {
    return {
      marginTopBottomTwips: 640,
      marginLeftRightTwips: 680,
      fontSizePt: baseFont,
      lineSpacingTwips: 268,
      spacingScale: 0.95,
      logoWidthPx: 54,
      logoHeightPx: 50,
    };
  }

  const units = estimateContentLineUnits(doc);
  const pageBudget = target === 1 ? 38 : 78;
  const ratio = units / pageBudget;

  if (ratio <= 0.88) {
    return {
      marginTopBottomTwips: 680,
      marginLeftRightTwips: 700,
      fontSizePt: baseFont,
      lineSpacingTwips: 270,
      spacingScale: 0.95,
      logoWidthPx: 56,
      logoHeightPx: 52,
    };
  }

  if (ratio <= 1.12) {
    return {
      marginTopBottomTwips: 540,
      marginLeftRightTwips: 620,
      fontSizePt: Math.max(11, baseFont - 0.5),
      lineSpacingTwips: 248,
      spacingScale: 0.75,
      logoWidthPx: 48,
      logoHeightPx: 45,
    };
  }

  if (ratio <= 1.35) {
    return {
      marginTopBottomTwips: 460,
      marginLeftRightTwips: 560,
      fontSizePt: Math.max(10.5, baseFont - 1.5),
      lineSpacingTwips: 232,
      spacingScale: 0.58,
      logoWidthPx: 44,
      logoHeightPx: 41,
      openLinesCap: target === 1 ? 2 : undefined,
    };
  }

  // Very dense content targeting 1 or 2 pages: compact mode
  return {
    marginTopBottomTwips: 400,
    marginLeftRightTwips: 500,
    fontSizePt: Math.max(10, baseFont - 2),
    lineSpacingTwips: 222,
    spacingScale: 0.48,
    logoWidthPx: 40,
    logoHeightPx: 37,
    openLinesCap: target === 1 ? 1 : 2,
  };
}
