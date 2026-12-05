import {
  RealizationEntry,
  RealizationRowMetrics,
  RealizationSummary,
  TradePlan,
} from '../types/trading';
import { countBeiTicksBetween, formatIdr, formatPercent } from './beiTick';

/**
 * Computes exact Gross & Net PnL metrics for a single realization entry
 * using active buy/sell broker fees (default 0.17% buy / 0.27% sell).
 */
export function computeRealizationRowMetrics(
  entry: RealizationEntry,
  lastPrice: number,
  buyFeePercent: number,
  sellFeePercent: number,
  lotSize = 100
): RealizationRowMetrics {
  const buyFeeRate = Math.max(0, buyFeePercent) / 100;
  const sellFeeRate = Math.max(0, sellFeePercent) / 100;

  const shares = entry.lots * lotSize;
  const buyGrossRp = shares * entry.buyPrice;
  const buyFeeRp = buyGrossRp * buyFeeRate;
  const buyCapitalTotalRp = buyGrossRp + buyFeeRp;

  const effectiveSellPrice =
    entry.status === 'CLOSED' && entry.sellPrice && entry.sellPrice > 0
      ? entry.sellPrice
      : lastPrice;

  const sellGrossRp = shares * effectiveSellPrice;
  const sellFeeRp = sellGrossRp * sellFeeRate;
  const netSellValueRp = sellGrossRp - sellFeeRp;

  const grossPnlRp = sellGrossRp - buyGrossRp;
  const netPnlRp = netSellValueRp - buyCapitalTotalRp;
  const netPnlPct =
    buyCapitalTotalRp > 0 ? (netPnlRp / buyCapitalTotalRp) * 100 : 0;
  const totalFeeRp = buyFeeRp + sellFeeRp;

  return {
    shares,
    buyGrossRp,
    buyFeeRp,
    buyCapitalTotalRp,
    effectiveSellPrice,
    sellGrossRp,
    sellFeeRp,
    netSellValueRp,
    grossPnlRp,
    netPnlRp,
    netPnlPct,
    totalFeeRp,
  };
}

/**
 * Computes portfolio-level realization summary anchored to current BBCA Last Price,
 * initial capital (default Rp50.000.000), and active Cut Loss / TP1 / TP2 levels.
 */
export function computeRealizationSummary(
  entries: RealizationEntry[],
  lastPrice: number,
  initialCapital: number,
  tradePlan: TradePlan | null,
  buyFeePercent: number,
  sellFeePercent: number,
  lotSize = 100
): {
  rows: Array<{ entry: RealizationEntry; metrics: RealizationRowMetrics }>;
  summary: RealizationSummary;
} {
  const rows = entries.map((entry) => ({
    entry,
    metrics: computeRealizationRowMetrics(
      entry,
      lastPrice,
      buyFeePercent,
      sellFeePercent,
      lotSize
    ),
  }));

  let activeCount = 0;
  let closedCount = 0;
  let activeLots = 0;
  let activeShares = 0;
  let activeBuyGrossSum = 0;
  let activeCapitalUsedRp = 0;
  let activeNetPnlRp = 0;
  let closedRealizedNetPnlRp = 0;

  for (const { entry, metrics } of rows) {
    if (entry.status === 'OPEN') {
      activeCount++;
      activeLots += entry.lots;
      activeShares += metrics.shares;
      activeBuyGrossSum += metrics.buyGrossRp;
      activeCapitalUsedRp += metrics.buyCapitalTotalRp;
      activeNetPnlRp += metrics.netPnlRp;
    } else {
      closedCount++;
      closedRealizedNetPnlRp += metrics.netPnlRp;
    }
  }

  const avgBuyPrice = activeShares > 0 ? activeBuyGrossSum / activeShares : null;
  const safeCapital = Math.max(0, initialCapital);
  const activeCapitalUsedPct =
    safeCapital > 0 ? (activeCapitalUsedRp / safeCapital) * 100 : 0;
  const remainingCashRp = safeCapital - activeCapitalUsedRp;
  const activeNetPnlPctCapital =
    safeCapital > 0 ? (activeNetPnlRp / safeCapital) * 100 : 0;
  const activeNetPnlPctUsed =
    activeCapitalUsedRp > 0 ? (activeNetPnlRp / activeCapitalUsedRp) * 100 : 0;
  const totalCombinedNetPnlRp = activeNetPnlRp + closedRealizedNetPnlRp;

  // Compare Last Price against active Cut Loss, TP1, and TP2
  let priceStatusLabel = 'Menunggu Data Harga';
  let priceStatusTone: 'DANGER' | 'SUCCESS' | 'NEUTRAL' = 'NEUTRAL';
  let priceStatusDetail = 'Belum ada level acuan aktif.';

  if (tradePlan && lastPrice > 0) {
    const cl = tradePlan.cutLoss.price;
    const tp1 = tradePlan.takeProfit.tp1.price;
    const tp2 = tradePlan.takeProfit.tp2.price;

    if (lastPrice <= cl) {
      const diffPct = ((lastPrice - cl) / cl) * 100;
      priceStatusLabel = 'Menyentuh / Di Bawah Cut Loss';
      priceStatusTone = 'DANGER';
      priceStatusDetail = `Harga Terakhir ${formatIdr(lastPrice)} berada ${
        lastPrice === cl ? 'tepat di' : `${formatPercent(diffPct)} di bawah`
      } batas CL ${formatIdr(cl)} — disiplin eksekusi batas risiko.`;
    } else if (lastPrice >= tp2) {
      const diffPct = ((lastPrice - tp2) / tp2) * 100;
      priceStatusLabel = 'Mencapai / Melewati TP2';
      priceStatusTone = 'SUCCESS';
      priceStatusDetail = `Harga Terakhir ${formatIdr(lastPrice)} melampaui target TP2 ${formatIdr(tp2)} (${formatPercent(diffPct)}) — pertimbangkan kunci profit penuh.`;
    } else if (lastPrice >= tp1) {
      const toTp2Ticks = countBeiTicksBetween(lastPrice, tp2);
      priceStatusLabel = 'Mencapai Area TP1 (Menuju TP2)';
      priceStatusTone = 'SUCCESS';
      priceStatusDetail = `Harga Terakhir ${formatIdr(lastPrice)} sudah mencapai TP1 ${formatIdr(tp1)}; tersisa +${toTp2Ticks} tick menuju TP2 ${formatIdr(tp2)}.`;
    } else {
      const aboveClTicks = countBeiTicksBetween(cl, lastPrice);
      const aboveClPct = ((lastPrice - cl) / lastPrice) * 100;
      const toTp1Ticks = countBeiTicksBetween(lastPrice, tp1);
      const toTp1Pct = ((tp1 - lastPrice) / lastPrice) * 100;
      priceStatusLabel = 'Aman di Atas Cut Loss';
      priceStatusTone = 'NEUTRAL';
      priceStatusDetail = `+${aboveClTicks} tick (${aboveClPct.toFixed(2).replace('.', ',')}%) di atas CL ${formatIdr(cl)} · butuh +${toTp1Ticks} tick (+${toTp1Pct.toFixed(2).replace('.', ',')}%) ke TP1 ${formatIdr(tp1)}.`;
    }
  }

  return {
    rows,
    summary: {
      activeCount,
      closedCount,
      activeLots,
      activeShares,
      avgBuyPrice,
      activeCapitalUsedRp,
      activeCapitalUsedPct,
      remainingCashRp,
      activeNetPnlRp,
      activeNetPnlPctCapital,
      activeNetPnlPctUsed,
      closedRealizedNetPnlRp,
      totalCombinedNetPnlRp,
      priceStatusLabel,
      priceStatusTone,
      priceStatusDetail,
    },
  };
}
