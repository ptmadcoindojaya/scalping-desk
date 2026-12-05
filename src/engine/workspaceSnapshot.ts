import {
  createTickerConfig,
  DEFAULT_BBCA_TICKER,
  MAX_TICKERS,
} from '../config/tickers';
import {
  FibonacciConfig,
  IndicatorToggles,
  ParseResult,
  RawCandle,
  RealizationEntry,
  TickerConfig,
  TimeRange,
} from '../types/trading';
import { snapToBeiTick } from './beiTick';
import { parseBbcaData, parsePriceField, parseVolumeField } from './parser';
import {
  clearRealizations,
  loadRealizations,
  saveRealizations,
} from './realizationStorage';
import { getSampleCsvForTicker } from './sampleData';
import {
  clearStoredDataset,
  clearTickerPrefs,
  DEFAULT_FIBO_CONFIG,
  DEFAULT_INDICATOR_TOGGLES,
  DEFAULT_PORTFOLIO_SETTINGS,
  loadStoredDataset,
  loadTickerPrefs,
  PortfolioSettings,
  saveActiveTickerSymbol,
  savePortfolioSettings,
  saveStoredDataset,
  saveTickerDefaultOrder,
  saveTickerList,
  saveTickerPrefs,
} from './storage';
import { parseDmyStrict } from './upsertCandle';

export const WORKSPACE_SNAPSHOT_SCHEMA_VERSION = 1;
export const WORKSPACE_SNAPSHOT_APP_NAME = 'Scalping Desk BEI';

export interface SnapshotCandle {
  /** DD/MM/YYYY */
  date: string;
  /** YYYY-MM-DD */
  dateIso: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SnapshotTickerRecord {
  order: number;
  symbol: string;
  name?: string;
  exchange: string;
  lotSize: number;
  dataSourceLabel: string;
  lastSavedAtIso: string | null;
  /** Complete chronological daily OHLCV dataset wrapped in full so no CSV re-upload is required */
  candles: SnapshotCandle[];
  timeRange: TimeRange;
  indicators: IndicatorToggles;
  fibonacci: FibonacciConfig;
  realizations: RealizationEntry[];
}

export interface WorkspaceSnapshot {
  schemaVersion: number;
  exportedAt: string;
  appName: string;
  settings: PortfolioSettings;
  activeSymbol: string;
  tickerOrder: string[];
  defaultTickerOrder: string[];
  tickers: SnapshotTickerRecord[];
}

export interface ActiveWorkspaceSnapshotSource {
  symbol: string;
  candles: RawCandle[];
  dataSourceLabel: string;
  lastSavedAtIso: string | null;
  timeRange: TimeRange;
  toggles: IndicatorToggles;
  fiboConfig: FibonacciConfig;
  realizations: RealizationEntry[];
}

export interface SnapshotBuildStats {
  tickerCount: number;
  tickersWithDataCount: number;
  totalCandles: number;
  totalRealizations: number;
}

export interface ValidatedTickerImport {
  config: TickerConfig;
  dataSourceLabel: string;
  lastSavedAtIso: string | null;
  candles: RawCandle[];
  timeRange: TimeRange;
  toggles: IndicatorToggles;
  fiboConfig: FibonacciConfig;
  realizations: RealizationEntry[];
}

export interface WorkspaceImportValidationResult {
  ok: boolean;
  error?: string;
  warnings: string[];
  metadata?: {
    schemaVersion: number;
    exportedAt: string;
    appName: string;
  };
  settings?: PortfolioSettings;
  activeSymbol?: string;
  defaultTickerOrder?: string[];
  tickers?: ValidatedTickerImport[];
  stats?: SnapshotBuildStats;
}

const VALID_TIME_RANGES: TimeRange[] = ['1B', '3B', '6B', 'YTD', 'ALL'];

function parseIsoOrDmyDate(
  dateStr?: unknown,
  dateIsoStr?: unknown
): { dateIso: string; dateDisplay: string; timestamp: number } | null {
  if (typeof dateIsoStr === 'string') {
    const m = dateIsoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      const d = Number(m[3]);
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === mo - 1 &&
        dt.getUTCDate() === d
      ) {
        return {
          dateIso: `${m[1]}-${m[2]}-${m[3]}`,
          dateDisplay: `${m[3]}/${m[2]}/${m[1]}`,
          timestamp: dt.getTime(),
        };
      }
    }
  }
  if (typeof dateStr === 'string') {
    const dmy = parseDmyStrict(dateStr);
    if (dmy) return dmy;
    // Also tolerate ISO passed inside `date`
    const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      return parseIsoOrDmyDate(undefined, dateStr);
    }
  }
  return null;
}

function toCleanNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return NaN;
    // Direct numeric string (e.g. "9100" or "9100.5")
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }
    return parsePriceField(trimmed);
  }
  return NaN;
}

function toCleanVolume(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  if (typeof val === 'string') {
    const v = parseVolumeField(val);
    return Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  }
  return 0;
}

function sanitizePeriods(raw: unknown, fallback: number[]): number[] {
  if (!Array.isArray(raw)) return fallback;
  return Array.from(
    new Set(
      raw
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isInteger(n) && n >= 2 && n <= 500)
    )
  ).sort((a, b) => a - b);
}

function normalizeCandles(
  rawList: unknown[],
  warnings: string[],
  symbol: string
): RawCandle[] {
  const byIso = new Map<string, RawCandle>();
  let skipped = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      skipped++;
      continue;
    }
    const rec = item as Record<string, unknown>;
    const parsedDate = parseIsoOrDmyDate(
      rec.date ?? rec.dateDisplay ?? rec.tanggal,
      rec.dateIso
    );
    if (!parsedDate) {
      skipped++;
      continue;
    }

    const rawClose = toCleanNumber(rec.close ?? rec.terakhir);
    if (!Number.isFinite(rawClose) || rawClose <= 0) {
      skipped++;
      continue;
    }

    const close = snapToBeiTick(rawClose, 'nearest');
    const rawOpen = toCleanNumber(rec.open ?? rec.pembukaan);
    const rawHigh = toCleanNumber(rec.high ?? rec.tertinggi);
    const rawLow = toCleanNumber(rec.low ?? rec.terendah);

    const open =
      Number.isFinite(rawOpen) && rawOpen > 0
        ? snapToBeiTick(rawOpen, 'nearest')
        : close;
    const baseHigh =
      Number.isFinite(rawHigh) && rawHigh > 0
        ? snapToBeiTick(rawHigh, 'nearest')
        : close;
    const baseLow =
      Number.isFinite(rawLow) && rawLow > 0
        ? snapToBeiTick(rawLow, 'nearest')
        : close;

    const high = Math.max(baseHigh, open, close);
    const low = Math.min(baseLow, open, close);
    const volume = toCleanVolume(rec.volume ?? rec.vol);

    byIso.set(parsedDate.dateIso, {
      dateIso: parsedDate.dateIso,
      dateDisplay: parsedDate.dateDisplay,
      timestamp: parsedDate.timestamp,
      open,
      high,
      low,
      close,
      volume,
    });
  }

  if (skipped > 0) {
    warnings.push(`${symbol}: ${skipped} baris candle tidak valid dilewati.`);
  }

  return Array.from(byIso.values()).sort((a, b) => a.timestamp - b.timestamp);
}

function normalizeIndicators(raw: unknown): IndicatorToggles {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_INDICATOR_TOGGLES };
  const obj = raw as Record<string, unknown>;

  const emaPeriods = sanitizePeriods(
    obj.emaPeriods,
    DEFAULT_INDICATOR_TOGGLES.emaPeriods
  );
  const maPeriods = sanitizePeriods(
    obj.maPeriods,
    DEFAULT_INDICATOR_TOGGLES.maPeriods
  );

  const emaEnabled =
    typeof obj.emaEnabled === 'boolean'
      ? obj.emaEnabled && emaPeriods.length > 0
      : DEFAULT_INDICATOR_TOGGLES.emaEnabled && emaPeriods.length > 0;
  const maEnabled =
    typeof obj.maEnabled === 'boolean'
      ? obj.maEnabled && maPeriods.length > 0
      : DEFAULT_INDICATOR_TOGGLES.maEnabled && maPeriods.length > 0;

  return {
    emaEnabled,
    emaPeriods,
    maEnabled,
    maPeriods,
    fibonacci:
      typeof obj.fibonacci === 'boolean'
        ? obj.fibonacci
        : DEFAULT_INDICATOR_TOGGLES.fibonacci,
    executionLevels:
      typeof obj.executionLevels === 'boolean'
        ? obj.executionLevels
        : DEFAULT_INDICATOR_TOGGLES.executionLevels,
    rsi14:
      typeof obj.rsi14 === 'boolean'
        ? obj.rsi14
        : DEFAULT_INDICATOR_TOGGLES.rsi14,
    atr14:
      typeof obj.atr14 === 'boolean'
        ? obj.atr14
        : DEFAULT_INDICATOR_TOGGLES.atr14,
  };
}

function normalizeFibonacci(raw: unknown): FibonacciConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FIBO_CONFIG };
  const obj = raw as Record<string, unknown>;
  if (obj.mode !== 'MANUAL') return { ...DEFAULT_FIBO_CONFIG };

  const p0 = toCleanNumber(obj.point0Price);
  const p1 = toCleanNumber(obj.point1Price);
  const point0Price =
    Number.isFinite(p0) && p0 > 0 ? snapToBeiTick(p0, 'nearest') : null;
  const point1Price =
    Number.isFinite(p1) && p1 > 0 ? snapToBeiTick(p1, 'nearest') : null;

  return {
    mode: 'MANUAL',
    point0Price,
    point0Date: typeof obj.point0Date === 'string' ? obj.point0Date : null,
    point1Price,
    point1Date: typeof obj.point1Date === 'string' ? obj.point1Date : null,
  };
}

function normalizeRealizations(rawList: unknown): RealizationEntry[] {
  if (!Array.isArray(rawList)) return [];
  const entries: RealizationEntry[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const parsedDate = parseIsoOrDmyDate(
      rec.dateDisplay ?? rec.date,
      rec.dateIso
    );
    const rawBuy = toCleanNumber(rec.buyPrice);
    const lots = Math.floor(Number(rec.lots));

    if (!parsedDate || !Number.isFinite(rawBuy) || rawBuy <= 0 || !Number.isFinite(lots) || lots < 1) {
      continue;
    }

    const buyPrice = snapToBeiTick(rawBuy, 'nearest');
    const rawId =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim()
        : `imp_${parsedDate.dateIso}_${i}_${Math.random().toString(36).slice(2, 6)}`;
    const id = seenIds.has(rawId) ? `${rawId}_${i}` : rawId;
    seenIds.add(id);

    const rawRefCl = toCleanNumber(rec.refCutLoss);
    const rawRefTp = toCleanNumber(rec.refTakeProfit);
    const refCutLoss =
      Number.isFinite(rawRefCl) && rawRefCl > 0
        ? snapToBeiTick(rawRefCl, 'floor')
        : null;
    const refTakeProfit =
      Number.isFinite(rawRefTp) && rawRefTp > 0
        ? snapToBeiTick(rawRefTp, 'ceil')
        : null;

    let status: 'OPEN' | 'CLOSED' = rec.status === 'CLOSED' ? 'CLOSED' : 'OPEN';
    let sellPrice: number | null = null;
    let sellDateDisplay: string | null = null;
    let sellDateIso: string | null = null;

    if (status === 'CLOSED') {
      const rawSell = toCleanNumber(rec.sellPrice);
      if (Number.isFinite(rawSell) && rawSell > 0) {
        sellPrice = snapToBeiTick(rawSell, 'nearest');
        const sellDate = parseIsoOrDmyDate(
          rec.sellDateDisplay ?? rec.sellDate,
          rec.sellDateIso
        );
        sellDateDisplay = sellDate?.dateDisplay ?? parsedDate.dateDisplay;
        sellDateIso = sellDate?.dateIso ?? parsedDate.dateIso;
      } else {
        status = 'OPEN';
      }
    }

    entries.push({
      id,
      dateDisplay: parsedDate.dateDisplay,
      dateIso: parsedDate.dateIso,
      buyPrice,
      lots,
      note: typeof rec.note === 'string' ? rec.note.trim().slice(0, 140) : '',
      refCutLoss,
      refTakeProfit,
      status,
      sellDateDisplay,
      sellDateIso,
      sellPrice,
      createdAtIso:
        typeof rec.createdAtIso === 'string' && rec.createdAtIso
          ? rec.createdAtIso
          : new Date().toISOString(),
    });
  }

  return entries;
}

/**
 * Builds a complete, self-contained JSON workspace snapshot capturing:
 * - Export metadata (schemaVersion, exportedAt, appName)
 * - Portfolio settings (capital, risk %, buy fee %, sell fee %)
 * - Custom ticker order (1..5), default order, and active symbol
 * - Full chronological OHLCV datasets (`candles`), dataSourceLabel, custom EMA/MA & Fibo 0-1 prefs,
 *   and all Realisasi records for EVERY monitored ticker so no CSV re-upload is ever needed.
 */
export function buildWorkspaceSnapshot(params: {
  tickers: TickerConfig[];
  defaultTickerOrder: string[];
  activeSymbol: string;
  settings: PortfolioSettings;
  activeSource: ActiveWorkspaceSnapshotSource;
}): { snapshot: WorkspaceSnapshot; stats: SnapshotBuildStats } {
  const { tickers, defaultTickerOrder, activeSymbol, settings, activeSource } =
    params;

  const cappedTickers = tickers.slice(0, MAX_TICKERS);
  const records: SnapshotTickerRecord[] = [];
  let tickersWithDataCount = 0;
  let totalCandles = 0;
  let totalRealizations = 0;

  for (let idx = 0; idx < cappedTickers.length; idx++) {
    const ticker = cappedTickers[idx];
    const sym = ticker.symbol.toUpperCase();
    const isActive = sym === activeSource.symbol.toUpperCase();

    let rawCandles: RawCandle[] = [];
    let dataSourceLabel = 'Belum ada data';
    let lastSavedAtIso: string | null = null;
    let timeRange: TimeRange = '3B';
    let toggles: IndicatorToggles = { ...DEFAULT_INDICATOR_TOGGLES };
    let fiboConfig: FibonacciConfig = { ...DEFAULT_FIBO_CONFIG };
    let realizations: RealizationEntry[] = [];

    if (isActive) {
      rawCandles = activeSource.candles;
      dataSourceLabel = activeSource.dataSourceLabel;
      lastSavedAtIso = activeSource.lastSavedAtIso;
      timeRange = activeSource.timeRange;
      toggles = activeSource.toggles;
      fiboConfig = activeSource.fiboConfig;
      realizations = activeSource.realizations;
    } else {
      const stored = loadStoredDataset(sym);
      if (stored && stored.candles.length > 0) {
        rawCandles = stored.candles;
        dataSourceLabel = stored.dataSourceLabel;
        lastSavedAtIso = stored.savedAtIso;
      } else if (sym === 'BBCA') {
        // Ensure BBCA's full dataset is always wrapped even if never manually cached yet
        rawCandles = parseBbcaData(getSampleCsvForTicker('BBCA')).candles;
        dataSourceLabel = 'Sample Data BBCA YTD 2026';
        lastSavedAtIso = null;
      }
      const prefs = loadTickerPrefs(sym);
      timeRange = prefs.timeRange;
      toggles = prefs.toggles;
      fiboConfig = prefs.fiboConfig;
      realizations = loadRealizations(sym);
    }

    const chronological = [...rawCandles].sort(
      (a, b) => a.timestamp - b.timestamp
    );
    const snapshotCandles: SnapshotCandle[] = chronological.map((c) => ({
      date: c.dateDisplay,
      dateIso: c.dateIso,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: Math.round(c.volume),
    }));

    if (snapshotCandles.length > 0) {
      tickersWithDataCount++;
      totalCandles += snapshotCandles.length;
    }
    totalRealizations += realizations.length;

    records.push({
      order: idx + 1,
      symbol: sym,
      name: ticker.name,
      exchange: ticker.exchange || 'IDX',
      lotSize: ticker.lotSize || 100,
      dataSourceLabel,
      lastSavedAtIso,
      candles: snapshotCandles,
      timeRange,
      indicators: {
        ...toggles,
        emaPeriods: [...toggles.emaPeriods],
        maPeriods: [...toggles.maPeriods],
      },
      fibonacci: { ...fiboConfig },
      realizations: realizations.map((r) => ({ ...r })),
    });
  }

  const tickerOrder = records.map((r) => r.symbol);
  const safeActive = tickerOrder.includes(activeSymbol.toUpperCase())
    ? activeSymbol.toUpperCase()
    : tickerOrder[0] ?? DEFAULT_BBCA_TICKER.symbol;

  const snapshot: WorkspaceSnapshot = {
    schemaVersion: WORKSPACE_SNAPSHOT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appName: WORKSPACE_SNAPSHOT_APP_NAME,
    settings: {
      capital: Math.max(0, Math.round(settings.capital)),
      riskPercent: Number(settings.riskPercent.toFixed(2)),
      buyFeePercent: Number(settings.buyFeePercent.toFixed(4)),
      sellFeePercent: Number(settings.sellFeePercent.toFixed(4)),
    },
    activeSymbol: safeActive,
    tickerOrder,
    defaultTickerOrder:
      defaultTickerOrder.length > 0 ? [...defaultTickerOrder] : tickerOrder,
    tickers: records,
  };

  return {
    snapshot,
    stats: {
      tickerCount: records.length,
      tickersWithDataCount,
      totalCandles,
      totalRealizations,
    },
  };
}

/**
 * Triggers browser download of `scalping-desk-bei-YYYY-MM-DD.json`.
 */
export function downloadWorkspaceSnapshotJson(snapshot: WorkspaceSnapshot): string {
  const dateTag = snapshot.exportedAt.slice(0, 10);
  const filename = `scalping-desk-bei-${dateTag}.json`;
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return filename;
}

/**
 * Strictly validates, cleans, normalizes (chronological OHLCV, BEI ticks, max 5 tickers),
 * and prepares an imported JSON snapshot for immediate workspace hydration.
 */
export function parseAndValidateWorkspaceSnapshot(
  rawJsonText: string
): WorkspaceImportValidationResult {
  const trimmed = rawJsonText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Konten JSON kosong. Pilih file .json atau tempel teks JSON ekspor terlebih dahulu.',
      warnings: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Format JSON tidak valid. Pastikan file merupakan hasil ekspor JSON yang utuh dan tidak terpotong.',
      warnings: [],
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Struktur root JSON harus berupa objek snapshot workspace.',
      warnings: [],
    };
  }

  const root = parsed as Record<string, unknown>;
  const warnings: string[] = [];

  if (!Array.isArray(root.tickers) || root.tickers.length === 0) {
    return {
      ok: false,
      error: 'Snapshot JSON tidak memiliki daftar `tickers` yang valid (minimal 1 ticker).',
      warnings: [],
    };
  }

  // Validate settings (with safe defaults if partially missing)
  const rawSettings =
    root.settings && typeof root.settings === 'object'
      ? (root.settings as Record<string, unknown>)
      : {};

  const rawCap = toCleanNumber(rawSettings.capital);
  const rawRisk = toCleanNumber(rawSettings.riskPercent);
  const rawBuyFee = toCleanNumber(rawSettings.buyFeePercent);
  const rawSellFee = toCleanNumber(rawSettings.sellFeePercent);

  const settings: PortfolioSettings = {
    capital:
      Number.isFinite(rawCap) && rawCap >= 0
        ? Math.round(rawCap)
        : DEFAULT_PORTFOLIO_SETTINGS.capital,
    riskPercent:
      Number.isFinite(rawRisk) && rawRisk > 0
        ? Math.max(0.1, Math.min(10, rawRisk))
        : DEFAULT_PORTFOLIO_SETTINGS.riskPercent,
    buyFeePercent:
      Number.isFinite(rawBuyFee) && rawBuyFee >= 0
        ? Math.max(0, Math.min(5, rawBuyFee))
        : DEFAULT_PORTFOLIO_SETTINGS.buyFeePercent,
    sellFeePercent:
      Number.isFinite(rawSellFee) && rawSellFee >= 0
        ? Math.max(0, Math.min(5, rawSellFee))
        : DEFAULT_PORTFOLIO_SETTINGS.sellFeePercent,
  };

  // Enforce hard limit of 5 tickers & deduplicate symbols
  const seenSymbols = new Set<string>();
  const rawTickerRecords: Array<Record<string, unknown>> = [];

  for (const item of root.tickers) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const sym =
      typeof rec.symbol === 'string'
        ? rec.symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
        : '';
    if (!sym || seenSymbols.has(sym)) continue;
    seenSymbols.add(sym);
    rawTickerRecords.push({ ...rec, symbol: sym });
  }

  if (rawTickerRecords.length === 0) {
    return {
      ok: false,
      error: 'Tidak ditemukan kode ticker valid di dalam file JSON.',
      warnings: [],
    };
  }

  if (rawTickerRecords.length > MAX_TICKERS) {
    warnings.push(
      `File JSON berisi ${rawTickerRecords.length} ticker; dibatasi otomatis menjadi ${MAX_TICKERS} ticker pertama sesuai batas aplikasi.`
    );
  }

  // Respect explicit `tickerOrder` array if provided, otherwise keep `order` / array order
  let orderedRecords = rawTickerRecords;
  if (Array.isArray(root.tickerOrder) && root.tickerOrder.length > 0) {
    const orderMap = new Map<string, number>();
    root.tickerOrder.forEach((s, i) => {
      if (typeof s === 'string') {
        orderMap.set(s.trim().toUpperCase(), i);
      }
    });
    orderedRecords = [...rawTickerRecords].sort((a, b) => {
      const ia = orderMap.get(String(a.symbol)) ?? 999;
      const ib = orderMap.get(String(b.symbol)) ?? 999;
      return ia - ib;
    });
  } else {
    orderedRecords = [...rawTickerRecords].sort((a, b) => {
      const oa = typeof a.order === 'number' ? a.order : 999;
      const ob = typeof b.order === 'number' ? b.order : 999;
      return oa - ob;
    });
  }

  const cappedRecords = orderedRecords.slice(0, MAX_TICKERS);

  const validatedTickers: ValidatedTickerImport[] = [];
  let tickersWithDataCount = 0;
  let totalCandles = 0;
  let totalRealizations = 0;

  for (const rec of cappedRecords) {
    const sym = String(rec.symbol);
    const name =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim()
        : undefined;
    const config = createTickerConfig(sym, name);

    const rawCandleArr = Array.isArray(rec.candles)
      ? rec.candles
      : Array.isArray(rec.ohlcv)
      ? rec.ohlcv
      : [];

    const candles = normalizeCandles(rawCandleArr, warnings, sym);
    if (candles.length > 0) {
      tickersWithDataCount++;
      totalCandles += candles.length;
    }

    const rawRange = rec.timeRange;
    const timeRange: TimeRange =
      typeof rawRange === 'string' &&
      VALID_TIME_RANGES.includes(rawRange as TimeRange)
        ? (rawRange as TimeRange)
        : '3B';

    const toggles = normalizeIndicators(rec.indicators ?? rec.toggles);
    const fiboConfig = normalizeFibonacci(rec.fibonacci ?? rec.fiboConfig);
    const realizations = normalizeRealizations(rec.realizations);
    totalRealizations += realizations.length;

    const dataSourceLabel =
      candles.length > 0
        ? typeof rec.dataSourceLabel === 'string' && rec.dataSourceLabel.trim()
          ? rec.dataSourceLabel.trim()
          : `Impor JSON (${sym})`
        : 'Belum ada data';

    const lastSavedAtIso =
      typeof rec.lastSavedAtIso === 'string' && rec.lastSavedAtIso
        ? rec.lastSavedAtIso
        : candles.length > 0
        ? new Date().toISOString()
        : null;

    validatedTickers.push({
      config,
      dataSourceLabel,
      lastSavedAtIso,
      candles,
      timeRange,
      toggles,
      fiboConfig,
      realizations,
    });
  }

  const importedSymbols = validatedTickers.map((t) => t.config.symbol);
  const rawActive =
    typeof root.activeSymbol === 'string'
      ? root.activeSymbol.trim().toUpperCase()
      : '';
  const activeSymbol = importedSymbols.includes(rawActive)
    ? rawActive
    : importedSymbols[0];

  // Rebuild defaultTickerOrder constrained to imported symbols
  const importedSet = new Set(importedSymbols);
  let defaultTickerOrder: string[] = [];
  if (Array.isArray(root.defaultTickerOrder)) {
    const seen = new Set<string>();
    for (const s of root.defaultTickerOrder) {
      const clean = typeof s === 'string' ? s.trim().toUpperCase() : '';
      if (clean && importedSet.has(clean) && !seen.has(clean)) {
        seen.add(clean);
        defaultTickerOrder.push(clean);
      }
    }
    for (const sym of importedSymbols) {
      if (!seen.has(sym)) defaultTickerOrder.push(sym);
    }
  } else {
    defaultTickerOrder = importedSymbols.includes('BBCA')
      ? ['BBCA', ...importedSymbols.filter((s) => s !== 'BBCA')]
      : [...importedSymbols];
  }

  return {
    ok: true,
    warnings,
    metadata: {
      schemaVersion:
        typeof root.schemaVersion === 'number'
          ? root.schemaVersion
          : WORKSPACE_SNAPSHOT_SCHEMA_VERSION,
      exportedAt:
        typeof root.exportedAt === 'string'
          ? root.exportedAt
          : new Date().toISOString(),
      appName:
        typeof root.appName === 'string'
          ? root.appName
          : WORKSPACE_SNAPSHOT_APP_NAME,
    },
    settings,
    activeSymbol,
    defaultTickerOrder,
    tickers: validatedTickers,
    stats: {
      tickerCount: validatedTickers.length,
      tickersWithDataCount,
      totalCandles,
      totalRealizations,
    },
  };
}

/**
 * Persists an entire validated JSON snapshot into localStorage across every ticker
 * (datasets, indicator/Fibo preferences, realizations, custom order, default order, settings)
 * so the workspace loads immediately with zero CSV re-upload needed.
 */
export function persistValidatedSnapshotToStorage(
  validated: WorkspaceImportValidationResult,
  previousTickers: TickerConfig[]
): void {
  if (!validated.ok || !validated.tickers || !validated.settings || !validated.activeSymbol) {
    return;
  }

  const nextSymbols = new Set(validated.tickers.map((t) => t.config.symbol));

  // Clean up localStorage keys of old tickers no longer in the imported workspace
  for (const prev of previousTickers) {
    if (!nextSymbols.has(prev.symbol)) {
      clearStoredDataset(prev.symbol);
      clearTickerPrefs(prev.symbol);
      clearRealizations(prev.symbol);
    }
  }

  savePortfolioSettings(validated.settings);
  saveTickerList(validated.tickers.map((t) => t.config));
  saveTickerDefaultOrder(
    validated.defaultTickerOrder ?? validated.tickers.map((t) => t.config.symbol)
  );
  saveActiveTickerSymbol(validated.activeSymbol);

  for (const item of validated.tickers) {
    const sym = item.config.symbol;

    if (item.candles.length > 0) {
      const syntheticParseResult: ParseResult = {
        candles: item.candles,
        delimiter: ';',
        totalRawLines: item.candles.length,
        parsedRows: item.candles.length,
        skippedRows: 0,
        ignoredChangeColumn: true,
        wasReversedToChronological: false,
        warnings: [],
      };
      saveStoredDataset(
        item.candles,
        item.dataSourceLabel,
        syntheticParseResult,
        sym
      );
    } else {
      // Explicitly clear dataset so UI shows CSV / Sample Data options for empty ticker
      clearStoredDataset(sym);
    }

    saveTickerPrefs(sym, {
      timeRange: item.timeRange,
      toggles: item.toggles,
      fiboConfig: item.fiboConfig,
    });

    saveRealizations(item.realizations, sym);
  }
}
