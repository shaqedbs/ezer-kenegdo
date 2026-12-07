export interface BingoBoard {
  boardNumber: number;
  size: number;
  cells: string[][];
}

export function generateBingoBoards(
  terms: string[],
  boardCount = 6,
  gridSize = 3,
): BingoBoard[] {
  const uniqueTerms = Array.from(
    new Set(terms.map((t) => t.trim()).filter(Boolean)),
  );
  const needed = gridSize * gridSize;
  const pool = [...uniqueTerms];
  while (pool.length < needed && uniqueTerms.length > 0) {
    pool.push(uniqueTerms[pool.length % uniqueTerms.length]);
  }

  const boards: BingoBoard[] = [];
  for (let b = 0; b < boardCount; b++) {
    const shuffled = [...pool];
    let seed = (b + 1) * 9301 + 49297;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const picked = shuffled.slice(0, needed);
    const cells: string[][] = [];
    for (let r = 0; r < gridSize; r++) {
      cells.push(picked.slice(r * gridSize, (r + 1) * gridSize));
    }
    boards.push({
      boardNumber: b + 1,
      size: gridSize,
      cells,
    });
  }
  return boards;
}
