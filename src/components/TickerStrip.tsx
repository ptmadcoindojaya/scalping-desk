import { useState } from 'react';
import { Database, Download, Trash2 } from 'lucide-react';
import {
  formatIdr,
  formatPercent,
  formatPrice,
  formatVolumeCompact,
} from '../engine/beiTick';
import {
  computeHistoricalAverageAtr,
  getAtrCondition,
  getRsiCondition,
} from '../engine/indicators';
import { EnrichedCandle, ParseResult, TickerConfig } from '../types/trading';

interface TickerStripProps {
  ticker: TickerConfig;
  candles: EnrichedCandle[];
  parseInfo: ParseResult | null;
  dataSourceLabel: string;
  lastSavedAtIso: string | null;
  hasLocalCache: boolean;
  onLoadSample: () => void;
  onDownloadLatestCsv: () => void;
  onResetCache: () => void;
}

function formatSavedTime(iso: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TickerStrip({
  ticker,
  candles,
  parseInfo,
  dataSourceLabel,
  lastSavedAtIso,
  hasLocalCache,
  onLoadSample,
  onDownloadLatestCsv,
  onResetCache,
}: TickerStripProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const latest = candles.length > 0 ? candles[candles.length - 1] : null;
  const first = candles.length > 0 ? candles[0] : null;

  const isUp = (latest?.changeRp ?? 0) > 0;
  const isDown = (latest?.changeRp ?? 0) < 0;
  const savedTimeStr = formatSavedTime(lastSavedAtIso);
  const rsiCond = getRsiCondition(latest?.rsi14);
  const avgAtr = computeHistoricalAverageAtr(candles);
  const atrCond = getAtrCondition(latest?.atr14, avgAtr);

  return (
    <section
      id="top"
      className="bg-[#111826] border border-[#1E293B] rounded-xl px-4 sm:px-5 py-4"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Left: Emiten & Last Close */}
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#94A3B8]">
              <span className="font-mono font-semibold text-[#F8FAFC] text-sm">
                {ticker.symbol}
              </span>
              {ticker.name && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#CBD5E1]">{ticker.name}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{ticker.exchange}</span>
              <span aria-hidden="true">·</span>
              <span>1 Lot = {ticker.lotSize} lembar</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#CBD5E1]">{dataSourceLabel}</span>
              {hasLocalCache && savedTimeStr && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#10B981] font-mono tabular-nums">
                    Tersimpan lokal {savedTimeStr}
                  </span>
                </>
              )}
            </div>

            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FAFC]">
                {latest ? formatIdr(latest.close) : '—'}
              </span>
              {latest && latest.changeRp !== null && latest.changePct !== null && (
                <span
                  className={`font-mono tabular-nums text-sm font-semibold ${
                    isUp
                      ? 'text-[#10B981]'
                      : isDown
                      ? 'text-[#F43F5E]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {isUp ? 'Naik ' : isDown ? 'Turun ' : ''}
                  {latest.changeRp > 0
                    ? `+${formatPrice(latest.changeRp)}`
                    : formatPrice(latest.changeRp)}{' '}
                  ({formatPercent(latest.changePct)})
                </span>
              )}
            </div>
          </div>

          {/* Core Session Metrics */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t xl:border-t-0 xl:border-l border-[#1E293B] pt-3 xl:pt-0 xl:pl-6">
            <div>
              <div className="text-xs text-[#94A3B8]">Tanggal Terakhir</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#E2E8F0]">
                {latest ? latest.dateDisplay : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#94A3B8]">Rentang Harian</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#E2E8F0]">
                {latest ? `${formatPrice(latest.low)} – ${formatPrice(latest.high)}` : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#94A3B8]">Volume</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#E2E8F0]">
                {latest ? formatVolumeCompact(latest.volume) : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#94A3B8]">RSI (14)</div>
              <div className="flex items-baseline gap-1.5">
                <span
                  className="font-mono tabular-nums text-sm font-semibold"
                  style={{ color: rsiCond?.color ?? '#E2E8F0' }}
                >
                  {latest?.rsi14 != null ? latest.rsi14.toFixed(1).replace('.', ',') : '—'}
                </span>
                {rsiCond && (
                  <span
                    className="text-[11px] font-medium whitespace-nowrap"
                    style={{ color: rsiCond.color }}
                  >
                    {rsiCond.shortLabel}
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#94A3B8]">ATR (14)</div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-sm font-semibold text-[#E2E8F0]">
                  {latest?.atr14 != null ? formatIdr(latest.atr14) : '—'}
                </span>
                {atrCond && (
                  <span
                    className="text-[11px] font-medium whitespace-nowrap"
                    style={{ color: atrCond.color }}
                    title={`Rata-rata ATR historis: ${formatIdr(atrCond.averageAtr)}`}
                  >
                    {atrCond.shortLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: History Metadata & Data Backup / Cache Controls */}
        <div className="flex flex-col items-start xl:items-end gap-2 border-t xl:border-t-0 border-[#1E293B] pt-3 xl:pt-0">
          {first && latest && (
            <div className="text-xs text-[#94A3B8] font-mono tabular-nums">
              {first.dateDisplay} → {latest.dateDisplay} · {parseInfo?.parsedRows ?? candles.length} hari bursa
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDownloadLatestCsv}
              disabled={candles.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#1A2333] hover:bg-[#243045] disabled:opacity-40 border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              <Download className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Unduh Data Terbaru (CSV)</span>
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              <Database className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Load Sample Data {ticker.symbol}</span>
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FDA4AF] bg-[#1C141A] hover:bg-[#2A1720] border border-[#4C1D2A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#F43F5E]" />
                <span>Reset / Hapus Cache</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#2A1219] border border-[#F43F5E]/50 rounded-lg">
                <span className="text-xs text-[#FDA4AF] whitespace-nowrap">Hapus cache lokal?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetCache();
                  }}
                  className="px-2 py-0.5 text-xs font-semibold text-[#0B0F17] bg-[#F43F5E] hover:bg-[#FB7185] rounded transition-colors whitespace-nowrap cursor-pointer"
                >
                  Ya, Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-0.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] rounded transition-colors whitespace-nowrap cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
