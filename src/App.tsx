import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { CheckCircle2, X } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { CandlestickLiteracyDrawer } from './components/CandlestickLiteracyDrawer';
import { CleanDataTable } from './components/CleanDataTable';
import { CloudConflictModal } from './components/CloudConflictModal';
import { DashboardSummary } from './components/DashboardSummary';
import { DataImportModal } from './components/DataImportModal';
import { ExecutionPanel } from './components/ExecutionPanel';
import { Header } from './components/Header';
import { JsonImportModal } from './components/JsonImportModal';
import { LivePriceBar } from './components/LivePriceBar';
import { ManageTickerModal } from './components/ManageTickerModal';
import { QuickPasteInvestingModal } from './components/QuickPasteInvesting';
import { RealizationPanel } from './components/RealizationPanel';
import { TechnicalSummary } from './components/TechnicalSummary';
import { TickerStrip } from './components/TickerStrip';
import { TickerSwitcherBar } from './components/TickerSwitcherBar';
import { TradingChart } from './components/TradingChart';
import {
  createTickerConfig,
  DEFAULT_BBCA_TICKER,
  MAX_TICKERS,
} from './config/tickers';
import {
  detectRecentCandlestickPatterns,
  PatternId,
} from './engine/candlestickPatterns';
import {
  buildSnapshotFingerprint,
  buildValidatedFingerprint,
  CloudSyncStatus,
  fetchCloudWorkspace,
  hasMeaningfulLocalData,
  upsertCloudWorkspace,
} from './engine/cloudSync';
import { computePortfolioDashboard } from './engine/dashboardMath';
import {
  computeFibonacciRetracement,
  enrichCandlesWithIndicators,
  sliceByTimeRange,
} from './engine/indicators';
import {
  formatQuickPasteToastMessage,
  QuickPasteUpsertResult,
  upsertInvestingQuickPaste,
} from './engine/investingQuickPaste';
import { parseBbcaData } from './engine/parser';
import {
  clearRealizations,
  loadRealizations,
  saveRealizations,
} from './engine/realizationStorage';
import { getSampleCsvForTicker } from './engine/sampleData';
import {
  clearStoredDataset,
  clearTickerPrefs,
  downloadLatestTickerCsv,
  loadActiveTickerSymbol,
  loadPortfolioSettings,
  loadStoredDataset,
  loadTickerDefaultOrder,
  loadTickerList,
  loadTickerPrefs,
  reorderTickerItems,
  saveActiveTickerSymbol,
  savePortfolioSettings,
  saveStoredDataset,
  saveTickerDefaultOrder,
  saveTickerList,
  saveTickerPrefs,
} from './engine/storage';
import {
  buildTechnicalSummary,
  computePositionSizing,
  computeTradePlan,
  TradePlanOverrides,
} from './engine/tradePlanner';
import {
  adjustLatestCandleClose,
  LiveCandleFormInput,
  upsertLiveCandle,
  UpsertCandleResult,
} from './engine/upsertCandle';
import {
  buildWorkspaceSnapshot,
  downloadWorkspaceSnapshotJson,
  persistValidatedSnapshotToStorage,
  SnapshotBuildStats,
  WorkspaceImportValidationResult,
  WorkspaceSnapshot,
} from './engine/workspaceSnapshot';
import { supabase } from './lib/supabase';
import {
  FibonacciConfig,
  IndicatorToggles,
  ParseResult,
  RealizationEntry,
  TickerConfig,
  TimeRange,
  WorkspaceTab,
} from './types/trading';

const CLOUD_SYNC_DEBOUNCE_MS = 1500;

interface CloudConflictState {
  userId: string;
  userEmail: string;
  cloudUpdatedAt: string | null;
  cloudValidated: WorkspaceImportValidationResult;
  localSnapshot: WorkspaceSnapshot;
  localStats: SnapshotBuildStats;
}

interface TickerWorkspaceState {
  parseResult: ParseResult;
  dataSourceLabel: string;
  lastSavedAtIso: string | null;
  hasLocalCache: boolean;
  timeRange: TimeRange;
  toggles: IndicatorToggles;
  fiboConfig: FibonacciConfig;
  realizations: RealizationEntry[];
}

function createEmptyParseResult(): ParseResult {
  return {
    candles: [],
    delimiter: ';',
    totalRawLines: 0,
    parsedRows: 0,
    skippedRows: 0,
    wasReversedToChronological: false,
    ignoredChangeColumn: false,
    warnings: [],
  };
}

function loadTickerWorkspace(symbol: string): TickerWorkspaceState {
  const sym = symbol.toUpperCase();
  const cached = loadStoredDataset(sym);
  const prefs = loadTickerPrefs(sym);
  const realizations = loadRealizations(sym);

  if (cached && cached.candles.length > 0) {
    return {
      parseResult: {
        ...cached.parseMeta,
        candles: cached.candles,
        parsedRows: cached.candles.length,
      },
      dataSourceLabel: cached.dataSourceLabel,
      lastSavedAtIso: cached.savedAtIso,
      hasLocalCache: true,
      timeRange: prefs.timeRange,
      toggles: prefs.toggles,
      fiboConfig: prefs.fiboConfig,
      realizations,
    };
  }

  if (sym === 'BBCA') {
    return {
      parseResult: parseBbcaData(getSampleCsvForTicker('BBCA')),
      dataSourceLabel: 'Sample Data BBCA YTD 2026',
      lastSavedAtIso: null,
      hasLocalCache: false,
      timeRange: prefs.timeRange,
      toggles: prefs.toggles,
      fiboConfig: prefs.fiboConfig,
      realizations,
    };
  }

  return {
    parseResult: createEmptyParseResult(),
    dataSourceLabel: 'Belum ada data',
    lastSavedAtIso: null,
    hasLocalCache: false,
    timeRange: prefs.timeRange,
    toggles: prefs.toggles,
    fiboConfig: prefs.fiboConfig,
    realizations,
  };
}

export default function App() {
  // Multi-ticker registry (BBCA default, hard limit 5 tickers)
  const [tickers, setTickers] = useState<TickerConfig[]>(() => loadTickerList());
  const [defaultTickerOrder, setDefaultTickerOrder] = useState<string[]>(() =>
    loadTickerDefaultOrder(loadTickerList())
  );
  const [activeSymbol, setActiveSymbol] = useState<string>(() =>
    loadActiveTickerSymbol(loadTickerList())
  );
  const [storageRevision, setStorageRevision] = useState<number>(0);

  const isCustomTickerOrder = useMemo(() => {
    if (tickers.length <= 1) return false;
    return tickers.some((t, i) => t.symbol !== defaultTickerOrder[i]);
  }, [tickers, defaultTickerOrder]);

  const activeTicker = useMemo(
    () =>
      tickers.find((t) => t.symbol === activeSymbol) ??
      tickers[0] ??
      DEFAULT_BBCA_TICKER,
    [tickers, activeSymbol]
  );

  // Per-ticker active workspace state (isolated in localStorage per symbol)
  const [initialWorkspace] = useState<TickerWorkspaceState>(() =>
    loadTickerWorkspace(activeSymbol)
  );

  const [parseResult, setParseResult] = useState<ParseResult>(
    initialWorkspace.parseResult
  );
  const [dataSourceLabel, setDataSourceLabel] = useState<string>(
    initialWorkspace.dataSourceLabel
  );
  const [lastSavedAtIso, setLastSavedAtIso] = useState<string | null>(
    initialWorkspace.lastSavedAtIso
  );
  const [hasLocalCache, setHasLocalCache] = useState<boolean>(
    initialWorkspace.hasLocalCache
  );
  const [timeRange, setTimeRange] = useState<TimeRange>(
    initialWorkspace.timeRange
  );
  const [toggles, setToggles] = useState<IndicatorToggles>(
    initialWorkspace.toggles
  );
  const [fiboConfig, setFiboConfig] = useState<FibonacciConfig>(
    initialWorkspace.fiboConfig
  );
  const [realizations, setRealizations] = useState<RealizationEntry[]>(
    initialWorkspace.realizations
  );

  // Monotonic dirty counter incremented on every user workspace mutation for debounced Cloud auto-sync
  const [cloudMutationVersion, setCloudMutationVersion] = useState<number>(0);
  const latestMutationRef = useRef<number>(0);
  const markWorkspaceMutated = useCallback(() => {
    setCloudMutationVersion((v) => {
      const next = v + 1;
      latestMutationRef.current = next;
      return next;
    });
  }, []);

  // Portfolio-wide capital & broker fee settings persisted to localStorage (default Rp50.000.000, 1.5% risk, 0.17% buy, 0.27% sell)
  const [initialSettings] = useState(() => loadPortfolioSettings());
  const [capital, setCapital] = useState<number>(initialSettings.capital);
  const [riskPercent, setRiskPercent] = useState<number>(
    initialSettings.riskPercent
  );
  const [buyFeePercent, setBuyFeePercent] = useState<number>(
    initialSettings.buyFeePercent
  );
  const [sellFeePercent, setSellFeePercent] = useState<number>(
    initialSettings.sellFeePercent
  );

  const handleCapitalChange = useCallback(
    (val: number) => {
      setCapital(val);
      savePortfolioSettings({
        capital: val,
        riskPercent,
        buyFeePercent,
        sellFeePercent,
      });
      markWorkspaceMutated();
    },
    [riskPercent, buyFeePercent, sellFeePercent, markWorkspaceMutated]
  );

  const handleRiskPercentChange = useCallback(
    (val: number) => {
      setRiskPercent(val);
      savePortfolioSettings({
        capital,
        riskPercent: val,
        buyFeePercent,
        sellFeePercent,
      });
      markWorkspaceMutated();
    },
    [capital, buyFeePercent, sellFeePercent, markWorkspaceMutated]
  );

  const handleBuyFeePercentChange = useCallback(
    (val: number) => {
      setBuyFeePercent(val);
      savePortfolioSettings({
        capital,
        riskPercent,
        buyFeePercent: val,
        sellFeePercent,
      });
      markWorkspaceMutated();
    },
    [capital, riskPercent, sellFeePercent, markWorkspaceMutated]
  );

  const handleSellFeePercentChange = useCallback(
    (val: number) => {
      setSellFeePercent(val);
      savePortfolioSettings({
        capital,
        riskPercent,
        buyFeePercent,
        sellFeePercent: val,
      });
      markWorkspaceMutated();
    },
    [capital, riskPercent, buyFeePercent, markWorkspaceMutated]
  );

  // Optional BEI tick overrides & modals
  const [overrides, setOverrides] = useState<TradePlanOverrides>({});
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isJsonImportOpen, setIsJsonImportOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isLiteracyOpen, setIsLiteracyOpen] = useState<boolean>(false);
  const [isManageTickerOpen, setIsManageTickerOpen] = useState<boolean>(false);
  const [quickPasteModalSymbol, setQuickPasteModalSymbol] = useState<
    string | null
  >(null);
  const [focusedPatternId, setFocusedPatternId] = useState<PatternId | null>(
    null
  );
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Supabase Auth & Cloud Sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] =
    useState<CloudSyncStatus>('LOCAL');
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(
    null
  );
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [isCloudReady, setIsCloudReady] = useState<boolean>(false);
  const [conflictState, setConflictState] = useState<CloudConflictState | null>(
    null
  );
  const [isConflictModalOpen, setIsConflictModalOpen] =
    useState<boolean>(false);
  const [isConflictResolving, setIsConflictResolving] =
    useState<boolean>(false);

  // Active navigation tab: 'DASHBOARD' | 'TERMINAL' | 'REALISASI'
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('TERMINAL');

  const applyWorkspaceForSymbol = useCallback(
    (symbol: string) => {
      const sym = symbol.toUpperCase();
      const ws = loadTickerWorkspace(sym);
      setActiveSymbol(sym);
      saveActiveTickerSymbol(sym);
      setParseResult(ws.parseResult);
      setDataSourceLabel(ws.dataSourceLabel);
      setLastSavedAtIso(ws.lastSavedAtIso);
      setHasLocalCache(ws.hasLocalCache);
      setTimeRange(ws.timeRange);
      setToggles(ws.toggles);
      setFiboConfig(ws.fiboConfig);
      setRealizations(ws.realizations);
      setOverrides({});
      markWorkspaceMutated();
    },
    [markWorkspaceMutated]
  );

  // 1. Compute ALL indicators across the full chronological history FIRST
  const enrichedAll = useMemo(
    () => enrichCandlesWithIndicators(parseResult.candles),
    [parseResult.candles]
  );

  // 2. Slice visible chart range while keeping MA50 / RSI14 / ATR14 intact
  const activeCandles = useMemo(
    () => sliceByTimeRange(enrichedAll, timeRange),
    [enrichedAll, timeRange]
  );

  // 3. Automatic or Manual (0 & 1) Fibonacci retracement
  const fibonacci = useMemo(
    () => computeFibonacciRetracement(activeCandles, fiboConfig),
    [activeCandles, fiboConfig]
  );

  // 4. Risk-first Execution Plan (1. Cut Loss -> 2. Harga Buy -> 3. TP1 & TP2) + BUY / TUNGGU status
  const tradePlan = useMemo(
    () =>
      computeTradePlan(
        enrichedAll,
        activeCandles,
        fibonacci,
        overrides,
        toggles
      ),
    [enrichedAll, activeCandles, fibonacci, overrides, toggles]
  );

  // 5. IDX Position Sizing Calculator (1 lot = 100 lembar, net after Buy/Sell fees)
  const positionSizing = useMemo(
    () =>
      tradePlan
        ? computePositionSizing(
            tradePlan,
            capital,
            riskPercent,
            activeTicker.lotSize,
            buyFeePercent,
            sellFeePercent
          )
        : null,
    [
      tradePlan,
      capital,
      riskPercent,
      activeTicker.lotSize,
      buyFeePercent,
      sellFeePercent,
    ]
  );

  // 6. Objective Technical Signal Summary
  const technicalSummary = useMemo(
    () =>
      tradePlan
        ? buildTechnicalSummary(
            enrichedAll,
            fibonacci,
            tradePlan,
            activeTicker.symbol,
            capital,
            buyFeePercent,
            sellFeePercent
          )
        : null,
    [
      enrichedAll,
      fibonacci,
      tradePlan,
      activeTicker.symbol,
      capital,
      buyFeePercent,
      sellFeePercent,
    ]
  );

  // 7. Automatic Candlestick Theory pattern detection on the last 1-3 candles
  const detectedPatterns = useMemo(
    () => detectRecentCandlestickPatterns(enrichedAll),
    [enrichedAll]
  );

  // 8. Portfolio-wide Dashboard Overview across all monitored tickers (max 5)
  const dashboardOverview = useMemo(
    () =>
      computePortfolioDashboard(
        tickers,
        capital,
        buyFeePercent,
        sellFeePercent,
        {
          symbol: activeTicker.symbol,
          candles: parseResult.candles,
          dataSourceLabel,
          timeRange,
          toggles,
          fiboConfig,
          realizations,
        }
      ),
    // storageRevision triggers recomputation when a non-active ticker's storage changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      tickers,
      capital,
      buyFeePercent,
      sellFeePercent,
      activeTicker.symbol,
      parseResult.candles,
      dataSourceLabel,
      timeRange,
      toggles,
      fiboConfig,
      realizations,
      storageRevision,
    ]
  );

  const totalOpenRealizations = useMemo(
    () => dashboardOverview.rows.reduce((acc, r) => acc + r.openCount, 0),
    [dashboardOverview]
  );

  const handleOpenLiteracy = useCallback((focusId?: PatternId) => {
    setFocusedPatternId(focusId ?? null);
    setIsLiteracyOpen(true);
  }, []);

  const handleSelectDashboard = useCallback(() => {
    setActiveTab('DASHBOARD');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectTerminalSection = useCallback((sectionId: string) => {
    setActiveTab('TERMINAL');
    window.setTimeout(() => {
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }
    }, 30);
  }, []);

  const handleSelectRealisasi = useCallback(() => {
    setActiveTab('REALISASI');
    window.setTimeout(() => {
      document
        .getElementById('realisasi')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }, []);

  const handleSelectTicker = useCallback(
    (symbol: string) => {
      applyWorkspaceForSymbol(symbol);
      if (activeTab === 'DASHBOARD') {
        setActiveTab('TERMINAL');
      }
    },
    [applyWorkspaceForSymbol, activeTab]
  );

  const handleOpenTickerTerminal = useCallback(
    (symbol: string) => {
      applyWorkspaceForSymbol(symbol);
      setActiveTab('TERMINAL');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [applyWorkspaceForSymbol]
  );

  const handleOpenTickerRealisasi = useCallback(
    (symbol: string) => {
      applyWorkspaceForSymbol(symbol);
      setActiveTab('REALISASI');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [applyWorkspaceForSymbol]
  );

  const handleAddTicker = useCallback(
    (
      symbol: string,
      name: string,
      shouldLoadSample: boolean
    ): { ok: boolean; error?: string } => {
      const sym = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (tickers.length >= MAX_TICKERS) {
        return {
          ok: false,
          error: `Batas maksimal ${MAX_TICKERS} ticker tercapai. Hapus atau ganti salah satu ticker terlebih dahulu.`,
        };
      }
      if (tickers.some((t) => t.symbol === sym)) {
        return {
          ok: false,
          error: `Ticker ${sym} sudah ada di daftar pantauan Anda.`,
        };
      }

      const newConfig = createTickerConfig(sym, name || undefined);
      const nextTickers = [...tickers, newConfig];
      setTickers(nextTickers);
      saveTickerList(nextTickers);

      const nextDefaultOrder = [
        ...defaultTickerOrder.filter((s) => s !== sym),
        sym,
      ];
      setDefaultTickerOrder(nextDefaultOrder);
      saveTickerDefaultOrder(nextDefaultOrder);

      if (shouldLoadSample) {
        const parsed = parseBbcaData(getSampleCsvForTicker(sym));
        saveStoredDataset(
          parsed.candles,
          `Sample Data ${sym} YTD 2026`,
          parsed,
          sym
        );
      }

      applyWorkspaceForSymbol(sym);
      setStorageRevision((n) => n + 1);
      return { ok: true };
    },
    [tickers, defaultTickerOrder, applyWorkspaceForSymbol]
  );

  const handleReplaceTicker = useCallback(
    (
      oldSymbol: string,
      newSymbol: string,
      newName: string,
      shouldLoadSample: boolean
    ): { ok: boolean; error?: string } => {
      const oldSym = oldSymbol.trim().toUpperCase();
      const newSym = newSymbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

      if (newSym !== oldSym && tickers.some((t) => t.symbol === newSym)) {
        return {
          ok: false,
          error: `Ticker ${newSym} sudah terdaftar. Pilih kode emiten lain.`,
        };
      }

      const idx = tickers.findIndex((t) => t.symbol === oldSym);
      if (idx === -1) {
        return { ok: false, error: `Ticker ${oldSym} tidak ditemukan.` };
      }

      const nextConfig = createTickerConfig(newSym, newName || undefined);
      const nextTickers = [...tickers];
      nextTickers[idx] = nextConfig;
      setTickers(nextTickers);
      saveTickerList(nextTickers);

      const nextDefaultOrder = defaultTickerOrder.map((s) =>
        s === oldSym ? newSym : s
      );
      if (!nextDefaultOrder.includes(newSym)) {
        nextDefaultOrder.push(newSym);
      }
      setDefaultTickerOrder(nextDefaultOrder);
      saveTickerDefaultOrder(nextDefaultOrder);

      if (oldSym !== newSym) {
        clearStoredDataset(oldSym);
        clearTickerPrefs(oldSym);
        clearRealizations(oldSym);
      }

      if (shouldLoadSample) {
        const parsed = parseBbcaData(getSampleCsvForTicker(newSym));
        saveStoredDataset(
          parsed.candles,
          `Sample Data ${newSym} YTD 2026`,
          parsed,
          newSym
        );
      }

      applyWorkspaceForSymbol(newSym);
      setStorageRevision((n) => n + 1);
      return { ok: true };
    },
    [tickers, defaultTickerOrder, applyWorkspaceForSymbol]
  );

  const handleRemoveTicker = useCallback(
    (symbol: string) => {
      if (tickers.length <= 1) return;
      const sym = symbol.toUpperCase();
      const nextTickers = tickers.filter((t) => t.symbol !== sym);
      setTickers(nextTickers);
      saveTickerList(nextTickers);

      const nextDefaultOrder = defaultTickerOrder.filter((s) => s !== sym);
      setDefaultTickerOrder(nextDefaultOrder);
      saveTickerDefaultOrder(nextDefaultOrder);

      clearStoredDataset(sym);
      clearTickerPrefs(sym);
      clearRealizations(sym);

      if (activeSymbol === sym && nextTickers.length > 0) {
        applyWorkspaceForSymbol(nextTickers[0].symbol);
      }
      setStorageRevision((n) => n + 1);
      markWorkspaceMutated();
    },
    [tickers, defaultTickerOrder, activeSymbol, applyWorkspaceForSymbol, markWorkspaceMutated]
  );

  const handleReorderTickers = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      setTickers((prev) => {
        const next = reorderTickerItems(prev, fromIndex, toIndex);
        if (next === prev) return prev;
        saveTickerList(next);
        return next;
      });
      markWorkspaceMutated();
    },
    [markWorkspaceMutated]
  );

  const handleResetTickerOrder = useCallback(() => {
    setTickers((prev) => {
      const bySymbol = new Map(prev.map((t) => [t.symbol, t]));
      const restored: TickerConfig[] = [];
      for (const sym of defaultTickerOrder) {
        const item = bySymbol.get(sym);
        if (item) {
          restored.push(item);
          bySymbol.delete(sym);
        }
      }
      for (const leftover of bySymbol.values()) {
        restored.push(leftover);
      }
      saveTickerList(restored);
      return restored;
    });
    markWorkspaceMutated();
  }, [defaultTickerOrder, markWorkspaceMutated]);

  const handleAddRealization = useCallback(
    (entry: RealizationEntry) => {
      setRealizations((prev) => {
        const next = [entry, ...prev];
        saveRealizations(next, activeTicker.symbol);
        return next;
      });
      markWorkspaceMutated();
    },
    [activeTicker.symbol, markWorkspaceMutated]
  );

  const handleUpdateRealization = useCallback(
    (updated: RealizationEntry) => {
      setRealizations((prev) => {
        const next = prev.map((item) =>
          item.id === updated.id ? updated : item
        );
        saveRealizations(next, activeTicker.symbol);
        return next;
      });
      markWorkspaceMutated();
    },
    [activeTicker.symbol, markWorkspaceMutated]
  );

  const handleDeleteRealization = useCallback(
    (id: string) => {
      setRealizations((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveRealizations(next, activeTicker.symbol);
        return next;
      });
      markWorkspaceMutated();
    },
    [activeTicker.symbol, markWorkspaceMutated]
  );

  // Auto-save whenever CSV or pasted text is imported for the active ticker
  const handleParseText = useCallback(
    (rawText: string, sourceLabel: string): ParseResult => {
      const result = parseBbcaData(rawText);
      if (!result.error && result.candles.length > 0) {
        setParseResult(result);
        setDataSourceLabel(sourceLabel);
        setOverrides({});
        const savedAt = saveStoredDataset(
          result.candles,
          sourceLabel,
          result,
          activeTicker.symbol
        );
        if (savedAt) {
          setLastSavedAtIso(savedAt);
          setHasLocalCache(true);
        }
        setStorageRevision((n) => n + 1);
        markWorkspaceMutated();
      }
      return result;
    },
    [activeTicker.symbol, markWorkspaceMutated]
  );

  // Live / daily price upsert with instant recalculation & localStorage auto-save
  const handleUpsertCandle = useCallback(
    (input: LiveCandleFormInput): UpsertCandleResult => {
      const res = upsertLiveCandle(parseResult.candles, input);
      if (!res.ok || !res.candles) {
        return res;
      }

      const nextParseResult: ParseResult = {
        ...parseResult,
        candles: res.candles,
        parsedRows: res.candles.length,
        totalRawLines: Math.max(parseResult.totalRawLines, res.candles.length),
      };

      const nextLabel =
        dataSourceLabel === 'Belum ada data'
          ? `Input Manual ${activeTicker.symbol}`
          : dataSourceLabel.includes('+ Update Live')
          ? dataSourceLabel
          : `${dataSourceLabel} + Update Live`;

      setParseResult(nextParseResult);
      setDataSourceLabel(nextLabel);
      setOverrides({});

      const savedAt = saveStoredDataset(
        res.candles,
        nextLabel,
        nextParseResult,
        activeTicker.symbol
      );
      if (savedAt) {
        setLastSavedAtIso(savedAt);
        setHasLocalCache(true);
      }
      setStorageRevision((n) => n + 1);
      markWorkspaceMutated();

      return res;
    },
    [parseResult, dataSourceLabel, activeTicker.symbol, markWorkspaceMutated]
  );

  const handleLoadSampleForTicker = useCallback(
    (symbol: string) => {
      const sym = symbol.toUpperCase();
      const result = parseBbcaData(getSampleCsvForTicker(sym));
      const label = `Sample Data ${sym} YTD 2026`;
      const savedAt = saveStoredDataset(result.candles, label, result, sym);

      if (sym === activeTicker.symbol) {
        setParseResult(result);
        setDataSourceLabel(label);
        setOverrides({});
        if (savedAt) {
          setLastSavedAtIso(savedAt);
          setHasLocalCache(true);
        }
      }
      setStorageRevision((n) => n + 1);
      markWorkspaceMutated();
    },
    [activeTicker.symbol, markWorkspaceMutated]
  );

  const handleLoadActiveSample = useCallback(() => {
    handleLoadSampleForTicker(activeTicker.symbol);
  }, [handleLoadSampleForTicker, activeTicker.symbol]);

  // Quick - / + BEI tick adjustment on any ticker's latest closing price from Dashboard
  const handleStepTickerLastPrice = useCallback(
    (symbol: string, steps: number) => {
      const sym = symbol.toUpperCase();
      if (steps === 0) return;

      if (sym === activeTicker.symbol) {
        if (parseResult.candles.length === 0) return;
        const nextCandles = adjustLatestCandleClose(parseResult.candles, steps);
        if (nextCandles === parseResult.candles) return;

        const nextParseResult: ParseResult = {
          ...parseResult,
          candles: nextCandles,
          parsedRows: nextCandles.length,
        };
        const nextLabel = dataSourceLabel.includes('+ Update Live')
          ? dataSourceLabel
          : `${dataSourceLabel} + Update Live`;

        setParseResult(nextParseResult);
        setDataSourceLabel(nextLabel);
        setOverrides({});

        const savedAt = saveStoredDataset(
          nextCandles,
          nextLabel,
          nextParseResult,
          sym
        );
        if (savedAt) {
          setLastSavedAtIso(savedAt);
          setHasLocalCache(true);
        }
        setStorageRevision((n) => n + 1);
        markWorkspaceMutated();
        return;
      }

      // Non-active ticker: load from localStorage (or BBCA built-in sample), adjust, persist & refresh dashboard
      const stored = loadStoredDataset(sym);
      let baseCandles = stored?.candles ?? [];
      let baseLabel = stored?.dataSourceLabel ?? `Sample Data ${sym} YTD 2026`;
      let baseParseResult: ParseResult | null = stored
        ? {
            ...stored.parseMeta,
            candles: stored.candles,
            parsedRows: stored.candles.length,
          }
        : null;

      if (baseCandles.length === 0 && sym === 'BBCA') {
        const parsedSample = parseBbcaData(getSampleCsvForTicker('BBCA'));
        baseCandles = parsedSample.candles;
        baseLabel = 'Sample Data BBCA YTD 2026';
        baseParseResult = parsedSample;
      }

      if (baseCandles.length === 0 || !baseParseResult) return;

      const nextCandles = adjustLatestCandleClose(baseCandles, steps);
      if (nextCandles === baseCandles) return;

      const nextLabel = baseLabel.includes('+ Update Live')
        ? baseLabel
        : `${baseLabel} + Update Live`;

      saveStoredDataset(
        nextCandles,
        nextLabel,
        {
          ...baseParseResult,
          candles: nextCandles,
          parsedRows: nextCandles.length,
        },
        sym
      );
      setStorageRevision((n) => n + 1);
      markWorkspaceMutated();
    },
    [activeTicker.symbol, parseResult, dataSourceLabel, markWorkspaceMutated]
  );

  // Quick Paste rows copied directly from id.investing.com (headerless or with header) with batch upsert
  const handleQuickPasteInvesting = useCallback(
    (symbol: string, rawText: string): QuickPasteUpsertResult => {
      const sym = symbol.toUpperCase();

      if (sym === activeTicker.symbol) {
        const res = upsertInvestingQuickPaste(parseResult.candles, rawText);
        if (!res.ok || !res.candles) {
          return res;
        }

        const nextParseResult: ParseResult = {
          ...parseResult,
          candles: res.candles,
          parsedRows: res.candles.length,
          totalRawLines: Math.max(parseResult.totalRawLines, res.candles.length),
        };

        const nextLabel =
          dataSourceLabel === 'Belum ada data'
            ? `Paste Investing.com (${sym})`
            : dataSourceLabel.includes('+ Paste Investing.com')
            ? dataSourceLabel
            : `${dataSourceLabel} + Paste Investing.com`;

        setParseResult(nextParseResult);
        setDataSourceLabel(nextLabel);
        setOverrides({});

        const savedAt = saveStoredDataset(
          res.candles,
          nextLabel,
          nextParseResult,
          sym
        );
        if (savedAt) {
          setLastSavedAtIso(savedAt);
          setHasLocalCache(true);
        }
        setStorageRevision((n) => n + 1);
        markWorkspaceMutated();
        showToast(formatQuickPasteToastMessage(sym, res));
        return res;
      }

      // Non-active ticker (e.g. triggered from Dashboard Ringkasan)
      const stored = loadStoredDataset(sym);
      let baseCandles = stored?.candles ?? [];
      let baseLabel = stored?.dataSourceLabel ?? 'Belum ada data';
      let baseParseResult: ParseResult = stored
        ? {
            ...stored.parseMeta,
            candles: stored.candles,
            parsedRows: stored.candles.length,
          }
        : createEmptyParseResult();

      if (baseCandles.length === 0 && sym === 'BBCA') {
        const parsedSample = parseBbcaData(getSampleCsvForTicker('BBCA'));
        baseCandles = parsedSample.candles;
        baseLabel = 'Sample Data BBCA YTD 2026';
        baseParseResult = parsedSample;
      }

      const res = upsertInvestingQuickPaste(baseCandles, rawText);
      if (!res.ok || !res.candles) {
        return res;
      }

      const nextLabel =
        baseLabel === 'Belum ada data'
          ? `Paste Investing.com (${sym})`
          : baseLabel.includes('+ Paste Investing.com')
          ? baseLabel
          : `${baseLabel} + Paste Investing.com`;

      saveStoredDataset(
        res.candles,
        nextLabel,
        {
          ...baseParseResult,
          candles: res.candles,
          parsedRows: res.candles.length,
          totalRawLines: Math.max(
            baseParseResult.totalRawLines,
            res.candles.length
          ),
        },
        sym
      );
      setStorageRevision((n) => n + 1);
      markWorkspaceMutated();
      showToast(formatQuickPasteToastMessage(sym, res));
      return res;
    },
    [
      activeTicker.symbol,
      parseResult,
      dataSourceLabel,
      markWorkspaceMutated,
      showToast,
    ]
  );

  const handleResetCache = useCallback(() => {
    const sym = activeTicker.symbol;
    clearStoredDataset(sym);
    if (sym === 'BBCA') {
      const freshSample = parseBbcaData(getSampleCsvForTicker('BBCA'));
      setParseResult(freshSample);
      setDataSourceLabel('Sample Data BBCA YTD 2026');
    } else {
      setParseResult(createEmptyParseResult());
      setDataSourceLabel('Belum ada data');
    }
    setLastSavedAtIso(null);
    setHasLocalCache(false);
    setOverrides({});
    setStorageRevision((n) => n + 1);
    markWorkspaceMutated();
  }, [activeTicker.symbol, markWorkspaceMutated]);

  const handleDownloadLatestCsv = useCallback(() => {
    downloadLatestTickerCsv(parseResult.candles, activeTicker.symbol);
  }, [parseResult.candles, activeTicker.symbol]);

  const handleTimeRangeChange = useCallback(
    (nextRange: TimeRange) => {
      setTimeRange(nextRange);
      saveTickerPrefs(activeTicker.symbol, {
        timeRange: nextRange,
        toggles,
        fiboConfig,
      });
      markWorkspaceMutated();
    },
    [activeTicker.symbol, toggles, fiboConfig, markWorkspaceMutated]
  );

  const handleUpdateToggles = useCallback(
    (nextToggles: IndicatorToggles) => {
      setToggles(nextToggles);
      saveTickerPrefs(activeTicker.symbol, {
        timeRange,
        toggles: nextToggles,
        fiboConfig,
      });
      markWorkspaceMutated();
    },
    [activeTicker.symbol, timeRange, fiboConfig, markWorkspaceMutated]
  );

  const handleUpdateFiboConfig = useCallback(
    (nextFiboConfig: FibonacciConfig) => {
      setFiboConfig(nextFiboConfig);
      saveTickerPrefs(activeTicker.symbol, {
        timeRange,
        toggles,
        fiboConfig: nextFiboConfig,
      });
      markWorkspaceMutated();
    },
    [activeTicker.symbol, timeRange, toggles, markWorkspaceMutated]
  );

  const buildCurrentWorkspaceSnapshot = useCallback(
    () =>
      buildWorkspaceSnapshot({
        tickers,
        defaultTickerOrder,
        activeSymbol: activeTicker.symbol,
        settings: { capital, riskPercent, buyFeePercent, sellFeePercent },
        activeSource: {
          symbol: activeTicker.symbol,
          candles: parseResult.candles,
          dataSourceLabel,
          lastSavedAtIso,
          timeRange,
          toggles,
          fiboConfig,
          realizations,
        },
      }),
    [
      tickers,
      defaultTickerOrder,
      activeTicker.symbol,
      capital,
      riskPercent,
      buyFeePercent,
      sellFeePercent,
      parseResult.candles,
      dataSourceLabel,
      lastSavedAtIso,
      timeRange,
      toggles,
      fiboConfig,
      realizations,
    ]
  );

  const handleExportWorkspaceJson = useCallback(() => {
    const { snapshot, stats } = buildCurrentWorkspaceSnapshot();
    const filename = downloadWorkspaceSnapshotJson(snapshot);
    setSnapshotNotice(
      `Ekspor JSON berhasil (${filename}): ${stats.tickerCount} ticker, ${new Intl.NumberFormat('id-ID').format(stats.totalCandles)} candle harian (OHLCV), dan ${stats.totalRealizations} catatan realisasi terbungkus utuh.`
    );
  }, [buildCurrentWorkspaceSnapshot]);

  const hydrateValidatedWorkspace = useCallback(
    (
      validated: WorkspaceImportValidationResult,
      source: 'json' | 'cloud'
    ) => {
      if (
        !validated.ok ||
        !validated.tickers ||
        !validated.settings ||
        !validated.activeSymbol ||
        !validated.stats
      ) {
        return;
      }

      // 1. Persist every ticker's full OHLCV dataset, indicator/Fibo prefs, realizations, order, & settings to localStorage
      persistValidatedSnapshotToStorage(validated, tickers);

      // 2. Hydrate global portfolio & registry state immediately
      const nextTickers = validated.tickers.map((t) => t.config);
      const nextDefaultOrder =
        validated.defaultTickerOrder ?? nextTickers.map((t) => t.symbol);
      const nextActiveSym = validated.activeSymbol;

      setTickers(nextTickers);
      setDefaultTickerOrder(nextDefaultOrder);
      setActiveSymbol(nextActiveSym);

      setCapital(validated.settings.capital);
      setRiskPercent(validated.settings.riskPercent);
      setBuyFeePercent(validated.settings.buyFeePercent);
      setSellFeePercent(validated.settings.sellFeePercent);

      // 3. Hydrate active ticker workspace directly from validated snapshot (zero CSV re-upload required)
      const activeRec =
        validated.tickers.find((t) => t.config.symbol === nextActiveSym) ??
        validated.tickers[0];

      if (activeRec) {
        if (activeRec.candles.length > 0) {
          setParseResult({
            candles: activeRec.candles,
            delimiter: ';',
            totalRawLines: activeRec.candles.length,
            parsedRows: activeRec.candles.length,
            skippedRows: 0,
            ignoredChangeColumn: true,
            wasReversedToChronological: false,
            warnings: [],
          });
          setDataSourceLabel(activeRec.dataSourceLabel);
          setLastSavedAtIso(activeRec.lastSavedAtIso ?? new Date().toISOString());
          setHasLocalCache(true);
        } else {
          setParseResult(createEmptyParseResult());
          setDataSourceLabel('Belum ada data');
          setLastSavedAtIso(null);
          setHasLocalCache(false);
        }

        setTimeRange(activeRec.timeRange);
        setToggles(activeRec.toggles);
        setFiboConfig(activeRec.fiboConfig);
        setRealizations(activeRec.realizations);
      }

      setOverrides({});
      setStorageRevision((n) => n + 1);

      const warnSuffix =
        validated.warnings.length > 0
          ? ` · Catatan: ${validated.warnings[0]}`
          : '';
      const prefix =
        source === 'cloud'
          ? 'Workspace berhasil dimuat dari Cloud (Supabase)'
          : 'Impor JSON berhasil & tersinkronisasi';
      setSnapshotNotice(
        `${prefix}: ${validated.stats.tickerCount} ticker (${validated.stats.tickersWithDataCount} dengan OHLCV penuh), ${new Intl.NumberFormat('id-ID').format(validated.stats.totalCandles)} candle harian, dan ${validated.stats.totalRealizations} catatan realisasi.${warnSuffix}`
      );
    },
    [tickers]
  );

  const handleImportWorkspaceJson = useCallback(
    (validated: WorkspaceImportValidationResult) => {
      hydrateValidatedWorkspace(validated, 'json');
      markWorkspaceMutated();
    },
    [hydrateValidatedWorkspace, markWorkspaceMutated]
  );

  // Refs keeping freshest callbacks/state for async Supabase auth & debounced sync
  const buildSnapshotRef = useRef(buildCurrentWorkspaceSnapshot);
  buildSnapshotRef.current = buildCurrentWorkspaceSnapshot;

  const hydrateWorkspaceRef = useRef(hydrateValidatedWorkspace);
  hydrateWorkspaceRef.current = hydrateValidatedWorkspace;

  const localPresenceRef = useRef({
    tickers,
    hasLocalCache,
    realizationsCount: realizations.length,
  });
  localPresenceRef.current = {
    tickers,
    hasLocalCache,
    realizationsCount: realizations.length,
  };

  const initializedUserIdRef = useRef<string | null>(null);
  const lastSyncedMutationRef = useRef<number>(0);
  const debounceTimerRef = useRef<number | null>(null);

  const clearSyncDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const performCloudUpsert = useCallback(
    async (userId: string, targetMutationVersion: number, isManual = false) => {
      setCloudSyncStatus('SYNCING');
      setCloudSyncError(null);
      const { snapshot, stats } = buildSnapshotRef.current();
      const result = await upsertCloudWorkspace(userId, snapshot);

      if (initializedUserIdRef.current !== userId) {
        return false;
      }

      if (!result.ok) {
        setCloudSyncStatus('ERROR');
        setCloudSyncError(
          result.error ?? 'Gagal menyinkronkan data ke Supabase.'
        );
        return false;
      }

      lastSyncedMutationRef.current = Math.max(
        lastSyncedMutationRef.current,
        targetMutationVersion
      );
      setCloudLastSyncedAt(result.updatedAt ?? new Date().toISOString());
      setIsCloudReady(true);

      if (latestMutationRef.current <= targetMutationVersion) {
        setCloudSyncStatus('SYNCED');
      } else {
        setCloudSyncStatus('PENDING');
      }

      if (isManual) {
        setSnapshotNotice(
          `Sinkronisasi Cloud berhasil: ${stats.tickerCount} ticker, ${new Intl.NumberFormat('id-ID').format(stats.totalCandles)} candle OHLCV, dan ${stats.totalRealizations} catatan realisasi tersimpan di Supabase.`
        );
      }
      return true;
    },
    []
  );

  const initializeCloudForUser = useCallback(
    async (user: User) => {
      initializedUserIdRef.current = user.id;
      clearSyncDebounce();
      setIsCloudReady(false);
      setCloudSyncStatus('CHECKING');
      setCloudSyncError(null);
      setConflictState(null);
      setIsConflictModalOpen(false);

      const fetchRes = await fetchCloudWorkspace(user.id);
      if (initializedUserIdRef.current !== user.id) return;

      if (!fetchRes.ok) {
        setCloudSyncStatus('ERROR');
        setCloudSyncError(
          fetchRes.error ?? 'Gagal memeriksa workspace di Supabase.'
        );
        return;
      }

      const { snapshot: localSnapshot, stats: localStats } =
        buildSnapshotRef.current();

      // Case 1: Cloud has no workspace yet -> auto-upload local workspace as initial data
      if (!fetchRes.row || !fetchRes.validated?.ok) {
        setCloudSyncStatus('SYNCING');
        const upRes = await upsertCloudWorkspace(user.id, localSnapshot);
        if (initializedUserIdRef.current !== user.id) return;

        if (!upRes.ok) {
          setCloudSyncStatus('ERROR');
          setCloudSyncError(
            upRes.error ?? 'Gagal mengunggah workspace awal ke Supabase.'
          );
          return;
        }

        lastSyncedMutationRef.current = latestMutationRef.current;
        setCloudLastSyncedAt(upRes.updatedAt ?? new Date().toISOString());
        setCloudSyncStatus('SYNCED');
        setIsCloudReady(true);
        setSnapshotNotice(
          `Cloud Sync aktif (${user.email ?? 'Akun Anda'}): Workspace lokal (${localStats.tickerCount} ticker, ${new Intl.NumberFormat('id-ID').format(localStats.totalCandles)} candle OHLCV) berhasil diunggah sebagai data awal di Supabase.`
        );
        return;
      }

      // Case 2: Cloud already has data -> compare fingerprint with local
      const cloudFp = buildValidatedFingerprint(fetchRes.validated);
      const localFp = buildSnapshotFingerprint(localSnapshot);

      if (cloudFp && cloudFp === localFp) {
        lastSyncedMutationRef.current = latestMutationRef.current;
        setCloudLastSyncedAt(
          fetchRes.row.updated_at ??
            fetchRes.validated.metadata?.exportedAt ??
            new Date().toISOString()
        );
        setCloudSyncStatus('SYNCED');
        setIsCloudReady(true);
        return;
      }

      // Case 3: Cloud & Local differ -> check if local browser already has custom user data
      const localHasData = hasMeaningfulLocalData({
        tickers: localPresenceRef.current.tickers,
        activeHasLocalCache: localPresenceRef.current.hasLocalCache,
        activeRealizationsCount: localPresenceRef.current.realizationsCount,
      });

      if (localHasData) {
        setConflictState({
          userId: user.id,
          userEmail: user.email ?? '',
          cloudUpdatedAt: fetchRes.row.updated_at,
          cloudValidated: fetchRes.validated,
          localSnapshot,
          localStats,
        });
        setCloudSyncStatus('CONFLICT');
        setIsConflictModalOpen(true);
      } else {
        // Local is fresh/default -> auto-load from Cloud
        hydrateWorkspaceRef.current(fetchRes.validated, 'cloud');
        lastSyncedMutationRef.current = latestMutationRef.current;
        setCloudLastSyncedAt(
          fetchRes.row.updated_at ??
            fetchRes.validated.metadata?.exportedAt ??
            new Date().toISOString()
        );
        setCloudSyncStatus('SYNCED');
        setIsCloudReady(true);
      }
    },
    [clearSyncDebounce]
  );

  // Subscribe to Supabase Auth session changes (works seamlessly in local mode if unauthenticated)
  useEffect(() => {
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setAuthUser(nextUser);

      if (nextUser) {
        if (initializedUserIdRef.current !== nextUser.id) {
          void initializeCloudForUser(nextUser);
        }
      } else {
        initializedUserIdRef.current = null;
        clearSyncDebounce();
        setIsCloudReady(false);
        setCloudSyncStatus('LOCAL');
        setCloudLastSyncedAt(null);
        setCloudSyncError(null);
        setConflictState(null);
        setIsConflictModalOpen(false);
      }
    });

    return () => {
      subscription.unsubscribe();
      clearSyncDebounce();
    };
  }, [initializeCloudForUser, clearSyncDebounce]);

  // Debounced (1.5s) automatic Cloud upsert on any workspace data change after login
  useEffect(() => {
    if (!authUser || !isCloudReady) return;
    if (cloudMutationVersion <= lastSyncedMutationRef.current) return;

    setCloudSyncStatus('PENDING');
    clearSyncDebounce();

    const targetVersion = cloudMutationVersion;
    const userId = authUser.id;

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void performCloudUpsert(userId, targetVersion, false);
    }, CLOUD_SYNC_DEBOUNCE_MS);

    return () => {
      clearSyncDebounce();
    };
  }, [
    authUser,
    isCloudReady,
    cloudMutationVersion,
    clearSyncDebounce,
    performCloudUpsert,
  ]);

  const handleManualSyncCloud = useCallback(() => {
    if (!authUser) {
      setIsAuthModalOpen(true);
      return;
    }
    if (cloudSyncStatus === 'CONFLICT') {
      setIsConflictModalOpen(true);
      return;
    }
    clearSyncDebounce();
    void performCloudUpsert(authUser.id, latestMutationRef.current, true);
  }, [authUser, cloudSyncStatus, clearSyncDebounce, performCloudUpsert]);

  const handleChooseCloudWorkspace = useCallback(() => {
    if (!conflictState) return;
    hydrateWorkspaceRef.current(conflictState.cloudValidated, 'cloud');
    lastSyncedMutationRef.current = latestMutationRef.current;
    setCloudLastSyncedAt(
      conflictState.cloudUpdatedAt ?? new Date().toISOString()
    );
    setConflictState(null);
    setIsConflictModalOpen(false);
    setCloudSyncStatus('SYNCED');
    setIsCloudReady(true);
  }, [conflictState]);

  const handleChooseLocalWorkspace = useCallback(async () => {
    if (!conflictState) return;
    setIsConflictResolving(true);
    const ok = await performCloudUpsert(
      conflictState.userId,
      latestMutationRef.current,
      false
    );
    setIsConflictResolving(false);
    if (ok) {
      setConflictState(null);
      setIsConflictModalOpen(false);
      setSnapshotNotice(
        'Data lokal dipertahankan dan berhasil diunggah sebagai acuan Cloud Sync di Supabase.'
      );
    } else {
      setIsConflictModalOpen(false);
    }
  }, [conflictState, performCloudUpsert]);

  const handleLogout = useCallback(async () => {
    clearSyncDebounce();
    initializedUserIdRef.current = null;
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAuthUser(null);
    setIsCloudReady(false);
    setCloudSyncStatus('LOCAL');
    setCloudLastSyncedAt(null);
    setCloudSyncError(null);
    setConflictState(null);
    setIsConflictModalOpen(false);
    setSnapshotNotice(
      'Logout berhasil. Aplikasi kembali ke mode lokal (data Anda tetap tersimpan di localStorage).'
    );
  }, [clearSyncDebounce]);

  const latestCandle =
    enrichedAll.length > 0 ? enrichedAll[enrichedAll.length - 1] : null;
  const lastDate = latestCandle ? latestCandle.dateDisplay : null;
  const lastClosePrice = latestCandle ? latestCandle.close : 0;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex flex-col">
      <Header
        activeTab={activeTab}
        realizationCount={totalOpenRealizations}
        onSelectDashboard={handleSelectDashboard}
        onSelectTerminalSection={handleSelectTerminalSection}
        onSelectRealisasi={handleSelectRealisasi}
        onOpenImport={() => setIsImportOpen(true)}
        onOpenLiteracy={() => handleOpenLiteracy()}
        onExportJson={handleExportWorkspaceJson}
        onOpenJsonImport={() => setIsJsonImportOpen(true)}
        userEmail={authUser?.email ?? null}
        cloudSyncStatus={cloudSyncStatus}
        cloudLastSyncedAt={cloudLastSyncedAt}
        cloudSyncError={cloudSyncError}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        onManualSyncCloud={handleManualSyncCloud}
        onOpenConflictModal={() => setIsConflictModalOpen(true)}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Compact Mobile / Tablet Workspace Tab Bar (visible < xl where top nav collapses) */}
        <div className="flex xl:hidden items-center gap-1 p-1 bg-[#111826] border border-[#1E293B] rounded-lg">
          <button
            type="button"
            onClick={handleSelectDashboard}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'DASHBOARD'
                ? 'bg-[#1E293B] text-[#38BDF8]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('TERMINAL')}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'TERMINAL'
                ? 'bg-[#1E293B] text-[#38BDF8]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Terminal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('REALISASI')}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'REALISASI'
                ? 'bg-[#1E293B] text-[#38BDF8]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Realisasi
            {totalOpenRealizations > 0 ? ` (${totalOpenRealizations})` : ''}
          </button>
          <button
            type="button"
            onClick={() => handleOpenLiteracy()}
            className="px-2.5 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Literasi
          </button>
        </div>

        {/* Multi-Ticker Quick Switcher Bar (Max 5 Tickers, BBCA Default) */}
        <TickerSwitcherBar
          tickers={tickers}
          activeSymbol={activeTicker.symbol}
          onSelectTicker={handleSelectTicker}
          onOpenAddModal={() => setIsManageTickerOpen(true)}
          onRemoveTicker={handleRemoveTicker}
        />

        {/* Concise JSON Export / Import Notification Banner */}
        {snapshotNotice && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-lg bg-[#0D1E1A] border border-[#10B981]/40 flex items-center justify-between gap-3 text-xs text-[#A7F3D0]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              <span className="leading-relaxed">{snapshotNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setSnapshotNotice(null)}
              aria-label="Tutup notifikasi"
              className="p-1 text-[#6EE7B7] hover:text-[#F8FAFC] rounded cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'DASHBOARD' ? (
          <DashboardSummary
            overview={dashboardOverview}
            capital={capital}
            buyFeePercent={buyFeePercent}
            sellFeePercent={sellFeePercent}
            isCustomOrder={isCustomTickerOrder}
            onOpenTickerTerminal={handleOpenTickerTerminal}
            onOpenTickerRealisasi={handleOpenTickerRealisasi}
            onLoadSampleForTicker={handleLoadSampleForTicker}
            onOpenAddTicker={() => setIsManageTickerOpen(true)}
            onReorderTickers={handleReorderTickers}
            onResetTickerOrder={handleResetTickerOrder}
            onStepTickerLastPrice={handleStepTickerLastPrice}
            onOpenQuickPasteForTicker={(sym) => setQuickPasteModalSymbol(sym)}
          />
        ) : (
          <>
            {/* Compact Active Ticker Snapshot Strip + LocalStorage & CSV Backup Controls */}
            <TickerStrip
              ticker={activeTicker}
              candles={enrichedAll}
              parseInfo={parseResult}
              dataSourceLabel={dataSourceLabel}
              lastSavedAtIso={lastSavedAtIso}
              hasLocalCache={hasLocalCache}
              onLoadSample={handleLoadActiveSample}
              onDownloadLatestCsv={handleDownloadLatestCsv}
              onResetCache={handleResetCache}
            />

            {/* Fast Intraday / Daily Live Price Input & Quick Paste Investing.com Bar */}
            <LivePriceBar
              key={activeTicker.symbol}
              symbol={activeTicker.symbol}
              candles={parseResult.candles}
              onUpsertCandle={handleUpsertCandle}
              onQuickPasteInvesting={handleQuickPasteInvesting}
            />

            {activeTab === 'REALISASI' ? (
              <RealizationPanel
                key={activeTicker.symbol}
                symbol={activeTicker.symbol}
                entries={realizations}
                onAddEntry={handleAddRealization}
                onUpdateEntry={handleUpdateRealization}
                onDeleteEntry={handleDeleteRealization}
                lastPrice={lastClosePrice}
                lastActiveDate={lastDate}
                capital={capital}
                buyFeePercent={buyFeePercent}
                sellFeePercent={sellFeePercent}
                lotSize={activeTicker.lotSize}
                tradePlan={tradePlan}
                sizing={positionSizing}
              />
            ) : (
              <>
                {/* Core Terminal Workspace: Chart (8 cols) + Risk-First Execution Panel (4 cols) */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-8 min-w-0">
                    <TradingChart
                      symbol={activeTicker.symbol}
                      candles={activeCandles}
                      allCandles={enrichedAll}
                      timeRange={timeRange}
                      onTimeRangeChange={handleTimeRangeChange}
                      toggles={toggles}
                      onUpdateToggles={handleUpdateToggles}
                      fibo={fibonacci}
                      fiboConfig={fiboConfig}
                      onUpdateFiboConfig={handleUpdateFiboConfig}
                      tradePlan={tradePlan}
                      detectedPatterns={detectedPatterns}
                      onOpenLiteracy={handleOpenLiteracy}
                      onLoadSample={handleLoadActiveSample}
                      onOpenImport={() => setIsImportOpen(true)}
                    />
                  </div>

                  <div className="xl:col-span-4 min-w-0">
                    <ExecutionPanel
                      symbol={activeTicker.symbol}
                      tradePlan={tradePlan}
                      sizing={positionSizing}
                      capital={capital}
                      riskPercent={riskPercent}
                      buyFeePercent={buyFeePercent}
                      sellFeePercent={sellFeePercent}
                      onCapitalChange={handleCapitalChange}
                      onRiskPercentChange={handleRiskPercentChange}
                      onBuyFeePercentChange={handleBuyFeePercentChange}
                      onSellFeePercentChange={handleSellFeePercentChange}
                      overrides={overrides}
                      onUpdateOverrides={setOverrides}
                      onResetOverrides={() => setOverrides({})}
                    />
                  </div>
                </div>

                {/* Objective Technical Signal Summary & Candlestick Pattern Detection */}
                <TechnicalSummary
                  symbol={activeTicker.symbol}
                  summary={technicalSummary}
                  recommendation={tradePlan?.recommendation ?? null}
                  lastDate={lastDate}
                  detectedPatterns={detectedPatterns}
                  buyFeePercent={buyFeePercent}
                  sellFeePercent={sellFeePercent}
                  onOpenLiteracy={handleOpenLiteracy}
                />

                {/* Cleaned Chronological Data Preview Table */}
                <CleanDataTable
                  symbol={activeTicker.symbol}
                  candles={enrichedAll}
                  parseResult={parseResult}
                />
              </>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#1E293B] mt-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>Scalping Desk BEI · Analisis Teknikal Harian (Maks. 5 Ticker)</span>
          <span>Murni teknikal OHLCV &amp; manajemen risiko · Data tersimpan per ticker</span>
        </div>
      </footer>

      <ManageTickerModal
        isOpen={isManageTickerOpen}
        onClose={() => setIsManageTickerOpen(false)}
        tickers={tickers}
        onAddTicker={handleAddTicker}
        onReplaceTicker={handleReplaceTicker}
        onRemoveTicker={handleRemoveTicker}
      />

      <DataImportModal
        symbol={activeTicker.symbol}
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onParseText={handleParseText}
        onLoadSample={handleLoadActiveSample}
        lastParseResult={parseResult}
      />

      <JsonImportModal
        isOpen={isJsonImportOpen}
        onClose={() => setIsJsonImportOpen(false)}
        onExportJson={handleExportWorkspaceJson}
        onConfirmImport={handleImportWorkspaceJson}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

      <CloudConflictModal
        isOpen={isConflictModalOpen}
        userEmail={conflictState?.userEmail ?? authUser?.email ?? ''}
        cloudUpdatedAt={conflictState?.cloudUpdatedAt ?? null}
        cloudValidated={conflictState?.cloudValidated ?? null}
        localSnapshot={conflictState?.localSnapshot ?? null}
        localStats={conflictState?.localStats ?? null}
        isProcessing={isConflictResolving}
        onChooseCloud={handleChooseCloudWorkspace}
        onChooseLocal={handleChooseLocalWorkspace}
      />

      <QuickPasteInvestingModal
        isOpen={quickPasteModalSymbol !== null}
        tickers={tickers}
        initialSymbol={quickPasteModalSymbol ?? activeTicker.symbol}
        onClose={() => setQuickPasteModalSymbol(null)}
        onApplyQuickPaste={handleQuickPasteInvesting}
      />

      <CandlestickLiteracyDrawer
        symbol={activeTicker.symbol}
        isOpen={isLiteracyOpen}
        onClose={() => setIsLiteracyOpen(false)}
        detectedPatterns={detectedPatterns}
        initialFocusId={focusedPatternId}
        buyFeePercent={buyFeePercent}
        sellFeePercent={sellFeePercent}
      />

      {/* Floating Concise Toast Notification (Quick Paste & Instant Updates) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl bg-[#0D231D]/95 backdrop-blur-sm border border-[#10B981]/50 shadow-2xl flex items-center gap-2.5 text-xs text-[#A7F3D0]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          <span className="font-medium leading-relaxed">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Tutup toast"
            className="p-1 text-[#6EE7B7] hover:text-[#F8FAFC] rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
