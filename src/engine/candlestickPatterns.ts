import { EnrichedCandle } from '../types/trading';

export type PatternBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

export type PatternId =
  | 'doji'
  | 'hammer'
  | 'inverted_hammer'
  | 'shooting_star'
  | 'hanging_man'
  | 'bullish_engulfing'
  | 'bearish_engulfing'
  | 'three_white_soldiers'
  | 'three_black_crows'
  | 'morning_star'
  | 'evening_star';

export interface PatternGuideItem {
  id: PatternId;
  groupTitle: string;
  name: string;
  candleCount: 1 | 2 | 3;
  bias: PatternBias;
  biasLabel: string;
  signalMeaning: string;
  locationContext: string;
  riskNote: string;
}

export interface DetectedCandlestickPattern {
  id: PatternId;
  name: string;
  candleCount: 1 | 2 | 3;
  bias: PatternBias;
  biasLabel: string;
  datesInvolved: string[];
  summary: string;
  contextNote: string;
}

/**
 * Curated Candlestick Theory Literacy Reference (100% Technical Analysis, IDX/BBCA Context).
 */
export const CANDLESTICK_GUIDES: PatternGuideItem[] = [
  {
    id: 'doji',
    groupTitle: 'Doji',
    name: 'Doji',
    candleCount: 1,
    bias: 'NEUTRAL',
    biasLabel: 'Netral / Indecision',
    signalMeaning:
      'Harga pembukaan dan penutupan hampir sama. Menunjukkan tarik-menarik seimbang antara pembeli dan penjual serta potensi jeda atau perubahan momentum.',
    locationContext:
      'Paling bermakna saat muncul di ujung reli (dekat resistance/swing high) atau akhir penurunan (dekat support/swing low). Kurang signifikan di tengah sideways.',
    riskNote:
      'Jangan entry hanya dari Doji. Tunggu candle konfirmasi berikutnya menembus High (bullish) atau Low (bearish) Doji dan tetap pasang Cut Loss ketat.',
  },
  {
    id: 'hammer',
    groupTitle: 'Hammer & Inverted Hammer',
    name: 'Hammer',
    candleCount: 1,
    bias: 'BULLISH',
    biasLabel: 'Bullish Reversal',
    signalMeaning:
      'Body kecil di bagian atas dengan ekor bawah panjang (>= 2× body). Menandakan tekanan jual sempat menekan harga, lalu diserap kuat oleh pembeli menjelang penutupan.',
    locationContext:
      'Valid jika terbentuk setelah fase penurunan atau pullback menyentuh area support, EMA 20/MA 50, atau rasio Fibonacci retracement.',
    riskNote:
      'Rentan false bounce saat tren turun masih kuat. Pastikan harga bertahan di atas Low Hammer sebagai acuan batas Cut Loss.',
  },
  {
    id: 'inverted_hammer',
    groupTitle: 'Hammer & Inverted Hammer',
    name: 'Inverted Hammer',
    candleCount: 1,
    bias: 'BULLISH',
    biasLabel: 'Bullish Reversal',
    signalMeaning:
      'Body kecil di bagian bawah dengan ekor atas panjang. Mengindikasikan upaya awal pembeli mendorong harga naik meski masih tertahan profit taking.',
    locationContext:
      'Efektif di area support kuat atau setelah penurunan beberapa hari berturut-turut dengan kondisi RSI mendekati area jenuh jual.',
    riskNote:
      'Memerlukan konfirmasi wajib berupa candle hijau yang ditutup lebih tinggi pada sesi berikutnya. Tanpa konfirmasi, tekanan jual bisa berlanjut.',
  },
  {
    id: 'shooting_star',
    groupTitle: 'Shooting Star & Hanging Man',
    name: 'Shooting Star',
    candleCount: 1,
    bias: 'BEARISH',
    biasLabel: 'Bearish Reversal',
    signalMeaning:
      'Body kecil di bawah dengan ekor atas panjang (>= 2× body). Menunjukkan penolakan (rejection) kuat oleh penjual setelah harga sempat menguat intraday.',
    locationContext:
      'Waspadai bila muncul setelah reli naik di area resistance, swing high, atau saat RSI mendekati/melewati 70.',
    riskNote:
      'Untuk scalper, hindari kejar beli (FOMO) di puncak. Jika sudah punya posisi, pertimbangkan realisasi profit bertahap atau naikkan trailing stop.',
  },
  {
    id: 'hanging_man',
    groupTitle: 'Shooting Star & Hanging Man',
    name: 'Hanging Man',
    candleCount: 1,
    bias: 'BEARISH',
    biasLabel: 'Bearish Reversal',
    signalMeaning:
      'Bentuk menyerupai Hammer (ekor bawah panjang, body kecil di atas), tetapi muncul di puncak tren naik — menandakan mulai masuknya tekanan jual besar intraday.',
    locationContext:
      'Hanya berlaku setelah tren naik atau dekat resistance. Jika muncul di dasar tren turun, pola yang sama dibaca sebagai Hammer.',
    riskNote:
      'Sinyal peringatan awal, bukan sinyal jual otomatis. Konfirmasi valid terjadi jika candle berikutnya ditutup di bawah body Hanging Man.',
  },
  {
    id: 'bullish_engulfing',
    groupTitle: 'Bullish Engulfing & Bearish Engulfing',
    name: 'Bullish Engulfing',
    candleCount: 2,
    bias: 'BULLISH',
    biasLabel: 'Bullish Reversal',
    signalMeaning:
      'Candle hijau kedua memiliki body yang menelan penuh body candle merah pertama. Menunjukkan peralihan kendali momentum secara agresif ke pihak pembeli.',
    locationContext:
      'Kuat jika muncul di area support / pullback menuju EMA 20 atau Fibonacci 0.382–0.618, terutama bila didukung volume di atas rata-rata.',
    riskNote:
      'Jika rentang candle kedua terlalu lebar, risiko jarak ke Cut Loss menjadi besar sehingga ukuran lot harus diperkecil atau tunggu retest pullback.',
  },
  {
    id: 'bearish_engulfing',
    groupTitle: 'Bullish Engulfing & Bearish Engulfing',
    name: 'Bearish Engulfing',
    candleCount: 2,
    bias: 'BEARISH',
    biasLabel: 'Bearish Reversal',
    signalMeaning:
      'Candle merah kedua menelan penuh body candle hijau sebelumnya. Mengindikasikan distribusi atau tekanan jual mendadak yang mendominasi penutupan.',
    locationContext:
      'Signifikan di area resistance, swing high, atau setelah reli cepat beberapa hari berturut-turut.',
    riskNote:
      'Tunda entry buy baru sampai tekanan jual mereda di support bawah. Jika memegang posisi, disiplin pada level Cut Loss atau amankan profit.',
  },
  {
    id: 'three_white_soldiers',
    groupTitle: 'Three White Soldiers & Three Black Crows',
    name: 'Three White Soldiers',
    candleCount: 3,
    bias: 'BULLISH',
    biasLabel: 'Bullish Continuation / Reversal',
    signalMeaning:
      'Tiga candle hijau solid beruntun dengan penutupan makin tinggi dan ekor atas relatif pendek. Mencerminkan akumulasi beli konsisten selama 3 hari bursa.',
    locationContext:
      'Ideal ketika muncul keluar dari fase konsolidasi bawah atau menembus MA 20 / MA 50 dengan dukungan volume stabil.',
    riskNote:
      'Setelah 3 hari naik beruntun, risiko pullback teknikal jangka pendek meningkat (overextended). Scalper sebaiknya menunggu pullback tipis ke area Buy daripada mengejar pucuk.',
  },
  {
    id: 'three_black_crows',
    groupTitle: 'Three White Soldiers & Three Black Crows',
    name: 'Three Black Crows',
    candleCount: 3,
    bias: 'BEARISH',
    biasLabel: 'Bearish Continuation / Reversal',
    signalMeaning:
      'Tiga candle merah solid beruntun dengan penutupan makin rendah. Menunjukkan tekanan distribusi kuat dan kendali penuh di pihak penjual.',
    locationContext:
      'Berbahaya bila muncul setelah gagal menembus resistance atau saat harga jebol ke bawah EMA 20 dan MA 50.',
    riskNote:
      'Hindari menangkap pisau jatuh sebelum ada candle penahan di support. Jika ingin spekulasi rebound, perketat risiko maksimal dan ukuran lot.',
  },
  {
    id: 'morning_star',
    groupTitle: 'Morning Star & Evening Star',
    name: 'Morning Star',
    candleCount: 3,
    bias: 'BULLISH',
    biasLabel: 'Bullish Reversal',
    signalMeaning:
      'Pola 3 candle: (1) candle merah panjang, (2) candle berbadan kecil / indecision di bawah, lalu (3) candle hijau kuat yang ditutup melewati titik tengah candle pertama.',
    locationContext:
      'Sangat relevan saat terbentuk di area swing low, support kuat, atau zona Fibonacci 0.618–0.786 setelah fase koreksi.',
    riskNote:
      'Konfirmasi lebih kuat bila volume candle ketiga meningkat. Tetapkan Cut Loss di bawah titik terendah candle tengah (star).',
  },
  {
    id: 'evening_star',
    groupTitle: 'Morning Star & Evening Star',
    name: 'Evening Star',
    candleCount: 3,
    bias: 'BEARISH',
    biasLabel: 'Bearish Reversal',
    signalMeaning:
      'Pola 3 candle: (1) candle hijau panjang, (2) candle berbadan kecil di atas menandakan kelelahan beli, lalu (3) candle merah kuat yang ditutup di bawah titik tengah candle pertama.',
    locationContext:
      'Peringatan pembalikan turun yang kuat bila muncul di puncak reli, area resistance mayor, atau kondisi RSI jenuh beli.',
    riskNote:
      'Hindari membuka posisi buy baru sebelum struktur kembali menguat. Prioritaskan perlindungan modal dan disiplin batas Cut Loss.',
  },
];

function candleStats(c: EnrichedCandle) {
  const range = Math.max(0, c.high - c.low);
  const body = Math.abs(c.close - c.open);
  const upperShadow = c.high - Math.max(c.open, c.close);
  const lowerShadow = Math.min(c.open, c.close) - c.low;
  const isBull = c.close > c.open;
  const isBear = c.close < c.open;
  const bodyRatio = range > 0 ? body / range : 0;
  const midBody = (c.open + c.close) / 2;
  return { range, body, upperShadow, lowerShadow, isBull, isBear, bodyRatio, midBody };
}

/**
 * Determines short-term prior trend context over the preceding 4-6 candles
 * before the pattern window so Hammer vs Hanging Man & Inverted Hammer vs Shooting Star
 * are classified accurately.
 */
function getPriorTrendContext(candles: EnrichedCandle[]): 'UP' | 'DOWN' | 'FLAT' {
  const n = candles.length;
  if (n < 4) return 'FLAT';

  const lookbackStart = Math.max(0, n - 7);
  const refEnd = Math.max(0, n - 2); // exclude the latest candle itself
  const startClose = candles[lookbackStart].close;
  const endClose = candles[refEnd].close;
  const pctMove = startClose > 0 ? ((endClose - startClose) / startClose) * 100 : 0;

  const latest = candles[n - 1];
  const aboveEma20 = latest.ema20 !== null && endClose > latest.ema20;
  const belowEma20 = latest.ema20 !== null && endClose < latest.ema20;

  if (pctMove >= 1.2 || (pctMove >= 0.4 && aboveEma20)) return 'UP';
  if (pctMove <= -1.2 || (pctMove <= -0.4 && belowEma20)) return 'DOWN';
  return 'FLAT';
}

/**
 * Automatically detects classic Candlestick Theory patterns on the last 1 to 3 candles
 * of the active BBCA dataset.
 */
export function detectRecentCandlestickPatterns(
  candles: EnrichedCandle[]
): DetectedCandlestickPattern[] {
  const n = candles.length;
  if (n === 0) return [];

  const detected: DetectedCandlestickPattern[] = [];
  const priorTrend = getPriorTrendContext(candles);

  const c3 = candles[n - 1];
  const s3 = candleStats(c3);

  // Average true range / range baseline for "meaningful candle" check
  const recentSlice = candles.slice(Math.max(0, n - 10));
  const avgRange =
    recentSlice.reduce((sum, c) => sum + Math.max(1, c.high - c.low), 0) /
    Math.max(1, recentSlice.length);

  // --- 1-CANDLE PATTERNS (on latest bar c3) ---
  if (s3.range > 0) {
    let matchedOneSidedReversal = false;

    // 1. Hammer / Hanging Man shape (long lower wick >= 2x body & >= 55% range, tiny upper wick, non-zero small body)
    const hasHammerShape =
      s3.body > 0 &&
      s3.bodyRatio <= 0.38 &&
      s3.lowerShadow >= Math.max(s3.body * 2, s3.range * 0.55) &&
      s3.upperShadow <= Math.max(s3.body * 0.45, s3.range * 0.18);

    if (hasHammerShape) {
      matchedOneSidedReversal = true;
      if (priorTrend === 'UP') {
        detected.push({
          id: 'hanging_man',
          name: 'Hanging Man',
          candleCount: 1,
          bias: 'BEARISH',
          biasLabel: 'Bearish Reversal',
          datesInvolved: [c3.dateDisplay],
          summary:
            'Ekor bawah panjang dengan body kecil muncul setelah fase naik — peringatan awal mulai masuknya tekanan jual intraday.',
          contextNote:
            'Butuh konfirmasi candle merah berikutnya di bawah body sebelum menyimpulkan pembalikan turun.',
        });
      } else {
        detected.push({
          id: 'hammer',
          name: 'Hammer',
          candleCount: 1,
          bias: 'BULLISH',
          biasLabel: 'Bullish Reversal',
          datesInvolved: [c3.dateDisplay],
          summary:
            'Ekor bawah panjang (>= 2× body) menunjukkan penolakan harga rendah dan serapan beli menjelang penutupan.',
          contextNote:
            'Pantau konfirmasi penguatan lanjutan dan jadikan area bawah ekor Hammer sebagai acuan batas risiko.',
        });
      }
    }

    // 2. Shooting Star / Inverted Hammer shape (long upper wick >= 2x body & >= 55% range, tiny lower wick)
    const hasShootingStarShape =
      !matchedOneSidedReversal &&
      s3.body > 0 &&
      s3.bodyRatio <= 0.38 &&
      s3.upperShadow >= Math.max(s3.body * 2, s3.range * 0.55) &&
      s3.lowerShadow <= Math.max(s3.body * 0.45, s3.range * 0.18);

    if (hasShootingStarShape) {
      matchedOneSidedReversal = true;
      if (priorTrend === 'DOWN') {
        detected.push({
          id: 'inverted_hammer',
          name: 'Inverted Hammer',
          candleCount: 1,
          bias: 'BULLISH',
          biasLabel: 'Bullish Reversal',
          datesInvolved: [c3.dateDisplay],
          summary:
            'Ekor atas panjang pasca penurunan mengindikasikan upaya awal pembeli menguji suplai di atas.',
          contextNote:
            'Wajib menunggu konfirmasi penutupan hijau berikutnya agar tidak terjebak lanjutan tren turun.',
        });
      } else {
        detected.push({
          id: 'shooting_star',
          name: 'Shooting Star',
          candleCount: 1,
          bias: 'BEARISH',
          biasLabel: 'Bearish Reversal',
          datesInvolved: [c3.dateDisplay],
          summary:
            'Ekor atas panjang (>= 2× body) memperlihatkan penolakan kuat di harga tinggi oleh tekanan jual.',
          contextNote:
            'Hindari mengejar beli di pucuk; perhatikan reaksi di area resistance terdekat dan disiplin Cut Loss.',
        });
      }
    }

    // 3. Doji: open === close OR tiny body (<= 11% range) without one-sided hammer/shooting star body
    if (!matchedOneSidedReversal && (s3.body === 0 || s3.bodyRatio <= 0.11)) {
      detected.push({
        id: 'doji',
        name: 'Doji',
        candleCount: 1,
        bias: 'NEUTRAL',
        biasLabel: 'Netral / Indecision',
        datesInvolved: [c3.dateDisplay],
        summary: `Penutupan (${c3.close}) hampir sejajar dengan pembukaan (${c3.open}), menandakan keseimbangan sementara antara pembeli dan penjual.`,
        contextNote:
          priorTrend === 'UP'
            ? 'Muncul setelah kenaikan jangka pendek — waspadai potensi jeda atau koreksi jika Low ditembus.'
            : priorTrend === 'DOWN'
            ? 'Muncul setelah tekanan turun — pantau konfirmasi tembus High untuk potensi pantulan.'
            : 'Muncul di fase konsolidasi — tunggu breakout arah yang jelas sebelum entry.',
      });
    }
  }

  // --- 2-CANDLE PATTERNS (c2 + c3) ---
  if (n >= 2) {
    const c2 = candles[n - 2];
    const s2 = candleStats(c2);

    // Bullish Engulfing
    if (
      s2.isBear &&
      s3.isBull &&
      s3.body > s2.body * 1.05 &&
      c3.open <= c2.close &&
      c3.close >= c2.open &&
      s3.body >= avgRange * 0.35
    ) {
      detected.push({
        id: 'bullish_engulfing',
        name: 'Bullish Engulfing',
        candleCount: 2,
        bias: 'BULLISH',
        biasLabel: 'Bullish Reversal',
        datesInvolved: [c2.dateDisplay, c3.dateDisplay],
        summary:
          'Body candle hijau terakhir menelan penuh body candle merah sebelumnya, menunjukkan dorongan beli dominan.',
        contextNote:
          'Efektif bila muncul dekat support/EMA; perhatikan jarak ke Cut Loss agar tetap dalam batas risiko maksimal.',
      });
    }

    // Bearish Engulfing
    if (
      s2.isBull &&
      s3.isBear &&
      s3.body > s2.body * 1.05 &&
      c3.open >= c2.close &&
      c3.close <= c2.open &&
      s3.body >= avgRange * 0.35
    ) {
      detected.push({
        id: 'bearish_engulfing',
        name: 'Bearish Engulfing',
        candleCount: 2,
        bias: 'BEARISH',
        biasLabel: 'Bearish Reversal',
        datesInvolved: [c2.dateDisplay, c3.dateDisplay],
        summary:
          'Body candle merah terakhir menelan penuh body candle hijau sebelumnya, menandakan tekanan jual agresif.',
        contextNote:
          'Waspadai potensi koreksi lanjutan; tunggu harga stabil di area support sebelum mengambil entry scalping.',
      });
    }
  }

  // --- 3-CANDLE PATTERNS (c1 + c2 + c3) ---
  if (n >= 3) {
    const c1 = candles[n - 3];
    const c2 = candles[n - 2];
    const s1 = candleStats(c1);
    const s2 = candleStats(c2);

    // Three White Soldiers
    const isThreeWhiteSoldiers =
      s1.isBull &&
      s2.isBull &&
      s3.isBull &&
      s1.bodyRatio >= 0.45 &&
      s2.bodyRatio >= 0.45 &&
      s3.bodyRatio >= 0.45 &&
      c2.close > c1.close &&
      c3.close > c2.close &&
      c2.open >= c1.open &&
      c3.open >= c2.open &&
      s1.upperShadow <= s1.body * 0.65 &&
      s2.upperShadow <= s2.body * 0.65 &&
      s3.upperShadow <= s3.body * 0.65;

    if (isThreeWhiteSoldiers) {
      detected.push({
        id: 'three_white_soldiers',
        name: 'Three White Soldiers',
        candleCount: 3,
        bias: 'BULLISH',
        biasLabel: 'Bullish Continuation / Reversal',
        datesInvolved: [c1.dateDisplay, c2.dateDisplay, c3.dateDisplay],
        summary:
          'Tiga candle hijau solid berturut-turut dengan penutupan semakin tinggi mengonfirmasi momentum beli konsisten.',
        contextNote:
          'Momentum kuat, namun hindari FOMO di ujung reli 3 hari — prioritaskan entry pullback tipis di area Buy.',
      });
    }

    // Three Black Crows
    const isThreeBlackCrows =
      s1.isBear &&
      s2.isBear &&
      s3.isBear &&
      s1.bodyRatio >= 0.45 &&
      s2.bodyRatio >= 0.45 &&
      s3.bodyRatio >= 0.45 &&
      c2.close < c1.close &&
      c3.close < c2.close &&
      c2.open <= c1.open &&
      c3.open <= c2.open &&
      s1.lowerShadow <= s1.body * 0.65 &&
      s2.lowerShadow <= s2.body * 0.65 &&
      s3.lowerShadow <= s3.body * 0.65;

    if (isThreeBlackCrows) {
      detected.push({
        id: 'three_black_crows',
        name: 'Three Black Crows',
        candleCount: 3,
        bias: 'BEARISH',
        biasLabel: 'Bearish Continuation / Reversal',
        datesInvolved: [c1.dateDisplay, c2.dateDisplay, c3.dateDisplay],
        summary:
          'Tiga candle merah solid beruntun dengan penutupan makin rendah menandakan tekanan distribusi dominan.',
        contextNote:
          'Sangat berisiko melawan arah tanpa konfirmasi support; disiplin penuh pada batas Cut Loss dan ukuran lot kecil.',
      });
    }

    // Morning Star
    const isMorningStar =
      s1.isBear &&
      s1.body >= avgRange * 0.4 &&
      s2.body <= s1.body * 0.45 &&
      Math.max(c2.open, c2.close) <= s1.midBody &&
      s3.isBull &&
      s3.body >= avgRange * 0.35 &&
      c3.close >= s1.midBody;

    if (isMorningStar) {
      detected.push({
        id: 'morning_star',
        name: 'Morning Star',
        candleCount: 3,
        bias: 'BULLISH',
        biasLabel: 'Bullish Reversal',
        datesInvolved: [c1.dateDisplay, c2.dateDisplay, c3.dateDisplay],
        summary:
          'Struktur 3 candle (tekanan turun → jeda body kecil → dorongan naik melewati tengah candle pertama) menandakan potensi balik arah naik.',
        contextNote:
          'Konfirmasi valid bila harga bertahan di atas titik terendah candle tengah; tetap perhitungkan fee transaksi bersih.',
      });
    }

    // Evening Star
    const isEveningStar =
      s1.isBull &&
      s1.body >= avgRange * 0.4 &&
      s2.body <= s1.body * 0.45 &&
      Math.min(c2.open, c2.close) >= s1.midBody &&
      s3.isBear &&
      s3.body >= avgRange * 0.35 &&
      c3.close <= s1.midBody;

    if (isEveningStar) {
      detected.push({
        id: 'evening_star',
        name: 'Evening Star',
        candleCount: 3,
        bias: 'BEARISH',
        biasLabel: 'Bearish Reversal',
        datesInvolved: [c1.dateDisplay, c2.dateDisplay, c3.dateDisplay],
        summary:
          'Struktur 3 candle (reli naik → jeda body kecil di atas → tekanan jual menembus titik tengah candle pertama) memberi sinyal pelemahan.',
        contextNote:
          'Waspadai pembalikan turun di area resistance; utamakan pengamanan modal dan level Cut Loss.',
      });
    }
  }

  // Prioritize multi-candle stronger patterns first (3 -> 2 -> 1)
  return detected.sort((a, b) => b.candleCount - a.candleCount);
}
