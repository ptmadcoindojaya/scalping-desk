import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ClipboardPaste,
  Database,
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { MAX_TICKERS } from '../config/tickers';
import {
  formatIdr,
  formatPercent,
  formatPrice,
  getBeiTickSize,
} from '../engine/beiTick';
import { PortfolioDashboardOverview } from '../engine/dashboardMath';
import { computeDropTargetIndex } from '../engine/storage';

interface DashboardSummaryProps {
  overview: PortfolioDashboardOverview;
  capital: number;
  buyFeePercent: number;
  sellFeePercent: number;
  isCustomOrder: boolean;
  onOpenTickerTerminal: (symbol: string) => void;
  onOpenTickerRealisasi: (symbol: string) => void;
  onLoadSampleForTicker: (symbol: string) => void;
  onOpenAddTicker: () => void;
  onReorderTickers: (fromIndex: number, toIndex: number) => void;
  onResetTickerOrder: () => void;
  onStepTickerLastPrice: (symbol: string, steps: number) => void;
  onOpenQuickPasteForTicker: (symbol: string) => void;
}

export function DashboardSummary({
  overview,
  capital,
  buyFeePercent,
  sellFeePercent,
  isCustomOrder,
  onOpenTickerTerminal,
  onOpenTickerRealisasi,
  onLoadSampleForTicker,
  onOpenAddTicker,
  onReorderTickers,
  onResetTickerOrder,
  onStepTickerLastPrice,
  onOpenQuickPasteForTicker,
}: DashboardSummaryProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    index: number;
    position: 'above' | 'below';
  } | null>(null);

  const formatFee = (v: number) => v.toFixed(2).replace('.', ',');
  const formatSignedRp = (v: number) =>
    v >= 0 ? `+${formatIdr(v)}` : formatIdr(v);
  const formatSignedPct = (v: number) =>
    `${v >= 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')}%`;

  const isAtLimit = overview.tickerCount >= MAX_TICKERS;
  const canReorder = overview.rows.length > 1;

  const handleDragStart = (
    e: React.DragEvent<HTMLTableRowElement>,
    idx: number
  ) => {
    if (!canReorder) return;
    setDraggedIndex(idx);
    setDropIndicator(null);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (
    e: React.DragEvent<HTMLTableRowElement>,
    idx: number
  ) => {
    if (!canReorder || draggedIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'above' | 'below' =
      e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';

    const targetIdx = computeDropTargetIndex(draggedIndex, idx, position);
    if (targetIdx === null) {
      if (dropIndicator !== null) setDropIndicator(null);
      return;
    }

    if (
      dropIndicator?.index !== idx ||
      dropIndicator?.position !== position
    ) {
      setDropIndicator({ index: idx, position });
    }
  };

  const handleDrop = (
    e: React.DragEvent<HTMLTableRowElement>,
    idx: number
  ) => {
    e.preventDefault();
    if (!canReorder || draggedIndex === null) {
      setDraggedIndex(null);
      setDropIndicator(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'above' | 'below' =
      e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';

    const targetIdx = computeDropTargetIndex(draggedIndex, idx, position);
    if (targetIdx !== null && targetIdx !== draggedIndex) {
      onReorderTickers(draggedIndex, targetIdx);
    }

    setDraggedIndex(null);
    setDropIndicator(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDropIndicator(null);
  };

  return (
    <div id="dashboard" className="space-y-5">
      {/* 1. RINGKASAN PORTOFOLIO & MODAL AWAL Rp50.000.000 */}
      <section
        aria-label="Ringkasan Portofolio Multi-Ticker"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {/* Card 1: Jumlah Ticker Dipantau */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">Ticker Dipantau</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
                {overview.tickerCount} / {MAX_TICKERS}
              </span>
              <span className="text-xs text-[#94A3B8]">emiten BEI</span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] flex items-center justify-between gap-2 text-xs">
            <span className="text-[#94A3B8]">
              {overview.tickersWithRunningTrades} ticker ada posisi aktif
            </span>
            <button
              type="button"
              onClick={onOpenAddTicker}
              className="text-[#38BDF8] hover:text-[#7DD3FC] font-medium whitespace-nowrap cursor-pointer"
            >
              {isAtLimit ? 'Kelola' : '+ Tambah'}
            </button>
          </div>
        </div>

        {/* Card 2: Total Modal Terpakai (incl. fee beli 0,17%) */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">
              Total Modal Terpakai (incl. fee {formatFee(buyFeePercent)}%)
            </div>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
              <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
                {formatIdr(overview.totalModalUsedRp)}
              </span>
              <span className="font-mono tabular-nums text-xs text-[#94A3B8]">
                {overview.totalModalUsedPct.toFixed(1).replace('.', ',')}%
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="font-sans text-[#94A3B8]">Total Posisi Aktif</span>
            <span className="text-[#E2E8F0] font-semibold">
              {overview.totalActiveLots} Lot (
              {new Intl.NumberFormat('id-ID').format(overview.totalActiveLots * 100)} lbr)
            </span>
          </div>
        </div>

        {/* Card 3: Sisa Kas Tersedia dari Rp50.000.000 */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">
              Sisa Kas dari {formatIdr(capital)}
            </div>
            <div className="mt-1.5">
              <span
                className={`font-mono tabular-nums text-2xl font-bold ${
                  overview.remainingCashRp < 0 ? 'text-[#F43F5E]' : 'text-[#F8FAFC]'
                }`}
              >
                {formatIdr(overview.remainingCashRp)}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] text-xs text-[#94A3B8]">
            {overview.remainingCashRp < 0
              ? 'Alokasi running trade melebihi pagu modal awal'
              : 'Kas bebas tersedia lintas seluruh ticker aktif'}
          </div>
        </div>

        {/* Card 4: Total Estimasi Untung / Rugi Bersih (Net) Running Trade */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">
              Total Running Trade Net P/L
            </div>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
              <span
                className={`font-mono tabular-nums text-2xl font-bold ${
                  overview.totalActiveLots === 0
                    ? 'text-[#94A3B8]'
                    : overview.totalRunningNetPnlRp >= 0
                    ? 'text-[#10B981]'
                    : 'text-[#F43F5E]'
                }`}
              >
                {overview.totalActiveLots === 0
                  ? 'Rp0'
                  : formatSignedRp(overview.totalRunningNetPnlRp)}
              </span>
              {overview.totalActiveLots > 0 && (
                <span
                  className={`font-mono tabular-nums text-xs font-semibold ${
                    overview.totalRunningNetPnlRp >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                  }`}
                >
                  {formatSignedPct(overview.totalRunningNetPnlPctUsed)}
                </span>
              )}
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] space-y-0.5 text-[11px] font-mono tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">
                Net fee {formatFee(buyFeePercent)}% / {formatFee(sellFeePercent)}%
              </span>
              <span className="text-[#CBD5E1]">
                {formatSignedPct(overview.totalRunningNetPnlPctCapital)} modal
              </span>
            </div>
            {overview.totalClosedRealizedNetPnlRp !== 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-sans text-[#64748B]">Realisasi Tertutup</span>
                <span
                  className={
                    overview.totalClosedRealizedNetPnlRp >= 0
                      ? 'text-[#10B981]'
                      : 'text-[#F43F5E]'
                  }
                >
                  {formatSignedRp(overview.totalClosedRealizedNetPnlRp)}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. TABEL RINGKASAN SEMUA TICKER (MAKSIMAL 5) & RUNNING TRADE */}
      <section className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Dashboard Ringkasan Ticker &amp; Running Trade
              </h2>
              {draggedIndex !== null && (
                <span className="text-[11px] font-medium text-[#38BDF8]">
                  Seret ke garis biru posisi tujuan lalu lepas
                </span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Pantauan harga terakhir, prioritas eksekusi (Cut Loss → Buy → TP1), serta estimasi net P/L.
              {canReorder && ' Seret ikon ⋮⋮ atau klik ↑↓ untuk atur urutan 1–5.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenQuickPasteForTicker(
                  overview.rows[0]?.ticker.symbol ?? 'BBCA'
                )
              }
              title="Salin 1 atau beberapa baris dari tabel Data Historis id.investing.com untuk update cepat"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#38BDF8] bg-[#0F1B2D] hover:bg-[#162742] border border-[#38BDF8]/40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste Investing.com</span>
            </button>

            {canReorder && (
              <button
                type="button"
                onClick={onResetTickerOrder}
                disabled={!isCustomOrder}
                title={
                  isCustomOrder
                    ? 'Kembalikan urutan ticker ke bawaan awal'
                    : 'Urutan ticker sudah sesuai bawaan awal'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  isCustomOrder
                    ? 'text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] hover:text-[#F8FAFC] border-[#2A3950] cursor-pointer'
                    : 'text-[#475569] bg-[#0F1522] border-[#1E293B] cursor-not-allowed'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Urutan</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAddTicker}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAtLimit ? 'Kelola / Ganti Ticker (5/5)' : 'Tambah Ticker'}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0D131F] border-b border-[#1E293B] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-2.5 pl-4 pr-2 whitespace-nowrap w-[104px]">Urutan</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Ticker</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Harga Terakhir</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status Sinyal</th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  Level Eksekusi (CL → Buy → TP1)
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  Running Trade Aktif
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  Estimasi Net P/L @Terakhir
                </th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody
              className="divide-y divide-[#1E293B]/70 text-xs"
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDropIndicator(null);
                }
              }}
            >
              {overview.rows.map((row, idx) => {
                const isUp = (row.changeRp ?? 0) > 0;
                const isDown = (row.changeRp ?? 0) < 0;
                const hasRunning = row.activeLots > 0;
                const isProfit = row.activeNetPnlRp >= 0;
                const isDragging = draggedIndex === idx;
                const isDropAbove =
                  dropIndicator?.index === idx && dropIndicator.position === 'above';
                const isDropBelow =
                  dropIndicator?.index === idx && dropIndicator.position === 'below';

                return (
                  <tr
                    key={row.ticker.symbol}
                    draggable={canReorder}
                    onDragStart={(e) => handleDragStart(e, idx)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDrop={(e) => handleDrop(e, idx)}
                    onDragEnd={handleDragEnd}
                    className={`transition-colors align-middle ${
                      isDragging
                        ? 'opacity-45 bg-[#162236] outline-1 outline-dashed outline-[#38BDF8]/70'
                        : isDropAbove
                        ? 'bg-[#0F2438]/65 shadow-[inset_0_3px_0_0_#38BDF8]'
                        : isDropBelow
                        ? 'bg-[#0F2438]/65 shadow-[inset_0_-3px_0_0_#38BDF8]'
                        : 'hover:bg-[#172133]/60'
                    }`}
                  >
                    {/* Pegangan Drag (⋮⋮) + Nomor Urut + Tombol Naik/Turun (↑/↓) */}
                    <td className="py-3.5 pl-4 pr-2 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          title={
                            canReorder
                              ? `Seret untuk ubah urutan ${row.ticker.symbol}`
                              : 'Tambahkan ticker lain untuk mengatur urutan'
                          }
                          aria-label={`Pegangan drag ${row.ticker.symbol}`}
                          className={`inline-flex items-center justify-center w-6 h-6 rounded transition-colors ${
                            canReorder
                              ? 'text-[#64748B] hover:text-[#38BDF8] hover:bg-[#1A2538] cursor-grab active:cursor-grabbing'
                              : 'text-[#334155] cursor-default'
                          }`}
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>

                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#64748B] w-3.5 text-center select-none">
                          {idx + 1}
                        </span>

                        <div
                          draggable={false}
                          onMouseDown={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-0.5 ml-0.5"
                        >
                          <button
                            type="button"
                            disabled={!canReorder || idx === 0}
                            onClick={() => onReorderTickers(idx, idx - 1)}
                            title={
                              idx === 0
                                ? 'Sudah di urutan paling atas'
                                : `Geser ${row.ticker.symbol} naik ke urutan ${idx}`
                            }
                            aria-label={`Geser ${row.ticker.symbol} naik`}
                            className={`w-6 h-6 inline-flex items-center justify-center rounded border transition-colors ${
                              canReorder && idx > 0
                                ? 'bg-[#1A2333] hover:bg-[#263348] border-[#2A3950] text-[#CBD5E1] hover:text-[#38BDF8] cursor-pointer'
                                : 'bg-[#0F1522] border-[#1E293B] text-[#334155] cursor-not-allowed'
                            }`}
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={!canReorder || idx === overview.rows.length - 1}
                            onClick={() => onReorderTickers(idx, idx + 1)}
                            title={
                              idx === overview.rows.length - 1
                                ? 'Sudah di urutan paling bawah'
                                : `Geser ${row.ticker.symbol} turun ke urutan ${idx + 2}`
                            }
                            aria-label={`Geser ${row.ticker.symbol} turun`}
                            className={`w-6 h-6 inline-flex items-center justify-center rounded border transition-colors ${
                              canReorder && idx < overview.rows.length - 1
                                ? 'bg-[#1A2333] hover:bg-[#263348] border-[#2A3950] text-[#CBD5E1] hover:text-[#38BDF8] cursor-pointer'
                                : 'bg-[#0F1522] border-[#1E293B] text-[#334155] cursor-not-allowed'
                            }`}
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Ticker & Metadata */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-sm font-bold text-[#F8FAFC]">
                          {row.ticker.symbol}
                        </span>
                        {row.ticker.name && (
                          <span className="text-[11px] text-[#94A3B8] truncate max-w-[180px]">
                            {row.ticker.name}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                        {row.hasData
                          ? `${row.lastDate} · ${row.candleCount} hari`
                          : 'Belum ada data historis'}
                      </div>
                    </td>

                    {/* Harga Terakhir & Kontrol Cepat - / + Sesuai Fraksi BEI */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.lastClose !== null ? (
                        (() => {
                          const downTick = getBeiTickSize(
                            Math.max(1, row.lastClose - 1)
                          );
                          const upTick = getBeiTickSize(row.lastClose);
                          return (
                            <div className="inline-flex flex-col items-end">
                              <div
                                draggable={false}
                                onMouseDown={(e) => e.stopPropagation()}
                                onDragStart={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                className="inline-flex items-center gap-1.5"
                              >
                                <button
                                  type="button"
                                  disabled={row.lastClose <= 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onStepTickerLastPrice(row.ticker.symbol, -1);
                                  }}
                                  title={`Turunkan ${row.ticker.symbol} 1 tick BEI (-Rp${downTick})`}
                                  aria-label={`Turunkan harga terakhir ${row.ticker.symbol} 1 tick BEI`}
                                  className={`w-6 h-6 inline-flex items-center justify-center rounded border transition-colors ${
                                    row.lastClose > 1
                                      ? 'bg-[#1A2333] hover:bg-[#2A1922] border-[#2A3950] hover:border-[#F43F5E]/50 text-[#CBD5E1] hover:text-[#FB7185] cursor-pointer'
                                      : 'bg-[#0F1522] border-[#1E293B] text-[#334155] cursor-not-allowed'
                                  }`}
                                >
                                  <Minus className="w-3 h-3" />
                                </button>

                                <span className="text-sm font-bold text-[#F8FAFC] min-w-[74px] text-right">
                                  {formatIdr(row.lastClose)}
                                </span>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onStepTickerLastPrice(row.ticker.symbol, 1);
                                  }}
                                  title={`Naikkan ${row.ticker.symbol} 1 tick BEI (+Rp${upTick})`}
                                  aria-label={`Naikkan harga terakhir ${row.ticker.symbol} 1 tick BEI`}
                                  className="w-6 h-6 inline-flex items-center justify-center rounded bg-[#1A2333] hover:bg-[#112A22] border border-[#2A3950] hover:border-[#10B981]/50 text-[#CBD5E1] hover:text-[#34D399] transition-colors cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px]">
                                <span className="text-[#64748B]">
                                  tick Rp{upTick}
                                </span>
                                {row.changePct !== null && (
                                  <span
                                    className={`font-medium ${
                                      isUp
                                        ? 'text-[#10B981]'
                                        : isDown
                                        ? 'text-[#F43F5E]'
                                        : 'text-[#64748B]'
                                    }`}
                                  >
                                    {formatPercent(row.changePct)}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <span className="text-[#64748B]">—</span>
                      )}
                    </td>

                    {/* Status Rekomendasi: BUY vs TUNGGU + Alasan Singkat */}
                    <td className="py-3.5 px-3 max-w-[260px]">
                      {row.tradePlan ? (
                        <div>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-bold tracking-wide rounded border ${
                              row.tradePlan.recommendation.action === 'WAIT'
                                ? 'bg-[#2A200D] border-[#F59E0B]/50 text-[#FBBF24]'
                                : 'bg-[#0D2B22] border-[#10B981]/50 text-[#34D399]'
                            }`}
                          >
                            {row.tradePlan.recommendation.label}
                          </span>
                          <p
                            className="mt-1 text-[11px] text-[#94A3B8] leading-snug line-clamp-2"
                            title={row.tradePlan.recommendation.shortReason}
                          >
                            {row.tradePlan.recommendation.shortReason}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#64748B]">—</span>
                      )}
                    </td>

                    {/* Level Eksekusi STRICT ORDER: Cut Loss -> Buy -> TP1 */}
                    <td className="py-3.5 px-3 font-mono tabular-nums whitespace-nowrap">
                      {row.tradePlan ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span>
                            <span className="text-[#94A3B8]">CL </span>
                            <strong className="text-[#F43F5E] font-semibold">
                              {formatPrice(row.tradePlan.cutLoss.price)}
                            </strong>
                          </span>
                          <span className="text-[#475569]">→</span>
                          <span>
                            <span className="text-[#94A3B8]">Buy </span>
                            <strong className="text-[#FBBF24] font-semibold">
                              {formatPrice(row.tradePlan.buy.entryPrice)}
                            </strong>
                          </span>
                          <span className="text-[#475569]">→</span>
                          <span>
                            <span className="text-[#94A3B8]">TP1 </span>
                            <strong className="text-[#10B981] font-semibold">
                              {formatPrice(row.tradePlan.takeProfit.tp1.price)}
                            </strong>
                          </span>
                        </div>
                      ) : (
                        <span className="font-sans text-[#64748B]">
                          Muat CSV / sample untuk hitung level
                        </span>
                      )}
                    </td>

                    {/* Running Trade Aktif: Lot, Avg Price, Modal Terpakai */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {hasRunning ? (
                        <>
                          <div className="font-semibold text-[#F8FAFC]">
                            {row.activeLots} Lot{' '}
                            <span className="text-[#FBBF24] font-normal">
                              @ Avg {formatPrice(Math.round(row.avgBuyPrice ?? 0))}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            Modal {formatIdr(row.activeCapitalUsedRp)}
                          </div>
                        </>
                      ) : (
                        <span className="font-sans text-[#64748B]">Tidak ada posisi</span>
                      )}
                    </td>

                    {/* Estimasi Net P/L di Harga Terakhir */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {hasRunning ? (
                        <>
                          <div
                            className={`font-bold ${
                              isProfit ? 'text-[#10B981]' : 'text-[#F43F5E]'
                            }`}
                          >
                            {formatSignedRp(row.activeNetPnlRp)}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              isProfit ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                            }`}
                          >
                            {formatSignedPct(row.activeNetPnlPctUsed)}
                          </div>
                        </>
                      ) : (
                        <span className="text-[#64748B]">—</span>
                      )}
                    </td>

                    {/* Aksi Cepat */}
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenQuickPasteForTicker(row.ticker.symbol);
                          }}
                          title={`Paste Baris Investing.com untuk ${row.ticker.symbol}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#38BDF8] bg-[#0F1B2D] hover:bg-[#162742] border border-[#38BDF8]/35 rounded-md transition-colors cursor-pointer"
                        >
                          <ClipboardPaste className="w-3 h-3" />
                          <span>Paste</span>
                        </button>

                        {!row.hasData && (
                          <button
                            type="button"
                            onClick={() => onLoadSampleForTicker(row.ticker.symbol)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-md transition-colors cursor-pointer"
                          >
                            <Database className="w-3 h-3 text-[#38BDF8]" />
                            <span>Sample</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenTickerRealisasi(row.ticker.symbol)}
                          className="px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-md transition-colors cursor-pointer"
                        >
                          Realisasi
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenTickerTerminal(row.ticker.symbol)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] rounded-md transition-colors cursor-pointer"
                        >
                          <span>Buka Chart &amp; Eksekusi</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
