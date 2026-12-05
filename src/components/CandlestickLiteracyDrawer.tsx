import { useMemo, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import {
  CANDLESTICK_GUIDES,
  DetectedCandlestickPattern,
  PatternBias,
  PatternId,
} from '../engine/candlestickPatterns';

interface CandlestickLiteracyDrawerProps {
  symbol: string;
  isOpen: boolean;
  onClose: () => void;
  detectedPatterns: DetectedCandlestickPattern[];
  initialFocusId?: PatternId | null;
  buyFeePercent: number;
  sellFeePercent: number;
}

type FilterBias = 'ALL' | PatternBias;

/**
 * Clean inline SVG schematic for each classic candlestick pattern.
 */
function PatternDiagram({ id }: { id: PatternId }) {
  const bull = '#10B981';
  const bear = '#F43F5E';
  const neutral = '#CBD5E1';

  const renderBars = () => {
    switch (id) {
      case 'doji':
        return (
          <g>
            <line x1="40" y1="8" x2="40" y2="52" stroke={neutral} strokeWidth="2" />
            <line x1="30" y1="30" x2="50" y2="30" stroke={neutral} strokeWidth="2.5" />
          </g>
        );
      case 'hammer':
        return (
          <g>
            <line x1="40" y1="12" x2="40" y2="52" stroke={bull} strokeWidth="2" />
            <rect x="32" y="14" width="16" height="10" rx="1" fill={bull} />
          </g>
        );
      case 'inverted_hammer':
        return (
          <g>
            <line x1="40" y1="8" x2="40" y2="48" stroke={bull} strokeWidth="2" />
            <rect x="32" y="36" width="16" height="10" rx="1" fill={bull} />
          </g>
        );
      case 'shooting_star':
        return (
          <g>
            <line x1="40" y1="8" x2="40" y2="48" stroke={bear} strokeWidth="2" />
            <rect x="32" y="36" width="16" height="10" rx="1" fill={bear} />
          </g>
        );
      case 'hanging_man':
        return (
          <g>
            <line x1="40" y1="12" x2="40" y2="52" stroke={bear} strokeWidth="2" />
            <rect x="32" y="14" width="16" height="10" rx="1" fill={bear} />
          </g>
        );
      case 'bullish_engulfing':
        return (
          <g>
            <line x1="27" y1="18" x2="27" y2="44" stroke={bear} strokeWidth="1.8" />
            <rect x="21" y="24" width="12" height="14" rx="1" fill={bear} />
            <line x1="51" y1="10" x2="51" y2="50" stroke={bull} strokeWidth="1.8" />
            <rect x="44" y="16" width="14" height="28" rx="1" fill={bull} />
          </g>
        );
      case 'bearish_engulfing':
        return (
          <g>
            <line x1="27" y1="18" x2="27" y2="44" stroke={bull} strokeWidth="1.8" />
            <rect x="21" y="24" width="12" height="14" rx="1" fill={bull} />
            <line x1="51" y1="10" x2="51" y2="50" stroke={bear} strokeWidth="1.8" />
            <rect x="44" y="16" width="14" height="28" rx="1" fill={bear} />
          </g>
        );
      case 'three_white_soldiers':
        return (
          <g>
            <line x1="18" y1="30" x2="18" y2="52" stroke={bull} strokeWidth="1.6" />
            <rect x="13" y="34" width="10" height="14" rx="1" fill={bull} />
            <line x1="40" y1="20" x2="40" y2="42" stroke={bull} strokeWidth="1.6" />
            <rect x="35" y="23" width="10" height="15" rx="1" fill={bull} />
            <line x1="62" y1="9" x2="62" y2="32" stroke={bull} strokeWidth="1.6" />
            <rect x="57" y="12" width="10" height="15" rx="1" fill={bull} />
          </g>
        );
      case 'three_black_crows':
        return (
          <g>
            <line x1="18" y1="9" x2="18" y2="31" stroke={bear} strokeWidth="1.6" />
            <rect x="13" y="12" width="10" height="15" rx="1" fill={bear} />
            <line x1="40" y1="19" x2="40" y2="41" stroke={bear} strokeWidth="1.6" />
            <rect x="35" y="22" width="10" height="15" rx="1" fill={bear} />
            <line x1="62" y1="29" x2="62" y2="52" stroke={bear} strokeWidth="1.6" />
            <rect x="57" y="33" width="10" height="15" rx="1" fill={bear} />
          </g>
        );
      case 'morning_star':
        return (
          <g>
            <line x1="18" y1="10" x2="18" y2="40" stroke={bear} strokeWidth="1.6" />
            <rect x="13" y="14" width="10" height="22" rx="1" fill={bear} />
            <line x1="40" y1="38" x2="40" y2="52" stroke={neutral} strokeWidth="1.6" />
            <rect x="35" y="42" width="10" height="6" rx="1" fill={neutral} />
            <line x1="62" y1="12" x2="62" y2="42" stroke={bull} strokeWidth="1.6" />
            <rect x="57" y="16" width="10" height="22" rx="1" fill={bull} />
          </g>
        );
      case 'evening_star':
        return (
          <g>
            <line x1="18" y1="20" x2="18" y2="50" stroke={bull} strokeWidth="1.6" />
            <rect x="13" y="24" width="10" height="22" rx="1" fill={bull} />
            <line x1="40" y1="8" x2="40" y2="22" stroke={neutral} strokeWidth="1.6" />
            <rect x="35" y="12" width="10" height="6" rx="1" fill={neutral} />
            <line x1="62" y1="18" x2="62" y2="48" stroke={bear} strokeWidth="1.6" />
            <rect x="57" y="22" width="10" height="22" rx="1" fill={bear} />
          </g>
        );
    }
  };

  return (
    <svg
      width="80"
      height="60"
      viewBox="0 0 80 60"
      className="shrink-0 bg-[#0B0F17] border border-[#1E293B] rounded-lg"
      aria-hidden="true"
    >
      <line x1="6" y1="30" x2="74" y2="30" stroke="#1E293B" strokeDasharray="2 3" strokeWidth="1" />
      {renderBars()}
    </svg>
  );
}

export function CandlestickLiteracyDrawer({
  symbol,
  isOpen,
  onClose,
  detectedPatterns,
  initialFocusId,
  buyFeePercent,
  sellFeePercent,
}: CandlestickLiteracyDrawerProps) {
  const [filterBias, setFilterBias] = useState<FilterBias>('ALL');

  const detectedIds = useMemo(
    () => new Set(detectedPatterns.map((p) => p.id)),
    [detectedPatterns]
  );

  const visibleGuides = useMemo(() => {
    const base =
      filterBias === 'ALL'
        ? CANDLESTICK_GUIDES
        : CANDLESTICK_GUIDES.filter((g) => g.bias === filterBias);

    // If user clicked a specific detected pattern, bring it to top for zero-scroll reference
    if (initialFocusId) {
      return [...base].sort((a, b) => {
        if (a.id === initialFocusId) return -1;
        if (b.id === initialFocusId) return 1;
        return 0;
      });
    }
    return base;
  }, [filterBias, initialFocusId]);

  if (!isOpen) return null;

  const formatFee = (v: number) => v.toFixed(2).replace('.', ',');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="candlestick-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl h-full bg-[#111826] border-l border-[#2A3950] flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <div>
              <h2
                id="candlestick-drawer-title"
                className="font-display text-base font-bold text-[#F8FAFC]"
              >
                Literasi Candlestick Theory ({symbol})
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Panduan praktis pola harga teknikal, konteks lokasi, dan disiplin risiko scalping.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel Literasi Candlestick"
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Detection Summary Bar inside Drawer */}
        <div className="px-5 py-3 bg-[#0D131F] border-b border-[#1E293B] shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#CBD5E1]">
              <span className="text-[#94A3B8]">Terdeteksi pada data {symbol} aktif: </span>
              {detectedPatterns.length > 0 ? (
                <span className="font-semibold text-[#F8FAFC]">
                  {detectedPatterns.map((p) => p.name).join(' · ')}
                </span>
              ) : (
                <span className="text-[#94A3B8]">
                  Belum ada pola klasik utama pada 1–3 candle terakhir
                </span>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="inline-flex items-center p-0.5 bg-[#0B0F17] border border-[#1E293B] rounded-lg">
              {(
                [
                  { key: 'ALL', label: 'Semua' },
                  { key: 'BULLISH', label: 'Bullish' },
                  { key: 'BEARISH', label: 'Bearish' },
                  { key: 'NEUTRAL', label: 'Netral' },
                ] as const
              ).map((tab) => {
                const active = filterBias === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterBias(tab.key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#1E293B] text-[#38BDF8]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scrollable Pattern Reference List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#1E293B]">
          {visibleGuides.map((guide) => {
            const isDetectedNow = detectedIds.has(guide.id);
            const biasColor =
              guide.bias === 'BULLISH'
                ? 'text-[#10B981]'
                : guide.bias === 'BEARISH'
                ? 'text-[#F43F5E]'
                : 'text-[#FBBF24]';

            return (
              <article
                key={guide.id}
                className={`px-5 py-4 ${
                  isDetectedNow ? 'bg-[#152033]/70' : 'bg-transparent'
                }`}
              >
                <div className="flex items-start gap-4">
                  <PatternDiagram id={guide.id} />

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                        {guide.name}
                      </h3>
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-semibold ${biasColor}`}>
                          {guide.biasLabel}
                        </span>
                        <span aria-hidden="true" className="text-[#475569]">
                          ·
                        </span>
                        <span className="font-mono text-[#94A3B8]">
                          {guide.candleCount} candle
                        </span>
                        {isDetectedNow && (
                          <>
                            <span aria-hidden="true" className="text-[#475569]">
                              ·
                            </span>
                            <span className="font-semibold text-[#38BDF8]">
                              Aktif di {symbol}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs leading-relaxed">
                      <p className="text-[#E2E8F0]">
                        <span className="text-[#94A3B8] font-medium">Arti sinyal: </span>
                        {guide.signalMeaning}
                      </p>
                      <p className="text-[#CBD5E1]">
                        <span className="text-[#94A3B8] font-medium">Konteks lokasi: </span>
                        {guide.locationContext}
                      </p>
                      <p className="text-[#FDA4AF]/90">
                        <span className="text-[#FB7185] font-medium">Catatan risiko: </span>
                        {guide.riskNote}
                      </p>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Drawer Footer Risk Reminder */}
        <div className="px-5 py-3 bg-[#0D131F] border-t border-[#1E293B] text-xs text-[#94A3B8] shrink-0">
          Pola candlestick adalah sinyal konfirmasi visual, bukan jaminan arah harga. Selalu validasi posisi terhadap support/resistance, tetapkan{' '}
          <strong className="text-[#FDA4AF] font-medium">Cut Loss</strong> terlebih dahulu, lalu hitung potensi untung/rugi bersih setelah biaya beli{' '}
          <span className="font-mono text-[#E2E8F0]">{formatFee(buyFeePercent)}%</span> dan biaya jual{' '}
          <span className="font-mono text-[#E2E8F0]">{formatFee(sellFeePercent)}%</span>.
        </div>
      </div>
    </div>
  );
}
