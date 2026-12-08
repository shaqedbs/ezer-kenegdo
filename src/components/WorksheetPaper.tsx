import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  DafKesherBundleData,
  EscapeRoomData,
  GamesCardsData,
  LessonPlanData,
  LifeSkillsData,
  MaterialDocument,
  QuizData,
  SummaryData,
  TargetPagesMode,
  WordSearchData,
  WorksheetData,
  CrosswordData,
} from '../types/material';
import { generateWordSearch } from '../core/wordsearchEngine';
import { generateCrossword } from '../core/crosswordEngine';
import { generateBingoBoards } from '../core/bingoEngine';
import { buildMatchingMivdak } from '../core/matchingQuiz';
import {
  A4_SINGLE_PAGE_SAFE_HEIGHT_PX,
  A4_TWO_PAGES_SAFE_HEIGHT_PX,
  resolveTargetPages,
} from '../core/a4Fit';

const HEB_LETTERS = ['א', 'ב', 'ג', 'ד'];
const FIT_FONT_OFFSETS = [0, 0.5, 1.2, 2.0, 2.8];

export interface A4FitStatus {
  targetPages: TargetPagesMode;
  fitLevel: number;
  fits: boolean;
  effectiveFontPt: number;
}

interface WorksheetPaperProps {
  doc: MaterialDocument;
  showAnswerKeyPage?: boolean;
  highlightPuzzleAnswers?: boolean;
  bundleSubView?: 'both' | 'daf_kesher' | 'mivdak';
  onFitStatusChange?: (status: A4FitStatus) => void;
}

const SheetHeader: React.FC<{
  doc: MaterialDocument;
  customCenterLabel?: string;
}> = ({ doc, customCenterLabel }) => {
  const isGirls = doc.gender === 'girls';
  const studentPrompt = isGirls ? 'שֵׁם הַתַּלְמִידָה:' : 'שֵׁם הַתַּלְמִיד:';

  return (
    <div className="sheet-header-row">
      {/* Right side in RTL: בס"ד + optional Hebrew date */}
      <div className="sheet-header-bsd">
        <span>בס"ד</span>
        {doc.printOptions.showHebrewDate && doc.hebrewDateStr ? (
          <span className="sheet-header-date">{doc.hebrewDateStr}</span>
        ) : null}
      </div>

      {/* Center: Student name with continuous long underline + optional Chavruta */}
      <div className="sheet-header-student">
        {customCenterLabel ? (
          <span>{customCenterLabel}</span>
        ) : (
          <div className="student-name-line">
            <span>{studentPrompt}</span>
            <span className="student-name-underline" />
          </div>
        )}
        {doc.printOptions.showChavruta ? (
          <div className="student-name-line">
            <span>שֵׁם הַחַבְרוּתָא:</span>
            <span className="student-name-underline" />
          </div>
        ) : null}
      </div>

      {/* Left side in RTL: Orot Rashi school logo */}
      <div className="sheet-header-logo">
        <img
          src={`${import.meta.env.BASE_URL}logo-orot-rashi.png`}
          alt="סמל תלמוד תורה אורות רש״י"
        />
      </div>
    </div>
  );
};

export const WorksheetPaper: React.FC<WorksheetPaperProps> = ({
  doc,
  showAnswerKeyPage = false,
  highlightPuzzleAnswers = false,
  bundleSubView = 'both',
  onFitStatusChange,
}) => {
  const targetPages = resolveTargetPages(doc);
  const mainRef = useRef<HTMLDivElement | null>(null);
  const [fitLevel, setFitLevel] = useState(0);
  const [measureNonce, setMeasureNonce] = useState(0);

  // Reset fit level whenever document content or layout options change
  useEffect(() => {
    setFitLevel(0);
  }, [
    doc.id,
    doc.updatedAt,
    doc.printOptions.fontSizePt,
    doc.printOptions.twoColumns,
    doc.printOptions.borderStyle,
    doc.printOptions.showChavruta,
    doc.printOptions.targetPages,
    bundleSubView,
  ]);

  // Re-measure on viewport resize or right before browser print layout
  useEffect(() => {
    const triggerMeasure = () => {
      setFitLevel(0);
      setMeasureNonce((n) => n + 1);
    };
    window.addEventListener('beforeprint', triggerMeasure);
    window.addEventListener('resize', triggerMeasure);
    return () => {
      window.removeEventListener('beforeprint', triggerMeasure);
      window.removeEventListener('resize', triggerMeasure);
    };
  }, []);

  const effectiveFontPt =
    targetPages === 'auto'
      ? doc.printOptions.fontSizePt
      : Math.max(
          9.5,
          Number(
            (doc.printOptions.fontSizePt - (FIT_FONT_OFFSETS[fitLevel] ?? 0)).toFixed(1),
          ),
        );

  useLayoutEffect(() => {
    if (targetPages === 'auto') {
      onFitStatusChange?.({
        targetPages,
        fitLevel: 0,
        fits: true,
        effectiveFontPt: doc.printOptions.fontSizePt,
      });
      return;
    }

    const el = mainRef.current;
    if (!el) return;

    // Reserve a bit more room when a decorative page border is enabled
    const borderPenaltyPx = doc.printOptions.borderStyle === 'none' ? 0 : 42;
    const maxSafePx =
      (targetPages === 1
        ? A4_SINGLE_PAGE_SAFE_HEIGHT_PX
        : A4_TWO_PAGES_SAFE_HEIGHT_PX) - borderPenaltyPx;

    // On narrow mobile screens (<600px), text wraps narrower than A4 (~700px printable width),
    // so normalize measured height to canonical A4 width before deciding whether to compact.
    const width = el.clientWidth || 700;
    const rawHeight = el.scrollHeight;
    const normalizedHeight =
      width < 600 ? Math.round(rawHeight * (width / 690)) : rawHeight;

    if (normalizedHeight > maxSafePx && fitLevel < 4) {
      setFitLevel((lvl) => Math.min(4, lvl + 1));
      return;
    }

    onFitStatusChange?.({
      targetPages,
      fitLevel,
      fits: normalizedHeight <= maxSafePx,
      effectiveFontPt,
    });
  }, [
    targetPages,
    fitLevel,
    measureNonce,
    effectiveFontPt,
    doc.id,
    doc.updatedAt,
    doc.printOptions.borderStyle,
    doc.printOptions.twoColumns,
    doc.printOptions.fontSizePt,
    bundleSubView,
    onFitStatusChange,
  ]);

  const sheetClasses = [
    'print-sheet',
    targetPages === 1 ? 'fit-1-page' : '',
    doc.printOptions.colorMode === 'bw' ? 'bw-mode' : '',
    doc.printOptions.borderStyle === 'classic_trees'
      ? 'border-trees'
      : doc.printOptions.borderStyle === 'clean'
        ? 'border-classic'
        : '',
  ]
    .filter(Boolean)
    .join(' ');

  const sheetStyle: React.CSSProperties = {
    fontSize: `${effectiveFontPt}pt`,
  };

  const answersCollected: string[] = [];

  const renderWorksheetSections = (data: WorksheetData) => (
    <>
      {data.instructions ? (
        <div className="sheet-instructions">{data.instructions}</div>
      ) : null}
      {data.sourceNote ? (
        <div style={{ fontSize: '0.85em', color: '#475569', marginBottom: 10 }}>
          מקור: {data.sourceNote}
        </div>
      ) : null}
      <div className={doc.printOptions.twoColumns ? 'two-columns' : ''}>
        {data.sections.map((sec) => (
          <div key={sec.id} style={{ marginBottom: 14 }}>
            <h3
              style={{
                margin: '10px 0 6px',
                color: doc.printOptions.colorMode === 'bw' ? '#000' : '#14294b',
                borderBottom: '1px solid #cbd5e1',
                paddingBottom: 2,
              }}
            >
              {sec.title}
            </h3>

            {sec.kind === 'word_bank_cloze' ? (
              <>
                <div className="word-bank-box">
                  תַּרְמִילוֹן: {sec.wordBank.join('  •  ')}
                </div>
                {sec.paragraphs.map((p, i) => (
                  <p key={i} style={{ margin: '6px 0' }}>
                    {p}
                  </p>
                ))}
                {(() => {
                  answersCollected.push(`${sec.title}: ${sec.answers.join(', ')}`);
                  return null;
                })()}
              </>
            ) : null}

            {sec.kind === 'multiple_choice'
              ? sec.questions.map((q, qi) => {
                  answersCollected.push(
                    `${qi + 1}. ${HEB_LETTERS[q.correctIndex]} — ${q.options[q.correctIndex]}`,
                  );
                  return (
                    <div key={q.id || qi} className="q-block">
                      <div className="q-stem">
                        {qi + 1}. {q.question}
                      </div>
                      <ul className="mc-options">
                        {q.options.map((opt, oi) => (
                          <li key={oi}>
                            <strong>{HEB_LETTERS[oi]}.</strong> {opt}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              : null}

            {sec.kind === 'open_questions'
              ? sec.questions.map((q, qi) => {
                  answersCollected.push(`פתוחה ${qi + 1}: ${q.sampleAnswer}`);
                  const lineCount = q.lines ?? 2;
                  return (
                    <div key={q.id || qi} className="q-block">
                      <div className="q-stem">
                        {qi + 1}. {q.question}
                      </div>
                      {Array.from({ length: lineCount }).map((_, li) => (
                        <div key={li} className="open-answer-line" />
                      ))}
                    </div>
                  );
                })
              : null}

            {sec.kind === 'true_false'
              ? sec.items.map((it, idx) => {
                  answersCollected.push(
                    `${idx + 1}. ${it.isTrue ? 'נכון' : 'לא נכון'}`,
                  );
                  return (
                    <div key={it.id || idx} className="q-block">
                      <span>
                        {idx + 1}. {it.statement} —{' '}
                        <strong>[ נָכוֹן / לֹא נָכוֹן ]</strong>
                      </span>
                    </div>
                  );
                })
              : null}

            {sec.kind === 'matching' ? (
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  marginTop: 6,
                }}
              >
                <tbody>
                  {sec.pairs.map((pair, idx) => (
                    <tr key={pair.id || idx}>
                      <td
                        style={{
                          border: '1px solid #94a3b8',
                          padding: '6px 10px',
                          width: '48%',
                        }}
                      >
                        {pair.rightItem}
                      </td>
                      <td
                        style={{
                          border: '1px solid #94a3b8',
                          padding: '6px 10px',
                          width: '48%',
                        }}
                      >
                        {pair.leftItem}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}

            {sec.kind === 'embedded_wordsearch'
              ? (() => {
                  const ws = generateWordSearch(sec.words, {
                    size: sec.size || 10,
                    allowDiagonals: sec.allowDiagonals,
                    allowBackwards: false,
                    seed: 77,
                  });
                  const ansSet = new Set(ws.answerCellKeys);
                  return (
                    <div className="ws-grid-wrap">
                      <table className="ws-table" dir="rtl">
                        <tbody>
                          {ws.grid.map((row, ri) => (
                            <tr key={ri}>
                              {row.map((ch, ci) => (
                                <td
                                  key={ci}
                                  className={
                                    highlightPuzzleAnswers &&
                                    ansSet.has(`${ri},${ci}`)
                                      ? 'ws-highlight'
                                      : undefined
                                  }
                                >
                                  {ch}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="word-bank-box">
                        מִלִּים לְמְצִיאָה: {sec.words.join('  •  ')}
                      </div>
                    </div>
                  );
                })()
              : null}

            {sec.kind === 'challenge_box' ? (
              <div className="word-bank-box" style={{ textAlign: 'right' }}>
                <div>★ {sec.prompt}</div>
                <div className="open-answer-line" />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );

  const renderSummary = (data: SummaryData) => (
    <>
      {data.intro ? <p>{data.intro}</p> : null}
      {data.sections.map((sec, idx) => (
        <div key={idx} style={{ marginBottom: 12 }}>
          <h3 style={{ margin: '10px 0 4px', color: '#14294b' }}>
            {sec.heading}
          </h3>
          <ul style={{ margin: 0, paddingInlineStart: 20 }}>
            {sec.bullets.map((b, bi) => (
              <li key={bi} style={{ marginBottom: 4 }}>
                {b}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {data.keyTerms?.length ? (
        <div className="word-bank-box" style={{ textAlign: 'right' }}>
          <div style={{ marginBottom: 6 }}>מֻשָּׂגִים מֶרְכָּזִיִּים:</div>
          {data.keyTerms.map((t, i) => (
            <div key={i}>
              <strong>{t.term}:</strong> {t.definition}
            </div>
          ))}
        </div>
      ) : null}
      {data.reviewQuestions?.length ? (
        <div style={{ marginTop: 12 }}>
          <h3 style={{ margin: '8px 0 6px' }}>שְׁאֵלוֹת חֲזָרָה:</h3>
          {data.reviewQuestions.map((rq, i) => (
            <div key={i} className="q-block">
              <strong>
                {i + 1}. {rq.question}
              </strong>{' '}
              <span>({rq.answer})</span>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );

  const renderWordSearch = (data: WordSearchData) => {
    const ws = generateWordSearch(data.words, {
      size: data.gridSize || 10,
      allowDiagonals: data.allowDiagonals,
      allowBackwards: data.allowBackwards,
      seed: 120,
    });
    const ansSet = new Set(ws.answerCellKeys);
    ws.placements.forEach((p) => {
      answersCollected.push(
        `${p.originalWord}: שורה ${p.row + 1}, עמודה ${p.col + 1}`,
      );
    });
    if (data.bonusAnswer) {
      answersCollected.push(`שאלת בונוס: ${data.bonusAnswer}`);
    }

    return (
      <>
        <div className="sheet-instructions">{data.instructions}</div>
        <div className="ws-grid-wrap">
          <table className="ws-table" dir="rtl">
            <tbody>
              {ws.grid.map((row, ri) => (
                <tr key={ri}>
                  {row.map((ch, ci) => (
                    <td
                      key={ci}
                      className={
                        highlightPuzzleAnswers && ansSet.has(`${ri},${ci}`)
                          ? 'ws-highlight'
                          : undefined
                      }
                    >
                      {ch}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="word-bank-box">
          מַחְסַן מִלִּים ({data.words.length}): {data.words.join('  •  ')}
        </div>
        {data.bonusQuestion ? (
          <div className="q-block" style={{ marginTop: 12 }}>
            <div className="q-stem">{data.bonusQuestion}</div>
            <div className="open-answer-line" />
          </div>
        ) : null}
      </>
    );
  };

  const renderCrossword = (data: CrosswordData) => {
    const cw = generateCrossword(data.entries);
    cw.across.forEach((c) =>
      answersCollected.push(`מאוזן ${c.number}: ${c.originalWord}`),
    );
    cw.down.forEach((c) =>
      answersCollected.push(`מאונך ${c.number}: ${c.originalWord}`),
    );

    return (
      <>
        <div className="sheet-instructions">{data.instructions}</div>
        <div className="cw-grid-wrap">
          <table className="cw-table" dir="rtl">
            <tbody>
              {cw.grid.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={
                        cell.letter === null ? 'cw-cell-black' : undefined
                      }
                    >
                      {cell.number ? (
                        <span className="cw-num">{cell.number}</span>
                      ) : null}
                      {highlightPuzzleAnswers && cell.letter ? cell.letter : ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 16,
            marginTop: 12,
          }}
        >
          <div className="clue-card">
            <h3 style={{ margin: '0 0 6px' }}>מְאֻזָּן (מִיָּמִין לִשְׂמֹאל):</h3>
            {cw.across.map((c) => (
              <div key={`a-${c.number}`} style={{ marginBottom: 4 }}>
                <strong>{c.number}.</strong> {c.clue} ({c.length} אותיות)
              </div>
            ))}
          </div>
          <div className="clue-card">
            <h3 style={{ margin: '0 0 6px' }}>מְאֻנָּךְ (מִלְמַעְלָה לְמַטָּה):</h3>
            {cw.down.map((c) => (
              <div key={`d-${c.number}`} style={{ marginBottom: 4 }}>
                <strong>{c.number}.</strong> {c.clue} ({c.length} אותיות)
              </div>
            ))}
          </div>
        </div>
      </>
    );
  };

  const renderQuizSheet = (data: QuizData) => (
    <>
      <div className="sheet-instructions">{data.instructions}</div>
      <div className={doc.printOptions.twoColumns ? 'two-columns' : ''}>
        {data.questions.map((q, qi) => {
          answersCollected.push(
            `${qi + 1}. ${HEB_LETTERS[q.correctIndex]} — ${q.options[q.correctIndex]}`,
          );
          return (
            <div key={q.id || qi} className="q-block">
              <div className="q-stem">
                {qi + 1}. {q.question}
              </div>
              <ul className="mc-options">
                {q.options.map((opt, oi) => (
                  <li key={oi}>
                    <strong>{HEB_LETTERS[oi]}.</strong> {opt}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );

  const renderDafKesherBundle = (data: DafKesherBundleData) => {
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

    let qCounter = 1;
    mivdak.mcQuestions.forEach((q, idx) => {
      answersCollected.push(
        `${idx + 1}. ${HEB_LETTERS[q.correctIndex]} — ${q.options[q.correctIndex]}`,
      );
    });
    mivdak.openQuestions.forEach((oq, idx) => {
      answersCollected.push(
        `${mivdak.mcQuestions.length + idx + 1}. ${oq.sampleAnswer}`,
      );
    });

    return (
      <>
        {bundleSubView !== 'mivdak' ? (
          <div>
            <SheetHeader
              doc={doc}
              customCenterLabel={`דַּף קֶשֶׁר לְהוֹרִים — ${data.parashaName}`}
            />
            <h2 className="sheet-title">{data.parashaName}</h2>
            <p className="sheet-subtitle">{doc.subtitle}</p>
            <div className="sheet-instructions">{data.openingNote}</div>
            {data.topicHeadings.map((sec, idx) => (
              <div key={idx} style={{ marginBottom: 10 }}>
                <h3 style={{ margin: '8px 0 4px', color: '#14294b' }}>
                  {sec.heading}
                </h3>
                <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                  {sec.bullets.map((b, bi) => (
                    <li key={bi} style={{ marginBottom: 3 }}>
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {data.isNaviExam && data.naviExamNote ? (
              <div className="word-bank-box">{data.naviExamNote}</div>
            ) : (
              <div style={{ marginTop: 10 }}>
                <h3 style={{ margin: '8px 0 6px' }}>שְׁאֵלוֹת חֲזָרָה לַמִּבְדָּק:</h3>
                {data.questionsWithAnswers.map((q, i) => (
                  <div key={i} style={{ marginBottom: 4 }}>
                    <strong>
                      {i + 1}. {q.question}
                    </strong>{' '}
                    <span>({q.answer})</span>
                  </div>
                ))}
              </div>
            )}
            <div className="parents-sign-box">
              <span>חֲתִימַת הוֹרִים: ______________________</span>
              <span>שַׁבָּת שָׁלוֹם וּמְבֹרֶכֶת!</span>
            </div>
          </div>
        ) : null}

        {bundleSubView !== 'daf_kesher' ? (
          <div className={bundleSubView === 'both' ? 'page-break-before' : ''}>
            {bundleSubView === 'both' ? (
              <hr
                className="no-print"
                style={{
                  border: 'none',
                  borderTop: '3px dashed #cbd5e1',
                  margin: '26px 0',
                }}
              />
            ) : null}
            <SheetHeader doc={doc} />
            <h2 className="sheet-title">{data.mivdakTitle}</h2>
            <p className="sheet-subtitle">{data.mivdakSubtitle}</p>
            <div className={doc.printOptions.twoColumns ? 'two-columns' : ''}>
              {mivdak.mcQuestions.map((q) => {
                const n = qCounter++;
                return (
                  <div key={q.id} className="q-block">
                    <div className="q-stem">
                      {n}. {q.question}
                    </div>
                    <ul className="mc-options">
                      {q.options.map((opt, oi) => (
                        <li key={oi}>
                          <strong>{HEB_LETTERS[oi]}.</strong> {opt}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              {mivdak.openQuestions.map((oq) => {
                const n = qCounter++;
                return (
                  <div key={oq.id} className="q-block">
                    <div className="q-stem">
                      {n}. {oq.question}
                    </div>
                    <div className="open-answer-line" />
                    <div className="open-answer-line" />
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </>
    );
  };

  const renderEscapeRoomPrint = (data: EscapeRoomData) => {
    data.stations.forEach((st) =>
      answersCollected.push(
        `תחנה ${st.roomNumber}: ${st.correctAnswer} (קוד: ${st.codeDigitOrWord})`,
      ),
    );
    answersCollected.push(`קוד כספת סופי: ${data.finalVaultCode}`);

    return (
      <>
        <div className="sheet-instructions">{data.backstory}</div>
        <div className="word-bank-box">
          <strong>דַּרְכּוֹן בַּלָּשׁ — מִלּוּי הַצְּפָנִים</strong>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.max(1, data.stations.length)}, 1fr)`,
              gap: 8,
              marginTop: 8,
            }}
          >
            {data.stations.map((st) => (
              <div
                key={st.id}
                style={{
                  border: '1.5px solid #14294b',
                  borderRadius: 6,
                  padding: 8,
                  background: '#fff',
                }}
              >
                <div>תַּחֲנָה {st.roomNumber}</div>
                <div style={{ marginTop: 10 }}>______</div>
              </div>
            ))}
          </div>
        </div>
        {data.stations.map((st) => (
          <div
            key={st.id}
            className="station-card page-break-before"
            style={{
              border: '2px solid #14294b',
              borderRadius: 12,
              padding: 16,
              marginTop: 14,
            }}
          >
            <h3 style={{ margin: '0 0 6px', color: '#14294b' }}>{st.title}</h3>
            <p style={{ margin: '0 0 8px' }}>{st.storyIntro}</p>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>
              {st.question}
            </div>
            {st.options?.length ? (
              <ul className="mc-options">
                {st.options.map((opt, i) => (
                  <li key={i}>
                    <strong>{HEB_LETTERS[i] ?? i + 1}.</strong> {opt}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="open-answer-line" />
            )}
            <div style={{ marginTop: 10, fontSize: '0.88em', color: '#475569' }}>
              רֶמֶז עָדִין: {st.hint1}
            </div>
          </div>
        ))}
      </>
    );
  };

  const renderGamesCards = (data: GamesCardsData) => (
    <>
      <div className="sheet-instructions">{data.instructions}</div>
      {data.gameSubType === 'bingo' && data.bingoTerms?.length ? (
        <>
          {generateBingoBoards(
            data.bingoTerms.map((t) => t.term),
            data.bingoBoardsCount ?? 4,
            3,
          ).map((board) => (
            <div key={board.boardNumber} className="bingo-card" style={{ marginBottom: 18 }}>
              <div style={{ textAlign: 'center', fontWeight: 700 }}>
                לוּחַ בִּינְגוֹ #{board.boardNumber}
              </div>
              <table className="bingo-table" dir="rtl">
                <tbody>
                  {board.cells.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <div className="answer-key-page">
            <h3>דַּף הַקְרָאָה לַמּוֹרֶה:</h3>
            {data.bingoTerms.map((t, i) => (
              <div key={i} style={{ marginBottom: 4 }}>
                {i + 1}. {t.clue} ← <strong>{t.term}</strong>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {data.gameSubType === 'memory' && data.memoryPairs?.length ? (
        <div
          className="memory-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 10,
          }}
        >
          {data.memoryPairs.flatMap((pair) => [
            <div
              key={`${pair.id}-a`}
              style={{
                border: '2px dashed #14294b',
                borderRadius: 10,
                padding: 18,
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              {pair.cardA}
            </div>,
            <div
              key={`${pair.id}-b`}
              style={{
                border: '2px dashed #b8862d',
                borderRadius: 10,
                padding: 18,
                textAlign: 'center',
              }}
            >
              {pair.cardB}
            </div>,
          ])}
        </div>
      ) : null}

      {data.gameSubType === 'domino' && data.dominoTiles?.length ? (
        <div style={{ display: 'grid', gap: 10 }}>
          {data.dominoTiles.map((tile, idx) => (
            <div
              key={idx}
              className="domino-card"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                border: '2px solid #14294b',
                borderRadius: 8,
              }}
            >
              <div style={{ padding: 12, borderLeft: '2px solid #14294b' }}>
                {tile.leftClue}
              </div>
              <div style={{ padding: 12, fontWeight: 700, textAlign: 'center' }}>
                {tile.rightAnswer}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {data.whoAmICards?.length ? (
        <div style={{ display: 'grid', gap: 12 }}>
          {data.whoAmICards.map((card, i) => (
            <div
              key={i}
              className="station-card"
              style={{
                border: '2px dashed #14294b',
                borderRadius: 10,
                padding: 14,
              }}
            >
              <strong>כַּרְטִיס מִי אֲנִי #{i + 1}:</strong>
              <ul style={{ margin: '6px 0', paddingInlineStart: 20 }}>
                {card.clues.map((c, ci) => (
                  <li key={ci}>{c}</li>
                ))}
              </ul>
              <div style={{ fontSize: '0.88em', color: '#475569' }}>
                תְּשׁוּבָה: {card.answer}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );

  const renderLessonPlan = (data: LessonPlanData) => (
    <>
      <div className="sheet-instructions">
        מֶשֶׁךְ הַשִּׁעוּר: {data.durationMinutes} דַּקּוֹת
      </div>
      <h3 style={{ margin: '8px 0 4px' }}>מַטְּרוֹת הַשִּׁעוּר:</h3>
      <ul>
        {data.objectives.map((o, i) => (
          <li key={i}>{o}</li>
        ))}
      </ul>
      <div className="word-bank-box" style={{ textAlign: 'right' }}>
        <strong>פְּתִיחָה מְעוֹרֶרֶת עִנְיָן:</strong> {data.openingHook}
      </div>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          marginTop: 10,
        }}
      >
        <thead>
          <tr style={{ background: '#eef4ff' }}>
            <th style={{ border: '1px solid #94a3b8', padding: 8 }}>שלב</th>
            <th style={{ border: '1px solid #94a3b8', padding: 8 }}>מהלך המורה</th>
            <th style={{ border: '1px solid #94a3b8', padding: 8 }}>פעילות התלמידים</th>
          </tr>
        </thead>
        <tbody>
          {data.steps.map((st, idx) => (
            <tr key={idx}>
              <td style={{ border: '1px solid #94a3b8', padding: 8, fontWeight: 700 }}>
                {st.phase} ({st.minutes} דק׳)
              </td>
              <td style={{ border: '1px solid #94a3b8', padding: 8 }}>
                {st.teacherAction}
              </td>
              <td style={{ border: '1px solid #94a3b8', padding: 8 }}>
                {st.studentActivity}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <strong>סִכּוּם:</strong> {data.summaryActivity}
      </p>
      <p>
        <strong>פְּעִילוּת גִּבּוּי (5 דק׳):</strong> {data.backupQuickActivity}
      </p>
      {data.attachedWorksheet ? (
        <div className="page-break-before" style={{ marginTop: 18 }}>
          <SheetHeader doc={doc} />
          <h2 className="sheet-title">דַּף פְּעִילוּת לַתַּלְמִידִים</h2>
          {renderWorksheetSections(data.attachedWorksheet)}
        </div>
      ) : null}
    </>
  );

  const renderLifeSkills = (data: LifeSkillsData) => (
    <>
      <h3 style={{ margin: '8px 0 6px', color: '#14294b' }}>
        {data.situationTitle}
      </h3>
      <div className="sheet-instructions" style={{ fontWeight: 500 }}>
        {data.shortStoryOrScenario}
      </div>
      <div className="word-bank-box" style={{ textAlign: 'right' }}>
        <strong>נְקֻדּוֹת חֲשׁוּבוֹת לְמַחֲשָׁבָה:</strong>
        <ul style={{ margin: '6px 0 0', paddingInlineStart: 20 }}>
          {data.valuesHighlights.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      </div>
      {data.guidedQuestions.map((q, qi) => {
        answersCollected.push(`${qi + 1}. ${q.sampleAnswer}`);
        return (
          <div key={q.id || qi} className="q-block">
            <div className="q-stem">
              {qi + 1}. {q.question}
            </div>
            <div className="open-answer-line" />
            <div className="open-answer-line" />
          </div>
        );
      })}
      <div className="parents-sign-box">
        <span>הַחְלָטָה טוֹבָה: {data.practicalCommitment}</span>
      </div>
    </>
  );

  return (
    <div
      className={sheetClasses}
      style={sheetStyle}
      data-fit-level={targetPages === 'auto' ? 0 : fitLevel}
    >
      <div ref={mainRef} className="print-sheet-main">
        {doc.payload.type === 'daf_kesher_bundle' ? (
          renderDafKesherBundle(doc.payload)
        ) : (
          <>
            <SheetHeader doc={doc} />
            <h2 className="sheet-title">{doc.title}</h2>
            <p className="sheet-subtitle">{doc.subtitle}</p>
            {doc.payload.type === 'worksheet'
              ? renderWorksheetSections(doc.payload)
              : null}
            {doc.payload.type === 'summary' ? renderSummary(doc.payload) : null}
            {doc.payload.type === 'wordsearch'
              ? renderWordSearch(doc.payload)
              : null}
            {doc.payload.type === 'crossword'
              ? renderCrossword(doc.payload)
              : null}
            {doc.payload.type === 'quiz' ? renderQuizSheet(doc.payload) : null}
            {doc.payload.type === 'escape_room_digital' ||
            doc.payload.type === 'escape_room_print'
              ? renderEscapeRoomPrint(doc.payload)
              : null}
            {doc.payload.type === 'games_cards'
              ? renderGamesCards(doc.payload)
              : null}
            {doc.payload.type === 'lesson_plan'
              ? renderLessonPlan(doc.payload)
              : null}
            {doc.payload.type === 'life_skills'
              ? renderLifeSkills(doc.payload)
              : null}
          </>
        )}
      </div>

      {showAnswerKeyPage && answersCollected.length > 0 ? (
        <div className="answer-key-page" style={{ marginTop: 28 }}>
          <hr
            className="no-print"
            style={{
              border: 'none',
              borderTop: '3px dashed #cbd5e1',
              marginBottom: 18,
            }}
          />
          <h2 className="sheet-title">תְּשׁוּבוֹן לַמּוֹרֶה — {doc.title}</h2>
          <div style={{ display: 'grid', gap: 6, marginTop: 12 }}>
            {answersCollected.map((ans, idx) => (
              <div
                key={idx}
                style={{
                  padding: '6px 10px',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                }}
              >
                {ans}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
