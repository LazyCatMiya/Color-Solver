import _ from 'lodash';
import { LabTuple, PaintCounts, PaintId, PaintSpec, RgbTuple } from './types';

export const MAX_DABS = 10;
export const TOSS_HALF_MIN_DABS = 0.6;
export const ABSORBANCE_FLOOR = 0.02;
export const ABSORBANCE_WEIGHT = 0.82;
export const LINEAR_WEIGHT = 0.18;

interface RawPaintDef {
  readonly id: PaintId;
  readonly en: string;
  readonly zht: string;
  readonly hex: string;
}

const RAW_PAINTS: readonly RawPaintDef[] = [
  { id: 'gold', en: 'Gold', zht: '金色', hex: '#e3a62a' },
  { id: 'teal', en: 'Teal', zht: '綠松石', hex: '#16bfa3' },
  { id: 'mag', en: 'Magenta', zht: '洋紅', hex: '#d91f7a' },
  { id: 'vio', en: 'Violet', zht: '紫羅蘭', hex: '#5a2fc8' },
  { id: 'white', en: 'White', zht: '白色', hex: '#f6f3ee' },
  { id: 'lemon', en: 'Yellow', zht: '黃色', hex: '#ffda00' },
  { id: 'cobalt', en: 'Cobalt', zht: '鈷藍', hex: '#1d4ec6' },
  { id: 'black', en: 'Black', zht: '黑色', hex: '#2a2a30' },
  { id: 'red', en: 'Red', zht: '紅色', hex: '#dc2a1e' },
];

export const normalizeHex = (hex: string): string => {
  const cleaned = _.trim(hex).replace(/^#/, '');
  const expanded =
    cleaned.length === 3
      ? _.map(cleaned.split(''), (ch) => ch + ch).join('')
      : cleaned;

  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    throw new Error(`Invalid HEX color: "${hex}"`);
  }
  return `#${expanded.toUpperCase()}`;
};

export const hexToRgb = (hex: string): RgbTuple => {
  const norm = normalizeHex(hex);
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  return [r, g, b];
};

export const rgbToHex = (rgb: RgbTuple): string => {
  const toByte = (v: number): string =>
    Math.round(_.clamp(v, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toByte(rgb[0])}${toByte(rgb[1])}${toByte(rgb[2])}`;
};

export const PAINTS: readonly PaintSpec[] = RAW_PAINTS.map((raw, index) => {
  
  const rgb = hexToRgb(raw.hex);
  const abs: RgbTuple = [
    -Math.log(Math.max(rgb[0], ABSORBANCE_FLOOR)),
    -Math.log(Math.max(rgb[1], ABSORBANCE_FLOOR)),
    -Math.log(Math.max(rgb[2], ABSORBANCE_FLOOR)),
  ];
  return {
    id: raw.id,
    index,
    en: raw.en,
    zht: raw.zht,
    hex: raw.hex.toUpperCase(),
    rgb,
    abs,
  };
});

export const PAINT_BY_ID: Readonly<Record<PaintId, PaintSpec>> = _.keyBy(
  PAINTS,
  'id'
) as Readonly<Record<PaintId, PaintSpec>>;

export const JAR_ORDER: readonly number[] = [5, 0, 8, 2, 3, 6, 1, 4, 7];

export const countsRecordToVector = (counts: PaintCounts): readonly number[] =>
  PAINTS.map((p) => counts[p.id] ?? 0);

export const vectorToCountsRecord = (vec: readonly number[]): PaintCounts =>
  _.reduce(
    PAINTS,
    (acc, paint, idx) => {
      const amount = vec[idx] ?? 0;
      if (amount > 0) {
        return { ...acc, [paint.id]: amount };
      }
      return acc;
    },
    {} as PaintCounts
  );

export const sumVector = (vec: readonly number[]): number => _.sum(vec);

export const mixVector = (vec: readonly number[]): RgbTuple | null => {
  const n = sumVector(vec);
  if (n <= 0) return null;

  let ab0 = 0,
    ab1 = 0,
    ab2 = 0;
  let li0 = 0,
    li1 = 0,
    li2 = 0;

  for (let i = 0; i < PAINTS.length; i++) {
    const c = vec[i];
    if (!c) continue;
    const p = PAINTS[i];
    ab0 += p.abs[0] * c;
    ab1 += p.abs[1] * c;
    ab2 += p.abs[2] * c;
    li0 += p.rgb[0] * c;
    li1 += p.rgb[1] * c;
    li2 += p.rgb[2] * c;
  }

  return [
    ABSORBANCE_WEIGHT * Math.exp(-ab0 / n) + (LINEAR_WEIGHT * li0) / n,
    ABSORBANCE_WEIGHT * Math.exp(-ab1 / n) + (LINEAR_WEIGHT * li1) / n,
    ABSORBANCE_WEIGHT * Math.exp(-ab2 / n) + (LINEAR_WEIGHT * li2) / n,
  ];
};

export const mixCounts = (counts: PaintCounts): RgbTuple | null =>
  mixVector(countsRecordToVector(counts));

export const rgbToLab = (rgb: RgbTuple): LabTuple => {
  const toLinear = (v: number): number =>
    v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);

  const lr = toLinear(rgb[0]);
  const lg = toLinear(rgb[1]);
  const lb = toLinear(rgb[2]);

  const xRaw = (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047;
  const yRaw = lr * 0.2126 + lg * 0.7152 + lb * 0.0722;
  const zRaw = (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883;

  const f = (v: number): number =>
    v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;

  const fx = f(xRaw);
  const fy = f(yRaw);
  const fz = f(zRaw);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
};

export const deltaE76FromLab = (a: LabTuple, b: LabTuple): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const deltaE76 = (rgbA: RgbTuple, rgbB: RgbTuple): number =>
  deltaE76FromLab(rgbToLab(rgbA), rgbToLab(rgbB));

export interface ScoreResult {
  readonly targetHex: string;
  readonly mixHex: string;
  readonly deltaE: number;
  readonly score: number;
}

/**
 * Exact replica of the game's `scoreOf(rgb)` function:
 * Both target and mixed RGB are quantized to 8-bit HEX before computing Delta E.
 * 100% is awarded only when the quantized HEX strings match identically.
 */
export const computeScore = (
  targetRgb: RgbTuple,
  mixRgb: RgbTuple
): ScoreResult => {
  const targetHex = rgbToHex(targetRgb);
  const mixHex = rgbToHex(mixRgb);
  const d = deltaE76(hexToRgb(targetHex), hexToRgb(mixHex));
  let score = _.clamp(Math.round(100 - d * 0.95), 0, 100);
  if (targetHex !== mixHex && score > 99) {
    score = 99;
  }
  return { targetHex, mixHex, deltaE: d, score };
};
