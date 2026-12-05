import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { MAX_TICKERS } from '../config/tickers';
import { TickerConfig } from '../types/trading';

interface TickerSwitcherBarProps {
  tickers: TickerConfig[];
  activeSymbol: string;
  onSelectTicker: (symbol: string) => void;
  onOpenAddModal: () => void;
  onRemoveTicker: (symbol: string) => void;
}

export function TickerSwitcherBar({
  tickers,
  activeSymbol,
  onSelectTicker,
  onOpenAddModal,
  onRemoveTicker,
}: TickerSwitcherBarProps) {
  const [confirmRemoveSym, setConfirmRemoveSym] = useState<string | null>(null);
  const isAtLimit = tickers.length >= MAX_TICKERS;

  return (
    <div className="bg-[#111826] border border-[#1E293B] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-[#94A3B8] mr-1.5 whitespace-nowrap">
          Ticker Aktif
        </span>

        {tickers.map((t) => {
          const isActive = t.symbol === activeSymbol;
          const isConfirming = confirmRemoveSym === t.symbol;

          if (isConfirming) {
            return (
              <div
                key={t.symbol}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#2A1219] border border-[#F43F5E]/50 rounded-lg text-xs"
              >
                <span className="font-mono text-[#FDA4AF] whitespace-nowrap">
                  Hapus {t.symbol}?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveTicker(t.symbol);
                    setConfirmRemoveSym(null);
                  }}
                  className="px-1.5 py-0.5 font-semibold text-[#0B0F17] bg-[#F43F5E] hover:bg-[#FB7185] rounded cursor-pointer whitespace-nowrap"
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveSym(null)}
                  className="px-1.5 py-0.5 text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap"
                >
                  Batal
                </button>
              </div>
            );
          }

          return (
            <div
              key={t.symbol}
              className={`inline-flex items-center rounded-lg border transition-colors ${
                isActive
                  ? 'bg-[#172538] border-[#38BDF8]/60 text-[#F8FAFC]'
                  : 'bg-[#0B0F17] border-[#1E293B] text-[#94A3B8] hover:border-[#334155] hover:text-[#E2E8F0]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTicker(t.symbol)}
                className="px-3 py-1.5 text-xs font-mono font-semibold whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-l-lg"
              >
                {t.symbol}
              </button>

              {tickers.length > 1 && (
                <button
                  type="button"
                  onClick={() => setConfirmRemoveSym(t.symbol)}
                  title={`Hapus ${t.symbol}`}
                  aria-label={`Hapus ticker ${t.symbol}`}
                  className="pr-2 pl-0.5 py-1.5 text-[#64748B] hover:text-[#F43F5E] transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onOpenAddModal}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isAtLimit
              ? 'bg-[#171A21] border-[#334155] text-[#FBBF24] hover:border-[#F59E0B]/60'
              : 'bg-[#162235] border-[#2A3950] text-[#38BDF8] hover:bg-[#1E2E47]'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAtLimit ? 'Kelola / Ganti Ticker' : 'Tambah Ticker'}</span>
        </button>
      </div>

      <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
        <span>
          {tickers.length} / {MAX_TICKERS} ticker
        </span>
        {isAtLimit && (
          <>
            <span aria-hidden="true" className="text-[#475569]">
              ·
            </span>
            <span className="font-sans text-[#FBBF24]">Batas maksimal tercapai</span>
          </>
        )}
      </div>
    </div>
  );
}
