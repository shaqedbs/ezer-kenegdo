import type {
  GenizahAuditReport,
  GenizahFinding,
  MaterialDocument,
} from '../types/material';

const NIKUD_RE = /[\u0591-\u05C7]/g;
const TAAMIM_RE = /[\u0591-\u05AF]/g;

export function stripNikud(text: string): string {
  return text.replace(NIKUD_RE, '');
}

const NI = '[\\u0591-\\u05C7]*';

// Sacred names patterns (only matching at safe Hebrew word boundaries/prefixes)
const TETRAGRAMMATON_RE = new RegExp(
  `(^|[^א-ת]|[ובלכמהש]${NI})(י${NI}ה${NI}ו${NI}ה${NI})(?![א-ת])`,
  'g',
);

// Matches אלהים, אלוהים, אלהי, אלהינו, אלהיך, אלהיכם, אלהיהם (with or without vav / nikud)
const ELOHIM_RE = new RegExp(
  `(^|[^א-ת]|[ובלכמהש]${NI})(א${NI}ל${NI}(?:ו${NI})?)(ה)(${NI}(?:י${NI}(?:ם|נו|ך|כם|הם)?))(?![א-ת])`,
  'g',
);

// Matches אֲדֹנָי (not אֲדוֹנִי with vav)
const ADONAI_NIKUD_RE = new RegExp(
  `(^|[^א-ת]|[ובלכמהש]${NI})(א[\u05B0-\u05BC]*ד[\u05B9\u05BA]?נ[\u05B8\u05B7]?י${NI})(?![א-ת])`,
  'g',
);

// Matches אֵל when clearly Divine title (e.g. אֵל חַי, אֵל רַחוּם, הָאֵל הַגָּדוֹל, אֵל שַׁדַּי) — never preposition אֶל
const KEL_TITLE_RE = new RegExp(
  `(^|[^א-ת])(א\u05B5ל${NI}\\s+(?:ח${NI}י|ר${NI}ח|ק${NI}נ|ע${NI}ל${NI}י|ש${NI}ד|ג${NI}ד|ה${NI}ג))`,
  'g',
);

const SHADDAI_RE = new RegExp(
  `(^|[^א-ת]|(?:א-?ל|ה'|אלקי[^\\s]*)\\s+)(ש\u05C1?${NI}ד\u05BC?${NI}י${NI})(?![א-ת])`,
  'g',
);

const MIXED_GENDER_SLASH_RE =
  /([א-ת][\u0591-\u05C7א-ת]*\/[א-ת][\u0591-\u05C7א-ת]*)/g;

const POSSIBLE_MIXED_TOKENS = [
  'תלמיד/ה',
  'תלמידים/ות',
  'ילד/ה',
  'ילדים/ות',
  'אתה/את',
  'הקף/הקיפי',
  'הקיפו/הקפנה',
  'כתוב/כתבי',
  'כתוב/י',
  'סמן/סמני',
  'סמן/י',
  'בחר/י',
  'ענה/י',
  'קרא/י',
  'חבר/י',
  'השלם/י',
];

const QUOTED_TEXT_RE = /["״]([^"״]{12,180})["״]/g;

const BIBLICAL_OPENINGS_PLAIN = [
  'ויאמר ה',
  'וידבר ה',
  'בראשית ברא',
  'שמע ישראל',
  'אנכי ה',
  'לא יהיה לך',
  'ויהי אחרי',
  'כה אמר ה',
  'והיה אם שמע',
  'ויצא יעקב',
  'וישב יעקב',
  'וישלח יעקב',
  'לך לך מארצך',
];

export interface SanitizeTextResult {
  text: string;
  findings: GenizahFinding[];
  autoReplacedCount: number;
}

export function sanitizeTextForGenizah(
  input: string,
  location: string,
): SanitizeTextResult {
  if (!input) {
    return { text: input, findings: [], autoReplacedCount: 0 };
  }

  let text = input;
  const findings: GenizahFinding[] = [];
  let autoReplacedCount = 0;

  // 1. Replace Tetragrammaton -> ה'
  text = text.replace(TETRAGRAMMATON_RE, (_m, prefix: string, match: string) => {
    autoReplacedCount += 1;
    findings.push({
      kind: 'sacred_name',
      original: match,
      replacement: "ה'",
      location,
      message: `הוחלף שם קדוש (${match}) ב־ה' כדי למנוע צורך בגניזה.`,
    });
    return `${prefix}ה'`;
  });

  // 2. Replace אלהים / אלוהים -> אלקים (preserving nikud/prefix)
  text = text.replace(
    ELOHIM_RE,
    (_m, prefix: string, stem: string, _hei: string, suffix: string) => {
      autoReplacedCount += 1;
      const original = `${stem}ה${suffix}`;
      const replacement = `${stem}ק${suffix}`;
      findings.push({
        kind: 'sacred_name',
        original,
        replacement,
        location,
        message: `הוחלפה המילה "${original}" ב־"${replacement}" לשמירה מבעיית גניזה.`,
      });
      return `${prefix}${replacement}`;
    },
  );

  // 3. Replace אֲדֹנָי / אדני (when not אדוני)
  text = text.replace(ADONAI_NIKUD_RE, (full, prefix: string, match: string) => {
    const plain = stripNikud(match);
    // Avoid catching non-sacred rare words unless literally אֲדֹנָי or אדני
    if (plain !== 'אדני') return full;
    // Check if it's plain without vav (אדוני is already skipped by regex)
    autoReplacedCount += 1;
    findings.push({
      kind: 'sacred_name',
      original: match,
      replacement: "ה'",
      location,
      message: `הוחלף שם אדנו"ת (${match}) ב־ה'.`,
    });
    return `${prefix}ה'`;
  });

  // 4. Replace אֵל in divine titles (e.g. אֵל חַי)
  text = text.replace(KEL_TITLE_RE, (_m, prefix: string, match: string) => {
    autoReplacedCount += 1;
    const replaced = match.replace(/^א(\u05B5?)ל/, 'א$1-ל');
    findings.push({
      kind: 'sacred_name',
      original: match,
      replacement: replaced,
      location,
      message: `נוסף מקף בשם "${match}" -> "${replaced}".`,
    });
    return `${prefix}${replaced}`;
  });

  // 5. Replace שדי when appearing in divine context
  text = text.replace(SHADDAI_RE, (full, prefix: string, match: string) => {
    if (!prefix.trim()) return full;
    autoReplacedCount += 1;
    const replaced = match.replace(/^ש/, 'ש-');
    findings.push({
      kind: 'sacred_name',
      original: match,
      replacement: replaced,
      location,
      message: `נוסף מקף בשם "${match}" -> "${replaced}".`,
    });
    return `${prefix}${replaced}`;
  });

  // 6. Strip biblical cantillation marks (טעמי מקרא)
  if (TAAMIM_RE.test(text)) {
    const taamMatches = text.match(TAAMIM_RE)?.length ?? 0;
    text = text.replace(TAAMIM_RE, '');
    autoReplacedCount += taamMatches;
    findings.push({
      kind: 'cantillation',
      original: 'טעמי מקרא',
      replacement: 'הוסרו טעמי המקרא',
      location,
      message: 'הוסרו טעמי מקרא (סימני פסוקים) שנמצאו בטקסט.',
    });
  }

  // 7. Warn on suspected verbatim Biblical verse quotes (4+ words in quotes or known openings)
  let qMatch: RegExpExecArray | null;
  QUOTED_TEXT_RE.lastIndex = 0;
  while ((qMatch = QUOTED_TEXT_RE.exec(text)) !== null) {
    const inside = qMatch[1].trim();
    const plain = stripNikud(inside);
    const wordCount = plain.split(/\s+/).filter(Boolean).length;
    const hasBiblicalOpening = BIBLICAL_OPENINGS_PLAIN.some((op) =>
      plain.includes(op),
    );
    const hasVavConsecutiveHint =
      wordCount >= 5 &&
      /\bוַ[ינתמ][ּ\u0591-\u05C7]*[א-ת]/.test(inside);
    if (hasBiblicalOpening || hasVavConsecutiveHint || wordCount >= 7) {
      findings.push({
        kind: 'possible_verse',
        original: inside.slice(0, 60) + (inside.length > 60 ? '...' : ''),
        location,
        message:
          'נמצא ציטוט ארוך במירכאות שעלול להיראות כפסוק שלם — כדאי לוודא שאינו מחייב גניזה.',
      });
    }
  }

  // 8. Check for mixed gender slashes (תלמיד/ה וכו')
  const slashMatches = text.match(MIXED_GENDER_SLASH_RE) ?? [];
  for (const token of slashMatches) {
    const plainTok = stripNikud(token);
    if (
      POSSIBLE_MIXED_TOKENS.includes(plainTok) ||
      plainTok.endsWith('/ה') ||
      plainTok.endsWith('/ות') ||
      plainTok.endsWith('/י')
    ) {
      findings.push({
        kind: 'mixed_gender',
        original: token,
        location,
        message: `נמצא ניסוח מעורב (${token}) — יש לשמור על ניסוח לבנים או לבנות בלבד.`,
      });
    }
  }

  return { text, findings, autoReplacedCount };
}

export function sanitizeMaterialForGenizah(doc: MaterialDocument): MaterialDocument {
  const allFindings: GenizahFinding[] = [];
  let totalReplacements = 0;

  const walk = (value: unknown, path: string): unknown => {
    if (typeof value === 'string') {
      // Skip IDs, base64 data URLs, URLs, ISO dates
      if (
        value.startsWith('data:') ||
        value.startsWith('http://') ||
        value.startsWith('https://') ||
        /^\d{4}-\d{2}-\d{2}T/.test(value)
      ) {
        return value;
      }
      const res = sanitizeTextForGenizah(value, path);
      if (res.findings.length > 0) {
        allFindings.push(...res.findings);
      }
      totalReplacements += res.autoReplacedCount;
      return res.text;
    }
    if (Array.isArray(value)) {
      return value.map((item, idx) => walk(item, `${path}[${idx}]`));
    }
    if (value && typeof value === 'object') {
      const next: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (
          k === 'id' ||
          k === 'createdAt' ||
          k === 'updatedAt' ||
          k === 'driveFolderId' ||
          k === 'illustrationDataUrl'
        ) {
          next[k] = v;
        } else {
          next[k] = walk(v, `${path}.${k}`);
        }
      }
      return next;
    }
    return value;
  };

  const cleanedTitle = sanitizeTextForGenizah(doc.title, 'כותרת ראשית');
  const cleanedSubtitle = sanitizeTextForGenizah(doc.subtitle, 'כותרת משנה');
  allFindings.push(...cleanedTitle.findings, ...cleanedSubtitle.findings);
  totalReplacements += cleanedTitle.autoReplacedCount + cleanedSubtitle.autoReplacedCount;

  const cleanedPayload = walk(doc.payload, 'תוכן') as MaterialDocument['payload'];

  const hasWarnings = allFindings.some(
    (f) => f.kind === 'possible_verse' || f.kind === 'mixed_gender',
  );

  const report: GenizahAuditReport = {
    clean: !hasWarnings && totalReplacements === 0,
    autoReplacedCount: totalReplacements,
    findings: allFindings,
  };

  return {
    ...doc,
    title: cleanedTitle.text,
    subtitle: cleanedSubtitle.text,
    payload: cleanedPayload,
    genizahAudit: report,
  };
}
