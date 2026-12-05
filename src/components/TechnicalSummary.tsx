import { AlertTriangle, BookOpen, CheckCircle2, Clock } from 'lucide-react';
import {
  DetectedCandlestickPattern,
  PatternId,
} from '../engine/candlestickPatterns';
import { TechnicalSummaryData, TradeRecommendation } from '../types/trading';

interface TechnicalSummaryProps {
  symbol: string;
  summary: TechnicalSummaryData | null;
  recommendation?: TradeRecommendation | null;
  lastDate: string | null;
  detectedPatterns: DetectedCandlestickPattern[];
  buyFeePercent: number;
  sellFeePercent: number;
  onOpenLiteracy: (focusId?: PatternId) => void;
}

export function TechnicalSummary({
  symbol,
  summary,
  recommendation,
  lastDate,
  detectedPatterns,
  buyFeePercent,
  sellFeePercent,
  onOpenLiteracy,
}: TechnicalSummaryProps) {
  if (!summary) return null;

  const biasColor =
    summary.trendBias === 'BULLISH'
      ? 'text-[#10B981]'
      : summary.trendBias === 'BEARISH'
      ? 'text-[#F43F5E]'
      : 'text-[#FBBF24]';

  const formatFee = (v: number) => v.toFixed(2).replace('.', ',');

  return (
    <section
      id="ringkasan"
      className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Ringkasan Sinyal Teknikal {symbol}
          </h2>
          {recommendation && (
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono font-bold tracking-wide rounded border ${
                recommendation.action === 'WAIT'
                  ? 'bg-[#2A200D] border-[#F59E0B]/50 text-[#FBBF24]'
                  : 'bg-[#0D2B22] border-[#10B981]/50 text-[#34D399]'
              }`}
            >
              {recommendation.action === 'WAIT' ? (
                <Clock className="w-3 h-3" />
              ) : (
                <CheckCircle2 className="w-3 h-3" />
              )}
              <span>{recommendation.label}</span>
            </span>
          )}
          <span className={`text-xs font-semibold ${biasColor}`}>
            {summary.trendLabel}
          </span>
        </div>
        {lastDate && (
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            Basis data s/d {lastDate} · Murni teknikal
          </span>
        )}
      </div>

      {/* Concise Dynamic Action Status Callout */}
      {recommendation && (
        <div
          className={`px-5 py-3 border-b border-[#1E293B] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            recommendation.action === 'WAIT'
              ? 'bg-[#1A160E]/65 text-[#FDE68A]'
              : 'bg-[#0D1E1A]/55 text-[#A7F3D0]'
          }`}
        >
          <div className="leading-relaxed">
            <strong className="font-mono font-bold mr-2">
              {recommendation.label}:
            </strong>
            <span className="text-[#E2E8F0]">{recommendation.shortReason}</span>
          </div>
          {recommendation.confirmationTriggers[0] && (
            <div className="text-[11px] text-[#7DD3FC] sm:text-right shrink-0 max-w-md">
              {recommendation.action === 'WAIT' ? 'Syarat BUY: ' : 'Aturan Main: '}
              {recommendation.confirmationTriggers[0]}
            </div>
          )}
        </div>
      )}

      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 text-sm leading-relaxed">
        {/* Left: Trend, MA/Fibo Position, Momentum */}
        <div className="lg:col-span-6 space-y-4">
          <div>
            <h3 className="text-xs font-semibold text-[#94A3B8] mb-1">
              Kondisi Tren Terkini
            </h3>
            <p className="text-[#E2E8F0]">{summary.trendDescription}</p>
          </div>

          <div className="pt-3 border-t border-[#1E293B]">
            <h3 className="text-xs font-semibold text-[#94A3B8] mb-1">
              Posisi Harga terhadap MA &amp; Fibonacci
            </h3>
            <p className="text-[#CBD5E1] font-mono text-[13px] leading-relaxed tabular-nums">
              {summary.maFiboPosition}
            </p>
          </div>

          <div className="pt-3 border-t border-[#1E293B]">
            <h3 className="text-xs font-semibold text-[#94A3B8] mb-1">
              Momentum RSI (14) &amp; Volatilitas ATR (14)
            </h3>
            <p className="text-[#CBD5E1]">{summary.momentumNote}</p>
          </div>
        </div>

        {/* Right: Rationale Ordered Strictly CL -> Buy -> TP */}
        <div className="lg:col-span-6 lg:border-l lg:border-[#1E293B] lg:pl-6 space-y-3.5">
          <h3 className="text-xs font-semibold text-[#94A3B8]">
            Dasar Penetapan Level Eksekusi
          </h3>

          <div className="space-y-3">
            <div>
              <div className="text-xs font-semibold text-[#FB7185]">
                1. Alasan Level Cut Loss
              </div>
              <p className="text-[#CBD5E1] mt-0.5 text-[13px]">
                {summary.cutLossRationale}
              </p>
            </div>

            <div className="pt-2.5 border-t border-[#1E293B]/70">
              <div className="text-xs font-semibold text-[#FBBF24]">
                2. Alasan Area Harga Buy
              </div>
              <p className="text-[#CBD5E1] mt-0.5 text-[13px]">
                {summary.buyRationale}
              </p>
            </div>

            <div className="pt-2.5 border-t border-[#1E293B]/70">
              <div className="text-xs font-semibold text-[#34D399]">
                3. Alasan Target Take Profit (TP1 &amp; TP2)
              </div>
              <p className="text-[#CBD5E1] mt-0.5 text-[13px]">
                {summary.tpRationale}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Automatic Candlestick Pattern Detection (Last 1-3 Candles) */}
      <div className="px-5 py-4 border-t border-[#1E293B] bg-[#0E1522]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h3 className="text-xs font-semibold text-[#CBD5E1]">
            Deteksi Otomatis Pola Candlestick (1–3 Candle Terakhir)
          </h3>
          <button
            type="button"
            onClick={() => onOpenLiteracy(detectedPatterns[0]?.id)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Buka Panduan Literasi Candlestick</span>
          </button>
        </div>

        {detectedPatterns.length > 0 ? (
          <div className="divide-y divide-[#1E293B]/70">
            {detectedPatterns.map((p) => {
              const color =
                p.bias === 'BULLISH'
                  ? 'text-[#10B981]'
                  : p.bias === 'BEARISH'
                  ? 'text-[#F43F5E]'
                  : 'text-[#FBBF24]';
              return (
                <div key={p.id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenLiteracy(p.id)}
                      className={`font-display font-bold hover:underline cursor-pointer ${color}`}
                    >
                      {p.name}
                    </button>
                    <span className={`font-medium ${color}`}>{p.biasLabel}</span>
                    <span aria-hidden="true" className="text-[#475569]">
                      ·
                    </span>
                    <span className="font-mono text-[#94A3B8] tabular-nums">
                      {p.datesInvolved.join(' → ')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#E2E8F0] leading-relaxed">
                    {p.summary} <span className="text-[#94A3B8]">{p.contextNote}</span>
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Tidak terdeteksi pola candlestick klasik utama (Doji, Hammer, Shooting Star, Engulfing, Three Soldiers/Crows, Morning/Evening Star) pada 1–3 candle terakhir {symbol}. Fokuskan bacaan pada struktur support/resistance, garis EMA/MA, dan level Fibonacci aktif.
          </p>
        )}

        <p className="mt-2.5 pt-2.5 border-t border-[#1E293B]/70 text-[11px] text-[#94A3B8] leading-relaxed">
          Catatan eksekusi: Sinyal pola candlestick tetap memerlukan konfirmasi level harga serta disiplin{' '}
          <strong className="text-[#FDA4AF] font-medium">Cut Loss</strong> sebelum menghitung potensi untung/rugi bersih setelah biaya beli{' '}
          <span className="font-mono text-[#CBD5E1]">{formatFee(buyFeePercent)}%</span> dan biaya jual{' '}
          <span className="font-mono text-[#CBD5E1]">{formatFee(sellFeePercent)}%</span>.
        </p>
      </div>

      {/* Disclaimer */}
      <div className="px-5 py-3 bg-[#0D131F] border-t border-[#1E293B] flex items-start gap-2.5 text-xs text-[#94A3B8]">
        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#CBD5E1] font-medium">Disclaimer:</strong> Aplikasi ini adalah alat bantu analisis teknikal berbasis data historis OHLCV {symbol} dan mengabaikan faktor fundamental maupun berita pasar. Seluruh perhitungan Cut Loss, Harga Buy, Take Profit, dan ukuran lot bersifat edukatif/referensi — bukan ajakan membeli atau menjual saham. Keputusan transaksi dan manajemen risiko sepenuhnya menjadi tanggung jawab pengguna.
        </p>
      </div>
    </section>
  );
}
