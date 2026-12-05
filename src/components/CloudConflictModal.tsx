import { CloudDownload, HardDriveUpload, Layers, Loader2 } from 'lucide-react';
import {
  SnapshotBuildStats,
  WorkspaceImportValidationResult,
  WorkspaceSnapshot,
} from '../engine/workspaceSnapshot';

interface CloudConflictModalProps {
  isOpen: boolean;
  userEmail: string;
  cloudUpdatedAt: string | null;
  cloudValidated: WorkspaceImportValidationResult | null;
  localSnapshot: WorkspaceSnapshot | null;
  localStats: SnapshotBuildStats | null;
  isProcessing: boolean;
  onChooseCloud: () => void;
  onChooseLocal: () => void;
}

export function CloudConflictModal({
  isOpen,
  userEmail,
  cloudUpdatedAt,
  cloudValidated,
  localSnapshot,
  localStats,
  isProcessing,
  onChooseCloud,
  onChooseLocal,
}: CloudConflictModalProps) {
  if (!isOpen || !cloudValidated?.ok || !cloudValidated.stats || !localSnapshot || !localStats) {
    return null;
  }

  const fmtNum = (n: number) => new Intl.NumberFormat('id-ID').format(n);
  const fmtDate = (iso: string | null | undefined) => {
    if (!iso) return 'Tidak diketahui';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return iso;
    }
  };

  const cloudSymbols =
    cloudValidated.tickers?.map((t) => t.config.symbol).join(', ') ?? '-';
  const localSymbols = localSnapshot.tickerOrder.join(', ') || '-';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-conflict-title"
    >
      <div className="w-full max-w-2xl bg-[#111826] border border-[#2A3950] rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-start gap-3">
          <Layers className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
          <div>
            <h2
              id="cloud-conflict-title"
              className="font-display text-base font-bold text-[#F8FAFC]"
            >
              Pilih Sumber Workspace (Cloud vs Lokal)
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
              Akun <span className="font-mono text-[#CBD5E1]">{userEmail}</span>{' '}
              sudah memiliki workspace di Supabase, dan browser ini juga
              menyimpan data lokal yang berbeda. Pilih versi yang ingin dipakai
              sebagai acuan sinkronisasi.
            </p>
          </div>
        </div>

        {/* Comparison Grid */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cloud Card */}
          <div className="p-4 rounded-xl bg-[#0D1626] border border-[#38BDF8]/35 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#38BDF8]">
                  <CloudDownload className="w-4 h-4" />
                  <span>Data di Cloud (Supabase)</span>
                </span>
              </div>

              <div className="space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Ticker:</span>
                  <span className="font-semibold text-[#F8FAFC] text-right">
                    {cloudValidated.stats.tickerCount} ({cloudSymbols})
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Candle OHLCV:</span>
                  <span className="text-[#38BDF8]">
                    {fmtNum(cloudValidated.stats.totalCandles)} baris
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Realisasi:</span>
                  <span className="text-[#FBBF24]">
                    {fmtNum(cloudValidated.stats.totalRealizations)} catatan
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Update terakhir:</span>
                  <span className="text-[11px] text-[#94A3B8]">
                    {fmtDate(cloudUpdatedAt ?? cloudValidated.metadata?.exportedAt)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isProcessing}
              onClick={onChooseCloud}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {isProcessing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudDownload className="w-3.5 h-3.5" />
              )}
              <span>Muat dari Cloud</span>
            </button>
          </div>

          {/* Local Card */}
          <div className="p-4 rounded-xl bg-[#0D1E1A]/50 border border-[#10B981]/35 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                  <HardDriveUpload className="w-4 h-4" />
                  <span>Data Lokal (Browser Ini)</span>
                </span>
              </div>

              <div className="space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Ticker:</span>
                  <span className="font-semibold text-[#F8FAFC] text-right">
                    {localStats.tickerCount} ({localSymbols})
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Candle OHLCV:</span>
                  <span className="text-[#34D399]">
                    {fmtNum(localStats.totalCandles)} baris
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Realisasi:</span>
                  <span className="text-[#FBBF24]">
                    {fmtNum(localStats.totalRealizations)} catatan
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#CBD5E1]">
                  <span className="font-sans text-[#94A3B8]">Status:</span>
                  <span className="text-[11px] text-[#94A3B8]">
                    Akan diunggah ke Cloud
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isProcessing}
              onClick={onChooseLocal}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B0F17] bg-[#10B981] hover:bg-[#34D399] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {isProcessing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <HardDriveUpload className="w-3.5 h-3.5" />
              )}
              <span>Gunakan Data Lokal</span>
            </button>
          </div>
        </div>

        {/* Footer note */}
        <div className="px-5 py-3 border-t border-[#1E293B] bg-[#0D131F] text-[11px] text-[#64748B]">
          Auto-sync ke Supabase ditunda hingga Anda memilih salah satu sumber di atas agar data tidak tertimpa secara tidak sengaja.
        </div>
      </div>
    </div>
  );
}
