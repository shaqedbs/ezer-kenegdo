import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type FileChild,
  type ISectionOptions,
} from 'docx';
import type {
  DafKesherBundleData,
  EscapeRoomData,
  GamesCardsData,
  LessonPlanData,
  LifeSkillsData,
  MaterialDocument,
  QuizData,
  SummaryData,
  WordSearchData,
  WorksheetData,
  CrosswordData,
} from '../types/material';
import { generateWordSearch } from '../core/wordsearchEngine';
import { generateCrossword } from '../core/crosswordEngine';
import { generateBingoBoards } from '../core/bingoEngine';
import { buildMatchingMivdak } from '../core/matchingQuiz';
import {
  A4_HEIGHT_TWIPS,
  A4_WIDTH_TWIPS,
  computeDocxFitProfile,
  type DocxFitProfile,
} from '../core/a4Fit';

const HEB_LETTERS = ['א', 'ב', 'ג', 'ד'];

let activeFitProfile: DocxFitProfile | null = null;

async function loadLogoBytes(): Promise<Uint8Array | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const base = import.meta.env?.BASE_URL || '/ezer-kenegdo/';
    const url = `${base.replace(/\/$/, '')}/logo-orot-rashi.png`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function rtlRun(
  text: string,
  opts: {
    sizePt?: number;
    bold?: boolean;
    color?: string;
    italics?: boolean;
  } = {},
): TextRun {
  const halfPoints = Math.round((opts.sizePt ?? 12) * 2);
  return new TextRun({
    text,
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color ?? '111827',
    size: halfPoints,
    font: {
      name: 'David',
      cs: 'David',
      ascii: 'David',
      hAnsi: 'David',
    },
    rightToLeft: true,
  });
}

function rtlParagraph(
  children: TextRun[],
  opts: {
    alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
    spacingBefore?: number;
    spacingAfter?: number;
    line?: number;
    pageBreakBefore?: boolean;
  } = {},
): Paragraph {
  const scale = activeFitProfile?.spacingScale ?? 1;
  const defaultLine = activeFitProfile?.lineSpacingTwips ?? 276;
  return new Paragraph({
    children,
    bidirectional: true,
    alignment: opts.alignment ?? AlignmentType.RIGHT,
    pageBreakBefore: opts.pageBreakBefore,
    spacing: {
      before: Math.round((opts.spacingBefore ?? 40) * scale),
      after: Math.round((opts.spacingAfter ?? 90) * scale),
      line: opts.line ?? defaultLine,
    },
  });
}

function buildPageBorder(doc: MaterialDocument) {
  if (doc.printOptions.borderStyle === 'none') return undefined;
  const color =
    doc.printOptions.colorMode === 'bw'
      ? '000000'
      : doc.printOptions.borderStyle === 'classic_trees'
        ? '1F4D2E'
        : '14294B';
  const style =
    doc.printOptions.borderStyle === 'classic_trees'
      ? BorderStyle.DOUBLE
      : BorderStyle.SINGLE;
  const side = { style, size: 12, space: 18, color };
  return {
    pageBorders: {
      display: 'allPages' as const,
      offsetFrom: 'page' as const,
    },
    pageBorderTop: side,
    pageBorderBottom: side,
    pageBorderLeft: side,
    pageBorderRight: side,
  };
}

function buildTopHeaderTable(
  doc: MaterialDocument,
  logoBytes: Uint8Array | null,
  customLabel?: string,
): Table {
  const isGirls = doc.gender === 'girls';
  const studentPrompt = isGirls
    ? 'שֵׁם הַתַּלְמִידָה: _______________________'
    : 'שֵׁם הַתַּלְמִיד: _______________________';

  const centerParagraphs: Paragraph[] = [
    rtlParagraph(
      [rtlRun(customLabel || studentPrompt, { sizePt: 12, bold: true })],
      { alignment: AlignmentType.CENTER, spacingBefore: 0, spacingAfter: 30 },
    ),
  ];

  if (doc.printOptions.showChavruta) {
    centerParagraphs.push(
      rtlParagraph(
        [
          rtlRun('שֵׁם הַחַבְרוּתָא: _____________________', {
            sizePt: 11,
            bold: true,
          }),
        ],
        { alignment: AlignmentType.CENTER, spacingBefore: 0, spacingAfter: 0 },
      ),
    );
  }

  const rightParagraphs: Paragraph[] = [
    rtlParagraph([rtlRun('בס"ד', { sizePt: 13, bold: true })], {
      alignment: AlignmentType.RIGHT,
      spacingBefore: 0,
      spacingAfter: 20,
    }),
  ];

  if (doc.printOptions.showHebrewDate && doc.hebrewDateStr) {
    rightParagraphs.push(
      rtlParagraph(
        [rtlRun(doc.hebrewDateStr, { sizePt: 10, color: '475569' })],
        { alignment: AlignmentType.RIGHT, spacingBefore: 0, spacingAfter: 0 },
      ),
    );
  }

  const leftParagraph = logoBytes
    ? new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            type: 'png',
            data: logoBytes,
            transformation: {
              width: activeFitProfile?.logoWidthPx ?? 56,
              height: activeFitProfile?.logoHeightPx ?? 52,
            },
          }),
        ],
      })
    : rtlParagraph(
        [rtlRun('אורות רש"י', { sizePt: 11, bold: true })],
        { alignment: AlignmentType.LEFT, spacingBefore: 0, spacingAfter: 0 },
      );

  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const bottomBorder = {
    style: BorderStyle.SINGLE,
    size: 12,
    color: doc.printOptions.colorMode === 'bw' ? '000000' : '14294B',
  };

  return new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
      bottom: bottomBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            children: rightParagraphs,
          }),
          new TableCell({
            width: { size: 56, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            children: centerParagraphs,
          }),
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            children: [leftParagraph],
          }),
        ],
      }),
    ],
  });
}

function buildTitleBlock(
  title: string,
  subtitle: string,
  colorMode: 'color' | 'bw',
): FileChild[] {
  const accentColor = colorMode === 'bw' ? '000000' : '14294B';
  const mutedColor = colorMode === 'bw' ? '000000' : '475569';
  return [
    rtlParagraph([rtlRun(title, { sizePt: 18, bold: true, color: accentColor })], {
      alignment: AlignmentType.CENTER,
      spacingBefore: 140,
      spacingAfter: 40,
    }),
    rtlParagraph([rtlRun(subtitle, { sizePt: 11, bold: true, color: mutedColor })], {
      alignment: AlignmentType.CENTER,
      spacingBefore: 0,
      spacingAfter: 160,
    }),
  ];
}

function renderWorksheetContent(
  data: WorksheetData,
  doc: MaterialDocument,
  answerKeyOut: Paragraph[],
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const bw = doc.printOptions.colorMode === 'bw';
  const items: FileChild[] = [];

  if (data.instructions) {
    items.push(
      rtlParagraph([rtlRun(data.instructions, { sizePt: fs, bold: true })], {
        spacingAfter: 120,
      }),
    );
  }

  for (const sec of data.sections) {
    items.push(
      rtlParagraph(
        [
          rtlRun(sec.title, {
            sizePt: fs + 1,
            bold: true,
            color: bw ? '000000' : '14294B',
          }),
        ],
        { spacingBefore: 160, spacingAfter: 80 },
      ),
    );

    if (sec.kind === 'word_bank_cloze') {
      items.push(
        new Table({
          visuallyRightToLeft: true,
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  shading: {
                    type: ShadingType.CLEAR,
                    fill: bw ? 'F3F4F6' : 'FBF4E4',
                  },
                  children: [
                    rtlParagraph(
                      [
                        rtlRun(
                          `תַּרְמִילוֹן: ${sec.wordBank.join('  •  ')}`,
                          { sizePt: fs, bold: true },
                        ),
                      ],
                      { alignment: AlignmentType.CENTER, spacingBefore: 40, spacingAfter: 40 },
                    ),
                  ],
                }),
              ],
            }),
          ],
        }),
      );
      for (const p of sec.paragraphs) {
        items.push(rtlParagraph([rtlRun(p, { sizePt: fs })], { spacingBefore: 80 }));
      }
      answerKeyOut.push(
        rtlParagraph([
          rtlRun(`${sec.title}: ${sec.answers.join(', ')}`, { sizePt: 11 }),
        ]),
      );
    } else if (sec.kind === 'multiple_choice') {
      sec.questions.forEach((q, idx) => {
        items.push(
          rtlParagraph(
            [rtlRun(`${idx + 1}. ${q.question}`, { sizePt: fs, bold: true })],
            { spacingBefore: 100, spacingAfter: 40 },
          ),
        );
        q.options.forEach((opt, oi) => {
          items.push(
            rtlParagraph(
              [rtlRun(`   ${HEB_LETTERS[oi]}. ${opt}`, { sizePt: fs })],
              { spacingBefore: 10, spacingAfter: 30 },
            ),
          );
        });
        answerKeyOut.push(
          rtlParagraph([
            rtlRun(
              `${idx + 1}. ${HEB_LETTERS[q.correctIndex]} — ${q.options[q.correctIndex]}`,
              { sizePt: 11 },
            ),
          ]),
        );
      });
    } else if (sec.kind === 'open_questions') {
      sec.questions.forEach((q, idx) => {
        items.push(
          rtlParagraph(
            [rtlRun(`${idx + 1}. ${q.question}`, { sizePt: fs, bold: true })],
            { spacingBefore: 100, spacingAfter: 40 },
          ),
        );
        const lines = q.lines ?? 2;
        for (let l = 0; l < lines; l++) {
          items.push(
            rtlParagraph(
              [
                rtlRun(
                  '________________________________________________________________________',
                  { sizePt: fs, color: '475569' },
                ),
              ],
              { spacingBefore: 30, spacingAfter: 40 },
            ),
          );
        }
        answerKeyOut.push(
          rtlParagraph([
            rtlRun(`שאלה פתוחה ${idx + 1}: ${q.sampleAnswer}`, { sizePt: 11 }),
          ]),
        );
      });
    } else if (sec.kind === 'true_false') {
      sec.items.forEach((it, idx) => {
        items.push(
          rtlParagraph(
            [
              rtlRun(
                `${idx + 1}. ${it.statement}   [ נָכוֹן / לֹא נָכוֹן ]`,
                { sizePt: fs },
              ),
            ],
            { spacingAfter: 60 },
          ),
        );
        answerKeyOut.push(
          rtlParagraph([
            rtlRun(
              `${idx + 1}. ${it.isTrue ? 'נכון' : 'לא נכון'}${it.correction ? ` (${it.correction})` : ''}`,
              { sizePt: 11 },
            ),
          ]),
        );
      });
    } else if (sec.kind === 'matching') {
      const rows = sec.pairs.map(
        (pair) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                children: [rtlParagraph([rtlRun(pair.rightItem, { sizePt: fs })])],
              }),
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                children: [rtlParagraph([rtlRun(pair.leftItem, { sizePt: fs })])],
              }),
            ],
          }),
      );
      items.push(
        new Table({
          visuallyRightToLeft: true,
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows,
        }),
      );
    } else if (sec.kind === 'embedded_wordsearch') {
      const ws = generateWordSearch(sec.words, {
        size: sec.size,
        allowDiagonals: sec.allowDiagonals,
        allowBackwards: false,
        seed: 77,
      });
      items.push(buildWordSearchTable(ws.grid, fs));
      items.push(
        rtlParagraph(
          [rtlRun(`מִלִּים לְחִפּוּשׂ: ${sec.words.join('  •  ')}`, { sizePt: fs, bold: true })],
          { alignment: AlignmentType.CENTER, spacingBefore: 80 },
        ),
      );
    } else if (sec.kind === 'challenge_box') {
      items.push(
        rtlParagraph([rtlRun(`★ ${sec.prompt}`, { sizePt: fs, bold: true })]),
      );
      items.push(
        rtlParagraph([
          rtlRun(
            '________________________________________________________________________',
            { sizePt: fs },
          ),
        ]),
      );
      answerKeyOut.push(
        rtlParagraph([rtlRun(`אתגר: ${sec.sampleAnswer}`, { sizePt: 11 })]),
      );
    }
  }

  return items;
}

function buildWordSearchTable(grid: string[][], fs: number): Table {
  return new Table({
    visuallyRightToLeft: true,
    alignment: AlignmentType.CENTER,
    rows: grid.map(
      (row) =>
        new TableRow({
          children: row.map(
            (letter) =>
              new TableCell({
                width: { size: 440, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  rtlParagraph([rtlRun(letter, { sizePt: fs, bold: true })], {
                    alignment: AlignmentType.CENTER,
                    spacingBefore: 25,
                    spacingAfter: 25,
                    line: 240,
                  }),
                ],
              }),
          ),
        }),
    ),
  });
}

function renderWordSearchDoc(
  data: WordSearchData,
  doc: MaterialDocument,
  answerKeyOut: Paragraph[],
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const ws = generateWordSearch(data.words, {
    size: data.gridSize,
    allowDiagonals: data.allowDiagonals,
    allowBackwards: data.allowBackwards,
    seed: 120,
  });

  const children: FileChild[] = [
    rtlParagraph([rtlRun(data.instructions, { sizePt: fs, bold: true })]),
    buildWordSearchTable(ws.grid, fs),
    rtlParagraph(
      [
        rtlRun(`מַחְסַן מִלִּים (${data.words.length}): `, {
          sizePt: fs,
          bold: true,
        }),
        rtlRun(data.words.join('   •   '), { sizePt: fs }),
      ],
      { alignment: AlignmentType.CENTER, spacingBefore: 140 },
    ),
  ];

  if (data.bonusQuestion) {
    children.push(
      rtlParagraph([rtlRun(data.bonusQuestion, { sizePt: fs, bold: true })], {
        spacingBefore: 140,
      }),
      rtlParagraph([
        rtlRun('___________________________________________________________', {
          sizePt: fs,
        }),
      ]),
    );
    if (data.bonusAnswer) {
      answerKeyOut.push(
        rtlParagraph([rtlRun(`תשובת בונוס: ${data.bonusAnswer}`, { sizePt: 11 })]),
      );
    }
  }

  answerKeyOut.push(
    rtlParagraph([
      rtlRun(
        `מיקומי מילים: ${ws.placements.map((p) => `${p.originalWord} (שורה ${p.row + 1}, עמודה ${p.col + 1})`).join(' | ')}`,
        { sizePt: 10 },
      ),
    ]),
  );

  return children;
}

function renderCrosswordDoc(
  data: CrosswordData,
  doc: MaterialDocument,
  answerKeyOut: Paragraph[],
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const cw = generateCrossword(data.entries);
  const bw = doc.printOptions.colorMode === 'bw';

  const table = new Table({
    visuallyRightToLeft: true,
    alignment: AlignmentType.CENTER,
    rows: cw.grid.map(
      (row) =>
        new TableRow({
          children: row.map(
            (cell) =>
              new TableCell({
                width: { size: 460, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                shading:
                  cell.letter === null
                    ? {
                        type: ShadingType.CLEAR,
                        fill: bw ? '111111' : '1E293B',
                      }
                    : undefined,
                children: [
                  rtlParagraph(
                    [
                      rtlRun(cell.number ? String(cell.number) : '', {
                        sizePt: 8,
                        bold: true,
                        color: '334155',
                      }),
                    ],
                    {
                      alignment: AlignmentType.RIGHT,
                      spacingBefore: 20,
                      spacingAfter: 40,
                      line: 220,
                    },
                  ),
                ],
              }),
          ),
        }),
    ),
  });

  const children: FileChild[] = [
    rtlParagraph([rtlRun(data.instructions, { sizePt: fs, bold: true })]),
    table,
    rtlParagraph(
      [rtlRun('מְאֻזָּן (מִיָּמִין לִשְׂמֹאל):', { sizePt: fs + 1, bold: true })],
      { spacingBefore: 160, spacingAfter: 60 },
    ),
    ...cw.across.map((c) =>
      rtlParagraph([
        rtlRun(`${c.number}. ${c.clue} (${c.length} אותיות)`, { sizePt: fs }),
      ]),
    ),
    rtlParagraph(
      [rtlRun('מְאֻנָּךְ (מִלְמַעְלָה לְמַטָּה):', { sizePt: fs + 1, bold: true })],
      { spacingBefore: 140, spacingAfter: 60 },
    ),
    ...cw.down.map((c) =>
      rtlParagraph([
        rtlRun(`${c.number}. ${c.clue} (${c.length} אותיות)`, { sizePt: fs }),
      ]),
    ),
  ];

  answerKeyOut.push(
    rtlParagraph([
      rtlRun(
        `מאוזן: ${cw.across.map((c) => `${c.number}. ${c.originalWord}`).join(' | ')}`,
        { sizePt: 11 },
      ),
    ]),
    rtlParagraph([
      rtlRun(
        `מאונך: ${cw.down.map((c) => `${c.number}. ${c.originalWord}`).join(' | ')}`,
        { sizePt: 11 },
      ),
    ]),
  );

  return children;
}

function renderSummaryDoc(data: SummaryData, doc: MaterialDocument): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const items: FileChild[] = [];
  if (data.intro) {
    items.push(rtlParagraph([rtlRun(data.intro, { sizePt: fs })]));
  }
  for (const sec of data.sections) {
    items.push(
      rtlParagraph(
        [rtlRun(sec.heading, { sizePt: fs + 1, bold: true, color: '14294B' })],
        { spacingBefore: 140, spacingAfter: 60 },
      ),
    );
    for (const b of sec.bullets) {
      items.push(rtlParagraph([rtlRun(`• ${b}`, { sizePt: fs })], { spacingAfter: 50 }));
    }
  }
  if (data.keyTerms.length > 0) {
    items.push(
      rtlParagraph(
        [rtlRun('מֻשָּׂגִים חֲשׁוּבִים:', { sizePt: fs + 1, bold: true })],
        { spacingBefore: 140 },
      ),
      ...data.keyTerms.map((t) =>
        rtlParagraph([
          rtlRun(`${t.term}: `, { sizePt: fs, bold: true }),
          rtlRun(t.definition, { sizePt: fs }),
        ]),
      ),
    );
  }
  if (data.reviewQuestions.length > 0) {
    items.push(
      rtlParagraph(
        [rtlRun('שְׁאֵלוֹת חֲזָרָה:', { sizePt: fs + 1, bold: true })],
        { spacingBefore: 140 },
      ),
      ...data.reviewQuestions.map((rq, idx) =>
        rtlParagraph([
          rtlRun(`${idx + 1}. ${rq.question} `, { sizePt: fs, bold: true }),
          rtlRun(`(${rq.answer})`, { sizePt: fs }),
        ]),
      ),
    );
  }
  return items;
}

function renderDafKesherSectionChildren(
  data: DafKesherBundleData,
  doc: MaterialDocument,
  logoBytes: Uint8Array | null,
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const children: FileChild[] = [
    buildTopHeaderTable(
      doc,
      logoBytes,
      `דַּף קֶשֶׁר לְהוֹרִים — ${data.parashaName}`,
    ),
    ...buildTitleBlock(data.parashaName, doc.subtitle, doc.printOptions.colorMode),
    rtlParagraph([rtlRun(data.openingNote, { sizePt: fs })], { spacingAfter: 100 }),
  ];

  for (const sec of data.topicHeadings) {
    children.push(
      rtlParagraph([rtlRun(sec.heading, { sizePt: fs + 1, bold: true })], {
        spacingBefore: 120,
        spacingAfter: 40,
      }),
    );
    for (const b of sec.bullets) {
      children.push(
        rtlParagraph([rtlRun(`• ${b}`, { sizePt: fs })], { spacingAfter: 40 }),
      );
    }
  }

  if (data.isNaviExam && data.naviExamNote) {
    children.push(
      rtlParagraph(
        [rtlRun(data.naviExamNote, { sizePt: fs + 1, bold: true })],
        { spacingBefore: 140 },
      ),
    );
  } else {
    children.push(
      rtlParagraph(
        [rtlRun('שְׁאֵלוֹת חֲזָרָה לַמִּבְדָּק:', { sizePt: fs + 1, bold: true })],
        { spacingBefore: 120, spacingAfter: 60 },
      ),
      ...data.questionsWithAnswers.map((q, idx) =>
        rtlParagraph([
          rtlRun(`${idx + 1}. ${q.question} `, { sizePt: fs, bold: true }),
          rtlRun(`(${q.answer})`, { sizePt: fs }),
        ]),
      ),
    );
  }

  children.push(
    rtlParagraph(
      [
        rtlRun(
          'חֲתִימַת הוֹרִים: _________________   שַׁבָּת שָׁלוֹם וּמְבֹרֶכֶת!',
          { sizePt: fs, bold: true },
        ),
      ],
      { alignment: AlignmentType.CENTER, spacingBefore: 160 },
    ),
  );

  return children;
}

function renderMivdakSectionChildren(
  data: DafKesherBundleData,
  doc: MaterialDocument,
  logoBytes: Uint8Array | null,
): { children: FileChild[]; answerKey: Paragraph[] } {
  const fs = doc.printOptions.fontSizePt;
  const mivdak =
    data.mivdakMcQuestions.length > 0
      ? {
          mcQuestions: data.mivdakMcQuestions,
          openQuestions: data.mivdakOpenQuestions,
        }
      : buildMatchingMivdak(
          data.questionsWithAnswers,
          data.gradeTarget === 'class_b'
            ? 'grade_b_10_mc'
            : 'grade_d_6mc_4open',
        );

  const children: FileChild[] = [
    buildTopHeaderTable(doc, logoBytes),
    ...buildTitleBlock(
      data.mivdakTitle,
      data.mivdakSubtitle,
      doc.printOptions.colorMode,
    ),
  ];

  const answerKey: Paragraph[] = [];
  let qNum = 1;

  for (const q of mivdak.mcQuestions) {
    children.push(
      rtlParagraph(
        [rtlRun(`${qNum}. ${q.question}`, { sizePt: fs, bold: true })],
        { spacingBefore: 80, spacingAfter: 30 },
      ),
    );
    q.options.forEach((opt, oi) => {
      children.push(
        rtlParagraph(
          [rtlRun(`   ${HEB_LETTERS[oi]}. ${opt}`, { sizePt: fs })],
          { spacingBefore: 10, spacingAfter: 25 },
        ),
      );
    });
    answerKey.push(
      rtlParagraph([
        rtlRun(
          `${qNum}. ${HEB_LETTERS[q.correctIndex]} — ${q.options[q.correctIndex]}`,
          { sizePt: 11 },
        ),
      ]),
    );
    qNum += 1;
  }

  for (const oq of mivdak.openQuestions) {
    children.push(
      rtlParagraph(
        [rtlRun(`${qNum}. ${oq.question}`, { sizePt: fs, bold: true })],
        { spacingBefore: 100, spacingAfter: 30 },
      ),
      rtlParagraph([
        rtlRun('_____________________________________________________', {
          sizePt: fs,
        }),
      ]),
      rtlParagraph([
        rtlRun('_____________________________________________________', {
          sizePt: fs,
        }),
      ]),
    );
    answerKey.push(
      rtlParagraph([
        rtlRun(`${qNum}. ${oq.sampleAnswer}`, { sizePt: 11 }),
      ]),
    );
    qNum += 1;
  }

  return { children, answerKey };
}

function renderEscapeRoomPrintDoc(
  data: EscapeRoomData,
  doc: MaterialDocument,
  answerKeyOut: Paragraph[],
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const children: FileChild[] = [
    rtlParagraph([rtlRun(data.backstory, { sizePt: fs })]),
    rtlParagraph(
      [rtlRun('דַּרְכּוֹן בַּלָּשׁ — מַעֲקָב הַצְּפָנִים', { sizePt: fs + 2, bold: true })],
      { alignment: AlignmentType.CENTER, spacingBefore: 140 },
    ),
    new Table({
      visuallyRightToLeft: true,
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: data.stations.map(
            (st) =>
              new TableCell({
                children: [
                  rtlParagraph(
                    [rtlRun(`תחנה ${st.roomNumber}`, { sizePt: fs, bold: true })],
                    { alignment: AlignmentType.CENTER },
                  ),
                  rtlParagraph([rtlRun('________', { sizePt: fs })], {
                    alignment: AlignmentType.CENTER,
                  }),
                ],
              }),
          ),
        }),
      ],
    }),
  ];

  for (const st of data.stations) {
    children.push(
      rtlParagraph([new TextRun({ text: '' }), new PageBreak()]),
      rtlParagraph(
        [rtlRun(st.title, { sizePt: fs + 3, bold: true, color: '14294B' })],
        { alignment: AlignmentType.CENTER },
      ),
      rtlParagraph([rtlRun(st.storyIntro, { sizePt: fs })]),
      rtlParagraph([rtlRun(st.question, { sizePt: fs + 1, bold: true })]),
    );
    if (st.options?.length) {
      st.options.forEach((opt, i) => {
        children.push(
          rtlParagraph([rtlRun(`   ${HEB_LETTERS[i] ?? i + 1}. ${opt}`, { sizePt: fs })]),
        );
      });
    }
    children.push(
      rtlParagraph([rtlRun(`רֶמֶז עָדִין: ${st.hint1}`, { sizePt: fs - 1, italics: true })]),
    );
    answerKeyOut.push(
      rtlParagraph([
        rtlRun(
          `תחנה ${st.roomNumber}: תשובה = ${st.correctAnswer} | קוד = ${st.codeDigitOrWord} (${st.explanation})`,
          { sizePt: 11 },
        ),
      ]),
    );
  }

  answerKeyOut.push(
    rtlParagraph([
      rtlRun(`קוד כספת סופי: ${data.finalVaultCode}`, { sizePt: 12, bold: true }),
    ]),
  );

  return children;
}

function renderGamesCardsDoc(
  data: GamesCardsData,
  doc: MaterialDocument,
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const children: FileChild[] = [
    rtlParagraph([rtlRun(data.instructions, { sizePt: fs, bold: true })]),
  ];

  if (data.gameSubType === 'bingo' && data.bingoTerms?.length) {
    const boards = generateBingoBoards(
      data.bingoTerms.map((t) => t.term),
      data.bingoBoardsCount ?? 4,
      3,
    );
    for (const board of boards) {
      children.push(
        rtlParagraph(
          [rtlRun(`לוּחַ בִּינְגוֹ #${board.boardNumber}`, { sizePt: fs, bold: true })],
          { alignment: AlignmentType.CENTER, spacingBefore: 140 },
        ),
        new Table({
          visuallyRightToLeft: true,
          width: { size: 90, type: WidthType.PERCENTAGE },
          alignment: AlignmentType.CENTER,
          rows: board.cells.map(
            (row) =>
              new TableRow({
                children: row.map(
                  (cell) =>
                    new TableCell({
                      verticalAlign: VerticalAlign.CENTER,
                      children: [
                        rtlParagraph(
                          [rtlRun(cell, { sizePt: fs, bold: true })],
                          { alignment: AlignmentType.CENTER, spacingBefore: 160, spacingAfter: 160 },
                        ),
                      ],
                    }),
                ),
              }),
          ),
        }),
      );
    }
    children.push(
      rtlParagraph(
        [rtlRun('דַּף הַקְרָאָה לַמּוֹרֶה:', { sizePt: fs + 1, bold: true })],
        { pageBreakBefore: true },
      ),
      ...data.bingoTerms.map((t, i) =>
        rtlParagraph([
          rtlRun(`${i + 1}. ${t.clue} ← `, { sizePt: fs }),
          rtlRun(t.term, { sizePt: fs, bold: true }),
        ]),
      ),
    );
  } else if (data.gameSubType === 'memory' && data.memoryPairs?.length) {
    const rows = data.memoryPairs.map(
      (p) =>
        new TableRow({
          children: [
            new TableCell({
              children: [
                rtlParagraph([rtlRun(p.cardA, { sizePt: fs, bold: true })], {
                  alignment: AlignmentType.CENTER,
                  spacingBefore: 120,
                  spacingAfter: 120,
                }),
              ],
            }),
            new TableCell({
              children: [
                rtlParagraph([rtlRun(p.cardB, { sizePt: fs })], {
                  alignment: AlignmentType.CENTER,
                  spacingBefore: 120,
                  spacingAfter: 120,
                }),
              ],
            }),
          ],
        }),
    );
    children.push(
      new Table({
        visuallyRightToLeft: true,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows,
      }),
    );
  } else if (data.gameSubType === 'domino' && data.dominoTiles?.length) {
    const rows = data.dominoTiles.map(
      (d) =>
        new TableRow({
          children: [
            new TableCell({
              children: [
                rtlParagraph([rtlRun(d.leftClue, { sizePt: fs })], {
                  alignment: AlignmentType.CENTER,
                }),
              ],
            }),
            new TableCell({
              children: [
                rtlParagraph([rtlRun(d.rightAnswer, { sizePt: fs, bold: true })], {
                  alignment: AlignmentType.CENTER,
                }),
              ],
            }),
          ],
        }),
    );
    children.push(
      new Table({
        visuallyRightToLeft: true,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows,
      }),
    );
  } else if (data.whoAmICards?.length) {
    for (const card of data.whoAmICards) {
      children.push(
        rtlParagraph([rtlRun('מִי אֲנִי?', { sizePt: fs + 1, bold: true })], {
          spacingBefore: 120,
        }),
        ...card.clues.map((c, idx) =>
          rtlParagraph([rtlRun(`רֶמֶז ${idx + 1}: ${c}`, { sizePt: fs })]),
        ),
        rtlParagraph([
          rtlRun(`תְּשׁוּבָה: ${card.answer}`, { sizePt: fs - 1, italics: true }),
        ]),
      );
    }
  }

  return children;
}

function renderLessonPlanDoc(
  data: LessonPlanData,
  doc: MaterialDocument,
  answerKeyOut: Paragraph[],
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const children: FileChild[] = [
    rtlParagraph([
      rtlRun(`מֶשֶׁךְ הַשִּׁעוּר: ${data.durationMinutes} דַּקּוֹת`, {
        sizePt: fs,
        bold: true,
      }),
    ]),
    rtlParagraph([rtlRun('מַטְּרוֹת הַשִּׁעוּר:', { sizePt: fs + 1, bold: true })]),
    ...data.objectives.map((o) => rtlParagraph([rtlRun(`• ${o}`, { sizePt: fs })])),
    rtlParagraph(
      [rtlRun('פְּתִיחָה מְעוֹרֶרֶת עִנְיָן:', { sizePt: fs + 1, bold: true })],
      { spacingBefore: 100 },
    ),
    rtlParagraph([rtlRun(data.openingHook, { sizePt: fs })]),
    rtlParagraph(
      [rtlRun('מַהֲלַךְ הַשִּׁעוּר:', { sizePt: fs + 1, bold: true })],
      { spacingBefore: 100 },
    ),
    new Table({
      visuallyRightToLeft: true,
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: ['שלב וזמן', 'מהלך המורה', 'פעילות התלמידים'].map(
            (h) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: 'EEF4FF' },
                children: [rtlParagraph([rtlRun(h, { sizePt: fs, bold: true })])],
              }),
          ),
        }),
        ...data.steps.map(
          (st) =>
            new TableRow({
              children: [
                new TableCell({
                  children: [
                    rtlParagraph([
                      rtlRun(`${st.phase} (${st.minutes} דק׳)`, {
                        sizePt: fs,
                        bold: true,
                      }),
                    ]),
                  ],
                }),
                new TableCell({
                  children: [rtlParagraph([rtlRun(st.teacherAction, { sizePt: fs })])],
                }),
                new TableCell({
                  children: [rtlParagraph([rtlRun(st.studentActivity, { sizePt: fs })])],
                }),
              ],
            }),
        ),
      ],
    }),
    rtlParagraph(
      [
        rtlRun(`סִכּוּם: `, { sizePt: fs, bold: true }),
        rtlRun(data.summaryActivity, { sizePt: fs }),
      ],
      { spacingBefore: 120 },
    ),
    rtlParagraph([
      rtlRun(`פְּעִילוּת גִּבּוּי מְהִירָה: `, { sizePt: fs, bold: true }),
      rtlRun(data.backupQuickActivity, { sizePt: fs }),
    ]),
  ];

  if (data.attachedWorksheet) {
    children.push(
      rtlParagraph(
        [rtlRun('דַּף פְּעִילוּת לַתַּלְמִידִים', { sizePt: fs + 3, bold: true })],
        { alignment: AlignmentType.CENTER, pageBreakBefore: true },
      ),
      ...renderWorksheetContent(data.attachedWorksheet, doc, answerKeyOut),
    );
  }

  return children;
}

function renderLifeSkillsDoc(
  data: LifeSkillsData,
  doc: MaterialDocument,
  answerKeyOut: Paragraph[],
): FileChild[] {
  const fs = doc.printOptions.fontSizePt;
  const children: FileChild[] = [
    rtlParagraph(
      [rtlRun(data.situationTitle, { sizePt: fs + 1, bold: true })],
      { spacingBefore: 80 },
    ),
    rtlParagraph([rtlRun(data.shortStoryOrScenario, { sizePt: fs })]),
    rtlParagraph([rtlRun('נְקֻדּוֹת לְמַחֲשָׁבָה:', { sizePt: fs + 1, bold: true })], {
      spacingBefore: 100,
    }),
    ...data.valuesHighlights.map((v) =>
      rtlParagraph([rtlRun(`• ${v}`, { sizePt: fs })]),
    ),
    ...data.guidedQuestions.flatMap((q, i) => {
      answerKeyOut.push(
        rtlParagraph([rtlRun(`${i + 1}. ${q.sampleAnswer}`, { sizePt: 11 })]),
      );
      return [
        rtlParagraph([rtlRun(`${i + 1}. ${q.question}`, { sizePt: fs, bold: true })], {
          spacingBefore: 100,
        }),
        rtlParagraph([
          rtlRun('___________________________________________________________', {
            sizePt: fs,
          }),
        ]),
        rtlParagraph([
          rtlRun('___________________________________________________________', {
            sizePt: fs,
          }),
        ]),
      ];
    }),
    rtlParagraph(
      [rtlRun(`הַחְלָטָה טוֹבָה לַשָּׁבוּעַ: ${data.practicalCommitment}`, { sizePt: fs, bold: true })],
      { spacingBefore: 140 },
    ),
  ];
  return children;
}

export async function exportMaterialToDocx(
  inputDoc: MaterialDocument,
  providedLogoBytes?: Uint8Array | null,
): Promise<Blob> {
  const logoBytes =
    providedLogoBytes !== undefined ? providedLogoBytes : await loadLogoBytes();
  const fit = computeDocxFitProfile(inputDoc);
  activeFitProfile = fit;

  const doc: MaterialDocument = {
    ...inputDoc,
    printOptions: {
      ...inputDoc.printOptions,
      fontSizePt: fit.fontSizePt,
    },
  };

  try {
    const borders = buildPageBorder(doc);
    const pageProps = {
      page: {
        size: {
          width: A4_WIDTH_TWIPS,
          height: A4_HEIGHT_TWIPS,
        },
        margin: {
          top: fit.marginTopBottomTwips,
          right: fit.marginLeftRightTwips,
          bottom: fit.marginTopBottomTwips,
          left: fit.marginLeftRightTwips,
        },
        ...(borders ? { borders } : {}),
      },
    };

    const sections: ISectionOptions[] = [];
    const answerKeyParagraphs: Paragraph[] = [];

    if (doc.payload.type === 'daf_kesher_bundle') {
      const dkChildren = renderDafKesherSectionChildren(
        doc.payload,
        doc,
        logoBytes,
      );
      sections.push({
        properties: pageProps,
        children: dkChildren,
      });

      const mivdak = renderMivdakSectionChildren(doc.payload, doc, logoBytes);
      answerKeyParagraphs.push(...mivdak.answerKey);

      // Split Mivdak header (1-col) and questions (2-col) using continuous section if needed,
      // or put entire Mivdak in clean 2-column exam layout below header:
      sections.push({
        properties: {
          ...pageProps,
          column: doc.printOptions.twoColumns
            ? { count: 2, space: 480, separate: true, equalWidth: true }
            : undefined,
        },
        children: mivdak.children,
      });
    } else {
      const header = buildTopHeaderTable(doc, logoBytes);
      const titleBlock = buildTitleBlock(
        doc.title,
        doc.subtitle,
        doc.printOptions.colorMode,
      );
      let bodyChildren: FileChild[] = [];

      switch (doc.payload.type) {
        case 'worksheet':
          bodyChildren = renderWorksheetContent(
            doc.payload,
            doc,
            answerKeyParagraphs,
          );
          break;
        case 'summary':
          bodyChildren = renderSummaryDoc(doc.payload, doc);
          break;
        case 'wordsearch':
          bodyChildren = renderWordSearchDoc(
            doc.payload,
            doc,
            answerKeyParagraphs,
          );
          break;
        case 'crossword':
          bodyChildren = renderCrosswordDoc(
            doc.payload,
            doc,
            answerKeyParagraphs,
          );
          break;
        case 'quiz': {
          const qData = doc.payload as QuizData;
          bodyChildren = [
            rtlParagraph([
              rtlRun(qData.instructions, {
                sizePt: doc.printOptions.fontSizePt,
                bold: true,
              }),
            ]),
            ...qData.questions.flatMap((q, i) => {
              answerKeyParagraphs.push(
                rtlParagraph([
                  rtlRun(
                    `${i + 1}. ${HEB_LETTERS[q.correctIndex]} — ${q.options[q.correctIndex]}`,
                    { sizePt: 11 },
                  ),
                ]),
              );
              return [
                rtlParagraph(
                  [
                    rtlRun(`${i + 1}. ${q.question}`, {
                      sizePt: doc.printOptions.fontSizePt,
                      bold: true,
                    }),
                  ],
                  { spacingBefore: 100, spacingAfter: 30 },
                ),
                ...q.options.map((opt, oi) =>
                  rtlParagraph(
                    [
                      rtlRun(`   ${HEB_LETTERS[oi]}. ${opt}`, {
                        sizePt: doc.printOptions.fontSizePt,
                      }),
                    ],
                    { spacingBefore: 10, spacingAfter: 25 },
                  ),
                ),
              ];
            }),
          ];
          break;
        }
        case 'escape_room_digital':
        case 'escape_room_print':
          bodyChildren = renderEscapeRoomPrintDoc(
            doc.payload,
            doc,
            answerKeyParagraphs,
          );
          break;
        case 'games_cards':
          bodyChildren = renderGamesCardsDoc(doc.payload, doc);
          break;
        case 'lesson_plan':
          bodyChildren = renderLessonPlanDoc(
            doc.payload,
            doc,
            answerKeyParagraphs,
          );
          break;
        case 'life_skills':
          bodyChildren = renderLifeSkillsDoc(
            doc.payload,
            doc,
            answerKeyParagraphs,
          );
          break;
      }

      sections.push({
        properties: {
          ...pageProps,
          column: doc.printOptions.twoColumns
            ? { count: 2, space: 480, separate: true, equalWidth: true }
            : undefined,
        },
        children: [header, ...titleBlock, ...bodyChildren],
      });
    }

    if (doc.printOptions.includeAnswerKey && answerKeyParagraphs.length > 0) {
      sections.push({
        properties: pageProps,
        children: [
          rtlParagraph(
            [rtlRun(`תְּשׁוּבוֹן לַמּוֹרֶה — ${doc.title}`, { sizePt: 15, bold: true })],
            { alignment: AlignmentType.CENTER, spacingAfter: 160 },
          ),
          ...answerKeyParagraphs,
        ],
      });
    }

    const wordDoc = new Document({
      sections,
    });

    return await Packer.toBlob(wordDoc);
  } finally {
    activeFitProfile = null;
  }
}
