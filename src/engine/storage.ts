import {
  ACTIVE_TICKER,
  createTickerConfig,
  DEFAULT_BBCA_TICKER,
  MAX_TICKERS,
} from '../config/tickers';
import {
  FibonacciConfig,
  IndicatorToggles,
  ParseResult,
  RawCandle,
  TickerConfig,
  TickerPrefs,
  TimeRange,
} from '../types/trading';

const DATASET_KEY_PREFIX = 'bbca_scalping_desk_v1_';
const PREFS_KEY_PREFIX = 'idx_scalping_prefs_v1_';
const TICKER_LIST_KEY = 'idx_scalping_tickers_v1';
const TICKER_DEFAULT_ORDER_KEY = 'idx_scalping_tickers_default_order_v1';
const ACTIVE_TICKER_KEY = 'idx_scalping_active_ticker_v1';
const PORTFOLIO_SETTINGS_KEY = 'idx_scalping_portfolio_settings_v1';

export interface PortfolioSettings {
  capital: number;
  riskPercent: number;
  buyFeePercent: number;
  sellFeePercent: number;
}

export const DEFAULT_PORTFOLIO_SETTINGS: PortfolioSettings = {
  capital: DEFAULT_BBCA_TICKER.defaultCapital,
  riskPercent: DEFAULT_BBCA_TICKER.defaultRiskPercent,
  buyFeePercent: DEFAULT_BBCA_TICKER.defaultBuyFeePercent,
  sellFeePercent: DEFAULT_BBCA_TICKER.defaultSellFeePercent,
};

export function loadPortfolioSettings(): PortfolioSettings {
  if (typeof window === 'undefined') return DEFAULT_PORTFOLIO_SETTINGS;
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_SETTINGS_KEY);
    if (!raw) return DEFAULT_PORTFOLIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PortfolioSettings>;
    const capital =
      typeof parsed.capital === 'number' && Number.isFinite(parsed.capital) && parsed.capital >= 0
        ? Math.round(parsed.capital)
        : DEFAULT_PORTFOLIO_SETTINGS.capital;
    const riskPercent =
      typeof parsed.riskPercent === 'number' && Number.isFinite(parsed.riskPercent)
        ? Math.max(0.1, Math.min(10, parsed.riskPercent))
        : DEFAULT_PORTFOLIO_SETTINGS.riskPercent;
    const buyFeePercent =
      typeof parsed.buyFeePercent === 'number' && Number.isFinite(parsed.buyFeePercent)
        ? Math.max(0, Math.min(5, parsed.buyFeePercent))
        : DEFAULT_PORTFOLIO_SETTINGS.buyFeePercent;
    const sellFeePercent =
      typeof parsed.sellFeePercent === 'number' && Number.isFinite(parsed.sellFeePercent)
        ? Math.max(0, Math.min(5, parsed.sellFeePercent))
        : DEFAULT_PORTFOLIO_SETTINGS.sellFeePercent;
    return { capital, riskPercent, buyFeePercent, sellFeePercent };
  } catch {
    return DEFAULT_PORTFOLIO_SETTINGS;
  }
}

export function savePortfolioSettings(settings: PortfolioSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PORTFOLIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export const DEFAULT_INDICATOR_TOGGLES: IndicatorToggles = {
  emaEnabled: true,
  emaPeriods: [5, 20],
  maEnabled: true,
  maPeriods: [50],
  fibonacci: true,
  executionLevels: true,
  rsi14: true,
  atr14: true,
};

export const DEFAULT_FIBO_CONFIG: FibonacciConfig = {
  mode: 'AUTO',
  point0Price: null,
  point0Date: null,
  point1Price: null,
  point1Date: null,
};

export const DEFAULT_TICKER_PREFS: TickerPrefs = {
  timeRange: '3B',
  toggles: DEFAULT_INDICATOR_TOGGLES,
  fiboConfig: DEFAULT_FIBO_CONFIG,
};

export interface StoredDatasetPayload {
  version: 1;
  ticker: string;
  savedAtIso: string;
  dataSourceLabel: string;
  candles: RawCandle[];
  parseMeta: Omit<ParseResult, 'candles'>;
}

function getDatasetKey(symbol = ACTIVE_TICKER.symbol): string {
  return `${DATASET_KEY_PREFIX}${symbol.toUpperCase()}`;
}

function getPrefsKey(symbol: string): string {
  return `${PREFS_KEY_PREFIX}${symbol.toUpperCase()}`;
}

/* ---------- Multi-Ticker List & Custom Order Persistence (Max 5 Tickers) ---------- */

export function reorderTickerItems<T>(
  items: T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Computes the destination array index when dropping an item at `fromIndex`
 * either above or below `overIndex`. Returns `null` if the drop is a no-op.
 */
export function computeDropTargetIndex(
  fromIndex: number,
  overIndex: number,
  position: 'above' | 'below'
): number | null {
  if (fromIndex < 0 || overIndex < 0) return null;
  const rawInsertSlot = position === 'above' ? overIndex : overIndex + 1;
  if (rawInsertSlot === fromIndex || rawInsertSlot === fromIndex + 1) {
    return null;
  }
  return fromIndex < rawInsertSlot ? rawInsertSlot - 1 : rawInsertSlot;
}

export function loadTickerList(): TickerConfig[] {
  if (typeof window === 'undefined') return [DEFAULT_BBCA_TICKER];
  try {
    const raw = window.localStorage.getItem(TICKER_LIST_KEY);
    if (!raw) return [DEFAULT_BBCA_TICKER];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_BBCA_TICKER];
    }

    const seen = new Set<string>();
    const clean: TickerConfig[] = [];
    for (const item of parsed) {
      const sym =
        typeof item?.symbol === 'string'
          ? item.symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
          : '';
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      clean.push(createTickerConfig(sym, typeof item?.name === 'string' ? item.name : undefined));
      if (clean.length >= MAX_TICKERS) break;
    }

    return clean.length > 0 ? clean : [DEFAULT_BBCA_TICKER];
  } catch {
    return [DEFAULT_BBCA_TICKER];
  }
}

export function saveTickerList(tickers: TickerConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    const capped = tickers.slice(0, MAX_TICKERS);
    window.localStorage.setItem(TICKER_LIST_KEY, JSON.stringify(capped));
  } catch {
    // Ignore storage errors
  }
}

function buildFallbackDefaultOrder(currentTickers: TickerConfig[]): string[] {
  const symbols = currentTickers.map((t) => t.symbol);
  if (symbols.includes('BBCA') && symbols[0] !== 'BBCA') {
    return ['BBCA', ...symbols.filter((s) => s !== 'BBCA')];
  }
  return symbols;
}

export function loadTickerDefaultOrder(currentTickers: TickerConfig[]): string[] {
  const currentSet = new Set(currentTickers.map((t) => t.symbol));
  if (typeof window === 'undefined') {
    return buildFallbackDefaultOrder(currentTickers);
  }
  try {
    const raw = window.localStorage.getItem(TICKER_DEFAULT_ORDER_KEY);
    if (!raw) {
      const fallback = buildFallbackDefaultOrder(currentTickers);
      saveTickerDefaultOrder(fallback);
      return fallback;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const fallback = buildFallbackDefaultOrder(currentTickers);
      saveTickerDefaultOrder(fallback);
      return fallback;
    }

    const cleaned: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const sym = typeof item === 'string' ? item.trim().toUpperCase() : '';
      if (sym && currentSet.has(sym) && !seen.has(sym)) {
        seen.add(sym);
        cleaned.push(sym);
      }
    }
    for (const t of currentTickers) {
      if (!seen.has(t.symbol)) {
        seen.add(t.symbol);
        cleaned.push(t.symbol);
      }
    }
    return cleaned;
  } catch {
    return buildFallbackDefaultOrder(currentTickers);
  }
}

export function saveTickerDefaultOrder(symbols: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = Array.from(
      new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
    ).slice(0, MAX_TICKERS);
    window.localStorage.setItem(TICKER_DEFAULT_ORDER_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors
  }
}

export function loadActiveTickerSymbol(available: TickerConfig[]): string {
  if (typeof window === 'undefined') return available[0]?.symbol ?? 'BBCA';
  try {
    const stored = window.localStorage.getItem(ACTIVE_TICKER_KEY)?.trim().toUpperCase();
    if (stored && available.some((t) => t.symbol === stored)) {
      return stored;
    }
  } catch {
    // Ignore
  }
  return available[0]?.symbol ?? 'BBCA';
}

export function saveActiveTickerSymbol(symbol: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_TICKER_KEY, symbol.toUpperCase());
  } catch {
    // Ignore
  }
}

/* ---------- Per-Ticker Indicator & TimeRange Preferences ---------- */

function sanitizePeriods(raw: unknown, fallback: number[]): number[] {
  if (!Array.isArray(raw)) return fallback;
  const clean = Array.from(
    new Set(
      raw
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isInteger(n) && n >= 2 && n <= 500)
    )
  ).sort((a, b) => a - b);
  return clean;
}

type LegacyIndicatorToggles = Partial<IndicatorToggles> & {
  ema5?: boolean;
  ema20?: boolean;
  ma50?: boolean;
};

export function loadTickerPrefs(symbol: string): TickerPrefs {
  if (typeof window === 'undefined') return DEFAULT_TICKER_PREFS;
  try {
    const raw = window.localStorage.getItem(getPrefsKey(symbol));
    if (!raw) return DEFAULT_TICKER_PREFS;
    const parsed = JSON.parse(raw) as Omit<Partial<TickerPrefs>, 'toggles'> & {
      toggles?: LegacyIndicatorToggles;
    };
    const validRanges: TimeRange[] = ['1B', '3B', '6B', 'YTD', 'ALL'];
    const timeRange: TimeRange =
      parsed.timeRange && validRanges.includes(parsed.timeRange)
        ? parsed.timeRange
        : '3B';

    const rawToggles: LegacyIndicatorToggles = parsed.toggles ?? {};

    // Migrate legacy ema5/ema20/ma50 prefs smoothly if present
    let emaEnabled =
      typeof rawToggles.emaEnabled === 'boolean'
        ? rawToggles.emaEnabled
        : typeof rawToggles.ema5 === 'boolean' || typeof rawToggles.ema20 === 'boolean'
        ? Boolean(rawToggles.ema5 || rawToggles.ema20)
        : DEFAULT_INDICATOR_TOGGLES.emaEnabled;

    let emaPeriods = Array.isArray(rawToggles.emaPeriods)
      ? sanitizePeriods(rawToggles.emaPeriods, DEFAULT_INDICATOR_TOGGLES.emaPeriods)
      : (() => {
          const legacy: number[] = [];
          if (rawToggles.ema5 !== false) legacy.push(5);
          if (rawToggles.ema20 !== false) legacy.push(20);
          return legacy.length > 0 ? legacy : DEFAULT_INDICATOR_TOGGLES.emaPeriods;
        })();

    let maEnabled =
      typeof rawToggles.maEnabled === 'boolean'
        ? rawToggles.maEnabled
        : typeof rawToggles.ma50 === 'boolean'
        ? rawToggles.ma50
        : DEFAULT_INDICATOR_TOGGLES.maEnabled;

    let maPeriods = Array.isArray(rawToggles.maPeriods)
      ? sanitizePeriods(rawToggles.maPeriods, DEFAULT_INDICATOR_TOGGLES.maPeriods)
      : DEFAULT_INDICATOR_TOGGLES.maPeriods;

    if (emaPeriods.length === 0) {
      emaEnabled = false;
    }
    if (maPeriods.length === 0) {
      maEnabled = false;
    }

    const rawFibo = parsed.fiboConfig;
    const fiboConfig: FibonacciConfig =
      rawFibo && rawFibo.mode === 'MANUAL'
        ? {
            mode: 'MANUAL',
            point0Price:
              typeof rawFibo.point0Price === 'number' && Number.isFinite(rawFibo.point0Price)
                ? rawFibo.point0Price
                : null,
            point0Date: typeof rawFibo.point0Date === 'string' ? rawFibo.point0Date : null,
            point1Price:
              typeof rawFibo.point1Price === 'number' && Number.isFinite(rawFibo.point1Price)
                ? rawFibo.point1Price
                : null,
            point1Date: typeof rawFibo.point1Date === 'string' ? rawFibo.point1Date : null,
          }
        : DEFAULT_FIBO_CONFIG;

    return {
      timeRange,
      toggles: {
        emaEnabled,
        emaPeriods,
        maEnabled,
        maPeriods,
        fibonacci:
          typeof rawToggles.fibonacci === 'boolean'
            ? rawToggles.fibonacci
            : DEFAULT_INDICATOR_TOGGLES.fibonacci,
        executionLevels:
          typeof rawToggles.executionLevels === 'boolean'
            ? rawToggles.executionLevels
            : DEFAULT_INDICATOR_TOGGLES.executionLevels,
        rsi14:
          typeof rawToggles.rsi14 === 'boolean'
            ? rawToggles.rsi14
            : DEFAULT_INDICATOR_TOGGLES.rsi14,
        atr14:
          typeof rawToggles.atr14 === 'boolean'
            ? rawToggles.atr14
            : DEFAULT_INDICATOR_TOGGLES.atr14,
      },
      fiboConfig,
    };
  } catch {
    return DEFAULT_TICKER_PREFS;
  }
}

export function saveTickerPrefs(symbol: string, prefs: TickerPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPrefsKey(symbol), JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function clearTickerPrefs(symbol: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getPrefsKey(symbol));
  } catch {
    // Ignore
  }
}

/* ---------- Per-Ticker OHLCV Dataset Persistence ---------- */

export function loadStoredDataset(
  symbol = ACTIVE_TICKER.symbol
): StoredDatasetPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getDatasetKey(symbol));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDatasetPayload>;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.candles) ||
      parsed.candles.length === 0
    ) {
      return null;
    }

    const validCandles = parsed.candles.filter(
      (c): c is RawCandle =>
        typeof c?.dateIso === 'string' &&
        typeof c?.dateDisplay === 'string' &&
        typeof c?.timestamp === 'number' &&
        Number.isFinite(c?.open) &&
        Number.isFinite(c?.high) &&
        Number.isFinite(c?.low) &&
        Number.isFinite(c?.close) &&
        Number.isFinite(c?.volume)
    );

    if (validCandles.length === 0) return null;

    return {
      version: 1,
      ticker: parsed.ticker ?? symbol,
      savedAtIso: parsed.savedAtIso ?? new Date().toISOString(),
      dataSourceLabel: parsed.dataSourceLabel ?? 'Cache Lokal Browser',
      candles: validCandles.sort((a, b) => a.timestamp - b.timestamp),
      parseMeta: parsed.parseMeta ?? {
        delimiter: ';',
        totalRawLines: validCandles.length,
        parsedRows: validCandles.length,
        skippedRows: 0,
        ignoredChangeColumn: true,
        wasReversedToChronological: false,
        warnings: [],
      },
    };
  } catch {
    return null;
  }
}

export function saveStoredDataset(
  candles: RawCandle[],
  dataSourceLabel: string,
  parseResult: ParseResult,
  symbol = ACTIVE_TICKER.symbol
): string | null {
  if (typeof window === 'undefined' || candles.length === 0) return null;
  try {
    const savedAtIso = new Date().toISOString();
    const { candles: _omit, ...parseMeta } = parseResult;
    const payload: StoredDatasetPayload = {
      version: 1,
      ticker: symbol.toUpperCase(),
      savedAtIso,
      dataSourceLabel,
      candles,
      parseMeta: {
        ...parseMeta,
        parsedRows: candles.length,
      },
    };
    window.localStorage.setItem(getDatasetKey(symbol), JSON.stringify(payload));
    return savedAtIso;
  } catch {
    return null;
  }
}

export function clearStoredDataset(symbol = ACTIVE_TICKER.symbol): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getDatasetKey(symbol));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Formats merged chronological dataset into exact Indonesian CSV format
 * compatible with Investing.com & 100% re-importable by parseBbcaData.
 */
export function buildBackupCsv(candles: RawCandle[]): string {
  const sorted = [...candles].sort((a, b) => a.timestamp - b.timestamp);
  const fmtDotPrice = (n: number) =>
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);

  const fmtPct = (pct: number | null) => {
    if (pct === null || !Number.isFinite(pct)) return '0,00%';
    return `${pct < 0 ? '-' : ''}${Math.abs(pct).toFixed(2).replace('.', ',')}%`;
  };

  const rowsWithPct = sorted.map((c, idx) => {
    const prev = idx > 0 ? sorted[idx - 1].close : null;
    const pct = prev && prev > 0 ? ((c.close - prev) / prev) * 100 : null;
    return { c, pct };
  });

  const header =
    '"Tanggal";"Terakhir";"Pembukaan";"Tertinggi";"Terendah";"Vol.";"Perubahan%"';
  const lines = rowsWithPct
    .reverse()
    .map(
      ({ c, pct }) =>
        `"${c.dateDisplay}";"${fmtDotPrice(c.close)}";"${fmtDotPrice(c.open)}";"${fmtDotPrice(c.high)}";"${fmtDotPrice(c.low)}";"${Math.round(c.volume)}";"${fmtPct(pct)}"`
    );

  return [header, ...lines].join('\n');
}

export function downloadLatestTickerCsv(
  candles: RawCandle[],
  symbol = ACTIVE_TICKER.symbol
): void {
  if (candles.length === 0) return;
  const csv = buildBackupCsv(candles);
  const latestDate = candles[candles.length - 1]?.dateIso ?? 'latest';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${symbol.toLowerCase()}_terbaru_${latestDate}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
