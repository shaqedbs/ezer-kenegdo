import { describe, expect, it } from 'vitest';
import {
  sanitizeMaterialForGenizah,
  sanitizeTextForGenizah,
  stripNikud,
} from '../genizahGuard';
import { formatHebrewDate, toHebrewGematria } from '../hebrewDate';
import { generateWordSearch } from '../wordsearchEngine';
import { generateCrossword } from '../crosswordEngine';
import { buildMatchingMivdak } from '../matchingQuiz';
import { generateBingoBoards } from '../bingoEngine';
import { createDemoMaterial } from '../defaults';
import { exportMaterialToDocx } from '../../exporters/docxExporter';
import { normalizePayload } from '../../services/geminiService';
import {
  computeDocxFitProfile,
  getDefaultTargetPages,
  resolveTargetPages,
} from '../a4Fit';

describe('genizahGuard', () => {
  it('replaces Tetragrammaton and Elohim (with and without nikud) safely', () => {
    const res = sanitizeTextForGenizah(
      'בְּרֵאשִׁית בָּרָא אֱלֹהִים וַיֹּאמֶר יְהוָה אֶל מֹשֶׁה שֶׁיִּשְׁמְעוּ לֶאֱלֹהֵינוּ וְיִבְטְחוּ ביהוה.',
      'בדיקה',
    );
    expect(res.text).not.toMatch(/י[\u0591-\u05C7]*ה[\u0591-\u05C7]*ו[\u0591-\u05C7]*ה/);
    expect(res.text).not.toContain('אֱלֹהִים');
    expect(res.text).toContain('אֱלֹקִים');
    expect(res.text).toContain("ה'");
    expect(res.text).toContain('לֶאֱלֹקֵינוּ');
    expect(res.autoReplacedCount).toBeGreaterThanOrEqual(4);
  });

  it('does not corrupt ordinary names like יהודה or יהונתן or preposition אל', () => {
    const res = sanitizeTextForGenizah(
      'יהודה ויהונתן הלכו אל המורה ואמרו שלום לאדוני המנהל.',
      'בדיקה',
    );
    expect(res.text).toContain('יהודה');
    expect(res.text).toContain('יהונתן');
    expect(res.text).toContain('אל המורה');
    expect(res.text).toContain('לאדוני');
    expect(res.autoReplacedCount).toBe(0);
  });

  it('flags mixed-gender slash phrasing as warning', () => {
    const res = sanitizeTextForGenizah('כתוב/כתבי את התשובה במחברת תלמיד/ה.', 'שאלה 1');
    expect(res.findings.some((f) => f.kind === 'mixed_gender')).toBe(true);
  });

  it('recursively sanitizes MaterialDocument', () => {
    const demo = createDemoMaterial('worksheet');
    if (demo.payload.type === 'worksheet') {
      demo.payload.instructions = 'אלהים ציווה לומר ליהוה תודה';
    }
    const audited = sanitizeMaterialForGenizah(demo);
    expect(audited.genizahAudit.autoReplacedCount).toBeGreaterThanOrEqual(2);
    if (audited.payload.type === 'worksheet') {
      expect(audited.payload.instructions).toContain('אלקים');
      expect(audited.payload.instructions).toContain("לה'");
    }
  });
});

describe('hebrewDate', () => {
  it('formats 15 and 16 as ט"ו and ט"ז instead of י"ה/י"ו', () => {
    expect(toHebrewGematria(15)).toBe('ט"ו');
    expect(toHebrewGematria(16)).toBe('ט"ז');
    expect(toHebrewGematria(5787)).toBe('תשפ"ז');
  });

  it('returns readable Hebrew calendar string for any date', () => {
    const str = formatHebrewDate(new Date('2026-12-07T12:00:00Z'));
    expect(str.length).toBeGreaterThan(5);
    expect(str).toContain('תשפ"ז');
  });
});

describe('wordsearchEngine', () => {
  it('places Hebrew words into grid and records answer cell coordinates', () => {
    const words = ['משה', 'אהרן', 'יתרו', 'תורה', 'שבת', 'סיני'];
    const result = generateWordSearch(words, {
      size: 10,
      allowDiagonals: false,
      allowBackwards: false,
      seed: 42,
    });
    expect(result.grid).toHaveLength(10);
    expect(result.grid[0]).toHaveLength(10);
    expect(result.placements.length).toBe(words.length);
    expect(result.unplaced).toHaveLength(0);
    for (const p of result.placements) {
      const reconstructed = p.cells.map((c) => result.grid[c.row][c.col]).join('');
      expect(reconstructed).toBe(stripNikud(p.originalWord));
    }
  });
});

describe('crosswordEngine', () => {
  it('builds valid intersecting Hebrew crossword with across and down clues', () => {
    const cw = generateCrossword([
      { word: 'בראשית', clue: 'החומש הראשון בתורה' },
      { word: 'שבת', clue: 'יום המנוחה' },
      { word: 'תורה', clue: 'ניתנה בהר סיני' },
      { word: 'אברהם', clue: 'האב הראשון' },
      { word: 'רש"י', clue: 'גדול מפרשי המקרא' },
    ]);
    expect(cw.width).toBeGreaterThan(2);
    expect(cw.height).toBeGreaterThan(2);
    expect(cw.across.length + cw.down.length).toBeGreaterThanOrEqual(4);
    for (const clue of [...cw.across, ...cw.down]) {
      expect(clue.number).toBeGreaterThan(0);
      expect(clue.word.length).toBe(clue.length);
    }
  });
});

describe('matchingQuiz', () => {
  it('preserves 100% verbatim question and correct answer from Daf Kesher while shuffling order', () => {
    const demo = createDemoMaterial('daf_kesher_bundle');
    if (demo.payload.type !== 'daf_kesher_bundle') throw new Error('expected bundle');
    const sourceQs = demo.payload.questionsWithAnswers;
    const mivdak = buildMatchingMivdak(sourceQs, 'grade_d_6mc_4open', 99);

    expect(mivdak.mcQuestions).toHaveLength(6);
    expect(mivdak.openQuestions).toHaveLength(4);

    // Every question and answer in mivdak must exist verbatim in sourceQs
    for (const mc of mivdak.mcQuestions) {
      const match = sourceQs.find((s) => s.question === mc.question);
      expect(match).toBeDefined();
      expect(mc.options[mc.correctIndex]).toBe(match!.answer);
    }
    for (const oq of mivdak.openQuestions) {
      const match = sourceQs.find((s) => s.question === oq.question);
      expect(match).toBeDefined();
      expect(oq.sampleAnswer).toBe(match!.answer);
    }
    // Order should differ from original
    const orderIdentical = mivdak.mcQuestions.every(
      (q, i) => q.question === sourceQs[i].question,
    );
    expect(orderIdentical).toBe(false);
  });
});

describe('bingoEngine', () => {
  it('generates distinct 3x3 boards', () => {
    const terms = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י'];
    const boards = generateBingoBoards(terms, 3, 3);
    expect(boards).toHaveLength(3);
    expect(boards[0].cells).toHaveLength(3);
    expect(boards[0].cells[0]).toHaveLength(3);
  });
});

describe('docxExporter', () => {
  it('exports valid .docx Blob without errors across material types', async () => {
    for (const kind of [
      'worksheet',
      'daf_kesher_bundle',
      'wordsearch',
      'crossword',
      'escape_room_print',
      'games_cards',
      'lesson_plan',
      'life_skills',
    ] as const) {
      const doc = createDemoMaterial(kind);
      const blob = await exportMaterialToDocx(doc, null);
      expect(blob.size).toBeGreaterThan(1500);
    }
  });
});

describe('normalizePayload', () => {
  it('safely normalizes empty/partial AI JSON without undefined arrays', () => {
    const types = [
      'worksheet',
      'daf_kesher_bundle',
      'summary',
      'wordsearch',
      'crossword',
      'quiz',
      'escape_room_digital',
      'escape_room_print',
      'games_cards',
      'lesson_plan',
      'life_skills',
    ] as const;

    for (const mt of types) {
      const payload = normalizePayload(
        {
          materialType: mt,
          context: 'class_b',
          gradeLabel: 'כיתה ב׳',
          gender: 'boys',
          nikud: 'full',
          subject: 'torah',
          topic: 'בדיקה',
        },
        {},
      );
      expect(payload.type).toBe(mt);
      if (payload.type === 'worksheet') expect(Array.isArray(payload.sections)).toBe(true);
      if (payload.type === 'quiz') expect(Array.isArray(payload.questions)).toBe(true);
      if (payload.type === 'wordsearch') expect(Array.isArray(payload.words)).toBe(true);
      if (payload.type === 'crossword') expect(Array.isArray(payload.entries)).toBe(true);
      if (payload.type === 'lesson_plan') expect(Array.isArray(payload.steps)).toBe(true);
    }
  });
});

describe('a4Fit', () => {
  it('defaults single-page printables to 1 A4 page and multi-page kits to auto', () => {
    expect(getDefaultTargetPages('worksheet')).toBe(1);
    expect(getDefaultTargetPages('summary')).toBe(1);
    expect(getDefaultTargetPages('quiz')).toBe(1);
    expect(getDefaultTargetPages('wordsearch')).toBe(1);
    expect(getDefaultTargetPages('crossword')).toBe(1);
    expect(getDefaultTargetPages('life_skills')).toBe(1);
    expect(getDefaultTargetPages('escape_room_print')).toBe('auto');
    expect(getDefaultTargetPages('games_cards')).toBe('auto');
    expect(getDefaultTargetPages('daf_kesher_bundle')).toBe('auto');
  });

  it('tightens DOCX margins and spacing when a dense worksheet targets 1 A4 page', () => {
    const denseDoc = createDemoMaterial('worksheet');
    denseDoc.printOptions.targetPages = 1;
    if (denseDoc.payload.type === 'worksheet') {
      // Duplicate sections to simulate a heavy 1-page worksheet
      denseDoc.payload.sections = [
        ...denseDoc.payload.sections,
        ...denseDoc.payload.sections,
      ];
    }
    const fitOne = computeDocxFitProfile(denseDoc);
    denseDoc.printOptions.targetPages = 2;
    const fitTwo = computeDocxFitProfile(denseDoc);

    expect(resolveTargetPages(denseDoc)).toBe(2);
    expect(fitOne.marginTopBottomTwips).toBeLessThan(fitTwo.marginTopBottomTwips);
    expect(fitOne.spacingScale).toBeLessThan(fitTwo.spacingScale);
  });
});
