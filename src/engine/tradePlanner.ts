import {
  EnrichedCandle,
  FibonacciAnalysis,
  IndicatorToggles,
  PositionSizing,
  TechnicalSummaryData,
  TradePlan,
  TradeRecommendation,
} from '../types/trading';
import {
  countBeiTicksBetween,
  formatIdr,
  formatPercent,
  formatPrice,
  getBeiTickSize,
  snapToBeiTick,
  stepBeiTicks,
} from './beiTick';
import { detectRecentCandlestickPatterns } from './candlestickPatterns';
import {
  computeCustomMovingAverages,
  computeHistoricalAverageAtr,
  getAtrCondition,
  getRsiCondition,
} from './indicators';

export interface TradePlanOverrides {
  buyPrice?: number | null;
  cutLossPrice?: number | null;
  tp1Price?: number | null;
  tp2Price?: number | null;
}

/**
 * Objectively evaluates whether current technical conditions warrant immediate "BUY"
 * or "TUNGGU" based on active EMA/MA periods, Fibonacci 0-1, RSI(14), ATR(14),
 * candlestick structure, and Risk:Reward quality.
 */
function evaluateTradeRecommendation(params: {
  allCandles: EnrichedCandle[];
  fibo: FibonacciAnalysis | null;
  toggles?: IndicatorToggles;
  cutLossPrice: number;
  buyEntry: number;
  zoneLow: number;
  zoneHigh: number;
  tp1Price: number;
  tp1RrRatio: number;
  atr: number;
  tickSize: number;
}): TradeRecommendation {
  const {
    allCandles,
    fibo,
    toggles,
    cutLossPrice,
    buyEntry,
    zoneLow,
    tp1Price,
    tp1RrRatio,
    atr,
    tickSize,
  } = params;

  const latest = allCandles[allCandles.length - 1];
  const close = latest.close;

  const hardBlockers: string[] = [];
  const cautions: string[] = [];
  const triggers: string[] = [];
  const supporting: string[] = [];

  // 1. Evaluate user's active EMA & MA lines (fallback to EMA 5/20 & MA 50 if unspecified)
  const activeEmaPeriods = toggles
    ? toggles.emaEnabled
      ? toggles.emaPeriods
      : []
    : [5, 20];
  const activeMaPeriods = toggles
    ? toggles.maEnabled
      ? toggles.maPeriods
      : []
    : [50];

  const maBundle = computeCustomMovingAverages(
    allCandles,
    activeEmaPeriods,
    activeMaPeriods
  );

  interface MaPoint {
    label: string;
    period: number;
    value: number;
  }

  const activeMaPoints: MaPoint[] = [];
  for (const p of activeEmaPeriods) {
    const val = maBundle.ema[p]?.[latest.index] ?? null;
    if (val !== null && Number.isFinite(val)) {
      activeMaPoints.push({ label: `EMA ${p}`, period: p, value: val });
    }
  }
  for (const p of activeMaPeriods) {
    const val = maBundle.ma[p]?.[latest.index] ?? null;
    if (val !== null && Number.isFinite(val)) {
      activeMaPoints.push({ label: `MA ${p}`, period: p, value: val });
    }
  }

  const aboveList = activeMaPoints.filter((m) => close >= m.value);
  const belowList = activeMaPoints.filter((m) => close < m.value);

  if (activeMaPoints.length > 0) {
    if (belowList.length === activeMaPoints.length) {
      // Price below ALL active EMA/MA lines -> strong overhead resistance
      const nearestRes = [...belowList].sort(
        (a, b) => a.value - close - (b.value - close)
      )[0];
      const names = belowList
        .slice(0, 3)
        .map((m) => `${m.label} (${formatPrice(Math.round(m.value))})`)
        .join(', ');
      hardBlockers.push(
        `Harga close (${formatIdr(close)}) masih keok di bawah semua garis rata-rata aktif: ${names}. Jangan nekat tangkap pisau jatuh kalau nggak mau nyangkut!`
      );
      const breakTarget = stepBeiTicks(snapToBeiTick(nearestRes.value, 'ceil'), 1);
      triggers.push(
        `Tunggu harga beneran jebol & close mantap di atas ${nearestRes.label} (${formatIdr(breakTarget)}) bareng volume tebal, baru boleh lirik entry.`
      );
    } else if (belowList.length > aboveList.length) {
      const nearestRes = [...belowList].sort(
        (a, b) => a.value - close - (b.value - close)
      )[0];
      hardBlockers.push(
        `Struktur masih ketahan di bawah mayoritas garis tren aktif, paling dekat mentok ${nearestRes.label} (${formatIdr(Math.round(nearestRes.value))}) — maksa masuk sekarang gampang banget kena guyur.`
      );
      triggers.push(
        `Tunggu close kuat di atas ${nearestRes.label} (${formatIdr(snapToBeiTick(nearestRes.value, 'ceil'))}) atau sabar antre pantulan valid di area Buy ${formatIdr(buyEntry)}.`
      );
    } else {
      // Price above majority / all active MA lines
      const fastest = [...activeMaPoints].sort((a, b) => a.period - b.period)[0];
      if (fastest && close - fastest.value > atr * 1.35) {
        cautions.push(
          `Harga udah lari kejauhan di atas ${fastest.label} (${formatIdr(Math.round(fastest.value))}). Lu hajar kanan di pucuk sekarang, besok koreksi tipis aja langsung keringet dingin!`
        );
        triggers.push(
          `Tahan jempol dulu, tunggu pullback sehat balik deket area Buy ${formatIdr(buyEntry)} (${fastest.label}) dan kelihatan mantul.`
        );
      } else {
        const supNames = aboveList
          .slice(0, 3)
          .map((m) => m.label)
          .join(', ');
        supporting.push(
          `Harga masih gagah bertahan di atas garis rata-rata aktif (${supNames}), struktur tren lagi dukung buat gerak.`
        );
      }

      // Check if an overhead slower MA is sitting very close above close
      const tightOverhead = belowList.find(
        (m) => m.value > close && m.value - close <= Math.max(tickSize * 2, atr * 0.45)
      );
      if (tightOverhead) {
        cautions.push(
          `Ruang naik jangka pendek udah mepet banget sama tembok ${tightOverhead.label} di ${formatIdr(Math.round(tightOverhead.value))} — masuk mepet resisten rawan langsung ketolak.`
        );
        triggers.push(
          `Tunggu breakout bersih di atas ${tightOverhead.label} (${formatIdr(stepBeiTicks(snapToBeiTick(tightOverhead.value, 'ceil'), 1))}) dulu baru gas.`
        );
      }
    }
  }

  // 2. Evaluate Fibonacci 0–1 (Auto or Manual)
  const useFibo = toggles ? toggles.fibonacci : true;
  if (useFibo && fibo) {
    const fiboTag = fibo.mode === 'MANUAL' ? 'Fibo Manual' : 'Fibo';
    const nearResistance = fibo.levels
      .filter((lv) => lv.snappedPrice > close)
      .sort((a, b) => a.snappedPrice - b.snappedPrice)[0];

    if (
      nearResistance &&
      nearResistance.snappedPrice - close <= Math.max(tickSize * 2, atr * 0.42)
    ) {
      cautions.push(
        `Harga udah mepet banget sama resistance ${fiboTag} ${nearResistance.label} (${formatIdr(nearResistance.snappedPrice)}), ruang cuannya sempit dan rawan kepentok!`
      );
      triggers.push(
        `Tunggu jebol kuat di atas ${fiboTag} ${nearResistance.label} (${formatIdr(stepBeiTicks(nearResistance.snappedPrice, 1))}) atau sabar tunggu pullback ke support bawahnya.`
      );
    }

    const nearSupport = fibo.levels
      .filter((lv) => lv.snappedPrice <= close)
      .sort((a, b) => b.snappedPrice - a.snappedPrice)[0];
    if (
      nearSupport &&
      close - nearSupport.snappedPrice <= Math.max(tickSize * 3, atr * 0.65)
    ) {
      supporting.push(
        `Harga punya bantalan kuat deket support ${fiboTag} ${nearSupport.label} (${formatIdr(nearSupport.snappedPrice)}), posisi risiko lebih terjaga.`
      );
    }
  }

  // 3. Evaluate RSI (14)
  const rsiVal = latest.rsi14;
  const rsiCond = getRsiCondition(rsiVal);
  if (rsiVal !== null && rsiCond) {
    const rsiFmt = rsiVal.toFixed(1).replace('.', ',');
    if (rsiVal >= 70) {
      hardBlockers.push(
        `RSI(14) udah tembus ${rsiFmt} alias Overbought (jenuh beli). Ngapain nekat kejar harga pas orang-orang udah siap taking profit? Rawan boncos di pucuk!`
      );
      triggers.push(
        `Sabar dulu sampai RSI(14) adem ke bawah 65 atau harga pullback rapi ke area Buy ${formatIdr(buyEntry)}.`
      );
    } else if (rsiVal >= 66) {
      cautions.push(
        `RSI(14) udah di ${rsiFmt} (${rsiCond.label}), napas mulai ngos-ngosan — risiko nyangkut di pucuk makin gede.`
      );
      triggers.push(
        `Jangan FOMO, tunggu koreksi ringan ke area Buy ${formatIdr(buyEntry)} sebelum antre masuk.`
      );
    } else if (rsiVal <= 30) {
      if (latest.close < latest.open) {
        hardBlockers.push(
          `RSI(14) memang di ${rsiFmt} (Oversold), tapi candle terakhir masih merah loyo tanpa pantulan. Murah bisa makin murah kalau lu nekat hajar!`
        );
        triggers.push(
          `Tunggu muncul candle pantulan hijau (close > open) yang kuat bertahan di atas low ${formatIdr(latest.low)}.`
        );
      } else {
        supporting.push(
          `RSI(14) di ${rsiFmt} (Oversold) mulai memantul dengan candle hijau — sinyal awal buyer berani masuk.`
        );
      }
    } else {
      supporting.push(
        `Momentum RSI(14) di ${rsiFmt} (${rsiCond.label}) masih enak, belum kepanasan dan ruang gerak masih lega.`
      );
    }
  }

  // 4. Evaluate ATR (14) vs Historical Average
  const avgAtr = computeHistoricalAverageAtr(allCandles);
  const atrCond = getAtrCondition(latest.atr14, avgAtr);
  if (latest.atr14 !== null && atrCond) {
    if (atrCond.ratio >= 1.35) {
      hardBlockers.push(
        `Volatilitas ATR(14) ${formatIdr(latest.atr14)} lagi liar jauh di atas rata-rata historis ${formatIdr(atrCond.averageAtr)} (${atrCond.label}). Salah masuk dikit langsung kesamber Cut Loss!`
      );
      triggers.push(
        `Tunggu rentang harian & ATR(14) mulai jinak mendekati rata-rata ${formatIdr(atrCond.averageAtr)}, atau potong ukuran lot secara ketat.`
      );
    } else if (atrCond.ratio <= 0.65) {
      cautions.push(
        `ATR(14) cuma ${formatIdr(latest.atr14)} (di bawah rata-rata ${formatIdr(atrCond.averageAtr)} — ${atrCond.label}). Gerak harga lelet banget, cuan tipis malah habis kemakan fee beli 0,17% & jual 0,27%!`
      );
      triggers.push(
        `Tunggu volume meledak dan breakout harian di atas ${formatIdr(stepBeiTicks(latest.high, 1))} biar geraknya kerasa.`
      );
    } else {
      supporting.push(
        `Volatilitas ATR(14) ${formatIdr(latest.atr14)} sejalan sama rata-rata historis ${formatIdr(atrCond.averageAtr)} (${atrCond.shortLabel}), pas buat ritme scalping.`
      );
    }
  }

  // 5. Evaluate Candlestick Pattern & Latest Candle Structure
  const patterns = detectRecentCandlestickPatterns(allCandles);
  const bearishPattern = patterns.find((p) => p.bias === 'BEARISH');
  const bullishPattern = patterns.find((p) => p.bias === 'BULLISH');
  const neutralPattern = patterns.find((p) => p.bias === 'NEUTRAL');

  const candleRange = Math.max(1, latest.high - latest.low);
  const bodySize = Math.abs(latest.close - latest.open);
  const bodyRatio = bodySize / candleRange;
  const closePosInRange = (latest.close - latest.low) / candleRange;
  const isStrongBearCandle =
    latest.close < latest.open && bodyRatio >= 0.55 && closePosInRange <= 0.25;

  if (bearishPattern) {
    hardBlockers.push(
      `Muncul pola bearish ${bearishPattern.name} di candle terakhir — sinyal jelas seller lagi ngegas nekan ke bawah. Jangan lawan arus!`
    );
    triggers.push(
      `Tunggu candle berikutnya mampu tembus & close di atas high ${formatIdr(stepBeiTicks(latest.high, 1))} buat matahin sinyal bearish ini.`
    );
  } else if (isStrongBearCandle) {
    hardBlockers.push(
      `Candle terakhir ditutup merah tebel mepet titik terendah harian (${formatIdr(latest.low)}). Belum ada buyer ngelawan, buru-buru masuk sama aja setor modal!`
    );
    triggers.push(
      `Tunggu candle berikutnya bertahan kuat di atas support ${formatIdr(zoneLow)} atau berbalik close di atas ${formatIdr(stepBeiTicks(latest.open, 1))}.`
    );
  } else if (neutralPattern && belowList.length > 0) {
    cautions.push(
      `Candle terakhir bikin pola ${neutralPattern.name} (pasar lagi galau) sementara harga masih ketahan MA. Jangan main tebak-tebakan!`
    );
    triggers.push(
      `Tunggu penutupan tembus di atas high candle terakhir (${formatIdr(stepBeiTicks(latest.high, 1))}) sebagai konfirmasi arah.`
    );
  } else if (bullishPattern) {
    supporting.push(
      `Ada dukungan pola candlestick bullish ${bullishPattern.name} — buyer mulai nunjukin taring.`
    );
  } else if (latest.close >= latest.open && closePosInRange >= 0.55) {
    supporting.push(
      `Candle terakhir ditutup hijau solid (${formatIdr(latest.close)}) di paruh atas rentang harian, buyer pegang kendali.`
    );
  }

  // 6. Check Risk:Reward toward TP1
  if (tp1RrRatio < 1.15) {
    cautions.push(
      `Rasio Risk:Reward ke TP1 cuma 1:${tp1RrRatio.toFixed(2).replace('.', ',')} — nanggung banget setelah kepotong fee beli/jual. Nggak sepadan sama risikonya!`
    );
    triggers.push(
      `Tunggu harga pullback lebih rendah ke area ${formatIdr(zoneLow)} biar jarak ke TP1 (${formatIdr(tp1Price)}) beneran kerasa cuan bersihnya.`
    );
  }

  const shouldWait = hardBlockers.length > 0 || cautions.length >= 2;
  const allReasons = [...hardBlockers, ...cautions];
  const uniqueTriggers = Array.from(new Set(triggers));

  if (shouldWait) {
    const primaryReason =
      allReasons[0] ?? 'Struktur teknikal belum klik buat hajar langsung — tahan jempol dulu daripada nyangkut konyol.';
    const defaultTrigger =
      uniqueTriggers.length > 0
        ? uniqueTriggers
        : [
            `Tunggu pullback terkonfirmasi ke area Buy ${formatIdr(buyEntry)} dan tetap kunci Cut Loss di ${formatIdr(cutLossPrice)}.`,
          ];

    const truncateWordSafe = (text: string, maxLen: number): string => {
      if (text.length <= maxLen) return text;
      const sliced = text.slice(0, maxLen);
      const lastSpace = sliced.lastIndexOf(' ');
      const clean = (lastSpace > maxLen * 0.55 ? sliced.slice(0, lastSpace) : sliced).replace(
        /[,.;:(\s-]+$/,
        ''
      );
      return `${clean}…`;
    };

    // Build concise shortReason for Dashboard / Header
    const shortReason = truncateWordSafe(primaryReason, 108);

    return {
      action: 'WAIT',
      label: 'TUNGGU',
      shortReason,
      reasons: allReasons.slice(0, 4),
      confirmationTriggers: defaultTrigger.slice(0, 3),
      supportingFactors: supporting.slice(0, 3),
    };
  }

  const buyReasons =
    supporting.length > 0
      ? supporting
      : [
          `Struktur tren, momentum RSI, dan volatilitas ATR lagi klop buat incar entry di area ${formatIdr(buyEntry)} dengan R:R TP1 1:${tp1RrRatio.toFixed(2).replace('.', ',')}.`,
        ];

  const buyShort =
    cautions.length > 0
      ? `Boleh sikat disiplin di area ${formatIdr(buyEntry)} · tapi tetap waspada & pasang CL mati di ${formatIdr(cutLossPrice)}!`
      : `Struktur tren & momentum lagi cakep buat entry di ${formatIdr(buyEntry)} · CL wajib disiplin di ${formatIdr(cutLossPrice)}!`;

  return {
    action: 'BUY',
    label: 'BUY',
    shortReason: buyShort,
    reasons: buyReasons.slice(0, 4),
    confirmationTriggers:
      cautions.length > 0
        ? uniqueTriggers.slice(0, 2)
        : [
            `Cicil antre rapi di area Buy ${formatIdr(zoneLow)}–${formatIdr(buyEntry)}, jangan hajar pucuk, dan kunci Cut Loss disiplin di ${formatIdr(cutLossPrice)}.`,
          ],
    supportingFactors: buyReasons.slice(0, 4),
  };
}

/**
 * Generates the daily scalping execution plan strictly in risk-first order:
 * 1) CUT LOSS (Primary risk boundary based on swing support / ATR(14) & BEI tick)
 * 2) HARGA BUY (Entry pullback zone aligned with support / EMA / Fibo & BEI tick)
 * 3) TAKE PROFIT (Staged TP1 & TP2 based on nearest resistance / Fibo / R:R & BEI tick)
 */
export function computeTradePlan(
  allCandles: EnrichedCandle[],
  activeCandles: EnrichedCandle[],
  fibo: FibonacciAnalysis | null,
  overrides?: TradePlanOverrides,
  toggles?: IndicatorToggles
): TradePlan | null {
  if (allCandles.length === 0) return null;

  const latest = allCandles[allCandles.length - 1];
  const lastClose = snapToBeiTick(latest.close, 'nearest');
  const tickSize = getBeiTickSize(lastClose);

  // Fallback ATR if dataset has < 14 bars
  const atr =
    latest.atr14 ??
    Math.max(
      tickSize * 2,
      allCandles.slice(-5).reduce((acc, c) => acc + (c.high - c.low), 0) /
        Math.min(5, allCandles.length)
    );

  // Inspect recent swing structure (last 10-15 daily candles) for scalping support & resistance
  const shortLookback = allCandles.slice(-Math.min(12, allCandles.length));
  const medLookback = allCandles.slice(-Math.min(25, allCandles.length));

  const recentSwingLow = Math.min(...shortLookback.map((c) => c.low));
  const recentSwingHigh = Math.max(...shortLookback.map((c) => c.high));
  const medSwingHigh = Math.max(...medLookback.map((c) => c.high));

  // --- Step A: Determine candidate Buy Reference & Buy Zone (pullback / EMA / Fibo) ---
  const supportCandidates: Array<{ price: number; label: string }> = [];

  if (latest.ema5 !== null && latest.ema5 <= lastClose * 1.005 && latest.ema5 >= lastClose * 0.97) {
    supportCandidates.push({ price: latest.ema5, label: 'EMA 5' });
  }
  if (latest.ema20 !== null && latest.ema20 <= lastClose * 1.005 && latest.ema20 >= lastClose * 0.96) {
    supportCandidates.push({ price: latest.ema20, label: 'EMA 20' });
  }
  if (fibo) {
    for (const lv of fibo.levels) {
      if (
        lv.ratio > 0 &&
        lv.ratio < 1 &&
        lv.snappedPrice <= lastClose &&
        lv.snappedPrice >= lastClose * 0.965
      ) {
        supportCandidates.push({ price: lv.snappedPrice, label: `Fibo ${lv.label}` });
      }
    }
  }

  let autoBuyEntry = lastClose;
  let buyBasis = 'Area harga penutupan & bid aktif';

  if (supportCandidates.length > 0) {
    // Pick the nearest pullback support just below or near close
    supportCandidates.sort((a, b) => Math.abs(lastClose - a.price) - Math.abs(lastClose - b.price));
    const bestSupport = supportCandidates[0];
    const snappedSup = snapToBeiTick(bestSupport.price, 'nearest');
    if (snappedSup <= lastClose && lastClose - snappedSup <= atr * 1.1) {
      autoBuyEntry = snappedSup;
      buyBasis = `Pullback mendekati ${bestSupport.label}`;
    } else {
      autoBuyEntry = snapToBeiTick(lastClose - atr * 0.25, 'floor');
      buyBasis = `Entry pullback tipis di bawah penutupan (${bestSupport.label} acuan)`;
    }
  } else {
    // Slight pullback below close by ~0.25x ATR snapped to BEI tick
    autoBuyEntry = snapToBeiTick(Math.max(recentSwingLow + tickSize, lastClose - atr * 0.25), 'nearest');
    buyBasis = 'Pullback ringan 0,25× ATR dari penutupan terakhir';
  }

  const buyEntry =
    overrides?.buyPrice && overrides.buyPrice > 0
      ? snapToBeiTick(overrides.buyPrice, 'nearest')
      : autoBuyEntry;

  const zoneLow = stepBeiTicks(buyEntry, -1);
  const zoneHigh = Math.max(buyEntry, Math.min(lastClose, stepBeiTicks(buyEntry, 1)));

  // --- Step B: Calculate 1) CUT LOSS FIRST (Structure Support + ATR Buffer, snapped floor to BEI tick) ---
  const atrBuffer = atr * 1.2;
  const clByAtr = snapToBeiTick(buyEntry - atrBuffer, 'floor');
  const clBySwing = stepBeiTicks(snapToBeiTick(recentSwingLow, 'floor'), -1);

  // Balance structural swing low with scalping discipline (min 1.2% / 2 ticks, max ~4.2%)
  let autoCutLoss: number;
  let clBasis: string;

  const swingDistPct = ((buyEntry - clBySwing) / buyEntry) * 100;
  if (clBySwing < buyEntry && swingDistPct >= 1.0 && swingDistPct <= 4.2) {
    autoCutLoss = clBySwing;
    clBasis = `1 tick di bawah Swing Low 12 hari (${formatPrice(recentSwingLow)})`;
  } else if (clBySwing < buyEntry && swingDistPct < 1.0) {
    autoCutLoss = Math.min(clBySwing, clByAtr);
    clBasis = `Buffer volatilitas 1,2× ATR(14) di bawah support terdekat`;
  } else {
    autoCutLoss = clByAtr;
    clBasis = `Batas volatilitas ketat 1,2× ATR(14) (${formatPrice(Math.round(atr))} Rp)`;
  }

  // Enforce minimum 2 ticks gap below entry so scalping noise doesn't trigger false CL
  const maxAllowedCL = stepBeiTicks(buyEntry, -2);
  if (autoCutLoss > maxAllowedCL) {
    autoCutLoss = maxAllowedCL;
  }

  let cutLossPrice =
    overrides?.cutLossPrice && overrides.cutLossPrice > 0
      ? snapToBeiTick(overrides.cutLossPrice, 'floor')
      : autoCutLoss;

  if (cutLossPrice >= buyEntry) {
    cutLossPrice = stepBeiTicks(buyEntry, -1);
  }

  const riskRp = buyEntry - cutLossPrice;
  const clDistanceTicks = countBeiTicksBetween(cutLossPrice, buyEntry);
  const clDistancePct = (riskRp / buyEntry) * 100;
  const atrMultiplier = atr > 0 ? riskRp / atr : 1;

  // --- Step C: Calculate 3) TAKE PROFIT (TP1 & TP2 from Resistance / Fibo / Risk-Reward) ---
  const resistanceCandidates: Array<{ price: number; label: string }> = [];

  if (recentSwingHigh > buyEntry) {
    resistanceCandidates.push({
      price: snapToBeiTick(recentSwingHigh, 'floor'),
      label: 'Resistance Swing High 12H',
    });
  }
  if (medSwingHigh > recentSwingHigh) {
    resistanceCandidates.push({
      price: snapToBeiTick(medSwingHigh, 'floor'),
      label: 'Resistance Swing High 25H',
    });
  }
  if (fibo) {
    for (const lv of fibo.levels) {
      if (lv.snappedPrice > buyEntry + tickSize) {
        resistanceCandidates.push({
          price: lv.snappedPrice,
          label: lv.ratio === 0 || lv.ratio === 1 ? 'Swing High Periode Aktif' : `Fibo ${lv.label}`,
        });
      }
    }
  }
  if (latest.ma50 !== null && latest.ma50 > buyEntry + tickSize * 2) {
    resistanceCandidates.push({
      price: snapToBeiTick(latest.ma50, 'floor'),
      label: 'Resistance Dinamis MA 50',
    });
  }

  // Deduplicate resistances sorted ascending
  resistanceCandidates.sort((a, b) => a.price - b.price);

  const minTp1 = snapToBeiTick(buyEntry + riskRp * 1.25, 'ceil');
  const idealTp1Max = snapToBeiTick(buyEntry + riskRp * 1.9, 'ceil');
  const matchedTp1 = resistanceCandidates.find(
    (r) => r.price >= minTp1 && r.price <= idealTp1Max
  );

  const autoTp1 = matchedTp1 ? matchedTp1.price : minTp1;
  const tp1Basis = matchedTp1
    ? `${matchedTp1.label} (R:R sehat)`
    : 'Proyeksi scalping 1,25× jarak risiko (BEI tick)';

  const tp1Price =
    overrides?.tp1Price && overrides.tp1Price > buyEntry
      ? snapToBeiTick(overrides.tp1Price, 'ceil')
      : autoTp1;

  const minTp2 = Math.max(
    stepBeiTicks(tp1Price, 2),
    snapToBeiTick(buyEntry + riskRp * 2.2, 'ceil')
  );
  const idealTp2Max = snapToBeiTick(buyEntry + riskRp * 3.5, 'ceil');
  const matchedTp2 = resistanceCandidates.find(
    (r) => r.price >= minTp2 && r.price <= idealTp2Max
  );

  const autoTp2 = matchedTp2 ? matchedTp2.price : minTp2;
  const tp2Basis = matchedTp2
    ? `${matchedTp2.label} (Target lanjutan)`
    : 'Ekstensi target 2,2× jarak risiko';

  let tp2Price =
    overrides?.tp2Price && overrides.tp2Price > tp1Price
      ? snapToBeiTick(overrides.tp2Price, 'ceil')
      : autoTp2;

  if (tp2Price <= tp1Price) {
    tp2Price = stepBeiTicks(tp1Price, 2);
  }

  const tp1GainRp = tp1Price - buyEntry;
  const tp2GainRp = tp2Price - buyEntry;
  const tp1RrRatio = riskRp > 0 ? tp1GainRp / riskRp : 0;
  const tp2RrRatio = riskRp > 0 ? tp2GainRp / riskRp : 0;

  const recommendation = evaluateTradeRecommendation({
    allCandles,
    fibo,
    toggles,
    cutLossPrice,
    buyEntry,
    zoneLow,
    zoneHigh,
    tp1Price,
    tp1RrRatio,
    atr,
    tickSize,
  });

  return {
    recommendation,
    cutLoss: {
      price: cutLossPrice,
      distanceRp: riskRp,
      distanceTicks: clDistanceTicks,
      distancePct: clDistancePct,
      basis: overrides?.cutLossPrice ? 'Penyesuaian manual (fraksi BEI)' : clBasis,
      atrMultiplier,
      swingSupport: recentSwingLow,
    },
    buy: {
      entryPrice: buyEntry,
      zoneLow,
      zoneHigh,
      lastClose,
      diffFromClosePct: ((buyEntry - lastClose) / lastClose) * 100,
      basis: overrides?.buyPrice ? 'Penyesuaian manual (fraksi BEI)' : buyBasis,
      tickSize,
    },
    takeProfit: {
      tp1: {
        price: tp1Price,
        gainRp: tp1GainRp,
        gainTicks: countBeiTicksBetween(buyEntry, tp1Price),
        gainPct: (tp1GainRp / buyEntry) * 100,
        rrRatio: tp1RrRatio,
        basis: overrides?.tp1Price ? 'Target manual TP1' : tp1Basis,
      },
      tp2: {
        price: tp2Price,
        gainRp: tp2GainRp,
        gainTicks: countBeiTicksBetween(buyEntry, tp2Price),
        gainPct: (tp2GainRp / buyEntry) * 100,
        rrRatio: tp2RrRatio,
        basis: overrides?.tp2Price ? 'Target manual TP2' : tp2Basis,
      },
    },
  };
}

/**
 * Calculates IDX lot position sizing (1 lot = 100 shares) on a strict NET basis
 * incorporating Buy Fee (default 0.17%) and Sell Fee (default 0.27%).
 */
export function computePositionSizing(
  plan: TradePlan,
  capital: number,
  riskPercent: number,
  lotSize = 100,
  buyFeePercent = 0.17,
  sellFeePercent = 0.27
): PositionSizing {
  const safeCapital = Math.max(0, capital);
  const safeRiskPct = Math.max(0.1, Math.min(10, riskPercent));
  const safeBuyFeePct = Math.max(0, Math.min(5, buyFeePercent));
  const safeSellFeePct = Math.max(0, Math.min(5, sellFeePercent));

  const buyFeeRate = safeBuyFeePct / 100;
  const sellFeeRate = safeSellFeePct / 100;

  const riskBudgetRp = (safeCapital * safeRiskPct) / 100;

  const entry = plan.buy.entryPrice;
  const clPrice = plan.cutLoss.price;
  const tp1Price = plan.takeProfit.tp1.price;
  const tp2Price = plan.takeProfit.tp2.price;

  // Net Risk per Share = (Buy * (1 + BuyFee)) - (CL * (1 - SellFee))
  const netBuyPerShare = entry * (1 + buyFeeRate);
  const netSellCLPerShare = clPrice * (1 - sellFeeRate);
  const riskPerShare = Math.max(1, netBuyPerShare - netSellCLPerShare);
  const riskPerLot = riskPerShare * lotSize;
  const netCostPerLot = netBuyPerShare * lotSize;

  const maxLotsByRisk = riskPerLot > 0 ? Math.floor(riskBudgetRp / riskPerLot) : 0;
  const maxLotsByCapital =
    netCostPerLot > 0 ? Math.floor(safeCapital / netCostPerLot) : 0;

  const recommendedLots = Math.max(0, Math.min(maxLotsByRisk, maxLotsByCapital));
  const totalShares = recommendedLots * lotSize;

  // Buy Side
  const buyGrossRp = totalShares * entry;
  const buyFeeRp = buyGrossRp * buyFeeRate;
  const capitalUsedRp = buyGrossRp + buyFeeRp; // Total Modal Keluar (Gross + Buy Fee)
  const capitalUsedPct = safeCapital > 0 ? (capitalUsedRp / safeCapital) * 100 : 0;
  const remainingCashRp = Math.max(0, safeCapital - capitalUsedRp);

  let cappedBy: 'RISK' | 'CAPITAL' | 'INSUFFICIENT' = 'RISK';
  if (recommendedLots === 0) {
    cappedBy = 'INSUFFICIENT';
  } else if (maxLotsByCapital < maxLotsByRisk) {
    cappedBy = 'CAPITAL';
  }

  // Breakeven Price (snapped UP to valid BEI tick so net proceeds >= total capital out)
  const rawBreakeven =
    sellFeeRate < 1 ? netBuyPerShare / (1 - sellFeeRate) : entry;
  let breakevenPrice = snapToBeiTick(rawBreakeven, 'ceil');
  if (breakevenPrice * (1 - sellFeeRate) < netBuyPerShare) {
    breakevenPrice = stepBeiTicks(breakevenPrice, 1);
  }
  const breakevenDiffTicks = countBeiTicksBetween(entry, breakevenPrice);
  const breakevenDiffPct = entry > 0 ? ((breakevenPrice - entry) / entry) * 100 : 0;

  // Scenario Helper: Sell Gross -> Sell Fee -> Net Proceeds -> Net PnL
  const calcSellScenario = (sellPrice: number) => {
    const sellGross = totalShares * sellPrice;
    const sellFee = sellGross * sellFeeRate;
    const netProceeds = sellGross - sellFee;
    const netPnl = netProceeds - capitalUsedRp;
    const totalFee = buyFeeRp + sellFee;
    return { sellGross, sellFee, netProceeds, netPnl, totalFee };
  };

  // Cut Loss Scenario
  const clScenario = calcSellScenario(clPrice);
  const estimatedLossAtCL = Math.max(0, -clScenario.netPnl);
  const estimatedLossPctCapital =
    safeCapital > 0 ? (estimatedLossAtCL / safeCapital) * 100 : 0;

  // TP1 Scenario
  const tp1Scenario = calcSellScenario(tp1Price);
  const estimatedProfitTP1 = tp1Scenario.netPnl;
  const estimatedProfitTP1PctCapital =
    safeCapital > 0 ? (estimatedProfitTP1 / safeCapital) * 100 : 0;

  // TP2 Scenario
  const tp2Scenario = calcSellScenario(tp2Price);
  const estimatedProfitTP2 = tp2Scenario.netPnl;
  const estimatedProfitTP2PctCapital =
    safeCapital > 0 ? (estimatedProfitTP2 / safeCapital) * 100 : 0;

  // Split Scenario: 50% TP1 + 50% TP2
  const lotsHalf1 = Math.ceil(recommendedLots / 2);
  const lotsHalf2 = recommendedLots - lotsHalf1;
  const splitSellGross =
    lotsHalf1 * lotSize * tp1Price + lotsHalf2 * lotSize * tp2Price;
  const splitSellFee = splitSellGross * sellFeeRate;
  const splitNetProceeds = splitSellGross - splitSellFee;
  const estimatedProfitSplit = splitNetProceeds - capitalUsedRp;
  const estimatedProfitSplitPctCapital =
    safeCapital > 0 ? (estimatedProfitSplit / safeCapital) * 100 : 0;
  const totalFeeSplit = buyFeeRp + splitSellFee;

  return {
    capital: safeCapital,
    riskPercent: safeRiskPct,
    riskBudgetRp,
    buyFeePercent: safeBuyFeePct,
    sellFeePercent: safeSellFeePct,
    riskPerShare,
    riskPerLot,
    maxLotsByRisk,
    maxLotsByCapital,
    recommendedLots,
    totalShares,
    buyGrossRp,
    buyFeeRp,
    capitalUsedRp,
    capitalUsedPct,
    remainingCashRp,
    cappedBy,
    breakevenPrice,
    breakevenDiffTicks,
    breakevenDiffPct,
    estimatedLossAtCL,
    estimatedLossPctCapital,
    totalFeeCL: clScenario.totalFee,
    estimatedProfitTP1,
    estimatedProfitTP1PctCapital,
    totalFeeTP1: tp1Scenario.totalFee,
    estimatedProfitTP2,
    estimatedProfitTP2PctCapital,
    totalFeeTP2: tp2Scenario.totalFee,
    estimatedProfitSplit,
    estimatedProfitSplitPctCapital,
    totalFeeSplit,
  };
}

/**
 * Generates an objective, concise Indonesian technical signal summary.
 */
export function buildTechnicalSummary(
  allCandles: EnrichedCandle[],
  fibo: FibonacciAnalysis | null,
  plan: TradePlan,
  symbol = 'BBCA',
  capital = 50_000_000,
  buyFeePercent = 0.17,
  sellFeePercent = 0.27
): TechnicalSummaryData | null {
  if (allCandles.length === 0) return null;
  const latest = allCandles[allCandles.length - 1];
  const close = latest.close;

  const aboveEma5 = latest.ema5 !== null && close >= latest.ema5;
  const aboveEma20 = latest.ema20 !== null && close >= latest.ema20;
  const aboveMa50 = latest.ma50 !== null && close >= latest.ma50;
  const ema5AboveEma20 = latest.ema5 !== null && latest.ema20 !== null && latest.ema5 >= latest.ema20;

  let trendLabel: TechnicalSummaryData['trendLabel'] = 'Konsolidasi / Sideways';
  let trendBias: TechnicalSummaryData['trendBias'] = 'NEUTRAL';
  let trendDescription = '';

  if (aboveEma5 && aboveEma20 && (latest.ma50 === null || aboveMa50) && ema5AboveEma20) {
    trendLabel = 'Uptrend Kuat';
    trendBias = 'BULLISH';
    trendDescription = `Penutupan ${symbol} di Rp${formatPrice(close)} bertahan di atas seluruh garis rata-rata utama, menunjukkan kendali pembeli jangka pendek hingga menengah.`;
  } else if (!aboveEma5 && aboveEma20 && (latest.ma50 === null || aboveMa50)) {
    trendLabel = 'Pullback dalam Uptrend';
    trendBias = 'BULLISH';
    trendDescription = `Harga mengalami koreksi wajar di bawah EMA 5 namun struktur menengah di atas EMA 20${latest.ma50 ? ' dan MA 50' : ''} masih terjaga.`;
  } else if (aboveEma5 && (!aboveEma20 || (latest.ma50 !== null && !aboveMa50))) {
    trendLabel = 'Rebound dalam Downtrend';
    trendBias = 'NEUTRAL';
    trendDescription = `Muncul dorongan pantulan jangka pendek di atas EMA 5, tetapi harga masih menguji area tahanan tren menengah.`;
  } else if (!aboveEma5 && !aboveEma20 && (latest.ma50 === null || !aboveMa50)) {
    trendLabel = 'Downtrend Aktif';
    trendBias = 'BEARISH';
    trendDescription = `Tekanan jual dominan dengan penutupan berada di bawah EMA 5, EMA 20${latest.ma50 ? ', dan MA 50' : ''}; eksekusi scalping wajib disiplin pada batas Cut Loss ketat.`;
  } else {
    trendLabel = 'Konsolidasi / Sideways';
    trendBias = 'NEUTRAL';
    trendDescription = `Pergerakan harga berada di antara rata-rata pendek dan menengah, menandakan fase keseimbangan permintaan dan penawaran.`;
  }

  // MA & Fibonacci positional details
  const maParts: string[] = [];
  if (latest.ema5 !== null) {
    const diff = ((close - latest.ema5) / latest.ema5) * 100;
    maParts.push(`EMA 5 (${formatPrice(Math.round(latest.ema5))}, ${formatPercent(diff)})`);
  }
  if (latest.ema20 !== null) {
    const diff = ((close - latest.ema20) / latest.ema20) * 100;
    maParts.push(`EMA 20 (${formatPrice(Math.round(latest.ema20))}, ${formatPercent(diff)})`);
  }
  if (latest.ma50 !== null) {
    const diff = ((close - latest.ma50) / latest.ma50) * 100;
    maParts.push(`MA 50 (${formatPrice(Math.round(latest.ma50))}, ${formatPercent(diff)})`);
  }

  let fiboPhrase = '';
  if (fibo) {
    const sorted = [...fibo.levels].sort((a, b) => a.price - b.price);
    let lower = sorted[0];
    let upper = sorted[sorted.length - 1];
    for (let i = 0; i < sorted.length - 1; i++) {
      if (close >= sorted[i].price && close <= sorted[i + 1].price) {
        lower = sorted[i];
        upper = sorted[i + 1];
        break;
      }
    }
    const modeText = fibo.mode === 'MANUAL' ? 'Fibonacci Manual (0 & 1)' : 'Fibonacci Auto';
    fiboPhrase = ` Pada rentang ${modeText} (${formatPrice(fibo.swingLow)}–${formatPrice(fibo.swingHigh)}), harga berada di zona antara Fibo ${lower.label} (${formatPrice(lower.snappedPrice)}) dan Fibo ${upper.label} (${formatPrice(upper.snappedPrice)}).`;
  }

  const maFiboPosition = `Posisi penutupan terhadap moving average: ${maParts.join(' · ')}.${fiboPhrase}`;

  // Momentum & volatility note using exact RSI & ATR condition labels
  const rsiCond = getRsiCondition(latest.rsi14);
  const rsiText =
    latest.rsi14 !== null && rsiCond
      ? `RSI(14) di ${latest.rsi14.toFixed(1).replace('.', ',')} — ${rsiCond.label}`
      : 'RSI(14) belum mencukupi 14 periode';

  const avgAtr = computeHistoricalAverageAtr(allCandles);
  const atrCond = getAtrCondition(latest.atr14, avgAtr);
  const atrText =
    latest.atr14 !== null && atrCond
      ? `ATR(14) sebesar ${formatIdr(latest.atr14)} vs rata-rata historis ${formatIdr(atrCond.averageAtr)} (${atrCond.label})`
      : latest.atr14 !== null
      ? `ATR(14) sebesar ${formatIdr(latest.atr14)} (${((latest.atr14 / close) * 100).toFixed(2).replace('.', ',')}% rentang gerak harian rata-rata)`
      : 'ATR(14) masih mengumpulkan sampel volatilitas';

  const momentumNote = `${rsiText}. ${atrText}.`;

  // Format modal label cleanly (e.g. "Rp50 juta" or exact IDR)
  const formatCapitalTag = (cap: number): string => {
    if (cap >= 1_000_000 && cap % 1_000_000 === 0) {
      return `Rp${cap / 1_000_000} juta`;
    }
    if (cap >= 1_000_000) {
      return `Rp${(cap / 1_000_000).toFixed(1).replace('.', ',')} juta`;
    }
    return formatIdr(cap);
  };

  const capitalTag = formatCapitalTag(capital);
  const buyFeeRate = Math.max(0, buyFeePercent) / 100;
  const sellFeeRate = Math.max(0, sellFeePercent) / 100;
  const buyFeeLabel = buyFeePercent.toFixed(2).replace('.', ',');
  const sellFeeLabel = sellFeePercent.toFixed(2).replace('.', ',');

  const netBuyBasis = plan.buy.entryPrice * (1 + buyFeeRate);
  const clNetLossPct =
    netBuyBasis > 0
      ? ((plan.cutLoss.price * (1 - sellFeeRate) - netBuyBasis) / netBuyBasis) * 100
      : -plan.cutLoss.distancePct;
  const tp1NetGainPct =
    netBuyBasis > 0
      ? ((plan.takeProfit.tp1.price * (1 - sellFeeRate) - netBuyBasis) / netBuyBasis) * 100
      : plan.takeProfit.tp1.gainPct;
  const tp2NetGainPct =
    netBuyBasis > 0
      ? ((plan.takeProfit.tp2.price * (1 - sellFeeRate) - netBuyBasis) / netBuyBasis) * 100
      : plan.takeProfit.tp2.gainPct;

  const cutLossRationale = `Cut Loss wajib dipatok duluan di ${formatIdr(plan.cutLoss.price)} (${formatPercent(-plan.cutLoss.distancePct, false)} / ${plan.cutLoss.distanceTicks} tick BEI, bersih sekitar ${formatPercent(clNetLossPct, false)} setelah fee) ngacu ke ${plan.cutLoss.basis.toLowerCase()}. Ya lu kira-kira aja lah, masa mau dibiarin loss bablas sampai 5% lebih? Modal ${capitalTag} bisa cepet kempes kalau lu ngeyel nggak mau buang pas jebol!`;

  const buyRationale =
    plan.recommendation.action === 'WAIT'
      ? `Area Buy bersyarat disiapin di rentang ${formatIdr(plan.buy.zoneLow)}–${formatIdr(plan.buy.zoneHigh)} dengan patokan ${formatIdr(plan.buy.entryPrice)} (fraksi BEI Rp${plan.buy.tickSize}), ngincer ${plan.buy.basis.toLowerCase()}. Status masih TUNGGU — tahan jempol lu, jangan asal hajar kanan di harga pucuk sebelum konfirmasi beneran tembus!`
      : `Area Buy idealnya antre di rentang ${formatIdr(plan.buy.zoneLow)}–${formatIdr(plan.buy.zoneHigh)} dengan patokan ${formatIdr(plan.buy.entryPrice)} (fraksi BEI Rp${plan.buy.tickSize}), manfaatin ${plan.buy.basis.toLowerCase()}. Jangan gatel hajar kanan di harga pucuk — sabar tunggu jemputan di area support biar jarak Cut Loss tetap tipis dan napas lu lega!`;

  const tpRationale = `Target cuan bertahap di TP1 ${formatIdr(plan.takeProfit.tp1.price)} (bersih ${formatPercent(tp1NetGainPct)} setelah fee beli ${buyFeeLabel}% & jual ${sellFeeLabel}%, R:R 1:${plan.takeProfit.tp1.rrRatio.toFixed(2).replace('.', ',')}) dan TP2 ${formatIdr(plan.takeProfit.tp2.price)} (bersih ${formatPercent(tp2NetGainPct)}, R:R 1:${plan.takeProfit.tp2.rrRatio.toFixed(2).replace('.', ',')}) ngacu ke ${plan.takeProfit.tp1.basis.toLowerCase()}. Begitu target kena jangan maruk lupa bungkus — cuan di layar belum jadi duit sebelum lu realisasi!`;

  return {
    trendLabel,
    trendBias,
    trendDescription,
    maFiboPosition,
    momentumNote,
    cutLossRationale,
    buyRationale,
    tpRationale,
  };
}
