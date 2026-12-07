import { stripNikud } from './genizahGuard';

export interface WordSearchOptions {
  size: number;
  allowDiagonals: boolean;
  allowBackwards: boolean;
  seed?: number;
}

export interface PlacedWord {
  originalWord: string;
  normalizedWord: string;
  row: number;
  col: number;
  dRow: number;
  dCol: number;
  cells: Array<{ row: number; col: number }>;
}

export interface WordSearchResult {
  size: number;
  grid: string[][];
  placements: PlacedWord[];
  unplaced: string[];
  answerCellKeys: string[];
}

// Common Hebrew letters excluding final forms (ך,ם,ן,ף,ץ) for natural fill
const FILL_LETTERS =
  'אבגדהוזחטיכלמנסעפצקרשתאבגדהוזחטיכלמנסערשת'.split('');

function createRng(seed?: number): () => number {
  if (seed === undefined) return () => Math.random();
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function normalizeWordForGrid(word: string): string {
  return stripNikud(word).replace(/[^א-ת]/g, '');
}

/**
 * Note on RTL table coordinate convention:
 * In HTML `<table dir="rtl">` and Word RTL tables, column 0 is on the RIGHT
 * and column (size - 1) is on the LEFT.
 * Therefore:
 *  - dCol = +1 moves right-to-left (natural Hebrew reading direction!)
 *  - dRow = +1 moves top-to-bottom (natural vertical reading direction!)
 */
export function generateWordSearch(
  rawWords: string[],
  options: WordSearchOptions,
): WordSearchResult {
  const rng = createRng(options.seed);
  const size = Math.max(8, Math.min(18, options.size));

  const candidates = rawWords
    .map((w) => ({
      original: w.trim(),
      normalized: normalizeWordForGrid(w),
    }))
    .filter((w) => w.normalized.length >= 2 && w.normalized.length <= size)
    .sort((a, b) => b.normalized.length - a.normalized.length);

  // Deduplicate by normalized form
  const seen = new Set<string>();
  const words: typeof candidates = [];
  for (const c of candidates) {
    if (!seen.has(c.normalized)) {
      seen.add(c.normalized);
      words.push(c);
    }
  }

  const directions: Array<[number, number]> = [
    [0, 1], // Horizontal right-to-left in RTL table
    [1, 0], // Vertical top-to-bottom
  ];

  if (options.allowDiagonals) {
    directions.push([1, 1]); // Diagonal down-left in RTL
    directions.push([-1, 1]); // Diagonal up-left in RTL
  }
  if (options.allowBackwards) {
    directions.push([0, -1]); // Horizontal backwards (left-to-right)
    directions.push([-1, 0]); // Vertical bottom-to-top
    if (options.allowDiagonals) {
      directions.push([1, -1]);
      directions.push([-1, -1]);
    }
  }

  const grid: Array<Array<string | null>> = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null),
  );
  const placements: PlacedWord[] = [];
  const unplaced: string[] = [];

  for (const item of words) {
    const letters = item.normalized.split('');
    let placed = false;

    const allCoords: Array<[number, number, number, number]> = [];
    for (const [dRow, dCol] of directions) {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          allCoords.push([r, c, dRow, dCol]);
        }
      }
    }

    // Fisher-Yates shuffle positions & directions
    for (let i = allCoords.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [allCoords[i], allCoords[j]] = [allCoords[j], allCoords[i]];
    }

    for (const [startR, startC, dRow, dCol] of allCoords) {
      const endR = startR + dRow * (letters.length - 1);
      const endC = startC + dCol * (letters.length - 1);
      if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

      let fits = true;
      for (let i = 0; i < letters.length; i++) {
        const rr = startR + dRow * i;
        const cc = startC + dCol * i;
        const existing = grid[rr][cc];
        if (existing !== null && existing !== letters[i]) {
          fits = false;
          break;
        }
      }

      if (fits) {
        const cells: Array<{ row: number; col: number }> = [];
        for (let i = 0; i < letters.length; i++) {
          const rr = startR + dRow * i;
          const cc = startC + dCol * i;
          grid[rr][cc] = letters[i];
          cells.push({ row: rr, col: cc });
        }
        placements.push({
          originalWord: item.original,
          normalizedWord: item.normalized,
          row: startR,
          col: startC,
          dRow,
          dCol,
          cells,
        });
        placed = true;
        break;
      }
    }

    if (!placed) {
      unplaced.push(item.original);
    }
  }

  const answerSet = new Set<string>();
  for (const p of placements) {
    for (const cell of p.cells) {
      answerSet.add(`${cell.row},${cell.col}`);
    }
  }

  const filledGrid: string[][] = grid.map((row) =>
    row.map(
      (cell) =>
        cell ?? FILL_LETTERS[Math.floor(rng() * FILL_LETTERS.length)],
    ),
  );

  return {
    size,
    grid: filledGrid,
    placements,
    unplaced,
    answerCellKeys: Array.from(answerSet),
  };
}
