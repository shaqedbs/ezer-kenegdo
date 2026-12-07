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

function buildSystemInstruction(req: GenerationRequest): string {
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

  return [
    'אתה עוזר הוראה פדגוגי אישי של הרב שקד בן סימון בתלמוד תורה ממ"ד "אורות רש"י" נתניה.',
    'כללי ברזל מחייבים — אין לחרוג מהם אף פעם:',
    '1. שומר גניזה מוחלט: אסור בהחלט לצטט פסוקים שלמים או חלקי פסוקים מהתורה/נ"ך שגורמים לחיוב גניזה, ואסור בהחלט לכתוב שמות קדושים (י-ה-ו-ה, אלהים/אלוהים, א-ד-נ-י וכו\'). כתוב אך ורק "ה\'" או "אלקים" (ובניקוד: ה\' או אֱלֹקִים), וסכם את תוכן הלימוד במילים פשוטות וטבעיות שלך.',
    '2. אימות מקורות מוחלט (אפס ניחוש): ציין מספר פרק, פסוק, סעיף או עמוד אך ורק אם הם הופיעו במפורש במקור שצורף או בבקשה. אם יש ספק ולו הקטן ביותר לגבי מיקום או מילה מדויקת — השמט את ציון המקור לחלוטין ואל תנחש.',
    `3. מגדר: ${genderRule}`,
    `4. ניקוד: ${nikudRule}`,
    `5. רמה ושפה: ${simpleHebrewRule} ${levelRule}`,
    '6. מסיחים בשאלות רב-ברירה: צור תמיד 4 אפשרויות באורך ובמבנה דומים מאוד כך שהתשובה הנכונה לא תבלוט לעין. שלב לעיתים מסיחים חכמים כגון "תשובות א\' וב\' נכונות" (כתשובה נכונה או כמסיח).',
    '7. החזר אך ורק JSON תקין התואם את הסכמה המבוקשת, בעברית.',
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

export async function testGeminiConnection(
  apiKey: string,
  model: string,
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error('יש להזין מפתח Gemini API תחילה.');
  }
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const interaction = await ai.interactions.create({
      model,
      input: 'השב במילה אחת בעברית: תקין',
      store: false,
    });
    return interaction.output_text?.trim() || 'החיבור תקין!';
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

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const schemaText = getSchemaHintForType(req);

  const promptText = [
    `בקשת יצירה:`,
    `- סוג תוצר: ${req.materialType}`,
    `- מסגרת: ${req.context} (${req.gradeLabel})`,
    `- מגדר יעד: ${req.gender === 'boys' ? 'בנים בלבד' : 'בנות בלבד'}`,
    `- מקצוע: ${req.customSubjectLabel || req.subject}`,
    `- נושא מרכזי: ${req.topic}`,
    req.sourceText ? `\nחומר מקור להסתמכות מדויקת:\n${req.sourceText.slice(0, 28000)}` : '',
    `\nהחזר JSON מדויק במבנה הבא:\n${schemaText}`,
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
    const interaction = await ai.interactions.create({
      model,
      system_instruction: buildSystemInstruction(req),
      input: inputBlocks.length === 1 ? promptText : (inputBlocks as never),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: { type: 'object' },
      },
      store: false,
    });

    const raw = interaction.output_text || '';
    const parsed = parseJsonFromResponse(raw);
    return buildDocumentFromParsed(req, parsed);
  } catch (err) {
    throw normalizeGeminiError(err);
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

  let payload: MaterialPayload;

  if (req.materialType === 'daf_kesher_bundle') {
    const rawQs = Array.isArray(parsed.questionsWithAnswers)
      ? (parsed.questionsWithAnswers as DafKesherBundleData['questionsWithAnswers'])
      : [];
    const targetMode =
      req.context === 'class_b' ? 'grade_b_10_mc' : 'grade_d_6mc_4open';
    const mivdak = buildMatchingMivdak(rawQs, targetMode, Date.now() % 9999);
    payload = {
      type: 'daf_kesher_bundle',
      parashaName: String(parsed.parashaName || req.topic),
      gradeTarget: req.context === 'class_b' ? 'class_b' : 'class_d',
      studyRangeText: String(parsed.studyRangeText || ''),
      summaryTitle: String(parsed.summaryTitle || 'סיכום הלימוד השבועי'),
      openingNote: String(parsed.openingNote || ''),
      topicHeadings: Array.isArray(parsed.topicHeadings)
        ? (parsed.topicHeadings as DafKesherBundleData['topicHeadings'])
        : [],
      questionsWithAnswers: rawQs,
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
    };
  } else {
    payload = {
      ...parsed,
      type: req.materialType,
    } as unknown as MaterialPayload;
  }

  const fallback = createDemoMaterial(req.materialType);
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
      twoColumns: req.materialType === 'daf_kesher_bundle',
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
    // Return instant curated ideas even without API key
    return getOfflineSubstituteIdeas(gradeLabel, gender, optionalTopic);
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const genderStr = gender === 'boys' ? 'בנים' : 'בנות';
  const prompt = [
    `הצע 5 רעיונות יצירתיים, מרתקים ומותאמים לשיעור מילוי מקום עבור ${gradeLabel} (${genderStr}) למשך ${durationMinutes} דקות.`,
    optionalTopic.trim()
      ? `התמקד או שלב את הנושא שביקש המורה: "${optionalTopic.trim()}".`
      : 'גוון בין תחומי דעת שונים שמתאימים למילוי מקום מוצלח (שפה/חידות, מדעים וטבע, ידיעת הארץ/היסטוריה, חשיבה ולוגיקה, ערכים ודרך ארץ, אמנות/יצירה).',
    'הקפד על כללי שומר גניזה (ללא פסוקים שלמים, רק ה\' או אלקים) ולשון המתאימה למגדר הנבחר בלבד.',
    'החזר מערך JSON של אובייקטים במבנה: [{"id":"...","title":"...","subjectLabel":"...","hook":"פתיחה מושכת ל-3 דקות","activitySummary":"מה עושים בכיתה","recommendedOutput":"lesson_plan או worksheet או quiz או escape_room_print"}].',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: { type: 'array' },
      },
      store: false,
    });
    const arr = parseJsonArrayFromResponse(interaction.output_text || '[]');
    return arr.map((item, idx) => {
      const obj = item as Record<string, unknown>;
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
