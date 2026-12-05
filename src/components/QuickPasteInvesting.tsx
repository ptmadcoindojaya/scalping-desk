import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Eraser,
  RefreshCw,
  X,
} from 'lucide-react';
import { formatPrice, formatVolumeCompact } from '../engine/beiTick';
import {
  parseInvestingQuickPaste,
  QuickPasteUpsertResult,
} from '../engine/investingQuickPaste';
import { RawCandle, TickerConfig } from '../types/trading';

const PLACEHOLDER_SAMPLE =
  '04/12/2026\t6.100\t5.975\t6.100\t5.950\t147,76M\t+2.52%';

interface QuickPasteFormProps {
  symbol: string;
  existingCandles?: RawCandle[];
  autoFocus?: boolean;
  onApplyQuickPaste: (symbol: string, rawText: string) => QuickPasteUpsertResult;
  onSuccess?: (result: QuickPasteUpsertResult) => void;
}

export function QuickPasteInvestingForm({
  symbol,
  existingCandles,
  autoFocus = false,
  onApplyQuickPaste,
  onSuccess,
}: QuickPasteFormProps) {
  const [rawText, setRawText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, symbol]);

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseInvestingQuickPaste(rawText);
  }, [rawText]);

  const existingDateSet = useMemo(() => {
    if (!existingCandles) return null;
    return new Set(existingCandles.map((c) => c.dateIso));
  }, [existingCandles]);

  const previewDiff = useMemo(() => {
    if (!preview?.ok || !existingDateSet) return null;
    let insertCount = 0;
    let updateCount = 0;
    for (const c of preview.candles) {
      if (existingDateSet.has(c.dateIso)) updateCount++;
      else insertCount++;
    }
    return { insertCount, updateCount };
  }, [preview, existingDateSet]);

  const handleClear = () => {
    setRawText('');
    setErrorMsg(null);
    textareaRef.current?.focus();
  };

  const handleApply = (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    const result = onApplyQuickPaste(symbol, rawText);
    if (!result.ok) {
      setErrorMsg(result.error ?? 'Gagal memproses baris data Investing.com.');
      return;
    }
    setRawText('');
    setErrorMsg(null);
    onSuccess?.(result);
  };

  const latestPreviewCandle =
    preview?.ok && preview.candles.length > 0
      ? preview.candles[preview.candles.length - 1]
      : null;

  return (
    <form onSubmit={handleApply} className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
        <span>
          Salin 1 atau beberapa baris teratas dari tabel Data Historis{' '}
          <span className="font-mono text-[#CBD5E1]">id.investing.com</span>{' '}
          (tanpa header kolom tetap terbaca, urutan terbaru di atas otomatis dibalik).
        </span>
        <span className="font-mono text-[10px] text-[#64748B]">
          Tanggal · Terakhir · Buka · Tinggi · Rendah · Vol.
        </span>
      </div>

      <textarea
        ref={textareaRef}
        rows={3}
        value={rawText}
        onChange={(e) => {
          setRawText(e.target.value);
          if (errorMsg) setErrorMsg(null);
        }}
        placeholder={PLACEHOLDER_SAMPLE}
        aria-label={`Tempel baris data historis Investing.com untuk ${symbol}`}
        className="w-full px-3 py-2 text-xs font-mono tabular-nums text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] focus:border-[#38BDF8] rounded-lg focus:outline-none resize-y leading-relaxed"
      />

      {/* Live Preview or Validation Feedback */}
      {errorMsg ? (
        <div className="px-3 py-2 rounded-lg bg-[#2A1219] border border-[#F43F5E]/40 flex items-start gap-2 text-xs text-[#FDA4AF]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#F43F5E] shrink-0 mt-0.5" />
          <span className="leading-relaxed">{errorMsg}</span>
        </div>
      ) : preview && !preview.ok && preview.error ? (
        <div className="px-3 py-2 rounded-lg bg-[#2A200D] border border-[#F59E0B]/35 flex items-start gap-2 text-xs text-[#FDE68A]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
          <span className="leading-relaxed">{preview.error}</span>
        </div>
      ) : preview?.ok && latestPreviewCandle ? (
        <div className="px-3 py-2 rounded-lg bg-[#0D1E1A]/75 border border-[#10B981]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#6EE7B7] min-w-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            <span className="font-mono tabular-nums">
              Terdeteksi <strong>{preview.candles.length} hari</strong>{' '}
              (
              {preview.candles.length === 1
                ? preview.firstDateDisplay
                : `${preview.firstDateDisplay} – ${preview.lastDateDisplay}`}
              )
              {previewDiff
                ? ` · ${previewDiff.insertCount} baru, ${previewDiff.updateCount} timpa`
                : ''}
              {preview.skippedRows > 0
                ? ` · ${preview.skippedRows} baris dilewati`
                : ''}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[11px] text-[#CBD5E1]">
            Terbaru {latestPreviewCandle.dateDisplay}: Close Rp
            {formatPrice(latestPreviewCandle.close)} · Vol{' '}
            {formatVolumeCompact(latestPreviewCandle.volume)}
          </span>
        </div>
      ) : null}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleClear}
          disabled={!rawText && !errorMsg}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Eraser className="w-3.5 h-3.5" />
          <span>Bersihkan</span>
        </button>

        <button
          type="submit"
          disabled={!rawText.trim()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] active:scale-[0.99] rounded-lg transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Terapkan &amp; Update Data</span>
        </button>
      </div>
    </form>
  );
}

interface QuickPasteInvestingModalProps {
  isOpen: boolean;
  tickers: TickerConfig[];
  initialSymbol: string;
  onClose: () => void;
  onApplyQuickPaste: (symbol: string, rawText: string) => QuickPasteUpsertResult;
}

export function QuickPasteInvestingModal({
  isOpen,
  tickers,
  initialSymbol,
  onClose,
  onApplyQuickPaste,
}: QuickPasteInvestingModalProps) {
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);

  useEffect(() => {
    if (isOpen) {
      setSelectedSymbol(initialSymbol);
    }
  }, [isOpen, initialSymbol]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-paste-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#111826] border border-[#2A3950] rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="w-5 h-5 text-[#38BDF8] shrink-0" />
            <div>
              <h2
                id="quick-paste-modal-title"
                className="font-display text-base font-bold text-[#F8FAFC]"
              >
                Quick Paste Baris Investing.com
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Perbarui OHLCV harian langsung tanpa download CSV ulang — otomatis hitung ulang indikator, sinyal, dan sync Cloud.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Quick Paste Investing.com"
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Ticker Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0D131F] border border-[#1E293B] rounded-lg px-3.5 py-2.5">
            <label
              htmlFor="quick-paste-ticker-select"
              className="text-xs font-medium text-[#CBD5E1]"
            >
              Target Ticker:
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {tickers.map((t) => {
                const isSelected = t.symbol === selectedSymbol;
                return (
                  <button
                    key={t.symbol}
                    type="button"
                    onClick={() => setSelectedSymbol(t.symbol)}
                    className={`px-2.5 py-1 text-xs font-mono font-bold rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                        : 'bg-[#111826] border-[#2A3950] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {t.symbol}
                  </button>
                );
              })}
            </div>
          </div>

          <QuickPasteInvestingForm
            key={selectedSymbol}
            symbol={selectedSymbol}
            autoFocus
            onApplyQuickPaste={onApplyQuickPaste}
            onSuccess={() => onClose()}
          />
        </div>
      </div>
    </div>
  );
}
