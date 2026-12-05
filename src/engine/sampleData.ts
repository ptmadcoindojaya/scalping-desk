import { getBeiTickSize, snapToBeiTick } from './beiTick';

interface TickerSampleProfile {
  seed: number;
  basePrice: number;
  avgVolume: number;
  anchors: Array<{ ratio: number; mult: number }>;
}

const KNOWN_SAMPLE_PROFILES: Record<string, TickerSampleProfile> = {
  BMRI: {
    seed: 20260201,
    basePrice: 6150,
    avgVolume: 92_000_000,
    anchors: [
      { ratio: 0.0, mult: 0.96 },
      { ratio: 0.16, mult: 1.04 },
      { ratio: 0.32, mult: 0.91 },
      { ratio: 0.5, mult: 1.08 },
      { ratio: 0.68, mult: 1.01 },
      { ratio: 0.84, mult: 0.94 },
      { ratio: 0.94, mult: 1.02 },
      { ratio: 1.0, mult: 1.0 },
    ],
  },
  BBRI: {
    seed: 20260302,
    basePrice: 4450,
    avgVolume: 185_000_000,
    anchors: [
      { ratio: 0.0, mult: 1.05 },
      { ratio: 0.2, mult: 0.94 },
      { ratio: 0.38, mult: 0.89 },
      { ratio: 0.56, mult: 1.02 },
      { ratio: 0.72, mult: 1.07 },
      { ratio: 0.88, mult: 0.96 },
      { ratio: 0.95, mult: 0.98 },
      { ratio: 1.0, mult: 1.01 },
    ],
  },
  ANTM: {
    seed: 20260403,
    basePrice: 1580,
    avgVolume: 115_000_000,
    anchors: [
      { ratio: 0.0, mult: 0.88 },
      { ratio: 0.18, mult: 0.98 },
      { ratio: 0.35, mult: 0.92 },
      { ratio: 0.54, mult: 1.12 },
      { ratio: 0.72, mult: 1.03 },
      { ratio: 0.86, mult: 0.95 },
      { ratio: 0.95, mult: 1.04 },
      { ratio: 1.0, mult: 1.02 },
    ],
  },
  BRMS: {
    seed: 20260504,
    basePrice: 424,
    avgVolume: 340_000_000,
    anchors: [
      { ratio: 0.0, mult: 0.78 },
      { ratio: 0.22, mult: 0.92 },
      { ratio: 0.4, mult: 0.85 },
      { ratio: 0.62, mult: 1.14 },
      { ratio: 0.78, mult: 1.02 },
      { ratio: 0.9, mult: 0.94 },
      { ratio: 0.96, mult: 1.03 },
      { ratio: 1.0, mult: 1.01 },
    ],
  },
  BBNI: {
    seed: 20260605,
    basePrice: 4850,
    avgVolume: 64_000_000,
    anchors: [
      { ratio: 0.0, mult: 1.02 },
      { ratio: 0.2, mult: 0.93 },
      { ratio: 0.42, mult: 0.97 },
      { ratio: 0.64, mult: 1.09 },
      { ratio: 0.82, mult: 0.96 },
      { ratio: 0.94, mult: 1.01 },
      { ratio: 1.0, mult: 1.0 },
    ],
  },
  TLKM: {
    seed: 20260706,
    basePrice: 2950,
    avgVolume: 110_000_000,
    anchors: [
      { ratio: 0.0, mult: 1.06 },
      { ratio: 0.24, mult: 0.94 },
      { ratio: 0.48, mult: 0.91 },
      { ratio: 0.7, mult: 1.04 },
      { ratio: 0.88, mult: 0.97 },
      { ratio: 1.0, mult: 1.01 },
    ],
  },
  ASII: {
    seed: 20260807,
    basePrice: 5125,
    avgVolume: 48_000_000,
    anchors: [
      { ratio: 0.0, mult: 0.95 },
      { ratio: 0.22, mult: 1.03 },
      { ratio: 0.44, mult: 0.94 },
      { ratio: 0.66, mult: 1.06 },
      { ratio: 0.85, mult: 0.98 },
      { ratio: 1.0, mult: 1.01 },
    ],
  },
};

function buildTradingDates2026(): Date[] {
  const holidays = new Set([
    '2026-01-01',
    '2026-01-16',
    '2026-02-17',
    '2026-03-19',
    '2026-03-20',
    '2026-03-23',
    '2026-03-24',
    '2026-04-03',
    '2026-05-01',
    '2026-05-14',
    '2026-05-27',
    '2026-06-01',
    '2026-06-16',
    '2026-08-17',
    '2026-08-25',
  ]);

  const dates: Date[] = [];
  const cursor = new Date(Date.UTC(2026, 0, 2));
  const end = new Date(Date.UTC(2026, 10, 30));

  while (cursor <= end) {
    const day = cursor.getUTCDay();
    const iso = cursor.toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !holidays.has(iso)) {
      dates.push(new Date(cursor.getTime()));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

const TRADING_DATES_2026 = buildTradingDates2026();

function formatCsvLines(
  rows: Array<{
    dateStr: string;
    open: number;
    high: number;
    low: number;
    close: number;
    vol: number;
    pct: number;
  }>
): string {
  const fmtDotPrice = (n: number) =>
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n);

  const fmtVol = (v: number) => {
    if (v >= 1_000_000) {
      return `${(v / 1_000_000).toFixed(2).replace('.', ',')}M`;
    }
    return `${(v / 1_000).toFixed(2).replace('.', ',')}K`;
  };

  const fmtPct = (p: number) =>
    `${p >= 0 ? '' : '-'}${Math.abs(p).toFixed(2).replace('.', ',')}%`;

  const header = '"Tanggal";"Terakhir";"Pembukaan";"Tertinggi";"Terendah";"Vol.";"Perubahan%"';
  const lines = rows
    .slice()
    .reverse()
    .map(
      (r) =>
        `"${r.dateStr}";"${fmtDotPrice(r.close)}";"${fmtDotPrice(r.open)}";"${fmtDotPrice(r.high)}";"${fmtDotPrice(r.low)}";"${fmtVol(r.vol)}";"${fmtPct(r.pct)}"`
    );

  return [header, ...lines].join('\n');
}

/**
 * Generates realistic daily BBCA historical CSV data (02/01/2026 - 30/11/2026)
 * in exact Investing.com Indonesian CSV format.
 */
function buildSampleBbcaCsv(): string {
  let seed = 20261130;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const dates = TRADING_DATES_2026;
  const anchors: Array<{ ratio: number; target: number }> = [
    { ratio: 0.0, target: 9250 },
    { ratio: 0.1, target: 9600 },
    { ratio: 0.22, target: 8750 },
    { ratio: 0.34, target: 8425 },
    { ratio: 0.48, target: 9400 },
    { ratio: 0.62, target: 9850 },
    { ratio: 0.74, target: 9125 },
    { ratio: 0.83, target: 8650 },
    { ratio: 0.91, target: 9375 },
    { ratio: 0.96, target: 8925 },
    { ratio: 1.0, target: 9150 },
  ];

  const getAnchorTarget = (r: number) => {
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i];
      const b = anchors[i + 1];
      if (r >= a.ratio && r <= b.ratio) {
        const local = (r - a.ratio) / (b.ratio - a.ratio);
        return a.target + (b.target - a.target) * local;
      }
    }
    return anchors[anchors.length - 1].target;
  };

  const rows = [];
  let prevClose = 9225;

  for (let i = 0; i < dates.length; i++) {
    const d = dates[i];
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    const dateStr = `${dd}/${mm}/${yyyy}`;

    const ratio = i / Math.max(1, dates.length - 1);
    const target = getAnchorTarget(ratio);

    const pull = (target - prevClose) * 0.24;
    const noise = (rand() - 0.5) * 210;
    const gap = (rand() - 0.5) * 75;

    const open = snapToBeiTick(prevClose + gap, 'nearest');
    let close = snapToBeiTick(prevClose + pull + noise, 'nearest');

    const fromEnd = dates.length - 1 - i;
    if (fromEnd === 4) close = 8950;
    if (fromEnd === 3) close = 8875;
    if (fromEnd === 2) close = 8975;
    if (fromEnd === 1) close = 9075;
    if (fromEnd === 0) close = 9150;

    const upperWick = snapToBeiTick(25 + rand() * 125, 'nearest');
    const lowerWick = snapToBeiTick(25 + rand() * 125, 'nearest');

    let high = snapToBeiTick(Math.max(open, close) + upperWick, 'ceil');
    let low = snapToBeiTick(Math.min(open, close) - lowerWick, 'floor');

    if (fromEnd === 3) low = 8800;
    if (fromEnd === 0) {
      high = 9225;
      low = 9050;
    }

    const bodyPct = Math.abs(close - open) / Math.max(1, open);
    const baseVol = 68_000_000 + rand() * 95_000_000;
    const spike = bodyPct > 0.015 ? 1.4 + rand() * 1.4 : 1;
    let vol = baseVol * spike;
    if (fromEnd === 0) vol = 148_640_000;
    if (i === Math.floor(dates.length * 0.62)) vol = 398_420_000;

    const pct = ((close - prevClose) / prevClose) * 100;
    rows.push({ dateStr, open, high, low, close, vol, pct });
    prevClose = close;
  }

  return formatCsvLines(rows);
}

/**
 * Generates deterministic, BEI-tick-compliant sample daily CSV data for any IDX ticker.
 */
function buildGenericTickerSampleCsv(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  const known = KNOWN_SAMPLE_PROFILES[clean];

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  const absHash = Math.abs(hash);

  const profile: TickerSampleProfile = known ?? {
    seed: 20260000 + (absHash % 99999),
    basePrice: snapToBeiTick(800 + (absHash % 5200), 'nearest'),
    avgVolume: 45_000_000 + (absHash % 140) * 1_000_000,
    anchors: [
      { ratio: 0.0, mult: 0.94 },
      { ratio: 0.18, mult: 1.05 },
      { ratio: 0.36, mult: 0.9 },
      { ratio: 0.56, mult: 1.08 },
      { ratio: 0.76, mult: 0.96 },
      { ratio: 0.92, mult: 1.03 },
      { ratio: 1.0, mult: 1.0 },
    ],
  };

  let seed = profile.seed;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const getTarget = (r: number) => {
    const aList = profile.anchors;
    for (let i = 0; i < aList.length - 1; i++) {
      const a = aList[i];
      const b = aList[i + 1];
      if (r >= a.ratio && r <= b.ratio) {
        const local = (r - a.ratio) / (b.ratio - a.ratio);
        return profile.basePrice * (a.mult + (b.mult - a.mult) * local);
      }
    }
    return profile.basePrice;
  };

  const dates = TRADING_DATES_2026;
  const rows = [];
  let prevClose = snapToBeiTick(profile.basePrice * profile.anchors[0].mult, 'nearest');

  for (let i = 0; i < dates.length; i++) {
    const d = dates[i];
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    const dateStr = `${dd}/${mm}/${yyyy}`;

    const ratio = i / Math.max(1, dates.length - 1);
    const target = getTarget(ratio);
    const tick = getBeiTickSize(prevClose);

    const pull = (target - prevClose) * 0.24;
    const noise = (rand() - 0.5) * prevClose * 0.028;
    const gap = (rand() - 0.5) * prevClose * 0.008;

    const open = snapToBeiTick(Math.max(tick * 5, prevClose + gap), 'nearest');
    const close = snapToBeiTick(Math.max(tick * 5, prevClose + pull + noise), 'nearest');

    const upperWick = snapToBeiTick(tick + rand() * prevClose * 0.015, 'nearest');
    const lowerWick = snapToBeiTick(tick + rand() * prevClose * 0.015, 'nearest');

    const high = snapToBeiTick(Math.max(open, close) + upperWick, 'ceil');
    const low = snapToBeiTick(Math.max(tick, Math.min(open, close) - lowerWick), 'floor');

    const bodyPct = Math.abs(close - open) / Math.max(1, open);
    const vol =
      profile.avgVolume * (0.55 + rand() * 0.95) * (bodyPct > 0.018 ? 1.55 : 1);
    const pct = ((close - prevClose) / prevClose) * 100;

    rows.push({ dateStr, open, high, low, close, vol, pct });
    prevClose = close;
  }

  return formatCsvLines(rows);
}

export const SAMPLE_BBCA_CSV: string = buildSampleBbcaCsv();

const SAMPLE_CACHE: Record<string, string> = {
  BBCA: SAMPLE_BBCA_CSV,
};

export function getSampleCsvForTicker(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  if (!SAMPLE_CACHE[clean]) {
    SAMPLE_CACHE[clean] = buildGenericTickerSampleCsv(clean);
  }
  return SAMPLE_CACHE[clean];
}
