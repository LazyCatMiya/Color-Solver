import _ from 'lodash';
import {
  MAX_DABS,
  PAINTS,
  TOSS_HALF_MIN_DABS,
  computeScore,
  countsRecordToVector,
  deltaE76FromLab,
  hexToRgb,
  mixVector,
  normalizeHex,
  rgbToHex,
  rgbToLab,
  sumVector,
  vectorToCountsRecord,
} from './colorMath';
import { buildAddOperations } from './operations';
import {
  enumerateIntegerCombinations,
  getPrecomputedIndex,
} from './precompute';
import {
  Operation,
  PaintCounts,
  PrecomputedEntry,
  RecipeSolution,
  RgbTuple,
  SolverOptions,
} from './types';

const isBetterCandidate = (
  a: RecipeSolution,
  b: RecipeSolution
): boolean => {
  if (a.predictedScore !== b.predictedScore) return a.predictedScore > b.predictedScore;
  // When both are 100% (exact HEX match), prioritize fewer operations first
  if (a.predictedScore === 100 && b.predictedScore === 100) {
    if (a.operationCount !== b.operationCount) {
      return a.operationCount < b.operationCount;
    }
    return a.deltaE < b.deltaE;
  }
  // Otherwise prioritize smaller Delta E, then fewer operations
  if (Math.abs(a.deltaE - b.deltaE) > 1e-9) {
    return a.deltaE < b.deltaE;
  }
  return a.operationCount < b.operationCount;
};

const evaluateVector = (
  targetHex: string,
  targetRgb: RgbTuple,
  vec: readonly number[],
  operations: readonly Operation[],
  usedTossHalf: boolean
): RecipeSolution | null => {
  const mixRgb = mixVector(vec);
  if (!mixRgb) return null;

  const { mixHex, deltaE, score } = computeScore(targetRgb, mixRgb);
  return {
    targetHex,
    predictedHex: mixHex,
    predictedScore: score,
    deltaE,
    finalCounts: vectorToCountsRecord(vec),
    totalDabs: sumVector(vec),
    operations,
    operationCount: operations.length,
    usedTossHalf,
  };
};

/**
 * Given an integer vector `m = a + 2*b` (with sum(m) <= 20 and at least one odd entry),
 * constructs the minimal-operation 1-toss-half sequence:
 * add `a` (odd entries = 1), press `½ Toss half`, add `b = (m - a) / 2`.
 */
const buildOneTossHalfFromScaledVector = (
  m: readonly number[]
): { finalVec: readonly number[]; operations: readonly Operation[] } | null => {
  const totalM = sumVector(m);
  if (totalM <= 0 || totalM > MAX_DABS * 2) return null;

  const a = m.map((v) => v % 2);
  const sumA = sumVector(a);
  if (sumA === 0 || sumA > MAX_DABS) return null;

  const b = m.map((v, i) => (v - a[i]) / 2);
  const finalVec = m.map((v) => v / 2);
  if (sumVector(finalVec) > MAX_DABS + 1e-9) return null;

  const operations: Operation[] = [
    ...buildAddOperations(a),
    { type: 'TOSS_HALF' },
    ...buildAddOperations(b),
  ];

  return { finalVec, operations };
};

/**
 * Searches the 1-toss-half space (2*finalVec = m with 1 <= sum(m) <= 20)
 * using beam search from 0 + local coordinate refinement around top 0-toss-half seeds.
 */
const searchOneTossHalfFromEmpty = (
  targetHex: string,
  targetRgb: RgbTuple,
  seeds: readonly PrecomputedEntry[]
): RecipeSolution | null => {
  const targetLab = rgbToLab(targetRgb);
  const visited = new Set<string>();
  let best: RecipeSolution | null = null;

  const considerScaled = (m: readonly number[]): number => {
    const key = m.join(',');
    if (visited.has(key)) return Infinity;
    visited.add(key);

    const totalM = sumVector(m);
    if (totalM <= 0 || totalM > MAX_DABS * 2) return Infinity;

    const rgb = mixVector(m);
    if (!rgb) return Infinity;

    const lab = rgbToLab(rgb);
    const dLab = deltaE76FromLab(targetLab, lab);

    const hasOdd = m.some((v) => v % 2 === 1);
    if (hasOdd) {
      const built = buildOneTossHalfFromScaledVector(m);
      if (built) {
        const sol = evaluateVector(
          targetHex,
          targetRgb,
          built.finalVec,
          built.operations,
          true
        );
        if (sol && (!best || isBetterCandidate(sol, best))) {
          best = sol;
        }
      }
    }

    return dLab;
  };

  // 1. Beam search from empty vector up to sum(m) = 20
  let beam: { m: number[]; dLab: number }[] = [
    { m: new Array<number>(PAINTS.length).fill(0), dLab: Infinity },
  ];

  for (let step = 1; step <= MAX_DABS * 2; step++) {
    const nextCandidates: { m: number[]; dLab: number }[] = [];
    for (const node of beam) {
      for (let p = 0; p < PAINTS.length; p++) {
        const nextM = node.m.slice();
        nextM[p] += 1;
        const dLab = considerScaled(nextM);
        if (Number.isFinite(dLab)) {
          nextCandidates.push({ m: nextM, dLab });
        }
      }
    }
    beam = _.chain(nextCandidates)
      .sortBy('dLab')
      .take(180)
      .value();
  }

  // 2. Local coordinate refinement around top 0-toss-half seeds (scaled by 2)
  const topSeeds = _.take(seeds, 40).map((s) => s.counts.map((v) => v * 2));
  for (const seed of topSeeds) {
    let current = seed.slice();
    let improved = true;
    let iter = 0;

    while (improved && iter < 12) {
      improved = false;
      iter += 1;
      let bestNeighbor: number[] | null = null;
      let bestDist = deltaE76FromLab(
        targetLab,
        rgbToLab(mixVector(current)!)
      );

      const total = sumVector(current);
      for (let i = 0; i < PAINTS.length; i++) {
        if (total < MAX_DABS * 2) {
          const plus = current.slice();
          plus[i] += 1;
          const d = considerScaled(plus);
          if (d < bestDist - 1e-6) {
            bestDist = d;
            bestNeighbor = plus;
          }
        }
        if (current[i] > 0 && total > 1) {
          const minus = current.slice();
          minus[i] -= 1;
          const d = considerScaled(minus);
          if (d < bestDist - 1e-6) {
            bestDist = d;
            bestNeighbor = minus;
          }
        }
      }

      if (bestNeighbor) {
        current = bestNeighbor;
        improved = true;
      }
    }
  }

  return best;
};

const solveFromEmptySlab = (
  targetHex: string,
  targetRgb: RgbTuple,
  allowTossHalf: boolean
): RecipeSolution => {
  const index = getPrecomputedIndex();
  const targetLab = rgbToLab(targetRgb);

  // Fast O(1) lookup for exact 100% 0-toss-half match (already minimal opsCount)
  const exactMatch = index.uniqueByHex.get(targetHex);
  if (exactMatch) {
    const ops = buildAddOperations(exactMatch.counts);
    const sol = evaluateVector(targetHex, targetRgb, exactMatch.counts, ops, false);
    if (sol) return sol;
  }

  // Rank all unique 0-toss-half entries
  const rankedSeeds = _.chain(index.uniqueEntries)
    .map((entry) => ({
      entry,
      dLab: deltaE76FromLab(targetLab, entry.lab),
    }))
    .sortBy('dLab')
    .value();

  let best: RecipeSolution | null = null;

  for (const { entry } of _.take(rankedSeeds, 200)) {
    const ops = buildAddOperations(entry.counts);
    const sol = evaluateVector(targetHex, targetRgb, entry.counts, ops, false);
    if (sol && (!best || isBetterCandidate(sol, best))) {
      best = sol;
    }
  }

  if (allowTossHalf && best && best.predictedScore < 100) {
    const halfSol = searchOneTossHalfFromEmpty(
      targetHex,
      targetRgb,
      rankedSeeds.map((r) => r.entry)
    );
    if (halfSol && isBetterCandidate(halfSol, best)) {
      best = halfSol;
    }
  }

  if (!best) {
    throw new Error(`Failed to find any solution for ${targetHex}`);
  }
  return best;
};

const solveFromExistingSlab = (
  targetHex: string,
  targetRgb: RgbTuple,
  initialCounts: PaintCounts,
  allowTossHalf: boolean
): RecipeSolution => {
  const v0 = countsRecordToVector(initialCounts);
  const n0 = sumVector(v0);

  if (n0 > MAX_DABS + 1e-9) {
    throw new Error(
      `Initial recipe exceeds maximum ${MAX_DABS} dabs (got ${n0}).`
    );
  }

  let best: RecipeSolution | null = null;

  const consider = (
    finalVec: readonly number[],
    ops: readonly Operation[],
    usedTossHalf: boolean
  ): void => {
    const sol = evaluateVector(targetHex, targetRgb, finalVec, ops, usedTossHalf);
    if (sol && (!best || isBetterCandidate(sol, best))) {
      best = sol;
    }
  };

  // 0. Keep current slab as-is (0 ops)
  consider(v0, [], false);

  // 1. Add dabs directly without tossing half
  const remaining0 = Math.floor(MAX_DABS - n0 + 1e-9);
  if (remaining0 >= 1) {
    const addCombos = enumerateIntegerCombinations(remaining0);
    for (const addVec of addCombos) {
      const finalVec = v0.map((v, i) => v + addVec[i]);
      consider(finalVec, buildAddOperations(addVec), false);
    }
  }

  // 2. Toss half immediately (if totalDabs > 0.6), then add dabs
  if (allowTossHalf && n0 > TOSS_HALF_MIN_DABS) {
    const halfVec = v0.map((v) => v * 0.5);
    const nHalf = n0 * 0.5;
    const remainingAfterHalf = Math.floor(MAX_DABS - nHalf + 1e-9);

    consider(halfVec, [{ type: 'TOSS_HALF' }], true);

    if (remainingAfterHalf >= 1) {
      const addAfterCombos = enumerateIntegerCombinations(remainingAfterHalf);
      for (const addVec of addAfterCombos) {
        const finalVec = halfVec.map((v, i) => v + addVec[i]);
        const ops: Operation[] = [
          { type: 'TOSS_HALF' },
          ...buildAddOperations(addVec),
        ];
        consider(finalVec, ops, true);
      }
    }
  }

  if (!best) {
    throw new Error(`Failed to find any solution from initial slab for ${targetHex}`);
  }
  return best;
};

export const solveColor = (
  rawTargetHex: string,
  options: SolverOptions = {}
): RecipeSolution => {
  const targetHex = normalizeHex(rawTargetHex);
  const targetRgb = hexToRgb(targetHex);
  const allowTossHalf = options.allowTossHalf ?? true;
  const initialCounts = options.initialCounts ?? {};
  const initialTotal = sumVector(countsRecordToVector(initialCounts));

  if (initialTotal <= 0) {
    return solveFromEmptySlab(targetHex, targetRgb, allowTossHalf);
  }

  return solveFromExistingSlab(targetHex, targetRgb, initialCounts, allowTossHalf);
};
