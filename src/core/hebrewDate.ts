const UNITS = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];

const MONTH_MAP: Record<string, string> = {
  Tishri: 'בתשרי',
  Tishrei: 'בתשרי',
  Heshvan: 'בחשון',
  Cheshvan: 'בחשון',
  Kislev: 'בכסלו',
  Tevet: 'בטבת',
  Teves: 'בטבת',
  Shevat: 'בשבט',
  Adar: 'באדר',
  'Adar I': "באדר א'",
  'Adar II': "באדר ב'",
  Nisan: 'בניסן',
  Iyar: 'באייר',
  Sivan: 'בסיוון',
  Tamuz: 'בתמוז',
  Tammuz: 'בתמוז',
  Av: 'באב',
  Elul: 'באלול',
};

export function toHebrewGematria(num: number, includeQuotes = true): string {
  if (!Number.isFinite(num) || num <= 0) return String(num);
  let n = Math.floor(num);
  const letters: string[] = [];

  // For Hebrew years > 5000, omit thousands prefix (e.g., 5787 -> תשפ"ז)
  if (n >= 5000) {
    n = n % 1000;
  }

  while (n >= 400) {
    letters.push('ת');
    n -= 400;
  }
  if (n >= 100) {
    letters.push(HUNDREDS[Math.floor(n / 100)]);
    n %= 100;
  }

  if (n === 15) {
    letters.push('ט', 'ו');
  } else if (n === 16) {
    letters.push('ט', 'ז');
  } else {
    if (n >= 10) {
      letters.push(TENS[Math.floor(n / 10)]);
      n %= 10;
    }
    if (n > 0) {
      letters.push(UNITS[n]);
    }
  }

  if (letters.length === 0) return '';
  if (!includeQuotes) return letters.join('');
  if (letters.length === 1) return `${letters[0]}'`;
  return `${letters.slice(0, -1).join('')}"${letters[letters.length - 1]}`;
}

export function formatHebrewDate(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-hebrew', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).formatToParts(date);

    const dayVal = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
    const monthRaw = parts.find((p) => p.type === 'month')?.value ?? 'Tishrei';
    const yearVal = Number(parts.find((p) => p.type === 'year')?.value ?? '5787');

    const dayHeb = toHebrewGematria(dayVal);
    const monthHeb = MONTH_MAP[monthRaw] ?? monthRaw;
    const yearHeb = toHebrewGematria(yearVal);

    return `${dayHeb} ${monthHeb} ${yearHeb}`;
  } catch {
    return 'תשפ"ז';
  }
}

export function getSuggestedSchoolYearLabel(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-hebrew', {
      year: 'numeric',
    }).formatToParts(date);
    const yearVal = Number(parts.find((p) => p.type === 'year')?.value ?? '5787');
    return toHebrewGematria(yearVal, false);
  } catch {
    return 'תשפז';
  }
}
