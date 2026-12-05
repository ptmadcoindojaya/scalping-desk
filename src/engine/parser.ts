import { ParseResult, RawCandle } from '../types/trading';

/**
 * Splits a single CSV/TSV line respecting double-quoted fields.
 */
function splitDelimitedLine(line: string, delimiter: ';' | ',' | '\t'): string[] {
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
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields.map((f) => f.replace(/^"+|"+$/g, '').trim());
}

/**
 * Auto-detects delimiter (semicolon `;`, tab `\t`, or comma `,`) by analyzing header & sample lines.
 */
function detectDelimiter(lines: string[]): ';' | ',' | '\t' {
  const sample = lines.slice(0, 5);
  const candidates: Array<';' | '\t' | ','> = [';', '\t', ','];

  let best: ';' | ',' | '\t' = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    let score = 0;
    for (const line of sample) {
      const cols = splitDelimitedLine(line, delim);
      if (cols.length >= 5) {
        score += cols.length * 10;
      } else if (cols.length >= 3) {
        score += cols.length;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

/**
 * Parses Indonesian DD/MM/YYYY date format (e.g. 30/11/2026) and also supports
 * fallback YYYY-MM-DD or DD-MM-YYYY.
 */
function parseDateField(raw: string): { dateIso: string; dateDisplay: string; timestamp: number } | null {
  const cleaned = raw.replace(/"/g, '').trim();
  if (!cleaned) return null;

  // Primary rule: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyMatch = cleaned.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day) {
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

  // Fallback: YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = cleaned.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(Date.UTC(year, month - 1, day));
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      return {
        dateIso: `${year}-${mm}-${dd}`,
        dateDisplay: `${dd}/${mm}/${year}`,
        timestamp: dt.getTime(),
      };
    }
  }

  return null;
}

/**
 * Cleans IDX/Indonesian price strings:
 * - "5.950" -> 5950
 * - "9.825,50" -> 9825.5
 * - "9,825.00" (English CSV fallback) -> 9825
 * - "5950" -> 5950
 */
export function parsePriceField(raw: string): number {
  const cleaned = raw.replace(/"/g, '').replace(/Rp/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === 'N/A') return NaN;

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  let normalized = cleaned;

  if (hasDot && hasComma) {
    // Whichever appears last is the decimal separator
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian style: 5.950,25
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 5,950.25
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    // Check if dots are thousand separators (e.g. 5.950 or 10.250 or 1.250.000)
    const parts = cleaned.split('.');
    const isThousandsPattern =
      parts.length > 1 &&
      parts[0].length >= 1 &&
      parts[0].length <= 3 &&
      parts.slice(1).every((p) => p.length === 3);

    if (isThousandsPattern) {
      normalized = cleaned.replace(/\./g, '');
    } else {
      normalized = cleaned;
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    const isThousandsPattern =
      parts.length > 1 &&
      parts[0].length >= 1 &&
      parts[0].length <= 3 &&
      parts.slice(1).every((p) => p.length === 3);

    if (isThousandsPattern) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : NaN;
}

/**
 * Converts volume strings with decimal commas and K / M / B suffixes:
 * - "398,42M" -> 398420000
 * - "12,5K"   -> 12500
 * - "1,2B"    -> 1200000000
 * - "145.000" -> 145000
 * - "-" / ""  -> 0
 */
export function parseVolumeField(raw: string): number {
  const cleaned = raw.replace(/"/g, '').replace(/\s+/g, '').trim().toUpperCase();
  if (!cleaned || cleaned === '-' || cleaned === 'N/A') return 0;

  let multiplier = 1;
  let numericPart = cleaned;

  if (cleaned.endsWith('B')) {
    multiplier = 1_000_000_000;
    numericPart = cleaned.slice(0, -1);
  } else if (cleaned.endsWith('M')) {
    multiplier = 1_000_000;
    numericPart = cleaned.slice(0, -1);
  } else if (cleaned.endsWith('K')) {
    multiplier = 1_000;
    numericPart = cleaned.slice(0, -1);
  }

  // Handle decimal comma vs thousands dots
  let normalized = numericPart;
  if (multiplier > 1) {
    // e.g. "398,42" -> "398.42"
    if (numericPart.includes(',') && numericPart.includes('.')) {
      normalized = numericPart.replace(/\./g, '').replace(',', '.');
    } else if (numericPart.includes(',')) {
      normalized = numericPart.replace(',', '.');
    }
  } else {
    // Plain integer volume possibly with dot or comma thousands
    const parsed = parsePriceField(numericPart);
    return Number.isFinite(parsed) ? Math.round(parsed) : 0;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * multiplier);
}

interface ColumnMap {
  date: number;
  close: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  changePct: number;
}

function detectColumnMap(headerCols: string[]): { map: ColumnMap; hasHeader: boolean } {
  const norm = headerCols.map((c) => c.toLowerCase().replace(/[^a-z0-9%]/g, ''));

  const findIdx = (patterns: string[]) =>
    norm.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  const date = findIdx(['tanggal', 'date', 'tgl', 'waktu']);
  const close = findIdx(['terakhir', 'close', 'penutupan', 'price', 'harga']);
  const open = findIdx(['pembukaan', 'open', 'buka']);
  const high = findIdx(['tertinggi', 'high', 'tinggi']);
  const low = findIdx(['terendah', 'low', 'rendah']);
  const volume = findIdx(['vol', 'volume']);
  const changePct = findIdx(['perubahan', 'change', 'chg']);

  const matchedCount = [date, close, open, high, low].filter((idx) => idx !== -1).length;

  if (matchedCount >= 4) {
    return {
      hasHeader: true,
      map: {
        date: date !== -1 ? date : 0,
        close: close !== -1 ? close : 1,
        open: open !== -1 ? open : 2,
        high: high !== -1 ? high : 3,
        low: low !== -1 ? low : 4,
        volume: volume !== -1 ? volume : 5,
        changePct,
      },
    };
  }

  // Default positional mapping matching: Tanggal;Terakhir;Pembukaan;Tertinggi;Terendah;Vol.;Perubahan%
  const looksLikeHeader = parseDateField(headerCols[0] ?? '') === null;
  return {
    hasHeader: looksLikeHeader,
    map: {
      date: 0,
      close: 1,
      open: 2,
      high: 3,
      low: 4,
      volume: 5,
      changePct: 6,
    },
  };
}

/**
 * Main parser for BBCA daily historical CSV / pasted table data.
 * Cleans prices, volumes, dates, strips quotes, ignores Perubahan%,
 * and sorts chronologically (oldest -> newest).
 */
export function parseBbcaData(rawText: string): ParseResult {
  const stripped = rawText.replace(/^\uFEFF/, '').trim();
  if (!stripped) {
    return {
      candles: [],
      delimiter: ';',
      totalRawLines: 0,
      parsedRows: 0,
      skippedRows: 0,
      ignoredChangeColumn: false,
      wasReversedToChronological: false,
      warnings: [],
      error: 'Data kosong. Unggah file CSV atau tempel tabel data historis BBCA.',
    };
  }

  const lines = stripped
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      candles: [],
      delimiter: ';',
      totalRawLines: 0,
      parsedRows: 0,
      skippedRows: 0,
      ignoredChangeColumn: false,
      wasReversedToChronological: false,
      warnings: [],
      error: 'Tidak ada baris data yang terbaca.',
    };
  }

  const delimiter = detectDelimiter(lines);
  const firstCols = splitDelimitedLine(lines[0], delimiter);
  const { map, hasHeader } = detectColumnMap(firstCols);

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const warnings: string[] = [];
  const parsedList: RawCandle[] = [];
  let skippedRows = 0;

  for (let i = 0; i < dataLines.length; i++) {
    const cols = splitDelimitedLine(dataLines[i], delimiter);
    if (cols.length < 5) {
      skippedRows++;
      continue;
    }

    const parsedDate = parseDateField(cols[map.date] ?? '');
    if (!parsedDate) {
      skippedRows++;
      continue;
    }

    const close = parsePriceField(cols[map.close] ?? '');
    const open = parsePriceField(cols[map.open] ?? '');
    const high = parsePriceField(cols[map.high] ?? '');
    const low = parsePriceField(cols[map.low] ?? '');
    const volume = map.volume >= 0 && cols[map.volume] !== undefined
      ? parseVolumeField(cols[map.volume])
      : 0;

    if (!Number.isFinite(close) || !Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low)) {
      skippedRows++;
      continue;
    }

    // Ensure OHLC consistency even if source data has minor rounding quirk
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
      candles: [],
      delimiter,
      totalRawLines: dataLines.length,
      parsedRows: 0,
      skippedRows,
      ignoredChangeColumn: map.changePct !== -1,
      wasReversedToChronological: false,
      warnings,
      error:
        'Format data tidak dikenali. Pastikan kolom mengikuti urutan Tanggal;Terakhir;Pembukaan;Tertinggi;Terendah;Vol.;Perubahan% dengan tanggal DD/MM/YYYY.',
    };
  }

  const wasReversedToChronological =
    parsedList.length >= 2 && parsedList[0].timestamp > parsedList[parsedList.length - 1].timestamp;

  // Deduplicate by dateIso (keeping first occurrence from input, usually latest revision) and sort ascending
  const byDate = new Map<string, RawCandle>();
  for (const row of parsedList) {
    if (!byDate.has(row.dateIso)) {
      byDate.set(row.dateIso, row);
    }
  }

  const chronological = Array.from(byDate.values()).sort((a, b) => a.timestamp - b.timestamp);

  if (chronological.length < 15) {
    warnings.push(
      `Data hanya berisi ${chronological.length} hari bursa. Disarankan minimal 50 hari agar MA 50, RSI (14), dan ATR (14) terhitung penuh.`
    );
  } else if (chronological.length < 50) {
    warnings.push(
      `Data berisi ${chronological.length} hari bursa. MA 50 membutuhkan minimal 50 baris untuk tampil.`
    );
  }

  if (skippedRows > 0) {
    warnings.push(`${skippedRows} baris tidak valid dilewati otomatis saat pembersihan data.`);
  }

  return {
    candles: chronological,
    delimiter,
    totalRawLines: dataLines.length,
    parsedRows: chronological.length,
    skippedRows,
    ignoredChangeColumn: map.changePct !== -1 || firstCols.length >= 7,
    wasReversedToChronological,
    warnings,
  };
}
