import _ from 'lodash';
import { PAINTS, vectorToCountsRecord } from './colorMath';
import { Operation, PaintCounts } from './types';

/**
 * Builds an ordered list of ADD operations from an integer delta vector.
 */
export const buildAddOperations = (deltaVec: readonly number[]): readonly Operation[] =>
  _.flatMap(PAINTS, (paint, idx) => {
    const count = Math.round(deltaVec[idx] ?? 0);
    if (count <= 0) return [];
    return _.times(count, (): Operation => ({
      type: 'ADD',
      paintId: paint.id,
      paintName: paint.en,
    }));
  });

/**
 * Formats operations into a concise human-readable sequence, e.g.:
 * "White ×5 → Magenta ×1 → Red ×1 → Cobalt ×1"
 * or "Red ×3 → ½ Toss half → White ×2"
 */
export const formatOperations = (operations: readonly Operation[]): string => {
  if (operations.length === 0) return '(No operations needed)';

  const groups: string[] = [];
  let currentPaint: string | null = null;
  let currentCount = 0;

  const flush = (): void => {
    if (currentPaint !== null && currentCount > 0) {
      groups.push(`${currentPaint} ×${currentCount}`);
      currentPaint = null;
      currentCount = 0;
    }
  };

  for (const op of operations) {
    if (op.type === 'TOSS_HALF') {
      flush();
      groups.push('½ Toss half');
    } else if (op.paintName === currentPaint) {
      currentCount += 1;
    } else {
      flush();
      currentPaint = op.paintName;
      currentCount = 1;
    }
  }
  flush();

  return groups.join(' → ');
};

export const formatRecipe = (counts: PaintCounts): string => {
  const parts = _.chain(PAINTS)
    .map((p) => ({ name: p.en, count: counts[p.id] ?? 0 }))
    .filter((x) => x.count > 0)
    .map((x) => `${x.name} ×${x.count}`)
    .value();

  return parts.length > 0 ? parts.join(', ') : '(Empty)';
};

export const vecToCounts = vectorToCountsRecord;
