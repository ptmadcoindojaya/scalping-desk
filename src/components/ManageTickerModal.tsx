import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { KNOWN_IDX_TICKER_NAMES, MAX_TICKERS } from '../config/tickers';
import { TickerConfig } from '../types/trading';

interface ManageTickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tickers: TickerConfig[];
  onAddTicker: (symbol: string, name: string, loadSample: boolean) => { ok: boolean; error?: string };
  onReplaceTicker: (
    oldSymbol: string,
    newSymbol: string,
    newName: string,
    loadSample: boolean
  ) => { ok: boolean; error?: string };
  onRemoveTicker: (symbol: string) => void;
}

const QUICK_SUGGESTIONS = ['BMRI', 'BBRI', 'ANTM', 'BRMS', 'BBNI', 'TLKM', 'ASII'];

export function ManageTickerModal({
  isOpen,
  onClose,
  tickers,
  onAddTicker,
  onReplaceTicker,
  onRemoveTicker,
}: ManageTickerModalProps) {
  const [symbolInput, setSymbolInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [loadSample, setLoadSample] = useState(true);
  const [replaceTarget, setReplaceTarget] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const isAtLimit = tickers.length >= MAX_TICKERS;
  const existingSet = useMemo(
    () => new Set(tickers.map((t) => t.symbol.toUpperCase())),
    [tickers]
  );

  const availableSuggestions = useMemo(
    () => QUICK_SUGGESTIONS.filter((s) => !existingSet.has(s)),
    [existingSet]
  );

  if (!isOpen) return null;

  const effectiveReplaceTarget =
    replaceTarget && existingSet.has(replaceTarget)
      ? replaceTarget
      : tickers[tickers.length - 1]?.symbol ?? '';

  const handlePickSuggestion = (sym: string) => {
    setSymbolInput(sym);
    setNameInput(KNOWN_IDX_TICKER_NAMES[sym] ?? '');
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanSym = symbolInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanSym.length < 2 || cleanSym.length > 6) {
      setError('Kode emiten harus terdiri dari 2–6 huruf/angka (contoh: BMRI, BBRI, ANTM).');
      return;
    }

    if (isAtLimit) {
      if (!effectiveReplaceTarget) {
        setError(
          `Batas maksimal ${MAX_TICKERS} ticker tercapai. Hapus atau pilih salah satu ticker untuk diganti terlebih dahulu.`
        );
        return;
      }
      const res = onReplaceTicker(
        effectiveReplaceTarget,
        cleanSym,
        nameInput.trim(),
        loadSample
      );
      if (!res.ok) {
        setError(res.error ?? 'Gagal mengganti ticker.');
        return;
      }
    } else {
      const res = onAddTicker(cleanSym, nameInput.trim(), loadSample);
      if (!res.ok) {
        setError(res.error ?? 'Gagal menambah ticker.');
        return;
      }
    }

    setSymbolInput('');
    setNameInput('');
    setReplaceTarget('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-ticker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#111826] border border-[#2A3950] rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-4">
          <div>
            <h2
              id="manage-ticker-title"
              className="font-display text-base font-bold text-[#F8FAFC]"
            >
              {isAtLimit
                ? `Batas Maksimal ${MAX_TICKERS} Ticker Tercapai`
                : 'Tambah Ticker Emiten BEI'}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Pantau maksimal {MAX_TICKERS} ticker secara terpisah (data CSV, indikator, &amp; realisasi tersimpan per ticker).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog manajemen ticker"
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Limit Warning Banner when 5/5 */}
          {isAtLimit && (
            <div className="p-3.5 rounded-lg bg-[#1D1810] border border-[#F59E0B]/40 flex items-start gap-2.5 text-xs text-[#FCD34D]">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="font-semibold">Batas maksimal 5 ticker tercapai.</strong>{' '}
                Penambahan baru dibatasi agar pantauan scalping tetap fokus. Hapus salah satu ticker di bawah atau pilih ticker yang ingin diganti.
              </div>
            </div>
          )}

          {/* Active Ticker List with Quick Delete */}
          <div>
            <div className="text-xs font-medium text-[#94A3B8] mb-2">
              Daftar Ticker Aktif ({tickers.length} / {MAX_TICKERS})
            </div>
            <div className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-lg overflow-hidden bg-[#0B0F17]">
              {tickers.map((t) => (
                <div
                  key={t.symbol}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#F8FAFC]">
                      {t.symbol}
                    </span>
                    {t.name && (
                      <span className="ml-2 text-[#94A3B8] truncate">
                        {t.name}
                      </span>
                    )}
                  </div>
                  {tickers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveTicker(t.symbol)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#FDA4AF] hover:bg-[#2A1219] rounded transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Add or Replace Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 pt-2 border-t border-[#1E293B]">
            {isAtLimit && (
              <div>
                <label
                  htmlFor="replace-target"
                  className="block text-xs font-medium text-[#FBBF24] mb-1"
                >
                  Pilih Ticker yang Akan Diganti
                </label>
                <select
                  id="replace-target"
                  value={effectiveReplaceTarget}
                  onChange={(e) => setReplaceTarget(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono text-[#F8FAFC] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                >
                  {tickers.map((t) => (
                    <option key={t.symbol} value={t.symbol}>
                      Ganti {t.symbol}
                      {t.name ? ` — ${t.name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label
                  htmlFor="new-ticker-symbol"
                  className="block text-xs font-medium text-[#CBD5E1] mb-1"
                >
                  Kode Emiten *
                </label>
                <input
                  id="new-ticker-symbol"
                  type="text"
                  maxLength={6}
                  value={symbolInput}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                    setSymbolInput(val);
                    if (KNOWN_IDX_TICKER_NAMES[val] && !nameInput.trim()) {
                      setNameInput(KNOWN_IDX_TICKER_NAMES[val]);
                    }
                    setError(null);
                  }}
                  placeholder="cth: BMRI"
                  required
                  className="w-full px-3 py-2 text-sm font-mono font-bold uppercase text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                />
              </div>

              <div className="sm:col-span-7">
                <label
                  htmlFor="new-ticker-name"
                  className="block text-xs font-medium text-[#94A3B8] mb-1"
                >
                  Nama Emiten (Opsional)
                </label>
                <input
                  id="new-ticker-name"
                  type="text"
                  maxLength={60}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="cth: Bank Mandiri Tbk"
                  className="w-full px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            {availableSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#64748B] mr-1">Pilihan cepat:</span>
                {availableSuggestions.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => handlePickSuggestion(sym)}
                    className="px-2 py-1 text-[11px] font-mono font-medium text-[#CBD5E1] bg-[#0B0F17] hover:bg-[#1E293B] border border-[#1E293B] rounded transition-colors cursor-pointer"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            )}

            <label className="flex items-start gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={loadSample}
                onChange={(e) => setLoadSample(e.target.checked)}
                className="mt-0.5 rounded border-[#334155] bg-[#0B0F17] accent-[#38BDF8]"
              />
              <span>
                Muat data sampel otomatis untuk pengujian (Anda tetap bisa impor file CSV kapan saja).
              </span>
            </label>

            {error && (
              <div className="p-2.5 rounded-lg bg-[#2A1219] border border-[#F43F5E]/40 text-xs text-[#FDA4AF]">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#1A2333] hover:bg-[#243045] rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0F17] rounded-lg transition-colors cursor-pointer ${
                  isAtLimit
                    ? 'bg-[#F59E0B] hover:bg-[#FBBF24]'
                    : 'bg-[#38BDF8] hover:bg-[#7DD3FC]'
                }`}
              >
                {isAtLimit ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Ganti {effectiveReplaceTarget}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Ticker</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
