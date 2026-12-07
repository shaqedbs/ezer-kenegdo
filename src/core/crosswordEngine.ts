import { stripNikud } from './genizahGuard';
import type { CrosswordEntryInput } from '../types/material';

export type Direction = 'across' | 'down';

export interface CrosswordCell {
  row: number;
  col: number;
  letter: string | null;
  number?: number;
}

export interface NumberedClue {
  number: number;
  direction: Direction;
  word: string;
  originalWord: string;
  clue: string;
  row: number;
  col: number;
  length: number;
}

export interface CrosswordResult {
  width: number;
  height: number;
  grid: CrosswordCell[][];
  across: NumberedClue[];
  down: NumberedClue[];
  unplaced: CrosswordEntryInput[];
}

interface InternalPlacement {
  originalWord: string;
  normalizedWord: string;
  clue: string;
  row: number;
  col: number;
  dir: Direction;
}

function normalizeCrosswordWord(word: string): string {
  return stripNikud(word).replace(/[^א-ת]/g, '');
}

/**
 * RTL Crossword Coordinate Convention:
 * Grid cells are rendered inside `<table dir="rtl">` (and Word RTL tables),
 * where `col = 0` is the RIGHTMOST column and `col = width - 1` is LEFTMOST.
 * Therefore:
 *  - 'across' words start at `(row, col)` and extend to `(row, col + i)` (reading Right -> Left!)
 *  - 'down' words start at `(row, col)` and extend to `(row + i, col)` (reading Top -> Bottom!)
 */
export function generateCrossword(
  rawEntries: CrosswordEntryInput[],
): CrosswordResult {
  const cleaned = rawEntries
    .map((e) => ({
      originalWord: e.word.trim(),
      normalizedWord: normalizeCrosswordWord(e.word),
      clue: e.clue.trim(),
    }))
    .filter((e) => e.normalizedWord.length >= 2 && e.clue.length > 0)
    .sort((a, b) => b.normalizedWord.length - a.normalizedWord.length);

  // Deduplicate words
  const seenWords = new Set<string>();
  const entries = cleaned.filter((e) => {
    if (seenWords.has(e.normalizedWord)) return false;
    seenWords.add(e.normalizedWord);
    return true;
  });

  if (entries.length === 0) {
    return {
      width: 0,
      height: 0,
      grid: [],
      across: [],
      down: [],
      unplaced: [],
    };
  }

  const board = new Map<string, string>();
  const placed: InternalPlacement[] = [];
  const unplaced: CrosswordEntryInput[] = [];

  const key = (r: number, c: number) => `${r},${c}`;

  const setWord = (p: InternalPlacement) => {
    for (let i = 0; i < p.normalizedWord.length; i++) {
      const r = p.dir === 'across' ? p.row : p.row + i;
      const c = p.dir === 'across' ? p.col + i : p.col;
      board.set(key(r, c), p.normalizedWord[i]);
    }
    placed.push(p);
  };

  const canPlace = (
    word: string,
    row: number,
    col: number,
    dir: Direction,
  ): number => {
    const dr = dir === 'down' ? 1 : 0;
    const dc = dir === 'across' ? 1 : 0;

    // Cell immediately before start and immediately after end must be empty
    if (board.has(key(row - dr, col - dc))) return -1;
    if (board.has(key(row + dr * word.length, col + dc * word.length))) {
      return -1;
    }

    let intersections = 0;
    for (let i = 0; i < word.length; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      const existing = board.get(key(r, c));

      if (existing !== undefined) {
        if (existing !== word[i]) return -1;
        // Also ensure no same-direction continuation collision
        intersections += 1;
      } else {
        // Orthogonal side cells must not be occupied unless this cell is an intersection
        if (dir === 'across') {
          if (board.has(key(r - 1, c)) || board.has(key(r + 1, c))) {
            return -1;
          }
        } else {
          if (board.has(key(r, c - 1)) || board.has(key(r, c + 1))) {
            return -1;
          }
        }
      }
    }

    // Prevent placing an identical/overlapping run in same direction
    for (const prev of placed) {
      if (prev.dir === dir) {
        if (dir === 'across' && prev.row === row) {
          const prevEnd = prev.col + prev.normalizedWord.length - 1;
          const curEnd = col + word.length - 1;
          if (!(curEnd < prev.col - 1 || col > prevEnd + 1)) return -1;
        }
        if (dir === 'down' && prev.col === col) {
          const prevEnd = prev.row + prev.normalizedWord.length - 1;
          const curEnd = row + word.length - 1;
          if (!(curEnd < prev.row - 1 || row > prevEnd + 1)) return -1;
        }
      }
    }

    return intersections;
  };

  // Place longest word across at origin
  setWord({
    originalWord: entries[0].originalWord,
    normalizedWord: entries[0].normalizedWord,
    clue: entries[0].clue,
    row: 0,
    col: 0,
    dir: 'across',
  });

  // Iteratively attempt remaining entries (multi-pass so words blocked initially can connect later)
  let remaining = entries.slice(1);
  for (let pass = 0; pass < 3 && remaining.length > 0; pass++) {
    const nextRemaining: typeof remaining = [];

    for (const entry of remaining) {
      let bestScore = -1;
      let bestCandidate: InternalPlacement | null = null;

      for (const existing of placed) {
        const candidateDir: Direction =
          existing.dir === 'across' ? 'down' : 'across';

        for (let ei = 0; ei < existing.normalizedWord.length; ei++) {
          const exChar = existing.normalizedWord[ei];
          const exR =
            existing.dir === 'across' ? existing.row : existing.row + ei;
          const exC =
            existing.dir === 'across' ? existing.col + ei : existing.col;

          for (let wi = 0; wi < entry.normalizedWord.length; wi++) {
            if (entry.normalizedWord[wi] !== exChar) continue;
            const startR = candidateDir === 'down' ? exR - wi : exR;
            const startC = candidateDir === 'across' ? exC - wi : exC;

            const intersections = canPlace(
              entry.normalizedWord,
              startR,
              startC,
              candidateDir,
            );
            if (intersections > 0) {
              // Prefer more intersections and balanced compact aspect ratio
              const score = intersections * 10 - (Math.abs(startR) + Math.abs(startC)) * 0.1;
              if (score > bestScore) {
                bestScore = score;
                bestCandidate = {
                  originalWord: entry.originalWord,
                  normalizedWord: entry.normalizedWord,
                  clue: entry.clue,
                  row: startR,
                  col: startC,
                  dir: candidateDir,
                };
              }
            }
          }
        }
      }

      if (bestCandidate) {
        setWord(bestCandidate);
      } else {
        nextRemaining.push(entry);
      }
    }

    if (nextRemaining.length === remaining.length) {
      break;
    }
    remaining = nextRemaining;
  }

  for (const r of remaining) {
    unplaced.push({ word: r.originalWord, clue: r.clue });
  }

  // Compute bounding box
  let minR = Infinity;
  let maxR = -Infinity;
  let minC = Infinity;
  let maxC = -Infinity;

  for (const k of board.keys()) {
    const [rStr, cStr] = k.split(',');
    const r = Number(rStr);
    const c = Number(cStr);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
    minC = Math.min(minC, c);
    maxC = Math.max(maxC, c);
  }

  const height = maxR - minR + 1;
  const width = maxC - minC + 1;

  const grid: CrosswordCell[][] = Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, c) => ({
      row: r,
      col: c,
      letter: board.get(key(r + minR, c + minC)) ?? null,
    })),
  );

  // Shift placed coordinates to normalized grid
  const shifted = placed.map((p) => ({
    ...p,
    row: p.row - minR,
    col: p.col - minC,
  }));

  // Assign numbers scanning top-to-bottom, right-to-left (col 0..width-1 in RTL table)
  const startCoordMap = new Map<string, InternalPlacement[]>();
  for (const p of shifted) {
    const sk = key(p.row, p.col);
    const list = startCoordMap.get(sk) ?? [];
    list.push(p);
    startCoordMap.set(sk, list);
  }

  let num = 1;
  const across: NumberedClue[] = [];
  const down: NumberedClue[] = [];

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const starts = startCoordMap.get(key(r, c));
      if (!starts || starts.length === 0) continue;
      grid[r][c].number = num;
      for (const s of starts) {
        const clueObj: NumberedClue = {
          number: num,
          direction: s.dir,
          word: s.normalizedWord,
          originalWord: s.originalWord,
          clue: s.clue,
          row: r,
          col: c,
          length: s.normalizedWord.length,
        };
        if (s.dir === 'across') {
          across.push(clueObj);
        } else {
          down.push(clueObj);
        }
      }
      num += 1;
    }
  }

  return {
    width,
    height,
    grid,
    across,
    down,
    unplaced,
  };
}
