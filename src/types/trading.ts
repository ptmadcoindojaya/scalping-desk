export interface TickerConfig {
  symbol: string;
  name?: string;
  exchange: string;
  lotSize: number;
  currency: string;
  defaultCapital: number;
  defaultRiskPercent: number;
  defaultBuyFeePercent: number;
  defaultSellFeePercent: number;
}

export interface RawCandle {
  /** ISO date YYYY-MM-DD */
  dateIso: string;
  /** Original DD/MM/YYYY format */
  dateDisplay: string;
  /** Timestamp in ms (UTC midnight) */
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface EnrichedCandle extends RawCandle {
  index: number;
  /** Calculated purely from close vs previous close (Perubahan% column is ignored) */
  changeRp: number | null;
  changePct: number | null;
  ema5: number | null;
  ema20: number | null;
  ma50: number | null;
  rsi14: number | null;
  atr14: number | null;
  trueRange: number;
}

export type TimeRange = '1B' | '3B' | '6B' | 'YTD' | 'ALL';

export interface IndicatorToggles {
  /** Unified EMA toggle */
  emaEnabled: boolean;
  /** Custom EMA periods (e.g. [5, 20] or [8, 21, 144]) */
  emaPeriods: number[];
  /** Unified MA (SMA) toggle */
  maEnabled: boolean;
  /** Custom MA (SMA) periods (e.g. [50] or [20, 50, 200]) */
  maPeriods: number[];
  fibonacci: boolean;
  executionLevels: boolean;
  rsi14: boolean;
  atr14: boolean;
}

export interface FibonacciConfig {
  mode: 'AUTO' | 'MANUAL';
  point0Price: number | null;
  point0Date?: string | null;
  point1Price: number | null;
  point1Date?: string | null;
}

export interface FiboLevel {
  ratio: number;
  label: string;
  price: number;
  snappedPrice: number;
}

export interface FibonacciAnalysis {
  mode: 'AUTO' | 'MANUAL';
  point0Price: number;
  point0Date: string;
  point1Price: number;
  point1Date: string;
  swingHigh: number;
  swingHighDate: string;
  swingHighIndex: number;
  swingLow: number;
  swingLowDate: string;
  swingLowIndex: number;
  /** 'UP' if 0.000 is above 1.000 (retracement down from High), 'DOWN' if 0.000 is below 1.000 */
  direction: 'UP' | 'DOWN';
  levels: FiboLevel[];
}

export type RecommendationAction = 'BUY' | 'WAIT';

export interface TradeRecommendation {
  action: RecommendationAction;
  label: 'BUY' | 'TUNGGU';
  /** Concise 1-line summary suitable for Dashboard & header strip */
  shortReason: string;
  /** Specific technical reasons based on active EMA/MA, Fibo 0-1, RSI, ATR, and candle structure */
  reasons: string[];
  /** Explicit price confirmation trigger(s) required before executing BUY */
  confirmationTriggers: string[];
  /** Positive supporting technical factors */
  supportingFactors: string[];
}

export interface TradePlan {
  /** Dynamic technical recommendation: BUY vs TUNGGU */
  recommendation: TradeRecommendation;
  /** 1. CUT LOSS (Calculated & displayed FIRST) */
  cutLoss: {
    price: number;
    distanceRp: number;
    distanceTicks: number;
    distancePct: number;
    basis: string;
    atrMultiplier: number;
    swingSupport: number;
  };
  /** 2. HARGA BUY (Displayed SECOND) */
  buy: {
    entryPrice: number;
    zoneLow: number;
    zoneHigh: number;
    lastClose: number;
    diffFromClosePct: number;
    basis: string;
    tickSize: number;
  };
  /** 3. TAKE PROFIT (Displayed THIRD) */
  takeProfit: {
    tp1: {
      price: number;
      gainRp: number;
      gainTicks: number;
      gainPct: number;
      rrRatio: number;
      basis: string;
    };
    tp2: {
      price: number;
      gainRp: number;
      gainTicks: number;
      gainPct: number;
      rrRatio: number;
      basis: string;
    };
  };
}

export interface PositionSizing {
  capital: number;
  riskPercent: number;
  riskBudgetRp: number;
  buyFeePercent: number;
  sellFeePercent: number;
  riskPerShare: number;
  riskPerLot: number;
  maxLotsByRisk: number;
  maxLotsByCapital: number;
  recommendedLots: number;
  totalShares: number;
  buyGrossRp: number;
  buyFeeRp: number;
  capitalUsedRp: number;
  capitalUsedPct: number;
  remainingCashRp: number;
  cappedBy: 'RISK' | 'CAPITAL' | 'INSUFFICIENT';
  breakevenPrice: number;
  breakevenDiffTicks: number;
  breakevenDiffPct: number;
  estimatedLossAtCL: number;
  estimatedLossPctCapital: number;
  totalFeeCL: number;
  estimatedProfitTP1: number;
  estimatedProfitTP1PctCapital: number;
  totalFeeTP1: number;
  estimatedProfitTP2: number;
  estimatedProfitTP2PctCapital: number;
  totalFeeTP2: number;
  estimatedProfitSplit: number;
  estimatedProfitSplitPctCapital: number;
  totalFeeSplit: number;
}

export interface ParseResult {
  candles: RawCandle[];
  delimiter: ';' | ',' | '\t';
  totalRawLines: number;
  parsedRows: number;
  skippedRows: number;
  ignoredChangeColumn: boolean;
  wasReversedToChronological: boolean;
  warnings: string[];
  error?: string;
}

export interface TechnicalSummaryData {
  trendLabel: 'Uptrend Kuat' | 'Pullback dalam Uptrend' | 'Konsolidasi / Sideways' | 'Rebound dalam Downtrend' | 'Downtrend Aktif';
  trendBias: 'BULLISH' | 'NEUTRAL' | 'BEARISH';
  trendDescription: string;
  maFiboPosition: string;
  momentumNote: string;
  cutLossRationale: string;
  buyRationale: string;
  tpRationale: string;
}

export type WorkspaceTab = 'DASHBOARD' | 'TERMINAL' | 'REALISASI';

export interface TickerPrefs {
  timeRange: TimeRange;
  toggles: IndicatorToggles;
  fiboConfig: FibonacciConfig;
}

export interface RealizationEntry {
  id: string;
  dateDisplay: string; // DD/MM/YYYY
  dateIso: string; // YYYY-MM-DD
  buyPrice: number; // snapped to BEI tick
  lots: number; // integer >= 1 (1 lot = 100 shares)
  note: string;
  refCutLoss: number | null;
  refTakeProfit: number | null;
  status: 'OPEN' | 'CLOSED';
  sellDateDisplay: string | null;
  sellDateIso: string | null;
  sellPrice: number | null;
  createdAtIso: string;
}

export interface RealizationRowMetrics {
  shares: number;
  buyGrossRp: number;
  buyFeeRp: number;
  buyCapitalTotalRp: number;
  effectiveSellPrice: number;
  sellGrossRp: number;
  sellFeeRp: number;
  netSellValueRp: number;
  grossPnlRp: number;
  netPnlRp: number;
  netPnlPct: number;
  totalFeeRp: number;
}

export interface RealizationSummary {
  activeCount: number;
  closedCount: number;
  activeLots: number;
  activeShares: number;
  avgBuyPrice: number | null;
  activeCapitalUsedRp: number;
  activeCapitalUsedPct: number;
  remainingCashRp: number;
  activeNetPnlRp: number;
  activeNetPnlPctCapital: number;
  activeNetPnlPctUsed: number;
  closedRealizedNetPnlRp: number;
  totalCombinedNetPnlRp: number;
  priceStatusLabel: string;
  priceStatusTone: 'DANGER' | 'SUCCESS' | 'NEUTRAL';
  priceStatusDetail: string;
}
