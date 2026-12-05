import {
  EnrichedCandle,
  FibonacciAnalysis,
  FibonacciConfig,
  FiboLevel,
  RawCandle,
  TimeRange,
} from '../types/trading';
import { snapToBeiTick } from './beiTick';

/**
 * Calculates EMA over close prices using standard SMA seed on first `period` bars.
 */
export function computeEMA(values: number[], period: number): Array<number | null> {
  const safePeriod = Math.max(1, Math.floor(period));
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < safePeriod) return result;

  let sum = 0;
  for (let i = 0; i < safePeriod; i++) {
    sum += values[i];
  }
  let prevEma = sum / safePeriod;
  result[safePeriod - 1] = prevEma;

  const k = 2 / (safePeriod + 1);
  for (let i = safePeriod; i < values.length; i++) {
    prevEma = values[i] * k + prevEma * (1 - k);
    result[i] = prevEma;
  }
  return result;
}

/**
 * Calculates Simple Moving Average (SMA).
 */
export function computeSMA(values: number[], period: number): Array<number | null> {
  const safePeriod = Math.max(1, Math.floor(period));
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < safePeriod) return result;

  let windowSum = 0;
  for (let i = 0; i < values.length; i++) {
    windowSum += values[i];
    if (i >= safePeriod) {
      windowSum -= values[i - safePeriod];
    }
    if (i >= safePeriod - 1) {
      result[i] = windowSum / safePeriod;
    }
  }
  return result;
}

export interface MovingAverageSeriesBundle {
  ema: Record<number, Array<number | null>>;
  ma: Record<number, Array<number | null>>;
}

/**
 * Computes custom EMA and SMA series over the FULL chronological history
 * so every visible chart window (1B, 3B, 6B, YTD, ALL) reads exact full-history values.
 */
export function computeCustomMovingAverages(
  allCandles: RawCandle[],
  emaPeriods: number[],
  maPeriods: number[]
): MovingAverageSeriesBundle {
  const closes = allCandles.map((c) => c.close);
  const ema: Record<number, Array<number | null>> = {};
  const ma: Record<number, Array<number | null>> = {};

  for (const p of emaPeriods) {
    if (Number.isInteger(p) && p >= 2 && p <= 500 && !ema[p]) {
      ema[p] = computeEMA(closes, p);
    }
  }

  for (const p of maPeriods) {
    if (Number.isInteger(p) && p >= 2 && p <= 500 && !ma[p]) {
      ma[p] = computeSMA(closes, p);
    }
  }

  return { ema, ma };
}

/**
 * Calculates Wilder's RSI (14).
 */
function computeRSI(closes: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  return result;
}

/**
 * Calculates True Range and Wilder's ATR (14).
 */
function computeATR(candles: RawCandle[], period = 14): { tr: number[]; atr: Array<number | null> } {
  const tr: number[] = new Array(candles.length).fill(0);
  const atr: Array<number | null> = new Array(candles.length).fill(null);

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      tr[i] = c.high - c.low;
    } else {
      const prevClose = candles[i - 1].close;
      tr[i] = Math.max(
        c.high - c.low,
        Math.abs(c.high - prevClose),
        Math.abs(c.low - prevClose)
      );
    }
  }

  if (candles.length < period) {
    return { tr, atr };
  }

  let trSum = 0;
  for (let i = 0; i < period; i++) {
    trSum += tr[i];
  }
  let prevAtr = trSum / period;
  atr[period - 1] = prevAtr;

  for (let i = period; i < candles.length; i++) {
    prevAtr = (prevAtr * (period - 1) + tr[i]) / period;
    atr[i] = prevAtr;
  }

  return { tr, atr };
}

export interface RsiConditionInfo {
  label:
    | 'Overbought'
    | 'Oversold'
    | 'Netral (Mendekati Overbought)'
    | 'Netral (Mendekati Oversold)'
    | 'Netral';
  shortLabel: string;
  color: string;
}

/**
 * Classifies RSI(14) into exact actionable zones:
 * >= 70: Overbought
 * 60 - 69.9: Netral (Mendekati Overbought)
 * 40 - 60: Netral
 * 30.1 - 40: Netral (Mendekati Oversold)
 * <= 30: Oversold
 */
export function getRsiCondition(rsi: number | null | undefined): RsiConditionInfo | null {
  if (rsi === null || rsi === undefined || !Number.isFinite(rsi)) return null;
  if (rsi >= 70) {
    return { label: 'Overbought', shortLabel: 'Overbought', color: '#F43F5E' };
  }
  if (rsi <= 30) {
    return { label: 'Oversold', shortLabel: 'Oversold', color: '#10B981' };
  }
  if (rsi >= 60) {
    return {
      label: 'Netral (Mendekati Overbought)',
      shortLabel: 'Mendekati Overbought',
      color: '#FBBF24',
    };
  }
  if (rsi <= 40) {
    return {
      label: 'Netral (Mendekati Oversold)',
      shortLabel: 'Mendekati Oversold',
      color: '#38BDF8',
    };
  }
  return { label: 'Netral', shortLabel: 'Netral', color: '#CBD5E1' };
}

export interface AtrConditionInfo {
  label:
    | 'Volatilitas Tinggi / Overbought Volatilitas'
    | 'Volatilitas Rendah / Oversold Volatilitas'
    | 'Volatilitas Normal';
  shortLabel: 'Volatilitas Tinggi' | 'Volatilitas Rendah' | 'Volatilitas Normal';
  color: string;
  currentAtr: number;
  averageAtr: number;
  ratio: number;
}

/**
 * Computes historical mean ATR(14) across all available valid ATR bars.
 */
export function computeHistoricalAverageAtr(candles: EnrichedCandle[]): number | null {
  let sum = 0;
  let count = 0;
  for (const c of candles) {
    if (c.atr14 !== null && Number.isFinite(c.atr14)) {
      sum += c.atr14;
      count++;
    }
  }
  return count > 0 ? sum / count : null;
}

/**
 * Classifies current ATR(14) against historical average ATR(14):
 * >= 1.25x avg -> Volatilitas Tinggi / Overbought Volatilitas
 * <= 0.75x avg -> Volatilitas Rendah / Oversold Volatilitas
 * otherwise    -> Volatilitas Normal
 */
export function getAtrCondition(
  currentAtr: number | null | undefined,
  averageAtr: number | null | undefined
): AtrConditionInfo | null {
  if (
    currentAtr === null ||
    currentAtr === undefined ||
    !Number.isFinite(currentAtr) ||
    averageAtr === null ||
    averageAtr === undefined ||
    !Number.isFinite(averageAtr) ||
    averageAtr <= 0
  ) {
    return null;
  }

  const ratio = currentAtr / averageAtr;
  if (ratio >= 1.25) {
    return {
      label: 'Volatilitas Tinggi / Overbought Volatilitas',
      shortLabel: 'Volatilitas Tinggi',
      color: '#F43F5E',
      currentAtr,
      averageAtr,
      ratio,
    };
  }
  if (ratio <= 0.75) {
    return {
      label: 'Volatilitas Rendah / Oversold Volatilitas',
      shortLabel: 'Volatilitas Rendah',
      color: '#38BDF8',
      currentAtr,
      averageAtr,
      ratio,
    };
  }
  return {
    label: 'Volatilitas Normal',
    shortLabel: 'Volatilitas Normal',
    color: '#CBD5E1',
    currentAtr,
    averageAtr,
    ratio,
  };
}

/**
 * Computes ALL core technical indicators across the FULL chronological history first,
 * so MA 50, EMA 20, RSI 14, and ATR 14 remain accurate regardless of chart zoom range.
 */
export function enrichCandlesWithIndicators(candles: RawCandle[]): EnrichedCandle[] {
  if (candles.length === 0) return [];

  const closes = candles.map((c) => c.close);
  const ema5 = computeEMA(closes, 5);
  const ema20 = computeEMA(closes, 20);
  const ma50 = computeSMA(closes, 50);
  const rsi14 = computeRSI(closes, 14);
  const { tr, atr } = computeATR(candles, 14);

  return candles.map((c, idx) => {
    const prevClose = idx > 0 ? candles[idx - 1].close : null;
    const changeRp = prevClose !== null ? c.close - prevClose : null;
    const changePct = prevClose !== null && prevClose > 0 ? ((c.close - prevClose) / prevClose) * 100 : null;

    return {
      ...c,
      index: idx,
      changeRp,
      changePct,
      ema5: ema5[idx],
      ema20: ema20[idx],
      ma50: ma50[idx],
      rsi14: rsi14[idx],
      atr14: atr[idx],
      trueRange: tr[idx],
    };
  });
}

/**
 * Slices already-enriched candles for display window without recalculating indicators.
 */
export function sliceByTimeRange(candles: EnrichedCandle[], range: TimeRange): EnrichedCandle[] {
  if (candles.length === 0 || range === 'ALL') return candles;

  const latest = candles[candles.length - 1];
  const latestYear = Number(latest.dateIso.slice(0, 4));

  if (range === 'YTD') {
    const ytd = candles.filter((c) => Number(c.dateIso.slice(0, 4)) === latestYear);
    return ytd.length > 0 ? ytd : candles;
  }

  const tradingDaysMap: Record<'1B' | '3B' | '6B', number> = {
    '1B': 22,
    '3B': 65,
    '6B': 130,
  };

  const count = tradingDaysMap[range];
  return candles.slice(Math.max(0, candles.length - count));
}

const FIBO_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

function formatRatioLabel(ratio: number): string {
  if (ratio === 0) return '0.000';
  if (ratio === 1) return '1.000';
  return ratio.toFixed(3).replace(/0$/, '');
}

/**
 * Computes Fibonacci Retracement in either AUTO mode (Swing Low/High of active range)
 * or MANUAL mode (user-defined point 0.000 and point 1.000 prices/dates).
 */
export function computeFibonacciRetracement(
  activeCandles: EnrichedCandle[],
  config?: FibonacciConfig | null
): FibonacciAnalysis | null {
  if (activeCandles.length < 2) return null;

  // Manual Mode: level(r) = p0 + (p1 - p0) * r
  if (
    config?.mode === 'MANUAL' &&
    config.point0Price !== null &&
    config.point1Price !== null &&
    Number.isFinite(config.point0Price) &&
    Number.isFinite(config.point1Price) &&
    config.point0Price > 0 &&
    config.point1Price > 0 &&
    Math.abs(config.point0Price - config.point1Price) > 0
  ) {
    const p0 = config.point0Price;
    const p1 = config.point1Price;
    const p0Date = config.point0Date?.trim() || 'Manual';
    const p1Date = config.point1Date?.trim() || 'Manual';

    const swingHigh = Math.max(p0, p1);
    const swingLow = Math.min(p0, p1);
    const direction: 'UP' | 'DOWN' = p0 > p1 ? 'UP' : 'DOWN';

    const levels: FiboLevel[] = FIBO_RATIOS.map((ratio) => {
      const rawPrice = p0 + (p1 - p0) * ratio;
      return {
        ratio,
        label: formatRatioLabel(ratio),
        price: rawPrice,
        snappedPrice: snapToBeiTick(rawPrice, 'nearest'),
      };
    });

    return {
      mode: 'MANUAL',
      point0Price: p0,
      point0Date: p0Date,
      point1Price: p1,
      point1Date: p1Date,
      swingHigh,
      swingHighDate: p0 >= p1 ? p0Date : p1Date,
      swingHighIndex: -1,
      swingLow,
      swingLowDate: p0 <= p1 ? p0Date : p1Date,
      swingLowIndex: -1,
      direction,
      levels,
    };
  }

  // Auto Mode: detect Swing High and Swing Low in active visible period
  let swingHigh = -Infinity;
  let swingHighIndex = 0;
  let swingLow = Infinity;
  let swingLowIndex = 0;

  for (let i = 0; i < activeCandles.length; i++) {
    const c = activeCandles[i];
    if (c.high >= swingHigh) {
      swingHigh = c.high;
      swingHighIndex = i;
    }
    if (c.low <= swingLow) {
      swingLow = c.low;
      swingLowIndex = i;
    }
  }

  const span = swingHigh - swingLow;
  if (span <= 0) return null;

  const swingHighDate = activeCandles[swingHighIndex].dateDisplay;
  const swingLowDate = activeCandles[swingLowIndex].dateDisplay;

  // If low occurred before high, primary swing was UP so 0.000 is at High and 1.000 is at Low.
  // If high occurred before low, primary swing was DOWN so 0.000 is at Low and 1.000 is at High.
  const direction: 'UP' | 'DOWN' = swingLowIndex <= swingHighIndex ? 'UP' : 'DOWN';
  const point0Price = direction === 'UP' ? swingHigh : swingLow;
  const point0Date = direction === 'UP' ? swingHighDate : swingLowDate;
  const point1Price = direction === 'UP' ? swingLow : swingHigh;
  const point1Date = direction === 'UP' ? swingLowDate : swingHighDate;

  const levels: FiboLevel[] = FIBO_RATIOS.map((ratio) => {
    const rawPrice = point0Price + (point1Price - point0Price) * ratio;
    return {
      ratio,
      label: formatRatioLabel(ratio),
      price: rawPrice,
      snappedPrice: snapToBeiTick(rawPrice, 'nearest'),
    };
  });

  return {
    mode: 'AUTO',
    point0Price,
    point0Date,
    point1Price,
    point1Date,
    swingHigh,
    swingHighDate,
    swingHighIndex,
    swingLow,
    swingLowDate,
    swingLowIndex,
    direction,
    levels,
  };
}
