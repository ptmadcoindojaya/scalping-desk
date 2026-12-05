import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';
import { formatPercent, formatPrice, formatVolumeCompact } from '../engine/beiTick';
import { EnrichedCandle, ParseResult } from '../types/trading';

interface CleanDataTableProps {
  symbol: string;
  candles: EnrichedCandle[];
  parseResult: ParseResult | null;
}

export function CleanDataTable({ symbol, candles, parseResult }: CleanDataTableProps) {
  const [searchDate, setSearchDate] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  const [rowLimit, setRowLimit] = useState<number>(25);

  const filtered = useMemo(() => {
    const q = searchDate.trim();
    const base = q
      ? candles.filter(
          (c) => c.dateDisplay.includes(q) || c.dateIso.includes(q)
        )
      : candles;
    return newestFirst ? [...base].reverse() : base;
  }, [candles, searchDate, newestFirst]);

  const visibleRows = useMemo(
    () => (rowLimit === -1 ? filtered : filtered.slice(0, rowLimit)),
    [filtered, rowLimit]
  );

  const handleExportCleanCsv = () => {
    if (candles.length === 0) return;
    const header = [
      'Tanggal_ISO',
      'Tanggal',
      'Open',
      'High',
      'Low',
      'Close',
      'Volume',
      'EMA5',
      'EMA20',
      'MA50',
      'RSI14',
      'ATR14',
    ].join(',');
    const lines = candles.map((c) =>
      [
        c.dateIso,
        c.dateDisplay,
        c.open,
        c.high,
        c.low,
        c.close,
        c.volume,
        c.ema5 !== null ? c.ema5.toFixed(2) : '',
        c.ema20 !== null ? c.ema20.toFixed(2) : '',
        c.ma50 !== null ? c.ma50.toFixed(2) : '',
        c.rsi14 !== null ? c.rsi14.toFixed(2) : '',
        c.atr14 !== null ? c.atr14.toFixed(2) : '',
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${symbol.toLowerCase()}_clean_indicators.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="data-bersih"
      className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden"
    >
      {/* Table Header & Controls */}
      <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Preview Data Bersih &amp; Hasil Parsing ({symbol})
          </h2>
          {parseResult && (
            <p className="text-xs text-[#94A3B8] mt-0.5 font-mono tabular-nums">
              {parseResult.parsedRows} baris valid · Pemisah{' '}
              {parseResult.delimiter === '\t' ? 'Tab' : `'${parseResult.delimiter}'`}
              {parseResult.wasReversedToChronological ? ' · Urutan dibalik ke kronologis' : ''}
              {parseResult.ignoredChangeColumn ? ' · Kolom Perubahan% diabaikan' : ''}
              {parseResult.skippedRows > 0 ? ` · ${parseResult.skippedRows} baris dilewati` : ''}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchDate}
              onChange={(e) => setSearchDate(e.target.value)}
              placeholder="Cari tanggal (mis. 11/2026)"
              aria-label="Cari tanggal pada tabel data bersih"
              className="pl-8 pr-3 py-1.5 w-48 text-xs font-mono text-[#E2E8F0] placeholder:text-[#64748B] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
            />
          </div>

          {/* Sort Order Toggle */}
          <button
            type="button"
            onClick={() => setNewestFirst((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{newestFirst ? 'Terbaru di Atas' : 'Kronologis (Lama → Baru)'}</span>
          </button>

          {/* Export Clean CSV */}
          <button
            type="button"
            onClick={handleExportCleanCsv}
            disabled={candles.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] disabled:opacity-40 border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Unduh CSV Bersih</span>
          </button>
        </div>
      </div>

      {/* Warnings if any */}
      {parseResult && parseResult.warnings.length > 0 && (
        <div className="px-5 py-2.5 bg-[#1D1810] border-b border-[#F59E0B]/25 text-xs text-[#FCD34D] space-y-0.5">
          {parseResult.warnings.map((w, i) => (
            <div key={i}>· {w}</div>
          ))}
        </div>
      )}

      {/* High-Density Tabular Data Grid */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#0D131F] border-b border-[#1E293B] text-[11px] font-medium text-[#94A3B8]">
              <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Tanggal</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Open</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">High</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Low</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Close</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Hitung Δ%</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Volume (Lembar)</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">EMA 5</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">EMA 20</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">MA 50</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">RSI 14</th>
              <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">ATR 14</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E293B]/60 font-mono tabular-nums text-xs">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={12}
                  className="py-8 text-center font-sans text-sm text-[#64748B]"
                >
                  Tidak ada baris yang cocok dengan pencarian &ldquo;{searchDate}&rdquo;.
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const isUp = (row.changePct ?? 0) > 0;
                const isDown = (row.changePct ?? 0) < 0;
                return (
                  <tr
                    key={row.dateIso}
                    className="hover:bg-[#172133]/70 transition-colors"
                  >
                    <td className="py-2.5 pl-5 pr-3 text-[#E2E8F0] whitespace-nowrap">
                      {row.dateDisplay}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#CBD5E1]">
                      {formatPrice(row.open)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#CBD5E1]">
                      {formatPrice(row.high)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#CBD5E1]">
                      {formatPrice(row.low)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#F8FAFC]">
                      {formatPrice(row.close)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        isUp
                          ? 'text-[#10B981]'
                          : isDown
                          ? 'text-[#F43F5E]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {row.changePct !== null ? formatPercent(row.changePct) : '—'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right text-[#CBD5E1]"
                      title={new Intl.NumberFormat('id-ID').format(row.volume)}
                    >
                      {new Intl.NumberFormat('id-ID').format(row.volume)}{' '}
                      <span className="text-[#64748B]">({formatVolumeCompact(row.volume)})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#38BDF8]">
                      {row.ema5 !== null ? formatPrice(Math.round(row.ema5)) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#F59E0B]">
                      {row.ema20 !== null ? formatPrice(Math.round(row.ema20)) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#A78BFA]">
                      {row.ma50 !== null ? formatPrice(Math.round(row.ma50)) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#CBD5E1]">
                      {row.rsi14 !== null ? row.rsi14.toFixed(1).replace('.', ',') : '—'}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right text-[#FB923C]">
                      {row.atr14 !== null ? formatPrice(Math.round(row.atr14)) : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer Pagination / Limit Control */}
      {filtered.length > 0 && (
        <div className="px-5 py-3 bg-[#0D131F] border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
          <span className="font-mono tabular-nums">
            Menampilkan {visibleRows.length} dari {filtered.length} hari bursa
          </span>

          <div className="flex items-center gap-1">
            {[15, 25, 50, -1].map((lim) => {
              const active = rowLimit === lim;
              return (
                <button
                  key={lim}
                  type="button"
                  onClick={() => setRowLimit(lim)}
                  className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E293B] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {lim === -1 ? 'Semua' : `${lim} baris`}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
