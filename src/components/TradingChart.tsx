import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  Database,
  Minus,
  Plus,
  RotateCcw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  formatIdr,
  formatPercent,
  formatPrice,
  formatVolumeCompact,
  snapToBeiTick,
  stepBeiTicks,
} from '../engine/beiTick';
import {
  DetectedCandlestickPattern,
  PatternId,
} from '../engine/candlestickPatterns';
import {
  computeCustomMovingAverages,
  computeHistoricalAverageAtr,
  getAtrCondition,
  getRsiCondition,
} from '../engine/indicators';
import { parsePriceField } from '../engine/parser';
import {
  EnrichedCandle,
  FibonacciAnalysis,
  FibonacciConfig,
  IndicatorToggles,
  TimeRange,
  TradePlan,
} from '../types/trading';

interface TradingChartProps {
  symbol: string;
  candles: EnrichedCandle[];
  allCandles: EnrichedCandle[];
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  toggles: IndicatorToggles;
  onUpdateToggles: (next: IndicatorToggles) => void;
  fibo: FibonacciAnalysis | null;
  fiboConfig: FibonacciConfig;
  onUpdateFiboConfig: (next: FibonacciConfig) => void;
  tradePlan: TradePlan | null;
  detectedPatterns: DetectedCandlestickPattern[];
  onOpenLiteracy: (focusId?: PatternId) => void;
  onLoadSample?: () => void;
  onOpenImport?: () => void;
}

type ConfigPanelKey = 'EMA' | 'MA' | 'FIBO' | null;
type CandlePriceField = 'high' | 'low' | 'close';

const TIME_RANGES: Array<{ key: TimeRange; label: string }> = [
  { key: '1B', label: '1B' },
  { key: '3B', label: '3B' },
  { key: '6B', label: '6B' },
  { key: 'YTD', label: 'YTD' },
  { key: 'ALL', label: 'Semua' },
];

const EMA_PRESETS = [5, 9, 13, 20, 34, 50];
const MA_PRESETS = [10, 20, 50, 100, 200];

const EMA_COLORS = [
  '#38BDF8', // sky
  '#F59E0B', // amber
  '#22D3EE', // cyan
  '#FB7185', // rose
  '#34D399', // emerald
  '#FACC15', // yellow
  '#F472B6', // pink
];

const MA_COLORS = [
  '#A78BFA', // violet
  '#2DD4BF', // teal
  '#FB923C', // orange
  '#C084FC', // purple
  '#818CF8', // indigo
  '#60A5FA', // blue
  '#E879F9', // fuchsia
];

function getEmaColor(idx: number): string {
  return EMA_COLORS[idx % EMA_COLORS.length];
}

function getMaColor(idx: number): string {
  return MA_COLORS[idx % MA_COLORS.length];
}

export function TradingChart({
  symbol,
  candles,
  allCandles,
  timeRange,
  onTimeRangeChange,
  toggles,
  onUpdateToggles,
  fibo,
  fiboConfig,
  onUpdateFiboConfig,
  tradePlan,
  detectedPatterns,
  onOpenLiteracy,
  onLoadSample,
  onOpenImport,
}: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState(860);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverY, setHoverY] = useState<number | null>(null);

  // Zoom state
  const [zoomCount, setZoomCount] = useState<number | null>(null);
  const [panOffset, setPanOffset] = useState(0);

  // Inline indicator config strip state
  const [openConfig, setOpenConfig] = useState<ConfigPanelKey>(null);
  const [customEmaInput, setCustomEmaInput] = useState('');
  const [customMaInput, setCustomMaInput] = useState('');
  const [periodError, setPeriodError] = useState<string | null>(null);

  // Manual Fibonacci form draft inputs
  const [fibo0PriceStr, setFibo0PriceStr] = useState('');
  const [fibo1PriceStr, setFibo1PriceStr] = useState('');
  const [fibo0Field, setFibo0Field] = useState<CandlePriceField>('high');
  const [fibo1Field, setFibo1Field] = useState<CandlePriceField>('low');
  const [fiboError, setFiboError] = useState<string | null>(null);

  // Sync manual Fibo draft inputs when switching ticker or fiboConfig changes externally
  useEffect(() => {
    if (fiboConfig.mode === 'MANUAL') {
      if (fiboConfig.point0Price !== null) {
        setFibo0PriceStr(formatPrice(fiboConfig.point0Price));
      }
      if (fiboConfig.point1Price !== null) {
        setFibo1PriceStr(formatPrice(fiboConfig.point1Price));
      }
    } else if (fibo) {
      setFibo0PriceStr(formatPrice(fibo.point0Price));
      setFibo1PriceStr(formatPrice(fibo.point1Price));
    }
    setFiboError(null);
  }, [symbol, fiboConfig.mode, fiboConfig.point0Price, fiboConfig.point1Price, fibo]);

  // Reset zoom/pan when timeRange or dataset changes
  useEffect(() => {
    setZoomCount(null);
    setPanOffset(0);
    setHoverIdx(null);
  }, [timeRange, candles.length, symbol]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 240) {
        setChartWidth(Math.floor(w));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute custom EMA & MA series over FULL chronological history
  const maSeries = useMemo(
    () =>
      computeCustomMovingAverages(
        allCandles,
        toggles.emaEnabled ? toggles.emaPeriods : [],
        toggles.maEnabled ? toggles.maPeriods : []
      ),
    [allCandles, toggles.emaEnabled, toggles.emaPeriods, toggles.maEnabled, toggles.maPeriods]
  );

  // Historical average ATR(14) across full dataset for objective volatility comparison
  const historicalAvgAtr = useMemo(
    () => computeHistoricalAverageAtr(allCandles),
    [allCandles]
  );

  const visibleCandles = useMemo(() => {
    if (candles.length === 0) return [];
    const count = zoomCount
      ? Math.min(candles.length, Math.max(12, zoomCount))
      : candles.length;
    const maxOffset = Math.max(0, candles.length - count);
    const safeOffset = Math.min(Math.max(0, panOffset), maxOffset);
    const end = candles.length - safeOffset;
    const start = Math.max(0, end - count);
    return candles.slice(start, end);
  }, [candles, zoomCount, panOffset]);

  // Reverse list of active candles for convenient newest-first date dropdown in Manual Fibonacci
  const candleOptionsNewestFirst = useMemo(
    () => [...candles].reverse(),
    [candles]
  );

  const handleZoomIn = () => {
    if (candles.length <= 15) return;
    const current = zoomCount ?? candles.length;
    const next = Math.max(15, Math.round(current * 0.72));
    setZoomCount(next);
  };

  const handleZoomOut = () => {
    if (!zoomCount) return;
    const next = Math.round(zoomCount * 1.38);
    if (next >= candles.length) {
      setZoomCount(null);
      setPanOffset(0);
    } else {
      setZoomCount(next);
    }
  };

  const handleResetZoom = () => {
    setZoomCount(null);
    setPanOffset(0);
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (candles.length <= 15) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && zoomCount) {
      const step = Math.max(1, Math.round(zoomCount * 0.08));
      setPanOffset((prev) =>
        Math.min(
          Math.max(0, candles.length - zoomCount),
          Math.max(0, prev + (e.deltaX < 0 ? step : -step))
        )
      );
    } else if (e.ctrlKey || e.metaKey || e.shiftKey) {
      e.preventDefault();
      if (e.deltaY < 0) handleZoomIn();
      else handleZoomOut();
    }
  };

  /* ---------- EMA / MA Period Handlers ---------- */
  const toggleEmaEnabled = () => {
    const nextEnabled = !toggles.emaEnabled;
    const nextPeriods =
      nextEnabled && toggles.emaPeriods.length === 0 ? [5, 20] : toggles.emaPeriods;
    onUpdateToggles({
      ...toggles,
      emaEnabled: nextEnabled,
      emaPeriods: nextPeriods,
    });
  };

  const toggleMaEnabled = () => {
    const nextEnabled = !toggles.maEnabled;
    const nextPeriods =
      nextEnabled && toggles.maPeriods.length === 0 ? [50] : toggles.maPeriods;
    onUpdateToggles({
      ...toggles,
      maEnabled: nextEnabled,
      maPeriods: nextPeriods,
    });
  };

  const togglePeriodPreset = (kind: 'EMA' | 'MA', period: number) => {
    setPeriodError(null);
    if (kind === 'EMA') {
      const exists = toggles.emaPeriods.includes(period);
      const next = exists
        ? toggles.emaPeriods.filter((p) => p !== period)
        : [...toggles.emaPeriods, period].sort((a, b) => a - b);
      onUpdateToggles({
        ...toggles,
        emaEnabled: next.length > 0,
        emaPeriods: next,
      });
    } else {
      const exists = toggles.maPeriods.includes(period);
      const next = exists
        ? toggles.maPeriods.filter((p) => p !== period)
        : [...toggles.maPeriods, period].sort((a, b) => a - b);
      onUpdateToggles({
        ...toggles,
        maEnabled: next.length > 0,
        maPeriods: next,
      });
    }
  };

  const handleAddCustomPeriod = (kind: 'EMA' | 'MA', e: React.FormEvent) => {
    e.preventDefault();
    setPeriodError(null);
    const raw = kind === 'EMA' ? customEmaInput : customMaInput;
    const parsed = parseInt(raw.trim(), 10);
    if (!Number.isInteger(parsed) || parsed < 2 || parsed > 500) {
      setPeriodError('Masukkan angka periode bulat antara 2 sampai 500 (misal: 8, 21, 144).');
      return;
    }

    if (kind === 'EMA') {
      const next = Array.from(new Set([...toggles.emaPeriods, parsed])).sort(
        (a, b) => a - b
      );
      onUpdateToggles({ ...toggles, emaEnabled: true, emaPeriods: next });
      setCustomEmaInput('');
    } else {
      const next = Array.from(new Set([...toggles.maPeriods, parsed])).sort(
        (a, b) => a - b
      );
      onUpdateToggles({ ...toggles, maEnabled: true, maPeriods: next });
      setCustomMaInput('');
    }
  };

  /* ---------- Fibonacci Auto / Manual Handlers ---------- */
  const switchFiboMode = (mode: 'AUTO' | 'MANUAL') => {
    setFiboError(null);
    if (mode === 'AUTO') {
      onUpdateFiboConfig({
        mode: 'AUTO',
        point0Price: null,
        point0Date: null,
        point1Price: null,
        point1Date: null,
      });
    } else {
      const seed0 = fiboConfig.point0Price ?? fibo?.point0Price ?? candles[candles.length - 1]?.high ?? null;
      const seed1 = fiboConfig.point1Price ?? fibo?.point1Price ?? candles[0]?.low ?? null;
      const seed0Date = fiboConfig.point0Date ?? fibo?.point0Date ?? null;
      const seed1Date = fiboConfig.point1Date ?? fibo?.point1Date ?? null;

      if (!toggles.fibonacci) {
        onUpdateToggles({ ...toggles, fibonacci: true });
      }
      onUpdateFiboConfig({
        mode: 'MANUAL',
        point0Price: seed0,
        point0Date: seed0Date,
        point1Price: seed1,
        point1Date: seed1Date,
      });
    }
  };

  const applyManualFiboPrices = (
    rawP0: string,
    rawP1: string,
    date0: string | null | undefined,
    date1: string | null | undefined
  ) => {
    setFiboError(null);
    const p0 = parsePriceField(rawP0);
    const p1 = parsePriceField(rawP1);
    if (!Number.isFinite(p0) || p0 <= 0 || !Number.isFinite(p1) || p1 <= 0) {
      setFiboError('Harga Fibo 0 dan Fibo 1 wajib berupa angka positif yang valid.');
      return;
    }
    const snapped0 = snapToBeiTick(p0, 'nearest');
    const snapped1 = snapToBeiTick(p1, 'nearest');
    if (snapped0 === snapped1) {
      setFiboError('Titik Fibo 0 (0.000) dan Fibo 1 (1.000) tidak boleh memiliki harga yang sama.');
      return;
    }
    if (!toggles.fibonacci) {
      onUpdateToggles({ ...toggles, fibonacci: true });
    }
    onUpdateFiboConfig({
      mode: 'MANUAL',
      point0Price: snapped0,
      point0Date: date0 ?? 'Manual',
      point1Price: snapped1,
      point1Date: date1 ?? 'Manual',
    });
  };

  const handleStepManualFibo = (which: 0 | 1, steps: number) => {
    const currentStr = which === 0 ? fibo0PriceStr : fibo1PriceStr;
    const raw = parsePriceField(currentStr);
    const fallback =
      which === 0
        ? fibo?.point0Price ?? candles[candles.length - 1]?.high ?? 5000
        : fibo?.point1Price ?? candles[0]?.low ?? 5000;
    const base = Number.isFinite(raw) && raw > 0 ? raw : fallback;
    const next = stepBeiTicks(base, steps);
    const nextStr = formatPrice(next);
    if (which === 0) {
      setFibo0PriceStr(nextStr);
      applyManualFiboPrices(nextStr, fibo1PriceStr, 'Manual', fiboConfig.point1Date);
    } else {
      setFibo1PriceStr(nextStr);
      applyManualFiboPrices(fibo0PriceStr, nextStr, fiboConfig.point0Date, 'Manual');
    }
  };

  const handlePickCandleForFibo = (
    which: 0 | 1,
    dateIso: string,
    field: CandlePriceField
  ) => {
    const c = candles.find((item) => item.dateIso === dateIso);
    if (!c) return;
    const price = snapToBeiTick(c[field], 'nearest');
    const fieldTag = field === 'high' ? 'H' : field === 'low' ? 'L' : 'C';
    const labelDate = `${c.dateDisplay} (${fieldTag})`;
    const nextStr = formatPrice(price);

    if (which === 0) {
      setFibo0PriceStr(nextStr);
      applyManualFiboPrices(nextStr, fibo1PriceStr, labelDate, fiboConfig.point1Date);
    } else {
      setFibo1PriceStr(nextStr);
      applyManualFiboPrices(fibo0PriceStr, nextStr, fiboConfig.point0Date, labelDate);
    }
  };

  const handleSwapFiboAnchors = () => {
    const cur0 = fiboConfig.point0Price ?? fibo?.point0Price ?? null;
    const cur1 = fiboConfig.point1Price ?? fibo?.point1Price ?? null;
    if (cur0 === null || cur1 === null) return;
    onUpdateFiboConfig({
      mode: 'MANUAL',
      point0Price: cur1,
      point0Date: fiboConfig.point1Date ?? fibo?.point1Date ?? 'Manual',
      point1Price: cur0,
      point1Date: fiboConfig.point0Date ?? fibo?.point0Date ?? 'Manual',
    });
  };

  // Layout geometry
  const padLeft = 12;
  const padRight = 76;
  const plotWidth = Math.max(200, chartWidth - padLeft - padRight);

  const priceTop = 16;
  const priceHeight = 320;
  const volGap = 14;
  const volTop = priceTop + priceHeight + volGap;
  const volHeight = 76;

  const rsiGap = toggles.rsi14 ? 22 : 0;
  const rsiTop = volTop + volHeight + rsiGap;
  const rsiHeight = toggles.rsi14 ? 96 : 0;

  const atrGap = toggles.atr14 ? 22 : 0;
  const atrTop = rsiTop + rsiHeight + atrGap;
  const atrHeight = toggles.atr14 ? 88 : 0;

  const xAxisHeight = 28;
  const totalHeight = atrTop + atrHeight + xAxisHeight;

  // Price domain calculation (includes candles, active custom EMAs/MAs, manual Fibo 0/1, execution levels)
  const { minPrice, maxPrice, maxVol, maxAtr } = useMemo(() => {
    if (visibleCandles.length === 0) {
      return { minPrice: 0, maxPrice: 100, maxVol: 1, maxAtr: 1 };
    }
    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 0;
    let maxA = historicalAvgAtr ?? 0;

    for (const c of visibleCandles) {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxV) maxV = c.volume;
      if (c.atr14 !== null && c.atr14 > maxA) maxA = c.atr14;

      if (toggles.emaEnabled) {
        for (const p of toggles.emaPeriods) {
          const val = maSeries.ema[p]?.[c.index] ?? null;
          if (val !== null) {
            minP = Math.min(minP, val);
            maxP = Math.max(maxP, val);
          }
        }
      }
      if (toggles.maEnabled) {
        for (const p of toggles.maPeriods) {
          const val = maSeries.ma[p]?.[c.index] ?? null;
          if (val !== null) {
            minP = Math.min(minP, val);
            maxP = Math.max(maxP, val);
          }
        }
      }
    }

    if (toggles.fibonacci && fibo && fibo.mode === 'MANUAL') {
      minP = Math.min(minP, fibo.swingLow);
      maxP = Math.max(maxP, fibo.swingHigh);
    }

    if (toggles.executionLevels && tradePlan) {
      minP = Math.min(minP, tradePlan.cutLoss.price);
      maxP = Math.max(maxP, tradePlan.takeProfit.tp2.price);
    }

    const span = Math.max(25, maxP - minP);
    return {
      minPrice: minP - span * 0.07,
      maxPrice: maxP + span * 0.07,
      maxVol: Math.max(1, maxV),
      maxAtr: Math.max(1, maxA * 1.18),
    };
  }, [visibleCandles, toggles, maSeries, fibo, tradePlan, historicalAvgAtr]);

  const stepX = visibleCandles.length > 0 ? plotWidth / visibleCandles.length : plotWidth;
  const candleWidth = Math.max(2, Math.min(14, stepX * 0.66));

  const xOf = (i: number) => padLeft + i * stepX + stepX / 2;
  const yOfPrice = (p: number) =>
    priceTop + ((maxPrice - p) / Math.max(1, maxPrice - minPrice)) * priceHeight;
  const yOfVol = (v: number) => volTop + volHeight - (v / maxVol) * (volHeight - 6);
  const yOfRsi = (r: number) => rsiTop + 18 + ((100 - r) / 100) * (rsiHeight - 20);
  const yOfAtr = (a: number) => atrTop + atrHeight - (a / maxAtr) * (atrHeight - 22);

  const priceFromY = (y: number) =>
    maxPrice - ((y - priceTop) / priceHeight) * (maxPrice - minPrice);

  const buildPath = (
    extractor: (c: EnrichedCandle) => number | null,
    yFn: (v: number) => number
  ) => {
    let d = '';
    let started = false;
    for (let i = 0; i < visibleCandles.length; i++) {
      const val = extractor(visibleCandles[i]);
      if (val === null || !Number.isFinite(val)) {
        started = false;
        continue;
      }
      const x = xOf(i).toFixed(1);
      const y = yFn(val).toFixed(1);
      d += started ? ` L ${x} ${y}` : ` M ${x} ${y}`;
      started = true;
    }
    return d;
  };

  const emaLines = useMemo(() => {
    if (!toggles.emaEnabled) return [];
    return toggles.emaPeriods.map((period, idx) => ({
      period,
      color: getEmaColor(idx),
      path: buildPath((c) => maSeries.ema[period]?.[c.index] ?? null, yOfPrice),
    }));
  }, [visibleCandles, toggles.emaEnabled, toggles.emaPeriods, maSeries, minPrice, maxPrice, plotWidth]);

  const maLines = useMemo(() => {
    if (!toggles.maEnabled) return [];
    return toggles.maPeriods.map((period, idx) => ({
      period,
      color: getMaColor(idx),
      path: buildPath((c) => maSeries.ma[period]?.[c.index] ?? null, yOfPrice),
    }));
  }, [visibleCandles, toggles.maEnabled, toggles.maPeriods, maSeries, minPrice, maxPrice, plotWidth]);

  const rsiPath = useMemo(
    () => (toggles.rsi14 ? buildPath((c) => c.rsi14, yOfRsi) : ''),
    [visibleCandles, toggles.rsi14, rsiTop, plotWidth]
  );

  const atrPath = useMemo(
    () => (toggles.atr14 ? buildPath((c) => c.atr14, yOfAtr) : ''),
    [visibleCandles, toggles.atr14, atrTop, maxAtr, plotWidth]
  );

  // Y-axis price ticks
  const priceTicks = useMemo(() => {
    const count = 5;
    const arr: number[] = [];
    const span = maxPrice - minPrice;
    for (let i = 0; i <= count; i++) {
      arr.push(minPrice + (span * i) / count);
    }
    return arr;
  }, [minPrice, maxPrice]);

  // X-axis date labels
  const xTicks = useMemo(() => {
    if (visibleCandles.length === 0) return [];
    const targetTicks = Math.min(7, Math.max(3, Math.floor(plotWidth / 120)));
    const indices: number[] = [];
    for (let i = 0; i < targetTicks; i++) {
      const idx = Math.round((i / Math.max(1, targetTicks - 1)) * (visibleCandles.length - 1));
      if (!indices.includes(idx)) indices.push(idx);
    }
    return indices;
  }, [visibleCandles, plotWidth]);

  const activeCandle =
    hoverIdx !== null && visibleCandles[hoverIdx]
      ? visibleCandles[hoverIdx]
      : visibleCandles[visibleCandles.length - 1] ?? null;

  const activeRsiCond = getRsiCondition(activeCandle?.rsi14);
  const activeAtrCond = getAtrCondition(activeCandle?.atr14, historicalAvgAtr);

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (visibleCandles.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (x < padLeft || x > padLeft + plotWidth) {
      setHoverIdx(null);
      setHoverY(null);
      return;
    }

    const idx = Math.min(
      visibleCandles.length - 1,
      Math.max(0, Math.floor((x - padLeft) / stepX))
    );
    setHoverIdx(idx);
    setHoverY(y >= priceTop && y <= priceTop + priceHeight ? y : null);
  };

  if (candles.length === 0) {
    return (
      <div
        id="grafik"
        className="bg-[#111826] border border-[#1E293B] rounded-xl p-8 text-center space-y-4"
      >
        <p className="text-sm text-[#CBD5E1]">
          Belum ada data historis <span className="font-mono font-bold text-[#F8FAFC]">{symbol}</span> yang dimuat.
        </p>
        <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
          Impor file CSV / copy-paste data historis harian {symbol}, atau muat data sampel untuk langsung menguji grafik, indikator, dan rencana eksekusi tanpa mengganggu data ticker lain.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {onLoadSample && (
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] rounded-lg transition-colors cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Load Sample Data {symbol}</span>
            </button>
          )}
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#E2E8F0] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Impor CSV / Teks {symbol}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const emaSummaryLabel =
    toggles.emaPeriods.length <= 2
      ? toggles.emaPeriods.join(', ')
      : `${toggles.emaPeriods.length} garis`;

  const maSummaryLabel =
    toggles.maPeriods.length <= 2
      ? toggles.maPeriods.join(', ')
      : `${toggles.maPeriods.length} garis`;

  return (
    <section
      id="grafik"
      className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden flex flex-col"
    >
      {/* Top Toolbar: Range & Unified Indicator Controls */}
      <div className="px-4 py-3 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        {/* Time Range Segmented Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center p-1 bg-[#0B0F17] border border-[#1E293B] rounded-lg">
            {TIME_RANGES.map((r) => {
              const active = timeRange === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => onTimeRangeChange(r.key)}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1E293B] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-[#64748B] font-mono tabular-nums hidden sm:inline">
            {allCandles.length} hari histori
          </span>
        </div>

        {/* Unified Indicator Controls (EMA, MA, Fibonacci, CL/Buy/TP, RSI 14, ATR 14) + Zoom */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Unified EMA Split Control */}
          <div
            className={`inline-flex items-center rounded-md border transition-colors ${
              toggles.emaEnabled
                ? 'bg-[#172133] border-[#334155] text-[#F8FAFC]'
                : 'bg-transparent border-[#1E293B] text-[#64748B]'
            }`}
          >
            <button
              type="button"
              onClick={toggleEmaEnabled}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer hover:text-[#F8FAFC]"
              title="Aktifkan / Nonaktifkan EMA"
            >
              <span
                className="w-2.5 h-0.5 rounded-full shrink-0"
                style={{ backgroundColor: toggles.emaEnabled ? '#38BDF8' : '#475569' }}
              />
              <span>
                EMA{toggles.emaPeriods.length > 0 ? ` (${emaSummaryLabel})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPeriodError(null);
                setOpenConfig((prev) => (prev === 'EMA' ? null : 'EMA'));
              }}
              aria-label="Atur periode EMA"
              title="Atur periode EMA (preset & custom)"
              className={`px-1.5 py-1 border-l border-[#1E293B] hover:text-[#38BDF8] transition-colors cursor-pointer ${
                openConfig === 'EMA' ? 'text-[#38BDF8]' : 'text-[#94A3B8]'
              }`}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openConfig === 'EMA' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Unified MA (SMA) Split Control */}
          <div
            className={`inline-flex items-center rounded-md border transition-colors ${
              toggles.maEnabled
                ? 'bg-[#172133] border-[#334155] text-[#F8FAFC]'
                : 'bg-transparent border-[#1E293B] text-[#64748B]'
            }`}
          >
            <button
              type="button"
              onClick={toggleMaEnabled}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer hover:text-[#F8FAFC]"
              title="Aktifkan / Nonaktifkan MA (SMA)"
            >
              <span
                className="w-2.5 h-0.5 shrink-0 border-t-2 border-dashed"
                style={{ borderColor: toggles.maEnabled ? '#A78BFA' : '#475569' }}
              />
              <span>
                MA{toggles.maPeriods.length > 0 ? ` (${maSummaryLabel})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPeriodError(null);
                setOpenConfig((prev) => (prev === 'MA' ? null : 'MA'));
              }}
              aria-label="Atur periode MA"
              title="Atur periode MA / SMA (preset & custom)"
              className={`px-1.5 py-1 border-l border-[#1E293B] hover:text-[#A78BFA] transition-colors cursor-pointer ${
                openConfig === 'MA' ? 'text-[#A78BFA]' : 'text-[#94A3B8]'
              }`}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openConfig === 'MA' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Fibonacci Auto / Manual Split Control */}
          <div
            className={`inline-flex items-center rounded-md border transition-colors ${
              toggles.fibonacci
                ? 'bg-[#172133] border-[#334155] text-[#F8FAFC]'
                : 'bg-transparent border-[#1E293B] text-[#64748B]'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                onUpdateToggles({ ...toggles, fibonacci: !toggles.fibonacci })
              }
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer hover:text-[#F8FAFC]"
              title="Aktifkan / Nonaktifkan Fibonacci"
            >
              <span
                className="w-2 h-0.5 rounded-full shrink-0"
                style={{
                  backgroundColor: toggles.fibonacci
                    ? fiboConfig.mode === 'MANUAL'
                      ? '#F59E0B'
                      : '#94A3B8'
                    : '#475569',
                }}
              />
              <span>
                Fibo ({fiboConfig.mode === 'MANUAL' ? 'Manual' : 'Auto'})
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setOpenConfig((prev) => (prev === 'FIBO' ? null : 'FIBO'))
              }
              aria-label="Atur titik Fibonacci Auto atau Manual 0 dan 1"
              title="Pilih mode Fibonacci Auto atau Manual (Titik 0 & 1)"
              className={`px-1.5 py-1 border-l border-[#1E293B] hover:text-[#F59E0B] transition-colors cursor-pointer ${
                openConfig === 'FIBO' ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
              }`}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openConfig === 'FIBO' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Direct Toggles: CL / Buy / TP, RSI 14, ATR 14 */}
          {(
            [
              { key: 'executionLevels', label: 'CL / Buy / TP', swatch: '#10B981' },
              { key: 'rsi14', label: 'RSI 14', swatch: '#38BDF8' },
              { key: 'atr14', label: 'ATR 14', swatch: '#FB923C' },
            ] as const
          ).map((btn) => {
            const active = toggles[btn.key];
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() =>
                  onUpdateToggles({ ...toggles, [btn.key]: !toggles[btn.key] })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#172133] border-[#334155] text-[#F8FAFC]'
                    : 'bg-transparent border-[#1E293B] text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                <span
                  className="w-2 h-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: active ? btn.swatch : '#475569' }}
                />
                <span>{btn.label}</span>
              </button>
            );
          })}

          <div className="flex items-center gap-1 ml-1 pl-2 border-l border-[#1E293B]">
            <button
              type="button"
              onClick={handleZoomIn}
              title="Perbesar Grafik"
              aria-label="Perbesar Grafik"
              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              title="Perkecil Grafik"
              aria-label="Perkecil Grafik"
              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            {zoomCount !== null && (
              <button
                type="button"
                onClick={handleResetZoom}
                title="Reset Zoom"
                aria-label="Reset Zoom"
                className="p-1.5 text-[#38BDF8] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Indicator Config Panel (EMA / MA / Fibonacci Auto-Manual) */}
      {openConfig === 'EMA' && (
        <div className="px-4 py-3 bg-[#0E1522] border-b border-[#1E293B] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#F8FAFC]">
                Pengaturan Periode EMA (Exponential Moving Average)
              </span>
              <span className="text-[#64748B]">·</span>
              <span className="text-[#94A3B8]">Pilih cepat atau tambah periode bebas (2–500)</span>
            </div>
            <button
              type="button"
              onClick={() => setOpenConfig(null)}
              className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded cursor-pointer"
              aria-label="Tutup pengaturan EMA"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {EMA_PRESETS.map((p) => {
                const active = toggles.emaEnabled && toggles.emaPeriods.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePeriodPreset('EMA', p)}
                    className={`px-2.5 py-1 font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#172538] border-[#38BDF8]/60 text-[#38BDF8]'
                        : 'bg-[#0B0F17] border-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    EMA {p}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => handleAddCustomPeriod('EMA', e)}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="number"
                min={2}
                max={500}
                step={1}
                value={customEmaInput}
                onChange={(e) => {
                  setCustomEmaInput(e.target.value);
                  setPeriodError(null);
                }}
                placeholder="Custom (mis. 8, 21, 144)"
                aria-label="Input periode EMA custom"
                className="w-40 px-2.5 py-1 font-mono text-xs text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-md focus:outline-none focus:border-[#38BDF8]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah</span>
              </button>
            </form>
          </div>

          {/* Active EMA Color Legend with Remove Controls */}
          {toggles.emaPeriods.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-[#94A3B8]">Legenda EMA aktif:</span>
              {toggles.emaPeriods.map((p, idx) => (
                <span
                  key={p}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#0B0F17] border border-[#1E293B] rounded font-mono text-[11px] text-[#E2E8F0]"
                >
                  <span
                    className="w-3 h-0.5 rounded-full"
                    style={{ backgroundColor: getEmaColor(idx) }}
                  />
                  <span>EMA {p}</span>
                  <button
                    type="button"
                    onClick={() => togglePeriodPreset('EMA', p)}
                    aria-label={`Hapus EMA ${p}`}
                    className="text-[#64748B] hover:text-[#F43F5E] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {periodError && <p className="text-[#FDA4AF] text-[11px]">{periodError}</p>}
        </div>
      )}

      {openConfig === 'MA' && (
        <div className="px-4 py-3 bg-[#0E1522] border-b border-[#1E293B] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#F8FAFC]">
                Pengaturan Periode MA (Simple Moving Average)
              </span>
              <span className="text-[#64748B]">·</span>
              <span className="text-[#94A3B8]">Garis putus halus agar mudah dibedakan dari EMA</span>
            </div>
            <button
              type="button"
              onClick={() => setOpenConfig(null)}
              className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded cursor-pointer"
              aria-label="Tutup pengaturan MA"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {MA_PRESETS.map((p) => {
                const active = toggles.maEnabled && toggles.maPeriods.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePeriodPreset('MA', p)}
                    className={`px-2.5 py-1 font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#211A36] border-[#A78BFA]/60 text-[#C4B5FD]'
                        : 'bg-[#0B0F17] border-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    MA {p}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => handleAddCustomPeriod('MA', e)}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="number"
                min={2}
                max={500}
                step={1}
                value={customMaInput}
                onChange={(e) => {
                  setCustomMaInput(e.target.value);
                  setPeriodError(null);
                }}
                placeholder="Custom (mis. 15, 60, 150)"
                aria-label="Input periode MA custom"
                className="w-40 px-2.5 py-1 font-mono text-xs text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-md focus:outline-none focus:border-[#A78BFA]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-[#0B0F17] bg-[#A78BFA] hover:bg-[#C4B5FD] rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah</span>
              </button>
            </form>
          </div>

          {/* Active MA Color Legend with Remove Controls */}
          {toggles.maPeriods.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-[#94A3B8]">Legenda MA aktif:</span>
              {toggles.maPeriods.map((p, idx) => (
                <span
                  key={p}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#0B0F17] border border-[#1E293B] rounded font-mono text-[11px] text-[#E2E8F0]"
                >
                  <span
                    className="w-3 h-0 border-t-2 border-dashed"
                    style={{ borderColor: getMaColor(idx) }}
                  />
                  <span>MA {p}</span>
                  <button
                    type="button"
                    onClick={() => togglePeriodPreset('MA', p)}
                    aria-label={`Hapus MA ${p}`}
                    className="text-[#64748B] hover:text-[#F43F5E] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {periodError && <p className="text-[#FDA4AF] text-[11px]">{periodError}</p>}
        </div>
      )}

      {openConfig === 'FIBO' && (
        <div className="px-4 py-3 bg-[#0E1522] border-b border-[#1E293B] space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-semibold text-[#F8FAFC]">
                Kontrol Fibonacci Retracement
              </span>
              <div className="inline-flex items-center p-0.5 bg-[#0B0F17] border border-[#1E293B] rounded-md">
                <button
                  type="button"
                  onClick={() => switchFiboMode('AUTO')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    fiboConfig.mode === 'AUTO'
                      ? 'bg-[#1E293B] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Auto (Swing Aktif)
                </button>
                <button
                  type="button"
                  onClick={() => switchFiboMode('MANUAL')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    fiboConfig.mode === 'MANUAL'
                      ? 'bg-[#1E293B] text-[#FBBF24]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Manual (0 &amp; 1)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {fiboConfig.mode === 'MANUAL' && (
                <>
                  <button
                    type="button"
                    onClick={handleSwapFiboAnchors}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-md transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3 text-[#FBBF24]" />
                    <span>Tukar 0 ↔ 1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchFiboMode('AUTO')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#38BDF8] bg-[#162235] hover:bg-[#1E2E47] border border-[#2A3950] rounded-md transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset ke Auto</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setOpenConfig(null)}
                className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded cursor-pointer"
                aria-label="Tutup pengaturan Fibonacci"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {fiboConfig.mode === 'AUTO' ? (
            <p className="text-[#94A3B8] leading-relaxed">
              Mode <strong className="text-[#E2E8F0] font-medium">Auto</strong> mendeteksi otomatis Swing High &amp; Swing Low pada rentang grafik aktif ({timeRange}). Pilih <strong className="text-[#FBBF24] font-medium">Manual (0 &amp; 1)</strong> jika ingin menentukan sendiri harga atau tanggal titik Fibo 0 (0.000) dan Fibo 1 (1.000).
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Titik Fibo 0 (0.000) */}
                <div className="p-2.5 bg-[#0B0F17] border border-[#1E293B] rounded-lg space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#FBBF24]">
                      Titik Fibo 0 (0.000)
                    </span>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {fiboConfig.point0Date || 'Manual'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStepManualFibo(0, -1)}
                      aria-label="Turunkan Fibo 0 satu tick BEI"
                      className="w-7 h-7 inline-flex items-center justify-center rounded bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={fibo0PriceStr}
                      onChange={(e) => setFibo0PriceStr(e.target.value)}
                      onBlur={() =>
                        applyManualFiboPrices(
                          fibo0PriceStr,
                          fibo1PriceStr,
                          'Manual',
                          fiboConfig.point1Date
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyManualFiboPrices(
                            fibo0PriceStr,
                            fibo1PriceStr,
                            'Manual',
                            fiboConfig.point1Date
                          );
                        }
                      }}
                      placeholder="Harga titik 0.000"
                      aria-label="Harga Titik Fibo 0"
                      className="flex-1 min-w-0 px-2.5 py-1 font-mono font-semibold text-[#F8FAFC] bg-[#111826] border border-[#2A3950] rounded focus:outline-none focus:border-[#FBBF24]"
                    />
                    <button
                      type="button"
                      onClick={() => handleStepManualFibo(0, 1)}
                      aria-label="Naikkan Fibo 0 satu tick BEI"
                      className="w-7 h-7 inline-flex items-center justify-center rounded bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Pilih tipe harga candle Fibo 0"
                      value={fibo0Field}
                      onChange={(e) => setFibo0Field(e.target.value as CandlePriceField)}
                      className="px-2 py-1 text-[11px] font-mono text-[#CBD5E1] bg-[#111826] border border-[#1E293B] rounded focus:outline-none focus:border-[#38BDF8]"
                    >
                      <option value="high">High</option>
                      <option value="low">Low</option>
                      <option value="close">Close</option>
                    </select>
                    <select
                      aria-label="Pilih tanggal candle untuk Titik Fibo 0"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handlePickCandleForFibo(0, e.target.value, fibo0Field);
                          e.target.value = '';
                        }
                      }}
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono text-[#CBD5E1] bg-[#111826] border border-[#1E293B] rounded focus:outline-none focus:border-[#38BDF8]"
                    >
                      <option value="">Ambil dari tanggal candle...</option>
                      {candleOptionsNewestFirst.map((c) => (
                        <option key={`f0-${c.dateIso}`} value={c.dateIso}>
                          {c.dateDisplay} · H {formatPrice(c.high)} / L {formatPrice(c.low)} / C {formatPrice(c.close)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Titik Fibo 1 (1.000) */}
                <div className="p-2.5 bg-[#0B0F17] border border-[#1E293B] rounded-lg space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#38BDF8]">
                      Titik Fibo 1 (1.000)
                    </span>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {fiboConfig.point1Date || 'Manual'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStepManualFibo(1, -1)}
                      aria-label="Turunkan Fibo 1 satu tick BEI"
                      className="w-7 h-7 inline-flex items-center justify-center rounded bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={fibo1PriceStr}
                      onChange={(e) => setFibo1PriceStr(e.target.value)}
                      onBlur={() =>
                        applyManualFiboPrices(
                          fibo0PriceStr,
                          fibo1PriceStr,
                          fiboConfig.point0Date,
                          'Manual'
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyManualFiboPrices(
                            fibo0PriceStr,
                            fibo1PriceStr,
                            fiboConfig.point0Date,
                            'Manual'
                          );
                        }
                      }}
                      placeholder="Harga titik 1.000"
                      aria-label="Harga Titik Fibo 1"
                      className="flex-1 min-w-0 px-2.5 py-1 font-mono font-semibold text-[#F8FAFC] bg-[#111826] border border-[#2A3950] rounded focus:outline-none focus:border-[#38BDF8]"
                    />
                    <button
                      type="button"
                      onClick={() => handleStepManualFibo(1, 1)}
                      aria-label="Naikkan Fibo 1 satu tick BEI"
                      className="w-7 h-7 inline-flex items-center justify-center rounded bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Pilih tipe harga candle Fibo 1"
                      value={fibo1Field}
                      onChange={(e) => setFibo1Field(e.target.value as CandlePriceField)}
                      className="px-2 py-1 text-[11px] font-mono text-[#CBD5E1] bg-[#111826] border border-[#1E293B] rounded focus:outline-none focus:border-[#38BDF8]"
                    >
                      <option value="low">Low</option>
                      <option value="high">High</option>
                      <option value="close">Close</option>
                    </select>
                    <select
                      aria-label="Pilih tanggal candle untuk Titik Fibo 1"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handlePickCandleForFibo(1, e.target.value, fibo1Field);
                          e.target.value = '';
                        }
                      }}
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono text-[#CBD5E1] bg-[#111826] border border-[#1E293B] rounded focus:outline-none focus:border-[#38BDF8]"
                    >
                      <option value="">Ambil dari tanggal candle...</option>
                      {candleOptionsNewestFirst.map((c) => (
                        <option key={`f1-${c.dateIso}`} value={c.dateIso}>
                          {c.dateDisplay} · L {formatPrice(c.low)} / H {formatPrice(c.high)} / C {formatPrice(c.close)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {fiboError && (
                <p className="text-[#FDA4AF] text-[11px]">{fiboError}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live OHLCV + Dynamic Color Legend for Active EMA / MA + RSI / ATR Status */}
      {activeCandle && (
        <div className="px-4 py-2 bg-[#0D131F] border-b border-[#1E293B] flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-mono tabular-nums">
          <span className="text-[#CBD5E1] font-semibold">{activeCandle.dateDisplay}</span>
          <span className="text-[#94A3B8]">
            O <strong className="text-[#F1F5F9] font-medium">{formatPrice(activeCandle.open)}</strong>
          </span>
          <span className="text-[#94A3B8]">
            H <strong className="text-[#10B981] font-medium">{formatPrice(activeCandle.high)}</strong>
          </span>
          <span className="text-[#94A3B8]">
            L <strong className="text-[#F43F5E] font-medium">{formatPrice(activeCandle.low)}</strong>
          </span>
          <span className="text-[#94A3B8]">
            C{' '}
            <strong
              className={`font-semibold ${
                activeCandle.close >= activeCandle.open ? 'text-[#10B981]' : 'text-[#F43F5E]'
              }`}
            >
              {formatPrice(activeCandle.close)}
            </strong>
          </span>
          {activeCandle.changePct !== null && (
            <span
              className={
                activeCandle.changePct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
              }
            >
              ({formatPercent(activeCandle.changePct)})
            </span>
          )}
          <span className="text-[#94A3B8]">
            Vol <strong className="text-[#CBD5E1] font-medium">{formatVolumeCompact(activeCandle.volume)}</strong>
          </span>

          {/* Active EMA Color Legend + Live Values */}
          {toggles.emaEnabled &&
            toggles.emaPeriods.map((period, idx) => {
              const val = maSeries.ema[period]?.[activeCandle.index] ?? null;
              const color = getEmaColor(idx);
              return (
                <span key={`leg-ema-${period}`} className="inline-flex items-center gap-1" style={{ color }}>
                  <span className="w-2.5 h-0.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                  <span>
                    EMA{period} {val !== null ? formatPrice(Math.round(val)) : '—'}
                  </span>
                </span>
              );
            })}

          {/* Active MA (SMA) Color Legend + Live Values */}
          {toggles.maEnabled &&
            toggles.maPeriods.map((period, idx) => {
              const val = maSeries.ma[period]?.[activeCandle.index] ?? null;
              const color = getMaColor(idx);
              return (
                <span key={`leg-ma-${period}`} className="inline-flex items-center gap-1" style={{ color }}>
                  <span
                    className="w-2.5 h-0 border-t-2 border-dashed inline-block"
                    style={{ borderColor: color }}
                  />
                  <span>
                    MA{period} {val !== null ? formatPrice(Math.round(val)) : '—'}
                  </span>
                </span>
              );
            })}
        </div>
      )}

      {/* Interactive Chart SVG Canvas */}
      <div ref={containerRef} className="w-full select-none bg-[#0B0F17]">
        <svg
          width={chartWidth}
          height={totalHeight}
          className="block cursor-crosshair"
          onMouseMove={handlePointerMove}
          onMouseLeave={() => {
            setHoverIdx(null);
            setHoverY(null);
          }}
          onWheel={handleWheel}
        >
          {/* Horizontal Price Gridlines & Right Y-Axis */}
          {priceTicks.map((p, idx) => {
            const y = yOfPrice(p);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotWidth}
                  y2={y}
                  stroke="#182234"
                  strokeWidth={1}
                />
                <text
                  x={padLeft + plotWidth + 8}
                  y={y + 4}
                  fill="#64748B"
                  fontSize={11}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatPrice(Math.round(p))}
                </text>
              </g>
            );
          })}

          {/* Fibonacci Retracement Overlay (Auto or Manual 0 & 1) */}
          {toggles.fibonacci && fibo && (
            <g>
              {fibo.levels.map((lv) => {
                const y = yOfPrice(lv.price);
                if (y < priceTop - 2 || y > priceTop + priceHeight + 2) return null;
                const isAnchor = lv.ratio === 0 || lv.ratio === 1;
                const isGolden = lv.ratio === 0.382 || lv.ratio === 0.5 || lv.ratio === 0.618;
                const strokeColor =
                  isAnchor && fibo.mode === 'MANUAL'
                    ? lv.ratio === 0
                      ? '#F59E0B'
                      : '#38BDF8'
                    : isGolden
                    ? '#64748B'
                    : '#334155';
                return (
                  <g key={lv.label}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={padLeft + plotWidth}
                      y2={y}
                      stroke={strokeColor}
                      strokeWidth={isAnchor && fibo.mode === 'MANUAL' ? 1.25 : isGolden ? 1 : 0.8}
                      strokeDasharray={isAnchor ? 'none' : '4 4'}
                      opacity={isAnchor && fibo.mode === 'MANUAL' ? 0.9 : isGolden ? 0.75 : 0.55}
                    />
                    <text
                      x={padLeft + 6}
                      y={y - 3}
                      fill={
                        isAnchor && fibo.mode === 'MANUAL'
                          ? lv.ratio === 0
                            ? '#FBBF24'
                            : '#7DD3FC'
                          : isGolden
                          ? '#CBD5E1'
                          : '#64748B'
                      }
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Fibo {lv.label} · {formatPrice(lv.snappedPrice)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Execution Level Overlays (CL, Buy, TP1, TP2) */}
          {toggles.executionLevels && tradePlan && (
            <g>
              {(() => {
                const yHigh = yOfPrice(tradePlan.buy.zoneHigh);
                const yLow = yOfPrice(tradePlan.buy.zoneLow);
                const top = Math.max(priceTop, Math.min(yHigh, yLow));
                const bottom = Math.min(priceTop + priceHeight, Math.max(yHigh, yLow));
                if (bottom <= top) return null;
                return (
                  <rect
                    x={padLeft}
                    y={top}
                    width={plotWidth}
                    height={Math.max(4, bottom - top)}
                    fill="#F59E0B"
                    opacity={0.09}
                  />
                );
              })()}

              {[
                { label: 'CL', price: tradePlan.cutLoss.price, color: '#F43F5E' },
                { label: 'BUY', price: tradePlan.buy.entryPrice, color: '#F59E0B' },
                { label: 'TP1', price: tradePlan.takeProfit.tp1.price, color: '#10B981' },
                { label: 'TP2', price: tradePlan.takeProfit.tp2.price, color: '#14B8A6' },
              ].map((item) => {
                const y = yOfPrice(item.price);
                if (y < priceTop || y > priceTop + priceHeight) return null;
                return (
                  <g key={item.label}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={padLeft + plotWidth}
                      y2={y}
                      stroke={item.color}
                      strokeWidth={1.25}
                      strokeDasharray="5 3"
                    />
                    <rect
                      x={padLeft + plotWidth + 2}
                      y={y - 9}
                      width={70}
                      height={18}
                      rx={3}
                      fill={item.color}
                    />
                    <text
                      x={padLeft + plotWidth + 6}
                      y={y + 3.5}
                      fill="#0B0F17"
                      fontSize={10}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {item.label} {formatPrice(item.price)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Candlesticks */}
          {visibleCandles.map((c, i) => {
            const x = xOf(i);
            const isBull = c.close >= c.open;
            const color = isBull ? '#10B981' : '#F43F5E';
            const yHigh = yOfPrice(c.high);
            const yLow = yOfPrice(c.low);
            const yOpen = yOfPrice(c.open);
            const yClose = yOfPrice(c.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

            return (
              <g key={c.dateIso}>
                <line
                  x1={x}
                  y1={yHigh}
                  x2={x}
                  y2={yLow}
                  stroke={color}
                  strokeWidth={1.2}
                />
                <rect
                  x={x - candleWidth / 2}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyH}
                  fill={color}
                  opacity={hoverIdx === i ? 1 : 0.92}
                />
              </g>
            );
          })}

          {/* Custom MA (SMA) Lines (Subtle Dash) */}
          {maLines.map(
            (line) =>
              line.path && (
                <path
                  key={`ma-${line.period}`}
                  d={line.path}
                  fill="none"
                  stroke={line.color}
                  strokeWidth={1.55}
                  strokeDasharray="5 2.5"
                />
              )
          )}

          {/* Custom EMA Lines (Solid) */}
          {emaLines.map(
            (line) =>
              line.path && (
                <path
                  key={`ema-${line.period}`}
                  d={line.path}
                  fill="none"
                  stroke={line.color}
                  strokeWidth={1.5}
                />
              )
          )}

          {/* Volume Divider & Bars */}
          <line
            x1={padLeft}
            y1={volTop - volGap / 2}
            x2={chartWidth}
            y2={volTop - volGap / 2}
            stroke="#1E293B"
            strokeWidth={1}
          />
          <text
            x={padLeft + 4}
            y={volTop + 10}
            fill="#64748B"
            fontSize={10}
            fontFamily="JetBrains Mono, monospace"
          >
            Volume
          </text>
          <text
            x={padLeft + plotWidth + 8}
            y={volTop + 12}
            fill="#64748B"
            fontSize={10}
            fontFamily="JetBrains Mono, monospace"
          >
            {formatVolumeCompact(maxVol)}
          </text>

          {visibleCandles.map((c, i) => {
            const x = xOf(i);
            const isBull = c.close >= c.open;
            const y = yOfVol(c.volume);
            const h = Math.max(1, volTop + volHeight - y);
            return (
              <rect
                key={`v-${c.dateIso}`}
                x={x - candleWidth / 2}
                y={y}
                width={candleWidth}
                height={h}
                fill={isBull ? '#10B981' : '#F43F5E'}
                opacity={hoverIdx === i ? 0.85 : 0.38}
              />
            );
          })}

          {/* RSI (14) Sub-Pane with Exact Contextual Status Label */}
          {toggles.rsi14 && (
            <g>
              <line
                x1={padLeft}
                y1={rsiTop - rsiGap / 2}
                x2={chartWidth}
                y2={rsiTop - rsiGap / 2}
                stroke="#1E293B"
                strokeWidth={1}
              />
              {/* 30 - 70 zone band */}
              <rect
                x={padLeft}
                y={yOfRsi(70)}
                width={plotWidth}
                height={yOfRsi(30) - yOfRsi(70)}
                fill="#38BDF8"
                opacity={0.04}
              />
              {[70, 50, 30].map((level) => {
                const y = yOfRsi(level);
                return (
                  <g key={`rsi-${level}`}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={padLeft + plotWidth}
                      y2={y}
                      stroke={level === 50 ? '#1E293B' : '#334155'}
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft + plotWidth + 8}
                      y={y + 3}
                      fill="#64748B"
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {level}
                    </text>
                  </g>
                );
              })}

              {/* RSI Title + Live Value + Actionable Status Label */}
              <text
                x={padLeft + 4}
                y={rsiTop + 10}
                fill="#7DD3FC"
                fontSize={10.5}
                fontFamily="JetBrains Mono, monospace"
              >
                <tspan fontWeight={700}>
                  RSI (14)
                  {activeCandle?.rsi14 != null
                    ? ` ${activeCandle.rsi14.toFixed(1).replace('.', ',')}`
                    : ''}
                </tspan>
                {activeRsiCond && (
                  <tspan fill={activeRsiCond.color} fontWeight={600}>
                    {'  ·  '}
                    {activeRsiCond.label}
                  </tspan>
                )}
              </text>

              {rsiPath && <path d={rsiPath} fill="none" stroke="#38BDF8" strokeWidth={1.5} />}
            </g>
          )}

          {/* ATR (14) Sub-Pane with Historical Average Baseline & Volatility Status Label */}
          {toggles.atr14 && (
            <g>
              <line
                x1={padLeft}
                y1={atrTop - atrGap / 2}
                x2={chartWidth}
                y2={atrTop - atrGap / 2}
                stroke="#1E293B"
                strokeWidth={1}
              />

              {/* Historical Average ATR Reference Line */}
              {historicalAvgAtr !== null && (
                <g>
                  <line
                    x1={padLeft}
                    y1={yOfAtr(historicalAvgAtr)}
                    x2={padLeft + plotWidth}
                    y2={yOfAtr(historicalAvgAtr)}
                    stroke="#475569"
                    strokeDasharray="4 3"
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft + plotWidth + 8}
                    y={yOfAtr(historicalAvgAtr) + 3}
                    fill="#94A3B8"
                    fontSize={9.5}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Avg {formatPrice(Math.round(historicalAvgAtr))}
                  </text>
                </g>
              )}

              {/* ATR Title + Current Rp + Historical Avg Rp + Volatility Condition */}
              <text
                x={padLeft + 4}
                y={atrTop + 10}
                fill="#FB923C"
                fontSize={10.5}
                fontFamily="JetBrains Mono, monospace"
              >
                <tspan fontWeight={700}>
                  ATR (14)
                  {activeCandle?.atr14 != null
                    ? ` ${formatIdr(activeCandle.atr14)}`
                    : ''}
                </tspan>
                {historicalAvgAtr !== null && (
                  <tspan fill="#94A3B8">
                    {` (Rata-rata ${formatIdr(historicalAvgAtr)})`}
                  </tspan>
                )}
                {activeAtrCond && (
                  <tspan fill={activeAtrCond.color} fontWeight={600}>
                    {'  ·  '}
                    {activeAtrCond.label}
                  </tspan>
                )}
              </text>

              <text
                x={padLeft + plotWidth + 8}
                y={atrTop + 16}
                fill="#64748B"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                {formatPrice(Math.round(maxAtr))}
              </text>
              <text
                x={padLeft + plotWidth + 8}
                y={atrTop + atrHeight - 2}
                fill="#64748B"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                0
              </text>
              {atrPath && <path d={atrPath} fill="none" stroke="#FB923C" strokeWidth={1.5} />}
            </g>
          )}

          {/* X-Axis Dates */}
          <line
            x1={padLeft}
            y1={totalHeight - xAxisHeight}
            x2={chartWidth}
            y2={totalHeight - xAxisHeight}
            stroke="#1E293B"
            strokeWidth={1}
          />
          {xTicks.map((idx) => {
            const c = visibleCandles[idx];
            if (!c) return null;
            const x = xOf(idx);
            return (
              <text
                key={`x-${idx}`}
                x={x}
                y={totalHeight - 9}
                textAnchor="middle"
                fill="#64748B"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                {c.dateDisplay.slice(0, 5)}/{c.dateDisplay.slice(8, 10)}
              </text>
            );
          })}

          {/* Crosshair Hover Overlay */}
          {hoverIdx !== null && visibleCandles[hoverIdx] && (
            <g pointerEvents="none">
              <line
                x1={xOf(hoverIdx)}
                y1={priceTop}
                x2={xOf(hoverIdx)}
                y2={totalHeight - xAxisHeight}
                stroke="#475569"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {hoverY !== null && (
                <>
                  <line
                    x1={padLeft}
                    y1={hoverY}
                    x2={padLeft + plotWidth}
                    y2={hoverY}
                    stroke="#475569"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <rect
                    x={padLeft + plotWidth + 2}
                    y={hoverY - 9}
                    width={70}
                    height={18}
                    rx={3}
                    fill="#334155"
                  />
                  <text
                    x={padLeft + plotWidth + 8}
                    y={hoverY + 3.5}
                    fill="#F8FAFC"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatPrice(Math.round(priceFromY(hoverY)))}
                  </text>
                </>
              )}
              <rect
                x={Math.min(
                  padLeft + plotWidth - 72,
                  Math.max(padLeft, xOf(hoverIdx) - 36)
                )}
                y={totalHeight - xAxisHeight + 4}
                width={72}
                height={18}
                rx={3}
                fill="#334155"
              />
              <text
                x={Math.min(
                  padLeft + plotWidth - 36,
                  Math.max(padLeft + 36, xOf(hoverIdx))
                )}
                y={totalHeight - xAxisHeight + 16}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
              >
                {visibleCandles[hoverIdx].dateDisplay}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Fibonacci Key Summary Footer inside Chart */}
      {toggles.fibonacci && fibo && (
        <div className="px-4 py-2.5 bg-[#0D131F] border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
          <span className="text-[#94A3B8]">
            Fibonacci{' '}
            <strong className={fibo.mode === 'MANUAL' ? 'text-[#FBBF24]' : 'text-[#38BDF8]'}>
              {fibo.mode === 'MANUAL' ? 'Manual' : 'Auto'}
            </strong>
            : 0.000{' '}
            <strong className="text-[#E2E8F0]">{formatPrice(fibo.point0Price)}</strong> ({fibo.point0Date}) → 1.000{' '}
            <strong className="text-[#E2E8F0]">{formatPrice(fibo.point1Price)}</strong> ({fibo.point1Date})
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#CBD5E1]">
            {fibo.levels
              .filter((l) => l.ratio > 0 && l.ratio < 1)
              .map((l) => (
                <span key={l.label}>
                  <span className="text-[#64748B]">{l.label}:</span> {formatPrice(l.snappedPrice)}
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Compact Detected Candlestick Pattern Readout (1–3 Candle Terakhir) */}
      <div className="px-4 py-2.5 bg-[#0B0F17] border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <span className="text-[#94A3B8] shrink-0">
            Pola Candlestick (1–3 candle terakhir):
          </span>
          {detectedPatterns.length > 0 ? (
            detectedPatterns.map((p, idx) => {
              const color =
                p.bias === 'BULLISH'
                  ? 'text-[#10B981]'
                  : p.bias === 'BEARISH'
                  ? 'text-[#F43F5E]'
                  : 'text-[#FBBF24]';
              return (
                <span key={p.id} className="inline-flex items-center gap-1.5">
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-[#475569]">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenLiteracy(p.id)}
                    className={`font-semibold hover:underline cursor-pointer ${color}`}
                  >
                    {p.name}
                  </button>
                  <span className="text-[#64748B] font-mono">
                    ({p.biasLabel})
                  </span>
                </span>
              );
            })
          ) : (
            <span className="text-[#CBD5E1]">
              Tidak ada pola klasik utama — gunakan struktur EMA, Fibonacci, &amp; batas Cut Loss.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenLiteracy(detectedPatterns[0]?.id)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Literasi Candlestick</span>
        </button>
      </div>
    </section>
  );
}
