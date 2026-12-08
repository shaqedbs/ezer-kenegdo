import { GoogleGenAI } from '@google/genai';
import type {
  DafKesherBundleData,
  DifficultyLevel,
  GenderMode,
  GenerationRequest,
  MaterialDocument,
  MaterialPayload,
  MaterialType,
  NikudMode,
  SubstituteIdea,
} from '../types/material';
import { formatHebrewDate } from '../core/hebrewDate';
import { sanitizeMaterialForGenizah } from '../core/genizahGuard';
import { buildMatchingMivdak } from '../core/matchingQuiz';
import { createDemoMaterial } from '../core/defaults';
import { getDefaultTargetPages } from '../core/a4Fit';

function buildSystemInstruction(req: GenerationRequest): string {
  const targetPages = req.targetPages ?? getDefaultTargetPages(req.materialType);

  const genderRule =
    req.gender === 'boys'
      ? 'ניסוח מיועד לבנים בלבד (פנייה בלשון זכר או רבים זכר בלבד: "קרא", "כתבו", "הקיפו", "השלימו", "תלמיד"). אסור בהחלט להשתמש בלוכסנים או לשון מעורבת (לעולם לא "תלמיד/ה" או "כתוב/כתבי").'
      : 'ניסוח מיועד לבנות בלבד (פנייה בלשון נקבה או רבות בלבד: "קראי", "כתובנה/כתבו לבנות", "הקיפי", "תלמידה"). אסור בהחלט להשתמש בלוכסנים או לשון מעורבת (לעולם לא "תלמיד/ה" או "כתוב/כתבי").';

  const nikudRule =
    req.nikud === 'full'
      ? 'ניקוד מלא ומדויק של כל המילים העבריות בעמוד (כולל הוראות, שאלות, תשובות, תרמילון וטקסט), מלבד רשימת מילים גולמיות לתשבץ או תפזורת שתישאר ברורה.'
      : req.nikud === 'hard_words'
        ? 'ניקוד של מילים קשות, מושגים תורניים, שמות פרטיים, ומומלץ ניקוד בשאלות הראשיות כדי שגם תלמידים מתקשים יוכלו לקרוא בביטחון.'
        : 'טקסט תקני ללא ניקוד (מלבד מילים בודדות דו-משמעיות אם נדרש).';

  const simpleHebrewRule = req.simpleHebrew
    ? 'עברית פשוטה ונגישה (מותאם לתלמידים מתקשים / עולים): משפטים קצרים, מילים יומיומיות, הוראות צעד-אחר-צעד ורמזים מסייעים.'
    : 'שפה טבעית, ברורה, תורנית ומכובדת המתאימה לשכבת הגיל.';

  const levelRule =
    req.difficulty === 'basic'
      ? 'רמת קושי בסיסית/מקלה: שאלות קצרות וממוקדות, משפטים ברורים והכוונה עדינה.'
      : req.difficulty === 'challenge'
        ? 'רמת אתגר והעשרה: שאלות חשיבה גבוהה, השוואה והסקה (בנוסף להבנת הנקרא).'
        : 'רמת קושי רגילה ומאוזנת לכיתה.';

  const pageBudgetRule =
    req.materialType === 'daf_kesher_bundle'
      ? 'התאמה קפדנית ל-A4: כל חלק בחבילה חייב להיכנס בעמוד A4 אחד בדיוק ללא גלישה — עמוד 1: דף קשר להורים (3 כותרות קצרות + 10 שאלות ותשובות קצרות + תיבת חתימה); עמוד 2: המבדק ב-2 טורים (10 שאלות תמציתיות).'
      : req.materialType === 'lesson_plan'
        ? 'התאמה קפדנית ל-A4: מערך השיעור למורה חייב להיכנס בעמוד A4 אחד תמציתי, ודף הפעילות המצורף לתלמיד (attachedWorksheet) חייב להיכנס בעמוד A4 אחד בלבד (עד 2 חלקים קצרים: 3 שאלות רב-ברירה + 2 שאלות פתוחות קצרות).'
        : targetPages === 1
          ? 'התאמה קפדנית לעמוד A4 אחד בלבד (ללא גלישה לעמוד 2!): תכנן את האורך כך שהתוצר כולו ייכנס בנוחות וברווחיות בדף A4 אחד. בדף עבודה: 2–3 חלקים קצרים (לדוגמה: תרמילון של 4–5 משפטים קצרים + 3 שאלות רב-ברירה + 2 שאלות פתוחות קצרות עם 1–2 שורות לכל שאלה). בסיכום: פתיחה של 2 שורות, 2–3 כותרות עם 2–3 נקודות קצרות, 3–4 מושגים ו-3–4 שאלות חזרה קצרות. בחידון: 6–8 שאלות תמציתיות. בתפזורת/תשבץ: 8–10 מילים והגדרות קצרות. בכישורי חיים: סיפור של 4–6 שורות + 3 שאלות ממוקדות.'
          : targetPages === 2
            ? 'אורך מבוקש: 2 עמודי A4 מלאים ומאוזנים (המורה ביקש במפורש תוצר מורחב של שני עמודים).'
            : 'התאם כל כרטיס/תחנה/לוח בצורה נקייה ומסודרת להדפסת A4 ללא חיתוכים מיותרים.';

  return [
    'אתה עוזר הוראה פדגוגי אישי של הרב שקד בן סימון בתלמוד תורה ממ"ד "אורות רש"י" נתניה.',
    'כללי ברזל מחייבים — אין לחרוג מהם אף פעם:',
    '1. שומר גניזה מוחלט: אסור בהחלט לצטט פסוקים שלמים או חלקי פסוקים מהתורה/נ"ך שגורמים לחיוב גניזה, ואסור בהחלט לכתוב שמות קדושים (י-ה-ו-ה, אלהים/אלוהים, א-ד-נ-י וכו\'). כתוב אך ורק "ה\'" או "אלקים" (ובניקוד: ה\' או אֱלֹקִים), וסכם את תוכן הלימוד במילים פשוטות וטבעיות שלך.',
    '2. אימות מקורות מוחלט (אפס ניחוש): ציין מספר פרק, פסוק, סעיף או עמוד אך ורק אם הם הופיעו במפורש במקור שצורף או בבקשה. אם יש ספק ולו הקטן ביותר לגבי מיקום או מילה מדויקת — השמט את ציון המקור לחלוטין ואל תנחש.',
    `3. מגדר: ${genderRule}`,
    `4. ניקוד: ${nikudRule}`,
    `5. רמה ושפה: ${simpleHebrewRule} ${levelRule}`,
    '6. מסיחים בשאלות רב-ברירה: צור תמיד 4 אפשרויות באורך ובמבנה דומים מאוד כך שהתשובה הנכונה לא תבלוט לעין. שלב לעיתים מסיחים חכמים כגון "תשובות א\' וב\' נכונות" (כתשובה נכונה או כמסיח).',
    `7. ${pageBudgetRule}`,
    '8. החזר אך ורק JSON תקין התואם את הסכמה המבוקשת, בעברית.',
  ].join('\n');
}

function getSchemaHintForType(req: GenerationRequest): string {
  const count = req.questionCount ?? 6;
  switch (req.materialType) {
    case 'worksheet':
      return `{
  "title": "כותרת ראשית של דף העבודה",
  "subtitle": "שכבת גיל + תיאור קצר",
  "instructions": "הנחיה קצרה לתלמיד",
  "sourceNote": "ציון מקור רק אם ניתן במפורש",
  "sections": [
    {
      "id": "sec1",
      "kind": "word_bank_cloze",
      "title": "חלק א׳: השלמת סיכום מתוך תרמילון",
      "wordBank": ["מילה1", "מילה2", "מילה3", "מילה4", "מילה5"],
      "paragraphs": ["פסקה עם ______ (1) וגם ______ (2)."],
      "answers": ["מילה1", "מילה2"]
    },
    {
      "id": "sec2",
      "kind": "multiple_choice",
      "title": "חלק ב׳: שאלות רב-ברירה",
      "questions": [
        { "id": "q1", "question": "...", "options": ["אופציה א", "אופציה ב", "אופציה ג", "אופציה ד"], "correctIndex": 0, "explanation": "..." }
      ]
    },
    {
      "id": "sec3",
      "kind": "open_questions",
      "title": "חלק ג׳: שאלות פתוחות",
      "questions": [
        { "id": "oq1", "question": "...", "sampleAnswer": "...", "lines": 2 }
      ]
    }
  ]
}`;
    case 'daf_kesher_bundle':
      return `{
  "title": "דף קשר ומבדק",
  "subtitle": "...",
  "parashaName": "שם הפרשה",
  "gradeTarget": "${req.context === 'class_b' ? 'class_b' : 'class_d'}",
  "studyRangeText": "השבוע למדנו...",
  "summaryTitle": "סיכום הלימוד השבועי",
  "openingNote": "פתיחה חמה להורים...",
  "topicHeadings": [
    { "heading": "כותרת משנה 1", "bullets": ["משפט מסכם 1", "משפט מסכם 2"] },
    { "heading": "כותרת משנה 2", "bullets": ["...", "..."] },
    { "heading": "כותרת משנה 3", "bullets": ["...", "..."] }
  ],
  "questionsWithAnswers": [
    { "question": "שאלה מנוקדת?", "answer": "תשובה נכונה מלאה", "distractors": ["מסיח 1 באורך דומה", "מסיח 2 באורך דומה", "מסיח 3 באורך דומה"] }
  ],
  "mivdakTitle": "מבדק פרשת ...",
  "mivdakSubtitle": "הקיפו את התשובה הנכונה ביותר",
  "whatsappParentMessage": "נוסח הודעת וואטסאפ קצרה ומכבדת להורים"
}
חשוב: ספק בדיוק 10 פריטים במערך questionsWithAnswers!`;
    case 'summary':
      return `{
  "title": "כותרת הסיכום",
  "subtitle": "...",
  "intro": "פתיחה קצרה",
  "sections": [{ "heading": "נושא 1", "bullets": ["נקודה 1", "נקודה 2"] }],
  "keyTerms": [{ "term": "מושג", "definition": "הסבר קצר וברור" }],
  "reviewQuestions": [{ "question": "שאלה לחזרה", "answer": "תשובה" }]
}`;
    case 'wordsearch':
      return `{
  "title": "תפזורת — ...",
  "subtitle": "...",
  "instructions": "מצאו את המילים בטבלה:",
  "words": ["מילה1", "מילה2", "... (10-12 מילים בנות 3-8 אותיות בלבד, מילה אחת כל פעם ללא רווחים)"],
  "gridSize": ${req.context === 'class_b' ? 10 : 12},
  "allowDiagonals": ${req.context === 'class_b' ? 'false' : 'true'},
  "allowBackwards": false,
  "bonusQuestion": "שאלת בונוס קצרה",
  "bonusAnswer": "תשובה"
}`;
    case 'crossword':
      return `{
  "title": "תשבץ — ...",
  "subtitle": "...",
  "instructions": "פתרו את התשבץ לפי ההגדרות (כתיב מלא ללא רווחים):",
  "entries": [
    { "word": "מילה ללא רווחים (3-8 אותיות)", "clue": "הגדרה ברורה ומעניינת" }
  ]
}
חשוב: ספק 7-9 מילים שמשתלבות היטב באותיות נפוצות (א, ה, ו, י, מ, ת, ר, ש, ל, כ).`;
    case 'quiz':
      return `{
  "title": "חידון — ...",
  "subtitle": "...",
  "instructions": "בחרו את התשובה הנכונה:",
  "questions": [
    { "id": "q1", "question": "...", "options": ["...", "...", "...", "..."], "correctIndex": 0, "explanation": "..." }
  ],
  "bonusTieBreaker": { "question": "שאלת שובר שוויון", "answer": "תשובה" }
}
חשוב: ספק ${Math.max(5, count)} שאלות מגוונות.`;
    case 'escape_room_digital':
    case 'escape_room_print':
      return `{
  "title": "חדר בריחה — ...",
  "subtitle": "...",
  "missionTitle": "שם המשימה",
  "backstory": "סיפור מסגרת קצר ומלהיב לתחילת המשימה",
  "finalVaultCode": "קוד בן 4 ספרות המורכב מספרות התחנות",
  "victoryMessage": "ברכת ניצחון",
  "teacherSetupNotes": "הנחיות הפעלה מהירות למורה",
  "stations": [
    {
      "id": "st1",
      "roomNumber": 1,
      "title": "תחנה 1 — ...",
      "storyIntro": "תיאור החדר",
      "puzzleType": "multiple_choice או code",
      "question": "החידה המלאה",
      "options": ["אם multiple_choice אז 4 אפשרויות"],
      "correctAnswer": "התשובה הנכונה (אם multiple_choice — זהה לאחת האופציות; אם code — ספרה/מילה)",
      "codeDigitOrWord": "ספרה אחת לקוד הסופי",
      "hint1": "רמז עדין",
      "hint2": "רמז ברור יותר",
      "explanation": "הסבר קצר של הפתרון"
    }
  ]
}
חשוב: ספק 4 תחנות עם קוד סופי תואם לצירוף של codeDigitOrWord מכל התחנות.`;
    case 'games_cards':
      return `{
  "title": "משחק כרטיסיות — ...",
  "subtitle": "...",
  "gameSubType": "${req.gameSubType ?? 'bingo'}",
  "instructions": "הוראות המשחק",
  "bingoBoardsCount": 4,
  "bingoTerms": [{ "term": "מושג", "clue": "רמז שהמורה מקריא" }],
  "memoryPairs": [{ "id": "p1", "cardA": "מושג", "cardB": "פירוש תואם" }],
  "dominoTiles": [{ "leftClue": "הגדרה", "rightAnswer": "תשובה" }],
  "whoAmICards": [{ "clues": ["רמז 1", "רמז 2", "רמז 3"], "answer": "מי אני?" }]
}
ספק לפחות 9 פריטים עבור בינגו או 8 זוגות עבור זיכרון/דומינו/מי אני.`;
    case 'lesson_plan':
      return `{
  "title": "מערך שיעור — ...",
  "subtitle": "...",
  "durationMinutes": ${req.durationMinutes ?? 45},
  "objectives": ["מטרה 1", "מטרה 2"],
  "materialsNeeded": ["לוח", "דפי פעילות"],
  "openingHook": "פתיחה מסקרנת של 5 דקות",
  "steps": [
    { "phase": "שלב 1", "minutes": 10, "teacherAction": "...", "studentActivity": "..." },
    { "phase": "שלב 2", "minutes": 20, "teacherAction": "...", "studentActivity": "..." },
    { "phase": "שלב 3", "minutes": 10, "teacherAction": "...", "studentActivity": "..." }
  ],
  "summaryActivity": "סיכום השיעור",
  "backupQuickActivity": "פעילות גיבוי ל-5 דקות אם נשאר זמן",
  "attachedWorksheet": {
    "type": "worksheet",
    "instructions": "דף עבודה קצר ומהנה לתלמידים להדפסה בשיעור",
    "sections": [
      {
        "id": "sub-sec-1",
        "kind": "multiple_choice",
        "title": "חלק א׳: שאלות מחשבה וידע",
        "questions": [
          { "id": "sq1", "question": "...", "options": ["...", "...", "...", "..."], "correctIndex": 0 }
        ]
      },
      {
        "id": "sub-sec-2",
        "kind": "open_questions",
        "title": "חלק ב׳: משימה אישית / יצירתית",
        "questions": [
          { "id": "so1", "question": "...", "sampleAnswer": "...", "lines": 2 }
        ]
      }
    ]
  }
}`;
    case 'life_skills':
      return `{
  "title": "כישורי חיים — ...",
  "subtitle": "...",
  "situationTitle": "שם הסיפור / המצב",
  "shortStoryOrScenario": "סיפור קצר ומציאותי שמתאים לכיתה",
  "valuesHighlights": ["תובנה ערכית 1", "תובנה ערכית 2"],
  "guidedQuestions": [
    { "id": "ls1", "question": "שאלה רפלקטיבית", "sampleAnswer": "כיוון תשובה", "lines": 2 }
  ],
  "practicalCommitment": "קבלה טובה או משימה מעשית להמשך השבוע",
  "parentOrChavrutaNote": "הערה קצרה לשיח"
}`;
  }
}

function parseJsonFromResponse(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const stripped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(stripped) as Record<string, unknown>;
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('התשובה מה-AI לא חזרה במבנה תקין. נסה שוב.');
  }
}

function parseJsonArrayFromResponse(raw: string): unknown[] {
  const trimmed = raw.trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { ideas?: unknown[] }).ideas)) {
      return (parsed as { ideas: unknown[] }).ideas;
    }
  } catch {
    const start = trimmed.indexOf('[');
    const end = trimmed.lastIndexOf(']');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as unknown[];
    }
  }
  throw new Error('לא התקבלו הצעות במבנה תקין.');
}

function normalizeGeminiError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid|401|403/i.test(msg)) {
    return new Error(
      'מפתח ה-Gemini API אינו תקין או שפג תוקפו. בדוק את המפתח במסך ההגדרות.',
    );
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return new Error(
      'הגעת למגבלת הקריאות הזמנית של המסלול החינמי ב-Gemini. המתן דקה ונסה שוב, או החלף למודל חלופי בהגדרות.',
    );
  }
  if (/fetch|network|Failed to fetch/i.test(msg)) {
    return new Error('בעיית תקשורת בחיבור ל-Gemini. בדוק חיבור לאינטרנט ונסה שוב.');
  }
  return new Error(`שגיאה ביצירת התוכן: ${msg}`);
}

const FALLBACK_FREE_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
];

function extractInteractionText(interaction: unknown): string {
  const obj = interaction as {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj?.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  if (Array.isArray(obj?.steps)) {
    const texts: string[] = [];
    for (const step of obj.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c.type === 'text' && typeof c.text === 'string') {
            texts.push(c.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join('\n');
  }
  return '';
}

async function runGeminiCall(params: {
  apiKey: string;
  model: string;
  systemInstruction?: string;
  input: unknown;
  expectJson: boolean;
}): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey.trim() });
  const modelsToTry = Array.from(
    new Set([params.model, ...FALLBACK_FREE_MODELS]),
  );

  let lastErr: unknown;

  for (const currentModel of modelsToTry) {
    try {
      const baseReq: Record<string, unknown> = {
        model: currentModel,
        input: params.input,
        store: false,
      };
      if (params.systemInstruction) {
        baseReq.system_instruction = params.systemInstruction;
      }
      if (params.expectJson) {
        // Use application/json WITHOUT an empty schema object (empty schema causes 400 or {})
        baseReq.response_format = {
          type: 'text',
          mime_type: 'application/json',
        };
      }

      const interaction = await ai.interactions.create(baseReq as never);
      const txt = extractInteractionText(interaction);
      if (txt.trim()) return txt;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);

      // If API key is invalid or rate-limited, stop immediately and report clearly
      if (/API_KEY_INVALID|API key not valid|401|403/i.test(msg)) {
        throw err;
      }

      // If response_format caused a 400 INVALID_ARGUMENT, retry once without response_format
      if (params.expectJson && /400|INVALID_ARGUMENT|response_format|schema/i.test(msg)) {
        try {
          const retryReq: Record<string, unknown> = {
            model: currentModel,
            input: params.input,
            store: false,
          };
          if (params.systemInstruction) {
            retryReq.system_instruction = params.systemInstruction;
          }
          const retryRes = await ai.interactions.create(retryReq as never);
          const retryTxt = extractInteractionText(retryRes);
          if (retryTxt.trim()) return retryTxt;
        } catch (retryErr) {
          lastErr = retryErr;
        }
      }

      // If model not found (404) or unsupported, continue to next fallback model
      if (/404|NOT_FOUND|not found|not supported/i.test(msg)) {
        continue;
      }

      throw err;
    }
  }

  throw lastErr ?? new Error('לא התקבלה תשובה מה-AI. נסה שוב.');
}

export async function testGeminiConnection(
  apiKey: string,
  model: string,
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error('יש להזין מפתח Gemini API תחילה.');
  }
  try {
    const text = await runGeminiCall({
      apiKey,
      model,
      input: 'השב במילה אחת בעברית: תקין',
      expectJson: false,
    });
    return text.trim() || 'החיבור תקין!';
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export async function generateMaterialWithGemini(
  req: GenerationRequest,
  apiKey: string,
  model: string,
): Promise<MaterialDocument> {
  if (!apiKey.trim()) {
    throw new Error(
      'לא הוגדר מפתח Gemini API בהגדרות. ניתן להגדיר מפתח חינמי בדקה במסך "הגדרות", או להשתמש בכפתור "טען דוגמה מוכנה".',
    );
  }

  const schemaText = getSchemaHintForType(req);

  const promptText = [
    `בקשת יצירה:`,
    `- סוג תוצר: ${req.materialType}`,
    `- מסגרת: ${req.context} (${req.gradeLabel})`,
    `- מגדר יעד: ${req.gender === 'boys' ? 'בנים בלבד' : 'בנות בלבד'}`,
    `- מקצוע: ${req.customSubjectLabel || req.subject}`,
    `- נושא מרכזי: ${req.topic}`,
    req.sourceText ? `\nחומר מקור להסתמכות מדויקת:\n${req.sourceText.slice(0, 28000)}` : '',
    `\nהחזר אך ורק JSON תקין (ללא טקסט לפניו או אחריו) במבנה הבא:\n${schemaText}`,
  ]
    .filter(Boolean)
    .join('\n');

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mime_type: string }
    | { type: 'document'; data: string; mime_type: string }
  > = [{ type: 'text', text: promptText }];

  if (req.sourceAttachment) {
    if (req.sourceAttachment.mimeType.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        data: req.sourceAttachment.dataBase64,
        mime_type: req.sourceAttachment.mimeType,
      });
    } else if (req.sourceAttachment.mimeType === 'application/pdf') {
      inputBlocks.push({
        type: 'document',
        data: req.sourceAttachment.dataBase64,
        mime_type: 'application/pdf',
      });
    }
  }

  try {
    const raw = await runGeminiCall({
      apiKey,
      model,
      systemInstruction: buildSystemInstruction(req),
      input: inputBlocks.length === 1 ? promptText : inputBlocks,
      expectJson: true,
    });

    const parsed = parseJsonFromResponse(raw);
    return buildDocumentFromParsed(req, parsed);
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((v) => String(v ?? '').trim()).filter(Boolean);
}

function normalizeMcOptions(raw: unknown): [string, string, string, string] {
  const arr = asStringArray(raw);
  while (arr.length < 4) {
    arr.push(`אפשרות ${arr.length + 1}`);
  }
  return [arr[0], arr[1], arr[2], arr[3]];
}

function normalizeMcQuestions(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const q = (item && typeof item === 'object' ? item : {}) as Record<
      string,
      unknown
    >;
    const ci = Number(q.correctIndex ?? 0);
    const safeCi = (ci >= 0 && ci <= 3 ? ci : 0) as 0 | 1 | 2 | 3;
    return {
      id: String(q.id || `q-${idx + 1}`),
      question: String(q.question || `שאלה ${idx + 1}`),
      options: normalizeMcOptions(q.options),
      correctIndex: safeCi,
      explanation: q.explanation ? String(q.explanation) : undefined,
      sourceRef: q.sourceRef ? String(q.sourceRef) : undefined,
    };
  });
}

function normalizeOpenQuestions(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const q = (item && typeof item === 'object' ? item : {}) as Record<
      string,
      unknown
    >;
    return {
      id: String(q.id || `oq-${idx + 1}`),
      question: String(q.question || `שאלה ${idx + 1}`),
      sampleAnswer: String(q.sampleAnswer || ''),
      lines: typeof q.lines === 'number' && q.lines > 0 ? q.lines : 2,
      sourceRef: q.sourceRef ? String(q.sourceRef) : undefined,
    };
  });
}

function normalizeWorksheetPayload(parsed: Record<string, unknown>) {
  const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];
  const sections = rawSections.map((rawSec, idx) => {
    const s = (rawSec && typeof rawSec === 'object' ? rawSec : {}) as Record<
      string,
      unknown
    >;
    const kind = String(s.kind || 'open_questions');
    const id = String(s.id || `sec-${idx + 1}`);
    const title = String(s.title || `חלק ${idx + 1}`);

    if (kind === 'word_bank_cloze') {
      return {
        id,
        kind: 'word_bank_cloze' as const,
        title,
        wordBank: asStringArray(s.wordBank),
        paragraphs: asStringArray(s.paragraphs),
        answers: asStringArray(s.answers),
      };
    }
    if (kind === 'multiple_choice') {
      return {
        id,
        kind: 'multiple_choice' as const,
        title,
        questions: normalizeMcQuestions(s.questions),
      };
    }
    if (kind === 'true_false') {
      const items = Array.isArray(s.items)
        ? s.items.map((it, ii) => {
            const o = (it && typeof it === 'object' ? it : {}) as Record<
              string,
              unknown
            >;
            return {
              id: String(o.id || `tf-${ii + 1}`),
              statement: String(o.statement || ''),
              isTrue: Boolean(o.isTrue),
              correction: o.correction ? String(o.correction) : undefined,
            };
          })
        : [];
      return { id, kind: 'true_false' as const, title, items };
    }
    if (kind === 'matching') {
      const pairs = Array.isArray(s.pairs)
        ? s.pairs.map((p, pi) => {
            const o = (p && typeof p === 'object' ? p : {}) as Record<
              string,
              unknown
            >;
            return {
              id: String(o.id || `pair-${pi + 1}`),
              rightItem: String(o.rightItem || ''),
              leftItem: String(o.leftItem || ''),
            };
          })
        : [];
      return { id, kind: 'matching' as const, title, pairs };
    }
    if (kind === 'embedded_wordsearch') {
      return {
        id,
        kind: 'embedded_wordsearch' as const,
        title,
        words: asStringArray(s.words),
        size: Number(s.size) || 10,
        allowDiagonals: Boolean(s.allowDiagonals),
      };
    }
    if (kind === 'challenge_box') {
      return {
        id,
        kind: 'challenge_box' as const,
        title,
        prompt: String(s.prompt || ''),
        sampleAnswer: String(s.sampleAnswer || ''),
      };
    }
    return {
      id,
      kind: 'open_questions' as const,
      title,
      questions: normalizeOpenQuestions(s.questions),
    };
  });

  return {
    type: 'worksheet' as const,
    instructions: String(parsed.instructions || 'קראו היטב וענו על השאלות:'),
    sourceNote: parsed.sourceNote ? String(parsed.sourceNote) : undefined,
    sections,
  };
}

export function normalizePayload(
  req: GenerationRequest,
  parsed: Record<string, unknown>,
): MaterialPayload {
  switch (req.materialType) {
    case 'worksheet':
      return normalizeWorksheetPayload(parsed);

    case 'daf_kesher_bundle': {
      const rawQs = Array.isArray(parsed.questionsWithAnswers)
        ? parsed.questionsWithAnswers.map((item) => {
            const o = (item && typeof item === 'object' ? item : {}) as Record<
              string,
              unknown
            >;
            const dist = asStringArray(o.distractors);
            while (dist.length < 3) dist.push(`אפשרות אחרת ${dist.length + 1}`);
            return {
              question: String(o.question || ''),
              answer: String(o.answer || ''),
              distractors: [dist[0], dist[1], dist[2]] as [
                string,
                string,
                string,
              ],
            };
          })
        : [];
      const targetMode =
        req.context === 'class_b' ? 'grade_b_10_mc' : 'grade_d_6mc_4open';
      const mivdak = buildMatchingMivdak(rawQs, targetMode, Date.now() % 9999);
      const topicHeadings = Array.isArray(parsed.topicHeadings)
        ? parsed.topicHeadings.map((sec) => {
            const s = (sec && typeof sec === 'object' ? sec : {}) as Record<
              string,
              unknown
            >;
            return {
              heading: String(s.heading || ''),
              bullets: asStringArray(s.bullets),
            };
          })
        : [];
      return {
        type: 'daf_kesher_bundle',
        parashaName: String(parsed.parashaName || req.topic),
        gradeTarget: req.context === 'class_b' ? 'class_b' : 'class_d',
        studyRangeText: String(parsed.studyRangeText || ''),
        summaryTitle: String(parsed.summaryTitle || 'סיכום הלימוד השבועי'),
        openingNote: String(parsed.openingNote || ''),
        topicHeadings,
        questionsWithAnswers: rawQs,
        isNaviExam: Boolean(parsed.isNaviExam),
        naviExamNote: parsed.naviExamNote
          ? String(parsed.naviExamNote)
          : undefined,
        mivdakTitle: String(parsed.mivdakTitle || `מבדק ${req.topic}`),
        mivdakSubtitle: String(
          parsed.mivdakSubtitle || 'הקיפו את התשובה הנכונה ביותר',
        ),
        mivdakMcQuestions: mivdak.mcQuestions,
        mivdakOpenQuestions: mivdak.openQuestions,
        whatsappParentMessage: String(
          parsed.whatsappParentMessage ||
            `שבוע טוב הורים יקרים! מצורף דף הקשר השבועי (${req.topic}). בהצלחה רבה במבדק!`,
        ),
      } satisfies DafKesherBundleData;
    }

    case 'summary':
      return {
        type: 'summary',
        intro: String(parsed.intro || ''),
        sections: Array.isArray(parsed.sections)
          ? parsed.sections.map((sec) => {
              const s = (sec && typeof sec === 'object' ? sec : {}) as Record<
                string,
                unknown
              >;
              return {
                heading: String(s.heading || ''),
                bullets: asStringArray(s.bullets),
              };
            })
          : [],
        keyTerms: Array.isArray(parsed.keyTerms)
          ? parsed.keyTerms.map((t) => {
              const o = (t && typeof t === 'object' ? t : {}) as Record<
                string,
                unknown
              >;
              return {
                term: String(o.term || ''),
                definition: String(o.definition || ''),
              };
            })
          : [],
        reviewQuestions: Array.isArray(parsed.reviewQuestions)
          ? parsed.reviewQuestions.map((rq) => {
              const o = (rq && typeof rq === 'object' ? rq : {}) as Record<
                string,
                unknown
              >;
              return {
                question: String(o.question || ''),
                answer: String(o.answer || ''),
              };
            })
          : [],
      };

    case 'wordsearch':
      return {
        type: 'wordsearch',
        instructions: String(
          parsed.instructions || 'מצאו את המילים בטבלה:',
        ),
        words: asStringArray(parsed.words),
        gridSize: Number(parsed.gridSize) || (req.context === 'class_b' ? 10 : 12),
        allowDiagonals: Boolean(parsed.allowDiagonals),
        allowBackwards: Boolean(parsed.allowBackwards),
        bonusQuestion: parsed.bonusQuestion
          ? String(parsed.bonusQuestion)
          : undefined,
        bonusAnswer: parsed.bonusAnswer ? String(parsed.bonusAnswer) : undefined,
      };

    case 'crossword':
      return {
        type: 'crossword',
        instructions: String(
          parsed.instructions || 'פתרו את התשבץ לפי ההגדרות:',
        ),
        entries: Array.isArray(parsed.entries)
          ? parsed.entries.map((en) => {
              const o = (en && typeof en === 'object' ? en : {}) as Record<
                string,
                unknown
              >;
              return {
                word: String(o.word || ''),
                clue: String(o.clue || ''),
              };
            })
          : [],
      };

    case 'quiz':
      return {
        type: 'quiz',
        instructions: String(
          parsed.instructions || 'בחרו את התשובה הנכונה:',
        ),
        questions: normalizeMcQuestions(parsed.questions),
        bonusTieBreaker:
          parsed.bonusTieBreaker && typeof parsed.bonusTieBreaker === 'object'
            ? {
                question: String(
                  (parsed.bonusTieBreaker as Record<string, unknown>).question ||
                    '',
                ),
                answer: String(
                  (parsed.bonusTieBreaker as Record<string, unknown>).answer ||
                    '',
                ),
              }
            : undefined,
      };

    case 'escape_room_digital':
    case 'escape_room_print':
      return {
        type: req.materialType,
        missionTitle: String(parsed.missionTitle || req.topic),
        backstory: String(parsed.backstory || ''),
        finalVaultCode: String(parsed.finalVaultCode || '1234'),
        victoryMessage: String(
          parsed.victoryMessage || 'כל הכבוד! פיצחתם את כל התחנות בהצלחה!',
        ),
        teacherSetupNotes: String(parsed.teacherSetupNotes || ''),
        stations: Array.isArray(parsed.stations)
          ? parsed.stations.map((st, idx) => {
              const o = (st && typeof st === 'object' ? st : {}) as Record<
                string,
                unknown
              >;
              return {
                id: String(o.id || `st-${idx + 1}`),
                roomNumber: Number(o.roomNumber) || idx + 1,
                title: String(o.title || `תחנה ${idx + 1}`),
                storyIntro: String(o.storyIntro || ''),
                puzzleType:
                  o.puzzleType === 'multiple_choice' ||
                  o.puzzleType === 'order' ||
                  o.puzzleType === 'riddle'
                    ? o.puzzleType
                    : 'code',
                question: String(o.question || ''),
                options: Array.isArray(o.options)
                  ? asStringArray(o.options)
                  : undefined,
                correctAnswer: String(o.correctAnswer || ''),
                codeDigitOrWord: String(o.codeDigitOrWord || String(idx + 1)),
                hint1: String(o.hint1 || 'קראו שוב בעיון.'),
                hint2: String(o.hint2 || 'בדקו את הפרט המרכזי בשאלה.'),
                explanation: String(o.explanation || ''),
              };
            })
          : [],
      };

    case 'games_cards':
      return {
        type: 'games_cards',
        gameSubType:
          (parsed.gameSubType as 'bingo' | 'memory' | 'domino' | 'who_am_i') ||
          req.gameSubType ||
          'bingo',
        instructions: String(parsed.instructions || 'הוראות המשחק:'),
        bingoBoardsCount: Number(parsed.bingoBoardsCount) || 4,
        bingoTerms: Array.isArray(parsed.bingoTerms)
          ? parsed.bingoTerms.map((t) => {
              const o = (t && typeof t === 'object' ? t : {}) as Record<
                string,
                unknown
              >;
              return {
                term: String(o.term || ''),
                clue: String(o.clue || ''),
              };
            })
          : undefined,
        memoryPairs: Array.isArray(parsed.memoryPairs)
          ? parsed.memoryPairs.map((p, idx) => {
              const o = (p && typeof p === 'object' ? p : {}) as Record<
                string,
                unknown
              >;
              return {
                id: String(o.id || `mp-${idx + 1}`),
                cardA: String(o.cardA || ''),
                cardB: String(o.cardB || ''),
              };
            })
          : undefined,
        dominoTiles: Array.isArray(parsed.dominoTiles)
          ? parsed.dominoTiles.map((d) => {
              const o = (d && typeof d === 'object' ? d : {}) as Record<
                string,
                unknown
              >;
              return {
                leftClue: String(o.leftClue || ''),
                rightAnswer: String(o.rightAnswer || ''),
              };
            })
          : undefined,
        whoAmICards: Array.isArray(parsed.whoAmICards)
          ? parsed.whoAmICards.map((w) => {
              const o = (w && typeof w === 'object' ? w : {}) as Record<
                string,
                unknown
              >;
              const clues = asStringArray(o.clues);
              while (clues.length < 3) clues.push('');
              return {
                clues: [clues[0], clues[1], clues[2]] as [
                  string,
                  string,
                  string,
                ],
                answer: String(o.answer || ''),
              };
            })
          : undefined,
      };

    case 'lesson_plan':
      return {
        type: 'lesson_plan',
        durationMinutes:
          Number(parsed.durationMinutes) || req.durationMinutes || 45,
        objectives: asStringArray(parsed.objectives),
        materialsNeeded: asStringArray(parsed.materialsNeeded),
        openingHook: String(parsed.openingHook || ''),
        steps: Array.isArray(parsed.steps)
          ? parsed.steps.map((st, idx) => {
              const o = (st && typeof st === 'object' ? st : {}) as Record<
                string,
                unknown
              >;
              return {
                phase: String(o.phase || `שלב ${idx + 1}`),
                minutes: Number(o.minutes) || 10,
                teacherAction: String(o.teacherAction || ''),
                studentActivity: String(o.studentActivity || ''),
              };
            })
          : [],
        summaryActivity: String(parsed.summaryActivity || ''),
        backupQuickActivity: String(parsed.backupQuickActivity || ''),
        attachedWorksheet:
          parsed.attachedWorksheet &&
          typeof parsed.attachedWorksheet === 'object'
            ? normalizeWorksheetPayload(
                parsed.attachedWorksheet as Record<string, unknown>,
              )
            : undefined,
      };

    case 'life_skills':
      return {
        type: 'life_skills',
        situationTitle: String(parsed.situationTitle || req.topic),
        shortStoryOrScenario: String(parsed.shortStoryOrScenario || ''),
        valuesHighlights: asStringArray(parsed.valuesHighlights),
        guidedQuestions: normalizeOpenQuestions(parsed.guidedQuestions),
        practicalCommitment: String(parsed.practicalCommitment || ''),
        parentOrChavrutaNote: parsed.parentOrChavrutaNote
          ? String(parsed.parentOrChavrutaNote)
          : undefined,
      };
  }
}

function buildDocumentFromParsed(
  req: GenerationRequest,
  parsed: Record<string, unknown>,
): MaterialDocument {
  const now = new Date().toISOString();
  const title =
    typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title.trim()
      : `${req.topic}`;
  const subtitle =
    typeof parsed.subtitle === 'string' && parsed.subtitle.trim()
      ? parsed.subtitle.trim()
      : `תלמוד תורה "אורות רש"י" • ${req.gradeLabel} ${req.gender === 'boys' ? 'בנים' : 'בנות'}`;

  const payload = normalizePayload(req, parsed);
  const fallback = createDemoMaterial(req.materialType);

  const resolvedTargetPages =
    req.targetPages ?? getDefaultTargetPages(req.materialType);
  const autoTwoColumns =
    req.materialType === 'daf_kesher_bundle' ||
    (payload.type === 'quiz' &&
      resolvedTargetPages === 1 &&
      payload.questions.length >= 6);

  const rawDoc: MaterialDocument = {
    id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    subtitle,
    subject: req.subject,
    subjectLabel: req.customSubjectLabel,
    context: req.context,
    gradeLabel: req.gradeLabel,
    gender: req.gender,
    nikud: req.nikud,
    difficulty: req.difficulty,
    materialType: req.materialType,
    createdAt: now,
    updatedAt: now,
    hebrewDateStr: formatHebrewDate(),
    printOptions: {
      ...fallback.printOptions,
      showChavruta: Boolean(req.showChavruta),
      simpleHebrew: Boolean(req.simpleHebrew),
      twoColumns: autoTwoColumns,
      targetPages: resolvedTargetPages,
      borderStyle:
        req.materialType === 'daf_kesher_bundle' ? 'classic_trees' : 'clean',
    },
    payload,
    genizahAudit: { clean: true, autoReplacedCount: 0, findings: [] },
  };

  return sanitizeMaterialForGenizah(rawDoc);
}

export async function generateSubstituteIdeasWithGemini(
  gradeLabel: string,
  gender: GenderMode,
  durationMinutes: number,
  optionalTopic: string,
  apiKey: string,
  model: string,
): Promise<SubstituteIdea[]> {
  if (!apiKey.trim()) {
    return getOfflineSubstituteIdeas(gradeLabel, gender, optionalTopic);
  }

  const genderStr = gender === 'boys' ? 'בנים' : 'בנות';
  const prompt = [
    `הצע 5 רעיונות יצירתיים, מרתקים ומותאמים לשיעור מילוי מקום עבור ${gradeLabel} (${genderStr}) למשך ${durationMinutes} דקות.`,
    optionalTopic.trim()
      ? `התמקד או שלב את הנושא שביקש המורה: "${optionalTopic.trim()}".`
      : 'גוון בין תחומי דעת שונים שמתאימים למילוי מקום מוצלח (שפה/חידות, מדעים וטבע, ידיעת הארץ/היסטוריה, חשיבה ולוגיקה, ערכים ודרך ארץ, אמנות/יצירה).',
    'הקפד על כללי שומר גניזה (ללא פסוקים שלמים, רק ה\' או אלקים) ולשון המתאימה למגדר הנבחר בלבד.',
    'החזר אך ורק מערך JSON תקין במבנה: [{"id":"...","title":"...","subjectLabel":"...","hook":"פתיחה מושכת ל-3 דקות","activitySummary":"מה עושים בכיתה","recommendedOutput":"lesson_plan או worksheet או quiz או escape_room_print"}].',
  ].join('\n');

  try {
    const raw = await runGeminiCall({
      apiKey,
      model,
      input: prompt,
      expectJson: true,
    });
    const arr = parseJsonArrayFromResponse(raw || '[]');
    return arr.map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<
        string,
        unknown
      >;
      return {
        id: String(obj.id || `sub-idea-${idx + 1}`),
        title: String(obj.title || 'רעיון לשיעור'),
        subjectLabel: String(obj.subjectLabel || 'נושא חופשי'),
        hook: String(obj.hook || ''),
        activitySummary: String(obj.activitySummary || ''),
        recommendedOutput:
          (obj.recommendedOutput as MaterialType) || 'lesson_plan',
      };
    });
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

export function getOfflineSubstituteIdeas(
  gradeLabel: string,
  gender: GenderMode,
  optionalTopic = '',
): SubstituteIdea[] {
  const target = `${gradeLabel} (${gender === 'boys' ? 'בנים' : 'בנות'})`;
  const customIdea: SubstituteIdea[] = optionalTopic.trim()
    ? [
        {
          id: 'custom-topic',
          title: `שיעור חווייתי בנושא: ${optionalTopic.trim()}`,
          subjectLabel: optionalTopic.trim(),
          hook: 'פתיחה עם חידת ניחוש קצרה על הלוח ושיתוף התלמידים.',
          activitySummary: `שיעור מותאם עבור ${target} הכולל הסבר מרתק ודף פעילות מודפס.`,
          recommendedOutput: 'lesson_plan',
        },
      ]
    : [];

  return [
    ...customIdea,
    {
      id: 'sub-1',
      title: 'בלשי כתב הציורים העתיק (שפה והיסטוריה)',
      subjectLabel: 'היסטוריה ושפה עברית',
      hook: 'כותבים על הלוח מילה בכתב סמלים ונותנים לכיתה לפענח תוך 60 שניות.',
      activitySummary: `מתאים מאוד ל${target}: הכרת התפתחות האותיות העבריות + משימת צופן וחתימה אישית.`,
      recommendedOutput: 'lesson_plan',
    },
    {
      id: 'sub-2',
      title: 'תעלומות היקום והטבע — עובדות מפתיעות (מדעים)',
      subjectLabel: 'מדעים וטבע',
      hook: 'שאלת "אמת או אגדה" על בעלי חיים פלאיים והמערכת הסביבתית.',
      activitySummary: 'חידון תחרותי בקבוצות + דף חידות וגילוי קצר להדפסה.',
      recommendedOutput: 'quiz',
    },
    {
      id: 'sub-3',
      title: 'אתגר הגיון, חידות גפרורים ומבוכי חשיבה (לוגיקה)',
      subjectLabel: 'מתמטיקה וחשיבה יצירתית',
      hook: 'חידה מתמטית קצרה ללא מספרים שמפתיעה את כל הכיתה.',
      activitySummary: 'עבודה בחברותות על 5 חידות מדורגות מהקל למאתגר.',
      recommendedOutput: 'worksheet',
    },
    {
      id: 'sub-4',
      title: 'מסע בערי ארץ ישראל — מגלים את המפה (ידיעת הארץ)',
      subjectLabel: 'גאוגרפיה וידיעת הארץ',
      hook: 'תחרות "מי מכיר הכי הרבה ערים מצפון לדרום ב-30 שניות".',
      activitySummary: 'תפזורת או תשבץ ערים ואתרים + 3 סיפורים קצרים על מקומות בארץ.',
      recommendedOutput: 'wordsearch',
    },
    {
      id: 'sub-5',
      title: 'כוחה של מילה טובה ומנהיגות בכיתה (כישורי חיים)',
      subjectLabel: 'כישורי חיים וערכים',
      hook: 'ניסוי "חוט הצמר" או תרחיש כיתתי אמיתי שמבקש פתרון חכם.',
      activitySummary: 'סיפור קצר, דילמות חברתיות ודף קבלה מעשית לשבוע הקרוב.',
      recommendedOutput: 'life_skills',
    },
  ];
}

export async function generateDifferentiatedLevels(
  baseReq: GenerationRequest,
  apiKey: string,
  model: string,
): Promise<Record<DifficultyLevel, MaterialDocument>> {
  const levels: DifficultyLevel[] = ['basic', 'standard', 'challenge'];
  const labels: Record<DifficultyLevel, string> = {
    basic: 'רמה בסיסית',
    standard: 'רמה רגילה',
    challenge: 'רמת אתגר',
  };
  const results = await Promise.all(
    levels.map(async (lvl) => {
      const doc = await generateMaterialWithGemini(
        {
          ...baseReq,
          difficulty: lvl,
          nikud: lvl === 'basic' ? 'full' : baseReq.nikud,
          simpleHebrew: lvl === 'basic' ? true : baseReq.simpleHebrew,
        },
        apiKey,
        model,
      );
      doc.subtitle = `${doc.subtitle} • ${labels[lvl]}`;
      doc.difficulty = lvl;
      return [lvl, doc] as const;
    }),
  );
  return Object.fromEntries(results) as Record<DifficultyLevel, MaterialDocument>;
}

export async function convertMaterialToType(
  sourceDoc: MaterialDocument,
  targetType: MaterialType,
  apiKey: string,
  model: string,
): Promise<MaterialDocument> {
  const serializedSource = JSON.stringify(sourceDoc.payload);
  return generateMaterialWithGemini(
    {
      materialType: targetType,
      context: sourceDoc.context,
      gradeLabel: sourceDoc.gradeLabel,
      gender: sourceDoc.gender,
      nikud: sourceDoc.nikud,
      subject: sourceDoc.subject,
      customSubjectLabel: sourceDoc.subjectLabel,
      topic: sourceDoc.title,
      sourceText: `המר את החומר הבא לתוצר מסוג ${targetType} תוך שמירה על אותם תכנים ודיוק:\n${serializedSource}`,
      simpleHebrew: sourceDoc.printOptions.simpleHebrew,
      showChavruta: sourceDoc.printOptions.showChavruta,
    },
    apiKey,
    model,
  );
}

export function getNikudDefaultForContext(
  context: GenerationRequest['context'],
  materialType: MaterialType,
): NikudMode {
  if (context === 'class_b' || context === 'individual') return 'full';
  if (
    materialType === 'summary' ||
    materialType === 'daf_kesher_bundle' ||
    materialType === 'worksheet'
  ) {
    return 'full';
  }
  return 'hard_words';
}
