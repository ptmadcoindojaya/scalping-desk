import {
  FibonacciConfig,
  IndicatorToggles,
  RawCandle,
  RealizationEntry,
  TickerConfig,
  TimeRange,
  TradePlan,
} from '../types/trading';
import {
  computeFibonacciRetracement,
  enrichCandlesWithIndicators,
  sliceByTimeRange,
} from './indicators';
import { parseBbcaData } from './parser';
import { computeRealizationSummary } from './realizationMath';
import { loadRealizations } from './realizationStorage';
import { getSampleCsvForTicker } from './sampleData';
import { loadStoredDataset, loadTickerPrefs } from './storage';
import { computeTradePlan } from './tradePlanner';

export interface TickerDashboardRow {
  ticker: TickerConfig;
  hasData: boolean;
  dataSourceLabel: string;
  candleCount: number;
  lastDate: string | null;
  lastClose: number | null;
  changeRp: number | null;
  changePct: number | null;
  tradePlan: TradePlan | null;
  activeLots: number;
  activeShares: number;
  avgBuyPrice: number | null;
  activeCapitalUsedRp: number;
  activeNetPnlRp: number;
  activeNetPnlPctUsed: number;
  closedRealizedNetPnlRp: number;
  openCount: number;
  closedCount: number;
  priceStatusLabel: string;
  priceStatusTone: 'DANGER' | 'SUCCESS' | 'NEUTRAL';
}

export interface PortfolioDashboardOverview {
  tickerCount: number;
  tickersWithRunningTrades: number;
  totalActiveLots: number;
  totalModalUsedRp: number;
  totalModalUsedPct: number;
  remainingCashRp: number;
  totalRunningNetPnlRp: number;
  totalRunningNetPnlPctCapital: number;
  totalRunningNetPnlPctUsed: number;
  totalClosedRealizedNetPnlRp: number;
  rows: TickerDashboardRow[];
}

export interface LiveTickerStateOverride {
  symbol: string;
  candles: RawCandle[];
  dataSourceLabel: string;
  timeRange: TimeRange;
  toggles?: IndicatorToggles;
  fiboConfig?: FibonacciConfig;
  realizations: RealizationEntry[];
}

/**
 * Evaluates all monitored tickers (up to 5) simultaneously from localStorage + active in-memory state,
 * computing each ticker's latest price, Cut Loss -> Buy -> TP1 levels, and active Running Trade net PnL.
 */
export function computePortfolioDashboard(
  tickers: TickerConfig[],
  initialCapital: number,
  buyFeePercent: number,
  sellFeePercent: number,
  activeOverride?: LiveTickerStateOverride
): PortfolioDashboardOverview {
  const rows: TickerDashboardRow[] = [];

  let tickersWithRunningTrades = 0;
  let totalActiveLots = 0;
  let totalModalUsedRp = 0;
  let totalRunningNetPnlRp = 0;
  let totalClosedRealizedNetPnlRp = 0;

  for (const ticker of tickers) {
    const isActive =
      activeOverride && activeOverride.symbol.toUpperCase() === ticker.symbol.toUpperCase();

    let candles: RawCandle[] = [];
    let dataSourceLabel = 'Belum ada data';
    let timeRange: TimeRange = '3B';
    let toggles: IndicatorToggles | undefined;
    let fiboConfig: FibonacciConfig | undefined;
    let realizations: RealizationEntry[] = [];

    if (isActive) {
      candles = activeOverride.candles;
      dataSourceLabel = activeOverride.dataSourceLabel;
      timeRange = activeOverride.timeRange;
      toggles = activeOverride.toggles;
      fiboConfig = activeOverride.fiboConfig;
      realizations = activeOverride.realizations;
    } else {
      const stored = loadStoredDataset(ticker.symbol);
      if (stored && stored.candles.length > 0) {
        candles = stored.candles;
        dataSourceLabel = stored.dataSourceLabel;
      } else if (ticker.symbol === 'BBCA') {
        candles = parseBbcaData(getSampleCsvForTicker('BBCA')).candles;
        dataSourceLabel = 'Sample Data BBCA YTD 2026';
      }
      const prefs = loadTickerPrefs(ticker.symbol);
      timeRange = prefs.timeRange;
      toggles = prefs.toggles;
      fiboConfig = prefs.fiboConfig;
      realizations = loadRealizations(ticker.symbol);
    }

    const enriched = enrichCandlesWithIndicators(candles);
    const activeWindow = sliceByTimeRange(enriched, timeRange);
    const fibo = computeFibonacciRetracement(activeWindow, fiboConfig);
    const tradePlan = computeTradePlan(enriched, activeWindow, fibo, undefined, toggles);

    const latest = enriched.length > 0 ? enriched[enriched.length - 1] : null;
    const lastClose = latest ? latest.close : null;

    const { summary } = computeRealizationSummary(
      realizations,
      lastClose ?? 0,
      initialCapital,
      tradePlan,
      buyFeePercent,
      sellFeePercent,
      ticker.lotSize
    );

    if (summary.activeLots > 0) {
      tickersWithRunningTrades++;
    }
    totalActiveLots += summary.activeLots;
    totalModalUsedRp += summary.activeCapitalUsedRp;
    totalRunningNetPnlRp += summary.activeNetPnlRp;
    totalClosedRealizedNetPnlRp += summary.closedRealizedNetPnlRp;

    rows.push({
      ticker,
      hasData: enriched.length > 0,
      dataSourceLabel,
      candleCount: enriched.length,
      lastDate: latest ? latest.dateDisplay : null,
      lastClose,
      changeRp: latest ? latest.changeRp : null,
      changePct: latest ? latest.changePct : null,
      tradePlan,
      activeLots: summary.activeLots,
      activeShares: summary.activeShares,
      avgBuyPrice: summary.avgBuyPrice,
      activeCapitalUsedRp: summary.activeCapitalUsedRp,
      activeNetPnlRp: summary.activeNetPnlRp,
      activeNetPnlPctUsed: summary.activeNetPnlPctUsed,
      closedRealizedNetPnlRp: summary.closedRealizedNetPnlRp,
      openCount: summary.activeCount,
      closedCount: summary.closedCount,
      priceStatusLabel: summary.priceStatusLabel,
      priceStatusTone: summary.priceStatusTone,
    });
  }

  const safeCapital = Math.max(0, initialCapital);
  const totalModalUsedPct =
    safeCapital > 0 ? (totalModalUsedRp / safeCapital) * 100 : 0;
  const remainingCashRp = safeCapital - totalModalUsedRp;
  const totalRunningNetPnlPctCapital =
    safeCapital > 0 ? (totalRunningNetPnlRp / safeCapital) * 100 : 0;
  const totalRunningNetPnlPctUsed =
    totalModalUsedRp > 0 ? (totalRunningNetPnlRp / totalModalUsedRp) * 100 : 0;

  return {
    tickerCount: tickers.length,
    tickersWithRunningTrades,
    totalActiveLots,
    totalModalUsedRp,
    totalModalUsedPct,
    remainingCashRp,
    totalRunningNetPnlRp,
    totalRunningNetPnlPctCapital,
    totalRunningNetPnlPctUsed,
    totalClosedRealizedNetPnlRp,
    rows,
  };
}
