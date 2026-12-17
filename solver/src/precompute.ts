import {
  MAX_DABS,
  PAINTS,
  mixVector,
  rgbToHex,
  rgbToLab,
  sumVector,
} from './colorMath';
import { PrecomputedEntry } from './types';

export interface PrecomputedIndex {
  readonly allEntries: readonly PrecomputedEntry[];
  readonly uniqueByHex: ReadonlyMap<string, PrecomputedEntry>;
  readonly uniqueEntries: readonly PrecomputedEntry[];
}

/**
 * Generates all integer paint-count vectors of length 9 with 1 <= sum <= maxDabs.
 * Because mixing without "Toss half" is order-independent, enumerating combinations
 * (multisets) covers all 92,377 legal 0-toss-half states.
 */
export const enumerateIntegerCombinations = (
  maxDabs: number = MAX_DABS
): readonly (readonly number[])[] => {
  const results: number[][] = [];
  const current = new Array<number>(PAINTS.length).fill(0);

  const dfs = (paintIdx: number, remaining: number): void => {
    if (paintIdx === PAINTS.length) {
      if (remaining < maxDabs) {
        results.push(current.slice());
      }
      return;
    }
    for (let count = 0; count <= remaining; count++) {
      current[paintIdx] = count;
      dfs(paintIdx + 1, remaining - count);
    }
  };

  dfs(0, maxDabs);
  return results;
};

let cachedIndex: PrecomputedIndex | null = null;

export const getPrecomputedIndex = (): PrecomputedIndex => {
  if (cachedIndex) return cachedIndex;

  const combinations = enumerateIntegerCombinations(MAX_DABS);
  const allEntries: PrecomputedEntry[] = [];
  const uniqueByHex = new Map<string, PrecomputedEntry>();

  for (const counts of combinations) {
    const rgb = mixVector(counts);
    if (!rgb) continue;

    const totalDabs = sumVector(counts);
    const hex = rgbToHex(rgb);
    const lab = rgbToLab(rgb);

    const entry: PrecomputedEntry = {
      counts,
      totalDabs,
      opsCount: totalDabs,
      rgb,
      hex,
      lab,
    };

    allEntries.push(entry);

    const existing = uniqueByHex.get(hex);
    if (!existing || entry.opsCount < existing.opsCount) {
      uniqueByHex.set(hex, entry);
    }
  }

  cachedIndex = {
    allEntries,
    uniqueByHex,
    uniqueEntries: Array.from(uniqueByHex.values()),
  };

  return cachedIndex;
};
