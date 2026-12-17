export type PaintId =
  | 'gold'
  | 'teal'
  | 'mag'
  | 'vio'
  | 'white'
  | 'lemon'
  | 'cobalt'
  | 'black'
  | 'red';

export type RgbTuple = readonly [number, number, number];
export type LabTuple = readonly [number, number, number];

export interface PaintSpec {
  readonly id: PaintId;
  readonly index: number;
  readonly en: string;
  readonly zht: string;
  readonly hex: string;
  readonly rgb: RgbTuple;
  readonly abs: RgbTuple;
}

export type PaintCounts = Readonly<Partial<Record<PaintId, number>>>;

export type Operation =
  | { readonly type: 'ADD'; readonly paintId: PaintId; readonly paintName: string }
  | { readonly type: 'TOSS_HALF' };

export interface PrecomputedEntry {
  readonly counts: readonly number[]; // length 9, integer dabs
  readonly totalDabs: number;
  readonly opsCount: number;
  readonly rgb: RgbTuple;
  readonly hex: string;
  readonly lab: LabTuple;
}

export interface RecipeSolution {
  readonly targetHex: string;
  readonly predictedHex: string;
  readonly predictedScore: number;
  readonly deltaE: number;
  readonly finalCounts: PaintCounts;
  readonly totalDabs: number;
  readonly operations: readonly Operation[];
  readonly operationCount: number;
  readonly usedTossHalf: boolean;
}

export interface SolverOptions {
  readonly initialCounts?: PaintCounts;
  readonly allowTossHalf?: boolean;
}
