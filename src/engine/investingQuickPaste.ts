import { RawCandle } from '../types/trading';
import { parsePriceField, parseVolumeField } from './parser';

export interface QuickPasteParsePreview {
  ok: boolean;
  error?: string;
  candles: RawCandle[];
  skippedRows: number;
  ignoredHeaderRows: number;
  firstDateDisplay?: string;
  lastDateDisplay?: string;
}

export interface QuickPasteUpsertResult {
  ok: boolean;
  error?: string;
  candles?: RawCandle[];
  appliedCount: number;
  insertedCount: number;
  updatedCount: number;
  skippedRows: number;
  ignoredHeaderRows: number;
  firstDateDisplay?: string;
  lastDateDisplay?: string;
  appliedCandles?: RawCandle[];
}

interface QuickColumnMap {
  date: number;
  close: number;
  open: number;
  high: number;
  low: number;
  volume: number;
}

const DEFAULT_INVESTING_MAP: QuickColumnMap = {
  date: 0, // Kolom 1: Tanggal (DD/MM/YYYY)
  close: 1, // Kolom 2: Terakhir (Close)
  open: 2, // Kolom 3: Pembukaan (Open)
  high: 3, // Kolom 4: Tertinggi (High)
  low: 4, // Kolom 5: Terendah (Low)
  volume: 5, // Kolom 6: Vol. (147,76M / K / B)
};

function stripOuterQuotes(val: string): string {
  return val.replace(/^"+|"+$/g, '').trim();
}

function splitQuotedDelimiter(line: string, delimiter: ';' | ','): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(stripOuterQuotes(current));
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(stripOuterQuotes(current));
  return fields;
}

/**
 * Flexibly splits a single pasted Investing.com table row supporting:
 * 1. Tab (`\t`) — direct copy from Investing.com HTML table
 * 2. Semicolon (`;`) — Indonesian Investing.com CSV
 * 3. Quoted comma (`","`) — English CSV fallback
 * 4. Multiple spaces (`/\s{2,}/`) or single whitespace (`/\s+/`)
 */
function splitQuickPasteRow(line: string): string[] {
  if (line.includes('\t')) {
    const cols = line.split('\t').map((c) => stripOuterQuotes(c));
    while (cols.length > 0 && cols[cols.length - 1] === '') {
      cols.pop();
    }
    return cols;
  }

  if (line.includes(';')) {
    return splitQuotedDelimiter(line, ';');
  }

  if (/","/.test(line)) {
    return splitQuotedDelimiter(line, ',');
  }

  if (/\s{2,}/.test(line)) {
    const cols = line
      .split(/\s{2,}/)
      .map((c) => stripOuterQuotes(c))
      .filter((c) => c.length > 0);
    if (cols.length >= 5) {
      return cols;
    }
  }

  return line
    .split(/\s+/)
    .map((c) => stripOuterQuotes(c))
    .filter((c) => c.length > 0);
}

/**
 * Parses DD/MM/YYYY (Investing.com Indonesia standard) and tolerates DD-MM-YYYY, DD.MM.YYYY, YYYY-MM-DD.
 */
function parseInvestingDate(
  raw: string
): { dateIso: string; dateDisplay: string; timestamp: number } | null {
  const cleaned = stripOuterQuotes(raw);
  if (!cleaned) return null;

  const dmy = cleaned.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      year >= 1990 &&
      year <= 2100
    ) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
      ) {
        const dd = String(day).padStart(2, '0');
        const mm = String(month).padStart(2, '0');
        return {
          dateIso: `${year}-${mm}-${dd}`,
          dateDisplay: `${dd}/${mm}/${year}`,
          timestamp: dt.getTime(),
        };
      }
    }
  }

  const ymd = cleaned.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      year >= 1990 &&
      year <= 2100
    ) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
      ) {
        const dd = String(day).padStart(2, '0');
        const mm = String(month).padStart(2, '0');
        return {
          dateIso: `${year}-${mm}-${dd}`,
          dateDisplay: `${dd}/${mm}/${year}`,
          timestamp: dt.getTime(),
        };
      }
    }
  }

  return null;
}

/**
 * Detects whether a row is an Investing.com header row (Indonesian or English)
 * and extracts column indices if present.
 */
function detectHeaderRow(cols: string[]): QuickColumnMap | null {
  if (cols.length < 4) return null;
  // Never treat a row starting with a valid date as a header
  if (parseInvestingDate(cols[0] ?? '') !== null) return null;

  const norm = cols.map((c) => c.toLowerCase().replace(/[^a-z0-9%]/g, ''));
  const findIdx = (patterns: string[]) =>
    norm.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  const date = findIdx(['tanggal', 'date', 'tgl', 'waktu']);
  const close = findIdx(['terakhir', 'close', 'penutupan', 'price', 'harga']);
  const open = findIdx(['pembukaan', 'open', 'buka']);
  const high = findIdx(['tertinggi', 'high', 'tinggi']);
  const low = findIdx(['terendah', 'low', 'rendah']);
  const volume = findIdx(['vol', 'volume']);

  const matched = [date, close, open, high, low].filter((i) => i !== -1).length;
  if (matched >= 3) {
    return {
      date: date !== -1 ? date : 0,
      close: close !== -1 ? close : 1,
      open: open !== -1 ? open : 2,
      high: high !== -1 ? high : 3,
      low: low !== -1 ? low : 4,
      volume: volume !== -1 ? volume : 5,
    };
  }

  return null;
}

/**
 * Parses 1 or more lines copied directly from id.investing.com Historical Data table,
 * with or without header rows, supporting tab, semicolon, or multi-space delimiters.
 * Returns deduplicated candles sorted chronologically (oldest -> newest).
 */
export function parseInvestingQuickPaste(
  rawText: string
): QuickPasteParsePreview {
  const stripped = rawText.replace(/^\uFEFF/, '').trim();
  if (!stripped) {
    return {
      ok: false,
      error: 'Tempel minimal 1 baris data historis dari tabel Investing.com terlebih dahulu.',
      candles: [],
      skippedRows: 0,
      ignoredHeaderRows: 0,
    };
  }

  const lines = stripped
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let colMap: QuickColumnMap = { ...DEFAULT_INVESTING_MAP };
  let ignoredHeaderRows = 0;
  let skippedRows = 0;
  const parsedList: RawCandle[] = [];

  for (const line of lines) {
    const cols = splitQuickPasteRow(line);

    // Gracefully skip header rows (whether at top or repeated in paste)
    const headerDetected = detectHeaderRow(cols);
    if (headerDetected) {
      colMap = headerDetected;
      ignoredHeaderRows++;
      continue;
    }

    if (cols.length < 5) {
      skippedRows++;
      continue;
    }

    const parsedDate = parseInvestingDate(cols[colMap.date] ?? '');
    if (!parsedDate) {
      skippedRows++;
      continue;
    }

    const close = parsePriceField(cols[colMap.close] ?? '');
    const open = parsePriceField(cols[colMap.open] ?? '');
    const high = parsePriceField(cols[colMap.high] ?? '');
    const low = parsePriceField(cols[colMap.low] ?? '');

    if (
      !Number.isFinite(close) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low)
    ) {
      skippedRows++;
      continue;
    }

    // Column 6 (Vol.) is optional; Column 7 (Perubahan%) is intentionally ignored
    const rawVol = cols[colMap.volume] ?? '';
    const volume = rawVol ? parseVolumeField(rawVol) : 0;

    const safeHigh = Math.max(high, open, close, low);
    const safeLow = Math.min(low, open, close, high);

    parsedList.push({
      dateIso: parsedDate.dateIso,
      dateDisplay: parsedDate.dateDisplay,
      timestamp: parsedDate.timestamp,
      open,
      high: safeHigh,
      low: safeLow,
      close,
      volume,
    });
  }

  if (parsedList.length === 0) {
    return {
      ok: false,
      error:
        'Tidak ada baris Investing.com yang valid terbaca. Pastikan urutan kolom: Tanggal, Terakhir, Pembukaan, Tertinggi, Terendah, Vol. (contoh: 04/12/2026	6.100	5.975	6.100	5.950	147,76M	+2.52%).',
      candles: [],
      skippedRows,
      ignoredHeaderRows,
    };
  }

  // Deduplicate by dateIso (top-most pasted row wins if duplicate date pasted) and sort chronologically
  const byDate = new Map<string, RawCandle>();
  for (const candle of parsedList) {
    if (!byDate.has(candle.dateIso)) {
      byDate.set(candle.dateIso, candle);
    }
  }

  const chronological = Array.from(byDate.values()).sort(
    (a, b) => a.timestamp - b.timestamp
  );

  return {
    ok: true,
    candles: chronological,
    skippedRows,
    ignoredHeaderRows,
    firstDateDisplay: chronological[0]?.dateDisplay,
    lastDateDisplay: chronological[chronological.length - 1]?.dateDisplay,
  };
}

/**
 * Upserts parsed Investing.com rows into an existing chronological ticker dataset:
 * - Existing dates are overwritten with new Open, High, Low, Close, and Volume.
 * - New dates are inserted.
 * - Full merged dataset is re-sorted chronologically (oldest -> newest).
 */
export function upsertInvestingQuickPaste(
  existingCandles: RawCandle[],
  rawText: string
): QuickPasteUpsertResult {
  const parsed = parseInvestingQuickPaste(rawText);
  if (!parsed.ok || parsed.candles.length === 0) {
    return {
      ok: false,
      error: parsed.error,
      appliedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      skippedRows: parsed.skippedRows,
      ignoredHeaderRows: parsed.ignoredHeaderRows,
    };
  }

  const byDate = new Map<string, RawCandle>();
  for (const c of existingCandles) {
    byDate.set(c.dateIso, c);
  }

  let insertedCount = 0;
  let updatedCount = 0;

  for (const incoming of parsed.candles) {
    if (byDate.has(incoming.dateIso)) {
      updatedCount++;
    } else {
      insertedCount++;
    }
    byDate.set(incoming.dateIso, incoming);
  }

  const mergedChronological = Array.from(byDate.values()).sort(
    (a, b) => a.timestamp - b.timestamp
  );

  return {
    ok: true,
    candles: mergedChronological,
    appliedCount: parsed.candles.length,
    insertedCount,
    updatedCount,
    skippedRows: parsed.skippedRows,
    ignoredHeaderRows: parsed.ignoredHeaderRows,
    firstDateDisplay: parsed.firstDateDisplay,
    lastDateDisplay: parsed.lastDateDisplay,
    appliedCandles: parsed.candles,
  };
}

/**
 * Formats a concise toast notification summary after quick paste upsert.
 */
export function formatQuickPasteToastMessage(
  symbol: string,
  result: QuickPasteUpsertResult
): string {
  const sym = symbol.toUpperCase();
  const datePart =
    result.appliedCount === 1 || result.firstDateDisplay === result.lastDateDisplay
      ? result.firstDateDisplay ?? ''
      : `${result.firstDateDisplay} - ${result.lastDateDisplay}`;

  const detailParts: string[] = [];
  if (result.insertedCount > 0) detailParts.push(`${result.insertedCount} baru`);
  if (result.updatedCount > 0) detailParts.push(`${result.updatedCount} diperbarui`);
  if (result.skippedRows > 0) detailParts.push(`${result.skippedRows} dilewati`);

  const detailSuffix =
    detailParts.length > 0 ? ` (${detailParts.join(', ')})` : '';

  return `Berhasil update ${result.appliedCount} hari data ${sym} (${datePart})${detailSuffix}`;
}
