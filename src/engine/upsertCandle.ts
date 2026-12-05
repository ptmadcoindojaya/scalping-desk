import { RawCandle } from '../types/trading';
import {
  formatPrice,
  getBeiTickSize,
  snapToBeiTick,
  stepBeiTicks,
} from './beiTick';
import { parsePriceField, parseVolumeField } from './parser';

export interface LiveCandleFormInput {
  dateStr: string; // DD/MM/YYYY
  closeStr: string; // Required
  openStr: string; // Optional
  highStr: string; // Optional
  lowStr: string; // Optional
  volumeStr: string; // Optional (supports 125,5M, 500K, plain numbers)
}

export interface UpsertCandleResult {
  ok: boolean;
  error?: string;
  mode?: 'INSERT' | 'UPDATE';
  candles?: RawCandle[];
  appliedCandle?: RawCandle;
  notes?: string[];
}

export function getTodayDmy(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function parseDmyStrict(
  raw: string
): { dateIso: string; dateDisplay: string; timestamp: number } | null {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return null;
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return {
    dateIso: `${year}-${mm}-${dd}`,
    dateDisplay: `${dd}/${mm}/${year}`,
    timestamp: dt.getTime(),
  };
}

/**
 * Steps the latest (most recent chronological) candle's Close by N valid BEI ticks,
 * automatically expanding High if new Close > High or lowering Low if new Close < Low.
 */
export function adjustLatestCandleClose(
  existingCandles: RawCandle[],
  steps: number
): RawCandle[] {
  if (existingCandles.length === 0 || steps === 0) return existingCandles;

  const lastIdx = existingCandles.length - 1;
  const prev = existingCandles[lastIdx];
  const nextClose = stepBeiTicks(prev.close, steps);

  if (!Number.isFinite(nextClose) || nextClose <= 0 || nextClose === prev.close) {
    return existingCandles;
  }

  const updated: RawCandle = {
    ...prev,
    close: nextClose,
    high: Math.max(prev.high, nextClose),
    low: Math.min(prev.low, nextClose),
  };

  return existingCandles.map((c, idx) => (idx === lastIdx ? updated : c));
}

/**
 * Upserts a live/intraday or end-of-day candle into the BBCA chronological dataset:
 * - Enforces BEI price tick fraction on Close & optional O/H/L.
 * - If date does not exist: appends chronologically, filling blank O/H/L with Close and blank Vol with 0.
 * - If date already exists: overwrites without duplicate, preserving previous Open/Volume when blank
 *   and auto-expanding High/Low if Close exceeds previous High or drops below previous Low.
 */
export function upsertLiveCandle(
  existingCandles: RawCandle[],
  input: LiveCandleFormInput
): UpsertCandleResult {
  const parsedDate = parseDmyStrict(input.dateStr);
  if (!parsedDate) {
    return {
      ok: false,
      error: 'Format tanggal harus DD/MM/YYYY yang valid (contoh: 30/11/2026).',
    };
  }

  const rawClose = parsePriceField(input.closeStr);
  if (!Number.isFinite(rawClose) || rawClose <= 0) {
    return {
      ok: false,
      error: 'Harga Saat Ini / Terakhir (Close) wajib diisi dengan angka harga valid.',
    };
  }

  const close = snapToBeiTick(rawClose, 'nearest');
  const notes: string[] = [];

  if (Math.abs(close - rawClose) >= 0.01) {
    notes.push(
      `Harga disesuaikan ke fraksi BEI Rp${getBeiTickSize(close)} (${formatPrice(rawClose)} → ${formatPrice(close)})`
    );
  }

  const parseOptionalPrice = (str: string, label: string): { value: number | null; error?: string } => {
    if (!str.trim()) return { value: null };
    const v = parsePriceField(str);
    if (!Number.isFinite(v) || v <= 0) {
      return { value: null, error: `Nilai ${label} tidak valid.` };
    }
    return { value: snapToBeiTick(v, 'nearest') };
  };

  const optOpen = parseOptionalPrice(input.openStr, 'Pembukaan (Open)');
  if (optOpen.error) return { ok: false, error: optOpen.error };

  const optHigh = parseOptionalPrice(input.highStr, 'Tertinggi (High)');
  if (optHigh.error) return { ok: false, error: optHigh.error };

  const optLow = parseOptionalPrice(input.lowStr, 'Terendah (Low)');
  if (optLow.error) return { ok: false, error: optLow.error };

  const hasVolumeInput = input.volumeStr.trim().length > 0;
  const parsedVolume = hasVolumeInput ? parseVolumeField(input.volumeStr) : null;

  const existingIdx = existingCandles.findIndex(
    (c) => c.dateIso === parsedDate.dateIso
  );

  if (existingIdx !== -1) {
    // UPDATE existing candle (no duplicate)
    const prev = existingCandles[existingIdx];
    const open = optOpen.value ?? prev.open;
    const baseHigh = optHigh.value ?? prev.high;
    const baseLow = optLow.value ?? prev.low;

    const high = Math.max(baseHigh, open, close);
    const low = Math.min(baseLow, open, close);
    const volume = parsedVolume !== null ? parsedVolume : prev.volume;

    if (optHigh.value === null && high > prev.high) {
      notes.push(`High otomatis naik ke ${formatPrice(high)}`);
    }
    if (optLow.value === null && low < prev.low) {
      notes.push(`Low otomatis turun ke ${formatPrice(low)}`);
    }

    const updated: RawCandle = {
      ...prev,
      open,
      high,
      low,
      close,
      volume,
    };

    const next = existingCandles.map((c, idx) =>
      idx === existingIdx ? updated : c
    );

    return {
      ok: true,
      mode: 'UPDATE',
      candles: next,
      appliedCandle: updated,
      notes,
    };
  }

  // INSERT new candle chronologically
  const open = optOpen.value ?? close;
  const high = Math.max(optHigh.value ?? close, open, close);
  const low = Math.min(optLow.value ?? close, open, close);
  const volume = parsedVolume ?? 0;

  const inserted: RawCandle = {
    dateIso: parsedDate.dateIso,
    dateDisplay: parsedDate.dateDisplay,
    timestamp: parsedDate.timestamp,
    open,
    high,
    low,
    close,
    volume,
  };

  const next = [...existingCandles, inserted].sort(
    (a, b) => a.timestamp - b.timestamp
  );

  return {
    ok: true,
    mode: 'INSERT',
    candles: next,
    appliedCandle: inserted,
    notes,
  };
}
