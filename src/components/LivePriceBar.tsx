import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  formatPrice,
  formatVolumeCompact,
  getBeiTickSize,
  snapToBeiTick,
  stepBeiTicks,
} from '../engine/beiTick';
import { QuickPasteUpsertResult } from '../engine/investingQuickPaste';
import { parsePriceField } from '../engine/parser';
import {
  getTodayDmy,
  LiveCandleFormInput,
  parseDmyStrict,
  UpsertCandleResult,
} from '../engine/upsertCandle';
import { RawCandle } from '../types/trading';
import { QuickPasteInvestingForm } from './QuickPasteInvesting';

interface LivePriceBarProps {
  symbol: string;
  candles: RawCandle[];
  onUpsertCandle: (input: LiveCandleFormInput) => UpsertCandleResult;
  onQuickPasteInvesting: (
    symbol: string,
    rawText: string
  ) => QuickPasteUpsertResult;
}

export function LivePriceBar({
  symbol,
  candles,
  onUpsertCandle,
  onQuickPasteInvesting,
}: LivePriceBarProps) {
  const latestCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const [isQuickPasteOpen, setIsQuickPasteOpen] = useState<boolean>(false);

  const [dateStr, setDateStr] = useState<string>(() => getTodayDmy());
  const [closeStr, setCloseStr] = useState<string>(() =>
    latestCandle ? formatPrice(latestCandle.close) : ''
  );
  const [openStr, setOpenStr] = useState<string>('');
  const [highStr, setHighStr] = useState<string>('');
  const [lowStr, setLowStr] = useState<string>('');
  const [volumeStr, setVolumeStr] = useState<string>('');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const matchedCandle = useMemo(() => {
    const parsed = parseDmyStrict(dateStr);
    if (!parsed) return null;
    return candles.find((c) => c.dateIso === parsed.dateIso) ?? null;
  }, [dateStr, candles]);

  // Live BEI tick snap preview for Close input
  const closeTickHint = useMemo(() => {
    if (!closeStr.trim()) return null;
    const raw = parsePriceField(closeStr);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const snapped = snapToBeiTick(raw, 'nearest');
    const tick = getBeiTickSize(snapped);
    if (Math.abs(snapped - raw) >= 0.01) {
      return `Auto-fraksi Rp${tick} → ${formatPrice(snapped)}`;
    }
    return `Fraksi BEI Rp${tick}`;
  }, [closeStr]);

  const handleStepClose = (steps: number) => {
    const raw = parsePriceField(closeStr);
    const base =
      Number.isFinite(raw) && raw > 0
        ? raw
        : latestCandle?.close ?? 9000;
    const next = stepBeiTicks(base, steps);
    setCloseStr(formatPrice(next));
    setFeedback(null);
  };

  const handleCloseBlur = () => {
    if (!closeStr.trim()) return;
    const raw = parsePriceField(closeStr);
    if (Number.isFinite(raw) && raw > 0) {
      const snapped = snapToBeiTick(raw, 'nearest');
      setCloseStr(formatPrice(snapped));
    }
  };

  const handleOptionalPriceBlur = (
    val: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    if (!val.trim()) return;
    const raw = parsePriceField(val);
    if (Number.isFinite(raw) && raw > 0) {
      setter(formatPrice(snapToBeiTick(raw, 'nearest')));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = onUpsertCandle({
      dateStr,
      closeStr,
      openStr,
      highStr,
      lowStr,
      volumeStr,
    });

    if (!result.ok || !result.appliedCandle) {
      setFeedback({
        type: 'error',
        message: result.error ?? 'Gagal memperbarui data harga.',
      });
      return;
    }

    const c = result.appliedCandle;
    // Reflect snapped Close value cleanly in the input and clear optional overrides for rapid next tick entry
    setCloseStr(formatPrice(c.close));
    setOpenStr('');
    setHighStr('');
    setLowStr('');
    setVolumeStr('');

    const actionText =
      result.mode === 'UPDATE'
        ? `Baris ${c.dateDisplay} diperbarui`
        : `Candle baru ${c.dateDisplay} ditambahkan`;

    const extraNotes =
      result.notes && result.notes.length > 0
        ? ` · ${result.notes.join(' · ')}`
        : '';

    setFeedback({
      type: 'success',
      message: `${actionText} (Close Rp${formatPrice(c.close)}, H ${formatPrice(c.high)} / L ${formatPrice(c.low)}, Vol ${formatVolumeCompact(c.volume)})${extraNotes} · Analisa diperbarui & tersimpan otomatis.`,
    });
  };

  return (
    <section
      aria-label="Input atau Update Kondisi Harga Saat Ini"
      className="bg-[#111826] border border-[#1E293B] rounded-xl px-4 sm:px-5 py-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
            Input / Update Kondisi Saat Ini (Live / Harian)
          </h2>
          <span className="text-xs text-[#94A3B8]">
            {matchedCandle
              ? `Mode timpa baris ${matchedCandle.dateDisplay} (High/Low otomatis menyesuaikan jika dikosongkan)`
              : 'Mode tambah candle baru di ujung grafik (O/H/L opsional mengikuti harga terakhir)'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsQuickPasteOpen((v) => !v);
              setFeedback(null);
            }}
            aria-expanded={isQuickPasteOpen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              isQuickPasteOpen
                ? 'text-[#0B0F17] bg-[#38BDF8] border-[#38BDF8]'
                : 'text-[#38BDF8] bg-[#0F1B2D] hover:bg-[#162742] border-[#38BDF8]/40'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
            <span>Paste Baris Investing.com</span>
            {isQuickPasteOpen ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setDateStr(getTodayDmy());
              if (latestCandle) setCloseStr(formatPrice(latestCandle.close));
              setFeedback(null);
            }}
            className="text-xs text-[#38BDF8] hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Set Tanggal Hari Ini
          </button>
        </div>
      </div>

      {/* Collapsible Quick Paste Baris Investing.com Area */}
      {isQuickPasteOpen && (
        <div className="mb-3.5 p-3.5 rounded-xl bg-[#0D1422] border border-[#38BDF8]/35">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <ClipboardPaste className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span className="text-xs font-bold text-[#F8FAFC]">
                Quick Paste Baris Investing.com ({symbol})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsQuickPasteOpen(false)}
              className="text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Tutup
            </button>
          </div>
          <QuickPasteInvestingForm
            symbol={symbol}
            existingCandles={candles}
            autoFocus
            onApplyQuickPaste={onQuickPasteInvesting}
            onSuccess={(res) => {
              const latest =
                res.candles && res.candles.length > 0
                  ? res.candles[res.candles.length - 1]
                  : null;
              if (latest) {
                setDateStr(latest.dateDisplay);
                setCloseStr(formatPrice(latest.close));
              }
              setIsQuickPasteOpen(false);
            }}
          />
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end"
      >
        {/* Tanggal DD/MM/YYYY */}
        <div className="lg:col-span-2">
          <label
            htmlFor="live-date"
            className="block text-[11px] font-medium text-[#94A3B8] mb-1"
          >
            Tanggal (DD/MM/YYYY)
          </label>
          <input
            id="live-date"
            type="text"
            value={dateStr}
            onChange={(e) => {
              setDateStr(e.target.value);
              setFeedback(null);
            }}
            placeholder="30/11/2026"
            required
            className="w-full px-3 py-2 text-xs font-mono tabular-nums text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        {/* Harga Saat Ini / Close (Wajib, Fraksi BEI) */}
        <div className="lg:col-span-3">
          <div className="flex items-center justify-between gap-1 mb-1">
            <label
              htmlFor="live-close"
              className="text-[11px] font-semibold text-[#F8FAFC]"
            >
              Harga Saat Ini / Close *
            </label>
            {closeTickHint && (
              <span className="text-[10px] font-mono text-[#38BDF8] truncate">
                {closeTickHint}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleStepClose(-1)}
              title="Turunkan 1 tick BEI"
              aria-label="Turunkan harga saat ini 1 tick BEI"
              className="w-8 h-[34px] inline-flex items-center justify-center rounded-lg bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              id="live-close"
              type="text"
              inputMode="decimal"
              value={closeStr}
              onChange={(e) => {
                setCloseStr(e.target.value);
                setFeedback(null);
              }}
              onBlur={handleCloseBlur}
              placeholder="9.150"
              required
              className="w-full min-w-0 px-3 py-2 text-xs font-mono tabular-nums font-semibold text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#38BDF8]/60 rounded-lg focus:outline-none focus:border-[#38BDF8]"
            />
            <button
              type="button"
              onClick={() => handleStepClose(1)}
              title="Naikkan 1 tick BEI"
              aria-label="Naikkan harga saat ini 1 tick BEI"
              className="w-8 h-[34px] inline-flex items-center justify-center rounded-lg bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] text-[#CBD5E1] shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Open (Opsional) */}
        <div className="lg:col-span-1">
          <label
            htmlFor="live-open"
            className="block text-[11px] font-medium text-[#94A3B8] mb-1 truncate"
          >
            Open (Ops.)
          </label>
          <input
            id="live-open"
            type="text"
            inputMode="decimal"
            value={openStr}
            onChange={(e) => setOpenStr(e.target.value)}
            onBlur={() => handleOptionalPriceBlur(openStr, setOpenStr)}
            placeholder={matchedCandle ? formatPrice(matchedCandle.open) : '= Close'}
            className="w-full px-2.5 py-2 text-xs font-mono tabular-nums text-[#E2E8F0] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        {/* High (Opsional) */}
        <div className="lg:col-span-1">
          <label
            htmlFor="live-high"
            className="block text-[11px] font-medium text-[#94A3B8] mb-1 truncate"
          >
            High (Ops.)
          </label>
          <input
            id="live-high"
            type="text"
            inputMode="decimal"
            value={highStr}
            onChange={(e) => setHighStr(e.target.value)}
            onBlur={() => handleOptionalPriceBlur(highStr, setHighStr)}
            placeholder={matchedCandle ? formatPrice(matchedCandle.high) : '= Close'}
            className="w-full px-2.5 py-2 text-xs font-mono tabular-nums text-[#E2E8F0] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        {/* Low (Opsional) */}
        <div className="lg:col-span-1">
          <label
            htmlFor="live-low"
            className="block text-[11px] font-medium text-[#94A3B8] mb-1 truncate"
          >
            Low (Ops.)
          </label>
          <input
            id="live-low"
            type="text"
            inputMode="decimal"
            value={lowStr}
            onChange={(e) => setLowStr(e.target.value)}
            onBlur={() => handleOptionalPriceBlur(lowStr, setLowStr)}
            placeholder={matchedCandle ? formatPrice(matchedCandle.low) : '= Close'}
            className="w-full px-2.5 py-2 text-xs font-mono tabular-nums text-[#E2E8F0] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        {/* Volume (Opsional: angka biasa atau 125,5M / 500K) */}
        <div className="lg:col-span-2">
          <label
            htmlFor="live-volume"
            className="block text-[11px] font-medium text-[#94A3B8] mb-1 truncate"
          >
            Volume (Ops. 125,5M / 500K)
          </label>
          <input
            id="live-volume"
            type="text"
            value={volumeStr}
            onChange={(e) => setVolumeStr(e.target.value)}
            placeholder={
              matchedCandle
                ? formatVolumeCompact(matchedCandle.volume)
                : '0 (cth: 125,5M)'
            }
            className="w-full px-3 py-2 text-xs font-mono tabular-nums text-[#E2E8F0] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        {/* Primary Action Button */}
        <div className="sm:col-span-2 lg:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] bg-[#10B981] hover:bg-[#34D399] active:scale-[0.99] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Terapkan / Update Analisa</span>
          </button>
        </div>
      </form>

      {/* Inline Feedback */}
      {feedback && (
        <div
          className={`mt-2.5 px-3 py-2 rounded-lg text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-[#0E241F] border border-[#10B981]/30 text-[#6EE7B7]'
              : 'bg-[#2A1219] border border-[#F43F5E]/40 text-[#FDA4AF]'
          }`}
        >
          {feedback.type === 'success' && (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#10B981]" />
          )}
          <span className="font-mono tabular-nums">{feedback.message}</span>
        </div>
      )}
    </section>
  );
}
