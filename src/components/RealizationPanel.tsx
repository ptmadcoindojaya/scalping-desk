import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatIdr,
  formatPrice,
  getBeiTickSize,
  snapToBeiTick,
  stepBeiTicks,
} from '../engine/beiTick';
import { parsePriceField } from '../engine/parser';
import { computeRealizationSummary } from '../engine/realizationMath';
import { downloadRealizationsCsv } from '../engine/realizationStorage';
import { getTodayDmy, parseDmyStrict } from '../engine/upsertCandle';
import {
  PositionSizing,
  RealizationEntry,
  TradePlan,
} from '../types/trading';

interface RealizationPanelProps {
  symbol: string;
  entries: RealizationEntry[];
  onAddEntry: (entry: RealizationEntry) => void;
  onUpdateEntry: (entry: RealizationEntry) => void;
  onDeleteEntry: (id: string) => void;
  lastPrice: number;
  lastActiveDate: string | null;
  capital: number;
  buyFeePercent: number;
  sellFeePercent: number;
  lotSize: number;
  tradePlan: TradePlan | null;
  sizing: PositionSizing | null;
}

type StatusFilter = 'ALL' | 'OPEN' | 'CLOSED';

export function RealizationPanel({
  symbol,
  entries,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  lastPrice,
  lastActiveDate,
  capital,
  buyFeePercent,
  sellFeePercent,
  lotSize,
  tradePlan,
  sizing,
}: RealizationPanelProps) {
  const defaultDate = lastActiveDate ?? getTodayDmy();

  // Form state (used for both new entry and edit mode)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateStr, setDateStr] = useState<string>(defaultDate);
  const [buyPriceStr, setBuyPriceStr] = useState<string>(() =>
    tradePlan ? formatPrice(tradePlan.buy.entryPrice) : lastPrice > 0 ? formatPrice(lastPrice) : ''
  );
  const [lotsStr, setLotsStr] = useState<string>(() =>
    sizing && sizing.recommendedLots > 0 ? String(sizing.recommendedLots) : '10'
  );
  const [refClStr, setRefClStr] = useState<string>('');
  const [refTpStr, setRefTpStr] = useState<string>('');
  const [noteStr, setNoteStr] = useState<string>('');
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Table UI state
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [closingId, setClosingId] = useState<string | null>(null);
  const [closeDateStr, setCloseDateStr] = useState<string>(defaultDate);
  const [closePriceStr, setClosePriceStr] = useState<string>('');
  const [closeError, setCloseError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { rows, summary } = useMemo(
    () =>
      computeRealizationSummary(
        entries,
        lastPrice,
        capital,
        tradePlan,
        buyFeePercent,
        sellFeePercent,
        lotSize
      ),
    [entries, lastPrice, capital, tradePlan, buyFeePercent, sellFeePercent, lotSize]
  );

  const filteredRows = useMemo(() => {
    const base =
      statusFilter === 'ALL'
        ? rows
        : rows.filter((r) => r.entry.status === statusFilter);
    // Newest execution first
    return [...base].sort((a, b) => {
      const dateCmp = b.entry.dateIso.localeCompare(a.entry.dateIso);
      if (dateCmp !== 0) return dateCmp;
      return b.entry.createdAtIso.localeCompare(a.entry.createdAtIso);
    });
  }, [rows, statusFilter]);

  const formatFee = (v: number) => v.toFixed(2).replace('.', ',');
  const formatSignedRp = (v: number) =>
    v >= 0 ? `+${formatIdr(v)}` : formatIdr(v);
  const formatSignedPct = (v: number) =>
    `${v >= 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')}%`;

  // Live BEI tick preview & pre-submit modal calculation
  const buyPriceTickHint = useMemo(() => {
    if (!buyPriceStr.trim()) return null;
    const raw = parsePriceField(buyPriceStr);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const snapped = snapToBeiTick(raw, 'nearest');
    const tick = getBeiTickSize(snapped);
    if (Math.abs(snapped - raw) >= 0.01) {
      return `Auto-fraksi Rp${tick} → ${formatPrice(snapped)}`;
    }
    return `Fraksi BEI Rp${tick}`;
  }, [buyPriceStr]);

  const previewBuyModal = useMemo(() => {
    const rawP = parsePriceField(buyPriceStr);
    const lots = parseInt(lotsStr, 10);
    if (!Number.isFinite(rawP) || rawP <= 0 || !Number.isFinite(lots) || lots <= 0) {
      return null;
    }
    const p = snapToBeiTick(rawP, 'nearest');
    const gross = p * lots * lotSize;
    const fee = gross * (buyFeePercent / 100);
    return { gross, fee, total: gross + fee, shares: lots * lotSize };
  }, [buyPriceStr, lotsStr, lotSize, buyFeePercent]);

  const resetForm = () => {
    setEditingId(null);
    setDateStr(lastActiveDate ?? getTodayDmy());
    setBuyPriceStr(
      tradePlan
        ? formatPrice(tradePlan.buy.entryPrice)
        : lastPrice > 0
        ? formatPrice(lastPrice)
        : ''
    );
    setLotsStr(
      sizing && sizing.recommendedLots > 0 ? String(sizing.recommendedLots) : '10'
    );
    setRefClStr('');
    setRefTpStr('');
    setNoteStr('');
  };

  const handleStepBuyPrice = (steps: number) => {
    const raw = parsePriceField(buyPriceStr);
    const base =
      Number.isFinite(raw) && raw > 0
        ? raw
        : tradePlan?.buy.entryPrice ?? (lastPrice > 0 ? lastPrice : 9000);
    setBuyPriceStr(formatPrice(stepBeiTicks(base, steps)));
    setFormFeedback(null);
  };

  const handlePrefillFromPlan = () => {
    if (!tradePlan) return;
    setDateStr(lastActiveDate ?? getTodayDmy());
    setBuyPriceStr(formatPrice(tradePlan.buy.entryPrice));
    if (sizing && sizing.recommendedLots > 0) {
      setLotsStr(String(sizing.recommendedLots));
    }
    setRefClStr(formatPrice(tradePlan.cutLoss.price));
    setRefTpStr(formatPrice(tradePlan.takeProfit.tp1.price));
    setFormFeedback(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);

    const parsedDate = parseDmyStrict(dateStr);
    if (!parsedDate) {
      setFormFeedback({
        type: 'error',
        message: 'Tanggal Eksekusi wajib berformat DD/MM/YYYY yang valid (contoh: 30/11/2026).',
      });
      return;
    }

    const rawBuy = parsePriceField(buyPriceStr);
    if (!Number.isFinite(rawBuy) || rawBuy <= 0) {
      setFormFeedback({
        type: 'error',
        message: 'Harga Beli wajib diisi dengan angka harga valid (contoh: 5.875 atau 9100).',
      });
      return;
    }
    const buyPrice = snapToBeiTick(rawBuy, 'nearest');

    const lots = parseInt(lotsStr.replace(/[^0-9]/g, ''), 10);
    if (!Number.isFinite(lots) || lots < 1) {
      setFormFeedback({
        type: 'error',
        message: 'Jumlah Lot wajib berupa bilangan bulat minimal 1 lot.',
      });
      return;
    }

    const parseOptTick = (str: string, label: string): { val: number | null; err?: string } => {
      if (!str.trim()) return { val: null };
      const v = parsePriceField(str);
      if (!Number.isFinite(v) || v <= 0) {
        return { val: null, err: `Nilai ${label} tidak valid.` };
      }
      return { val: snapToBeiTick(v, 'nearest') };
    };

    const optCl = parseOptTick(refClStr, 'Cut Loss acuan');
    if (optCl.err) {
      setFormFeedback({ type: 'error', message: optCl.err });
      return;
    }

    const optTp = parseOptTick(refTpStr, 'TP acuan');
    if (optTp.err) {
      setFormFeedback({ type: 'error', message: optTp.err });
      return;
    }

    if (editingId) {
      const existing = entries.find((item) => item.id === editingId);
      if (existing) {
        onUpdateEntry({
          ...existing,
          dateDisplay: parsedDate.dateDisplay,
          dateIso: parsedDate.dateIso,
          buyPrice,
          lots,
          refCutLoss: optCl.val,
          refTakeProfit: optTp.val,
          note: noteStr.trim(),
        });
        setFormFeedback({
          type: 'success',
          message: `Realisasi ${parsedDate.dateDisplay} (${lots} lot @ Rp${formatPrice(buyPrice)}) diperbarui & tersimpan lokal.`,
        });
        resetForm();
        return;
      }
    }

    const newEntry: RealizationEntry = {
      id: `real_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      dateDisplay: parsedDate.dateDisplay,
      dateIso: parsedDate.dateIso,
      buyPrice,
      lots,
      note: noteStr.trim(),
      refCutLoss: optCl.val,
      refTakeProfit: optTp.val,
      status: 'OPEN',
      sellDateDisplay: null,
      sellDateIso: null,
      sellPrice: null,
      createdAtIso: new Date().toISOString(),
    };

    onAddEntry(newEntry);
    setFormFeedback({
      type: 'success',
      message: `Realisasi beli ${lots} lot ${symbol} @ Rp${formatPrice(buyPrice)} (${parsedDate.dateDisplay}) disimpan otomatis ke browser.`,
    });
    setBuyPriceStr(formatPrice(buyPrice));
    setRefClStr('');
    setRefTpStr('');
    setNoteStr('');
  };

  const handleStartEdit = (entry: RealizationEntry) => {
    setEditingId(entry.id);
    setDateStr(entry.dateDisplay);
    setBuyPriceStr(formatPrice(entry.buyPrice));
    setLotsStr(String(entry.lots));
    setRefClStr(entry.refCutLoss ? formatPrice(entry.refCutLoss) : '');
    setRefTpStr(entry.refTakeProfit ? formatPrice(entry.refTakeProfit) : '');
    setNoteStr(entry.note);
    setFormFeedback(null);
    setClosingId(null);
    document.getElementById('form-realisasi')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleOpenCloseRow = (entry: RealizationEntry) => {
    setClosingId(entry.id);
    setCloseDateStr(lastActiveDate ?? getTodayDmy());
    setClosePriceStr(lastPrice > 0 ? formatPrice(lastPrice) : formatPrice(entry.buyPrice));
    setCloseError(null);
    setConfirmDeleteId(null);
  };

  const handleConfirmClosePosition = (entry: RealizationEntry) => {
    setCloseError(null);
    const parsedSellDate = parseDmyStrict(closeDateStr);
    if (!parsedSellDate) {
      setCloseError('Tanggal jual harus berformat DD/MM/YYYY.');
      return;
    }
    const rawSell = parsePriceField(closePriceStr);
    if (!Number.isFinite(rawSell) || rawSell <= 0) {
      setCloseError('Harga jual aktual wajib diisi dengan angka valid.');
      return;
    }
    const snappedSell = snapToBeiTick(rawSell, 'nearest');
    onUpdateEntry({
      ...entry,
      status: 'CLOSED',
      sellDateDisplay: parsedSellDate.dateDisplay,
      sellDateIso: parsedSellDate.dateIso,
      sellPrice: snappedSell,
    });
    setClosingId(null);
    setFormFeedback({
      type: 'success',
      message: `Posisi ${entry.lots} lot (${entry.dateDisplay}) ditutup pada Rp${formatPrice(snappedSell)} (${parsedSellDate.dateDisplay}).`,
    });
  };

  const handleReopenPosition = (entry: RealizationEntry) => {
    onUpdateEntry({
      ...entry,
      status: 'OPEN',
      sellDateDisplay: null,
      sellDateIso: null,
      sellPrice: null,
    });
    setFormFeedback({
      type: 'success',
      message: `Posisi ${entry.lots} lot (${entry.dateDisplay}) dikembalikan ke status Aktif.`,
    });
  };

  const statusToneColor =
    summary.priceStatusTone === 'DANGER'
      ? 'text-[#F43F5E]'
      : summary.priceStatusTone === 'SUCCESS'
      ? 'text-[#10B981]'
      : 'text-[#38BDF8]';

  return (
    <div id="realisasi" className="space-y-5">
      {/* 1. RINGKASAN METRIK REALISASI (4-COLUMN BALANCED STRIP) */}
      <section
        aria-label={`Ringkasan Metrik Realisasi ${symbol}`}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {/* Card 1: Total Posisi Aktif & Avg Price */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">Posisi Aktif &amp; Avg Price</div>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
              <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
                {summary.activeLots} Lot
              </span>
              <span className="font-mono tabular-nums text-xs text-[#94A3B8]">
                ({new Intl.NumberFormat('id-ID').format(summary.activeShares)} lbr)
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] space-y-0.5 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">Rata-rata Harga Beli</span>
              <span className="font-semibold text-[#FBBF24]">
                {summary.avgBuyPrice !== null
                  ? formatIdr(Math.round(summary.avgBuyPrice))
                  : '—'}
              </span>
            </div>
            <div className="text-[11px] font-sans text-[#64748B]">
              {summary.activeCount} transaksi aktif · {summary.closedCount} selesai
            </div>
          </div>
        </div>

        {/* Card 2: Total Modal Terpakai & Sisa Kas */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">
              Modal Terpakai (incl. fee {formatFee(buyFeePercent)}%)
            </div>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
              <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
                {formatIdr(summary.activeCapitalUsedRp)}
              </span>
              <span className="font-mono tabular-nums text-xs text-[#94A3B8]">
                {summary.activeCapitalUsedPct.toFixed(1).replace('.', ',')}%
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] space-y-0.5 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">
                Sisa Kas ({formatIdr(capital)})
              </span>
              <span
                className={`font-semibold ${
                  summary.remainingCashRp < 0 ? 'text-[#F43F5E]' : 'text-[#E2E8F0]'
                }`}
              >
                {formatIdr(summary.remainingCashRp)}
              </span>
            </div>
            <div className="text-[11px] font-sans text-[#64748B]">
              {summary.remainingCashRp < 0
                ? 'Melebihi pagu modal awal'
                : 'Tersedia untuk cicil entry / cadangan'}
            </div>
          </div>
        </div>

        {/* Card 3: Total Estimasi Untung / Rugi Bersih (Net) di Harga Terakhir */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">
              Estimasi Untung / Rugi Bersih (Net)
            </div>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
              <span
                className={`font-mono tabular-nums text-2xl font-bold ${
                  summary.activeLots === 0
                    ? 'text-[#94A3B8]'
                    : summary.activeNetPnlRp >= 0
                    ? 'text-[#10B981]'
                    : 'text-[#F43F5E]'
                }`}
              >
                {summary.activeLots === 0
                  ? 'Rp0'
                  : formatSignedRp(summary.activeNetPnlRp)}
              </span>
              {summary.activeLots > 0 && (
                <span
                  className={`font-mono tabular-nums text-xs font-semibold ${
                    summary.activeNetPnlRp >= 0 ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                  }`}
                >
                  {formatSignedPct(summary.activeNetPnlPctUsed)}
                </span>
              )}
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] space-y-0.5 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">Acuan Harga Terakhir</span>
              <span className="text-[#E2E8F0] font-medium">
                {lastPrice > 0 ? formatIdr(lastPrice) : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-sans text-[#64748B]">
                {summary.closedCount > 0
                  ? 'Realisasi Tertutup (Net)'
                  : `Vs Modal ${formatIdr(capital)}`}
              </span>
              <span
                className={
                  summary.closedCount > 0
                    ? summary.closedRealizedNetPnlRp >= 0
                      ? 'text-[#10B981]'
                      : 'text-[#F43F5E]'
                    : 'text-[#94A3B8]'
                }
              >
                {summary.closedCount > 0
                  ? formatSignedRp(summary.closedRealizedNetPnlRp)
                  : formatSignedPct(summary.activeNetPnlPctCapital)}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Status Perbandingan Harga Terakhir vs Cut Loss & TP Aktif */}
        <div className="bg-[#111826] border border-[#1E293B] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-[#94A3B8]">
              Status Harga Terakhir vs CL &amp; TP Aktif
            </div>
            <div className={`mt-1.5 font-display text-base font-bold ${statusToneColor}`}>
              {summary.priceStatusLabel}
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#1E293B] text-xs text-[#CBD5E1] leading-relaxed font-mono tabular-nums">
            {summary.priceStatusDetail}
          </div>
        </div>
      </section>

      {/* 2. FORM INPUT REALISASI EKSEKUSI */}
      <section
        id="form-realisasi"
        className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              {editingId ? `Edit Catatan Realisasi ${symbol}` : `Catat Realisasi Eksekusi ${symbol}`}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Tersimpan otomatis di browser · Perhitungan net memakai biaya beli{' '}
              <span className="font-mono text-[#CBD5E1]">{formatFee(buyFeePercent)}%</span> &amp; biaya jual{' '}
              <span className="font-mono text-[#CBD5E1]">{formatFee(sellFeePercent)}%</span>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {tradePlan && !editingId && (
              <button
                type="button"
                onClick={handlePrefillFromPlan}
                className="px-3 py-1.5 text-xs font-medium text-[#38BDF8] bg-[#162235] hover:bg-[#1E2E47] border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Isi dari Rencana Eksekusi Aktif
              </button>
            )}
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal Edit</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmitForm} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            {/* Tanggal Eksekusi (Wajib) */}
            <div className="lg:col-span-2">
              <label
                htmlFor="real-date"
                className="block text-xs font-medium text-[#CBD5E1] mb-1"
              >
                Tanggal Eksekusi *
              </label>
              <input
                id="real-date"
                type="text"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                placeholder="30/11/2026"
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            {/* Harga Beli / Lembar (Wajib, Fraksi BEI) */}
            <div className="lg:col-span-3">
              <div className="flex items-center justify-between gap-1 mb-1">
                <label
                  htmlFor="real-buy-price"
                  className="text-xs font-medium text-[#CBD5E1]"
                >
                  Harga Beli / Lembar *
                </label>
                {buyPriceTickHint && (
                  <span className="text-[10px] font-mono text-[#38BDF8] truncate">
                    {buyPriceTickHint}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleStepBuyPrice(-1)}
                  aria-label="Turunkan Harga Beli 1 tick BEI"
                  className="w-8 h-[34px] inline-flex items-center justify-center rounded-lg bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  id="real-buy-price"
                  type="text"
                  inputMode="decimal"
                  value={buyPriceStr}
                  onChange={(e) => setBuyPriceStr(e.target.value)}
                  onBlur={() => {
                    const v = parsePriceField(buyPriceStr);
                    if (Number.isFinite(v) && v > 0) {
                      setBuyPriceStr(formatPrice(snapToBeiTick(v, 'nearest')));
                    }
                  }}
                  placeholder="9.100"
                  required
                  className="w-full min-w-0 px-3 py-2 text-xs font-mono tabular-nums font-semibold text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#38BDF8]/60 rounded-lg focus:outline-none focus:border-[#38BDF8]"
                />
                <button
                  type="button"
                  onClick={() => handleStepBuyPrice(1)}
                  aria-label="Naikkan Harga Beli 1 tick BEI"
                  className="w-8 h-[34px] inline-flex items-center justify-center rounded-lg bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Jumlah Lot (Wajib) */}
            <div className="lg:col-span-2">
              <label
                htmlFor="real-lots"
                className="block text-xs font-medium text-[#CBD5E1] mb-1"
              >
                Jumlah Lot (×100 lbr) *
              </label>
              <input
                id="real-lots"
                type="number"
                min={1}
                step={1}
                value={lotsStr}
                onChange={(e) => setLotsStr(e.target.value)}
                placeholder="20"
                required
                className="w-full px-3 py-2 text-xs font-mono tabular-nums font-semibold text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            {/* Cut Loss Acuan (Opsional) */}
            <div className="lg:col-span-2">
              <label
                htmlFor="real-cl"
                className="block text-xs text-[#94A3B8] mb-1"
              >
                Cut Loss Acuan (Ops.)
              </label>
              <input
                id="real-cl"
                type="text"
                inputMode="decimal"
                value={refClStr}
                onChange={(e) => setRefClStr(e.target.value)}
                onBlur={() => {
                  const v = parsePriceField(refClStr);
                  if (Number.isFinite(v) && v > 0) {
                    setRefClStr(formatPrice(snapToBeiTick(v, 'nearest')));
                  }
                }}
                placeholder={tradePlan ? formatPrice(tradePlan.cutLoss.price) : '8.775'}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums text-[#FDA4AF] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            {/* TP Acuan (Opsional) */}
            <div className="lg:col-span-3">
              <label
                htmlFor="real-tp"
                className="block text-xs text-[#94A3B8] mb-1"
              >
                TP Acuan Saat Entry (Ops.)
              </label>
              <input
                id="real-tp"
                type="text"
                inputMode="decimal"
                value={refTpStr}
                onChange={(e) => setRefTpStr(e.target.value)}
                onBlur={() => {
                  const v = parsePriceField(refTpStr);
                  if (Number.isFinite(v) && v > 0) {
                    setRefTpStr(formatPrice(snapToBeiTick(v, 'nearest')));
                  }
                }}
                placeholder={
                  tradePlan ? formatPrice(tradePlan.takeProfit.tp1.price) : '9.675'
                }
                className="w-full px-3 py-2 text-xs font-mono tabular-nums text-[#6EE7B7] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          </div>

          {/* Second Row: Catatan + Pre-submit Modal Preview + Submit Button */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="flex-1">
              <label
                htmlFor="real-note"
                className="block text-xs text-[#94A3B8] mb-1"
              >
                Catatan Singkat (Opsional)
              </label>
              <input
                id="real-note"
                type="text"
                maxLength={120}
                value={noteStr}
                onChange={(e) => setNoteStr(e.target.value)}
                placeholder="Misal: Pullback EMA 5, Scalp sesi pagi, atau Cicil area Fibo 0.382"
                className="w-full px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4">
              {previewBuyModal && (
                <div className="text-xs font-mono tabular-nums text-right">
                  <div className="text-[#94A3B8]">
                    Modal Beli (incl. fee {formatFee(buyFeePercent)}%)
                  </div>
                  <div className="font-semibold text-[#F8FAFC]">
                    {formatIdr(previewBuyModal.total)}{' '}
                    <span className="text-[#64748B] font-normal">
                      (fee {formatIdr(previewBuyModal.fee)})
                    </span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] active:scale-[0.99] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingId ? 'Simpan Perubahan' : 'Simpan Realisasi'}</span>
              </button>
            </div>
          </div>

          {formFeedback && (
            <div
              className={`px-3 py-2 rounded-lg text-xs flex items-center gap-2 ${
                formFeedback.type === 'success'
                  ? 'bg-[#0E241F] border border-[#10B981]/30 text-[#6EE7B7]'
                  : 'bg-[#2A1219] border border-[#F43F5E]/40 text-[#FDA4AF]'
              }`}
            >
              {formFeedback.type === 'success' && (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#10B981]" />
              )}
              <span className="font-mono tabular-nums">{formFeedback.message}</span>
            </div>
          )}
        </form>
      </section>

      {/* 3. TABEL RIWAYAT REALISASI */}
      <section className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              Riwayat Realisasi Transaksi {symbol}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5 font-mono tabular-nums">
              Acuan posisi aktif: Harga Terakhir{' '}
              <span className="text-[#E2E8F0]">
                {lastPrice > 0 ? formatIdr(lastPrice) : '—'}
              </span>{' '}
              · Fee beli {formatFee(buyFeePercent)}% · Fee jual {formatFee(sellFeePercent)}%
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 bg-[#0B0F17] border border-[#1E293B] rounded-lg">
              {(
                [
                  { key: 'ALL', label: `Semua (${entries.length})` },
                  { key: 'OPEN', label: `Aktif (${summary.activeCount})` },
                  { key: 'CLOSED', label: `Tertutup (${summary.closedCount})` },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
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

            <button
              type="button"
              onClick={() => downloadRealizationsCsv(filteredRows, symbol)}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#1A2333] hover:bg-[#243045] disabled:opacity-40 border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Ekspor CSV Realisasi</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0D131F] border-b border-[#1E293B] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Tanggal</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Harga Beli</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Lot</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  Modal Beli (incl. {formatFee(buyFeePercent)}%)
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  Nilai Jual Bersih (incl. {formatFee(sellFeePercent)}%)
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Untung/Rugi Gross</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  Untung/Rugi Bersih (Rp &amp; %)
                </th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Status / Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-5 text-center">
                    <p className="text-sm text-[#94A3B8]">
                      {entries.length === 0
                        ? `Belum ada catatan realisasi transaksi ${symbol}.`
                        : 'Tidak ada transaksi yang cocok dengan filter status ini.'}
                    </p>
                    {entries.length === 0 && tradePlan && (
                      <button
                        type="button"
                        onClick={handlePrefillFromPlan}
                        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#38BDF8] bg-[#162235] hover:bg-[#1E2E47] border border-[#2A3950] rounded-lg transition-colors cursor-pointer"
                      >
                        Isi Form dari Rencana Eksekusi Aktif
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ entry, metrics }) => {
                  const isNetProfit = metrics.netPnlRp >= 0;
                  const isGrossProfit = metrics.grossPnlRp >= 0;
                  const isClosingThis = closingId === entry.id;
                  const isDeletingThis = confirmDeleteId === entry.id;

                  return (
                    <React.Fragment key={entry.id}>
                      <tr className="hover:bg-[#172133]/60 transition-colors align-top">
                        {/* Tanggal + Catatan + Acuan CL/TP */}
                        <td className="py-3 pl-5 pr-3">
                          <div className="font-mono tabular-nums font-semibold text-[#F8FAFC] whitespace-nowrap">
                            {entry.dateDisplay}
                          </div>
                          {entry.note && (
                            <div className="text-[11px] text-[#CBD5E1] mt-0.5 max-w-[200px]">
                              {entry.note}
                            </div>
                          )}
                          {(entry.refCutLoss || entry.refTakeProfit) && (
                            <div className="text-[10px] font-mono tabular-nums text-[#64748B] mt-0.5 whitespace-nowrap">
                              {entry.refCutLoss ? `CL ${formatPrice(entry.refCutLoss)}` : ''}
                              {entry.refCutLoss && entry.refTakeProfit ? ' · ' : ''}
                              {entry.refTakeProfit ? `TP ${formatPrice(entry.refTakeProfit)}` : ''}
                            </div>
                          )}
                        </td>

                        {/* Harga Beli */}
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#F8FAFC] whitespace-nowrap">
                          {formatIdr(entry.buyPrice)}
                        </td>

                        {/* Lot */}
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-[#E2E8F0]">
                            {entry.lots} Lot
                          </div>
                          <div className="text-[10px] text-[#64748B]">
                            {new Intl.NumberFormat('id-ID').format(metrics.shares)} lbr
                          </div>
                        </td>

                        {/* Modal Beli (incl. buy fee) */}
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-[#E2E8F0] font-medium">
                            {formatIdr(metrics.buyCapitalTotalRp)}
                          </div>
                          <div className="text-[10px] text-[#64748B]">
                            Fee {formatIdr(metrics.buyFeeRp)}
                          </div>
                        </td>

                        {/* Nilai Jual Bersih @Harga Terakhir / Aktual */}
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-[#E2E8F0] font-medium">
                            {formatIdr(metrics.netSellValueRp)}
                          </div>
                          <div className="text-[10px] text-[#64748B]">
                            {entry.status === 'CLOSED'
                              ? `@Jual ${formatPrice(metrics.effectiveSellPrice)} (${entry.sellDateDisplay})`
                              : `@Terakhir ${formatPrice(metrics.effectiveSellPrice)}`}
                          </div>
                        </td>

                        {/* Untung/Rugi Gross */}
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                            isGrossProfit ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                          }`}
                        >
                          {formatSignedRp(metrics.grossPnlRp)}
                        </td>

                        {/* Untung/Rugi Bersih (Rp & %) */}
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={`font-bold ${
                              isNetProfit ? 'text-[#10B981]' : 'text-[#F43F5E]'
                            }`}
                          >
                            {formatSignedRp(metrics.netPnlRp)}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              isNetProfit ? 'text-[#6EE7B7]' : 'text-[#FDA4AF]'
                            }`}
                          >
                            {formatSignedPct(metrics.netPnlPct)}
                          </div>
                        </td>

                        {/* Status & Actions */}
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="text-[11px] font-semibold mb-1.5">
                            {entry.status === 'OPEN' ? (
                              <span className="text-[#38BDF8]">Aktif (Open)</span>
                            ) : (
                              <span className="text-[#94A3B8]">Tertutup (Jual)</span>
                            )}
                          </div>

                          {isDeletingThis ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteEntry(entry.id);
                                  setConfirmDeleteId(null);
                                  if (editingId === entry.id) resetForm();
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-[#0B0F17] bg-[#F43F5E] hover:bg-[#FB7185] rounded cursor-pointer"
                              >
                                Ya, Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {entry.status === 'OPEN' ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCloseRow(entry)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-[#0B0F17] bg-[#10B981] hover:bg-[#34D399] rounded-md transition-colors cursor-pointer"
                                >
                                  Tutup Posisi / Jual
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleReopenPosition(entry)}
                                  title="Kembalikan ke posisi aktif"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#CBD5E1] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-md transition-colors cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Buka Lagi</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleStartEdit(entry)}
                                title="Edit transaksi"
                                aria-label="Edit transaksi"
                                className="p-1.5 text-[#94A3B8] hover:text-[#38BDF8] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(entry.id);
                                  setClosingId(null);
                                }}
                                title="Hapus transaksi"
                                aria-label="Hapus transaksi"
                                className="p-1.5 text-[#94A3B8] hover:text-[#F43F5E] hover:bg-[#2A1219] rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {/* Inline Close Position / Realized Sell Form */}
                      {isClosingThis && (
                        <tr className="bg-[#0E1826]">
                          <td colSpan={8} className="px-5 py-3">
                            <div className="flex flex-wrap items-end justify-between gap-3">
                              <div className="flex flex-wrap items-end gap-3">
                                <div>
                                  <div className="text-[11px] font-semibold text-[#10B981] mb-1">
                                    Catat Harga Jual Realisasi ({entry.lots} Lot · Beli Rp
                                    {formatPrice(entry.buyPrice)})
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <div>
                                      <label
                                        htmlFor={`close-date-${entry.id}`}
                                        className="block text-[10px] text-[#94A3B8] mb-0.5"
                                      >
                                        Tanggal Jual (DD/MM/YYYY)
                                      </label>
                                      <input
                                        id={`close-date-${entry.id}`}
                                        type="text"
                                        value={closeDateStr}
                                        onChange={(e) => setCloseDateStr(e.target.value)}
                                        className="w-32 px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#F8FAFC] bg-[#0B0F17] border border-[#2A3950] rounded-md focus:outline-none focus:border-[#10B981]"
                                      />
                                    </div>
                                    <div>
                                      <label
                                        htmlFor={`close-price-${entry.id}`}
                                        className="block text-[10px] text-[#94A3B8] mb-0.5"
                                      >
                                        Harga Jual Aktual (Fraksi BEI)
                                      </label>
                                      <input
                                        id={`close-price-${entry.id}`}
                                        type="text"
                                        inputMode="decimal"
                                        value={closePriceStr}
                                        onChange={(e) => setClosePriceStr(e.target.value)}
                                        onBlur={() => {
                                          const v = parsePriceField(closePriceStr);
                                          if (Number.isFinite(v) && v > 0) {
                                            setClosePriceStr(
                                              formatPrice(snapToBeiTick(v, 'nearest'))
                                            );
                                          }
                                        }}
                                        className="w-36 px-2.5 py-1.5 text-xs font-mono tabular-nums font-semibold text-[#F8FAFC] bg-[#0B0F17] border border-[#10B981]/60 rounded-md focus:outline-none focus:border-[#10B981]"
                                      />
                                    </div>
                                  </div>
                                  {closeError && (
                                    <p className="mt-1 text-[11px] text-[#FDA4AF]">
                                      {closeError}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setClosingId(null)}
                                  className="px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#1A2333] rounded-md transition-colors cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmClosePosition(entry)}
                                  className="px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] bg-[#10B981] hover:bg-[#34D399] rounded-md transition-colors cursor-pointer"
                                >
                                  Simpan Harga Jual
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
