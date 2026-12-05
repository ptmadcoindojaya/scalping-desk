import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileJson,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { CloudSyncStatus } from '../engine/cloudSync';
import { WorkspaceTab } from '../types/trading';

interface HeaderProps {
  activeTab: WorkspaceTab;
  realizationCount: number;
  onSelectDashboard: () => void;
  onSelectTerminalSection: (sectionId: string) => void;
  onSelectRealisasi: () => void;
  onOpenImport: () => void;
  onOpenLiteracy: () => void;
  onExportJson: () => void;
  onOpenJsonImport: () => void;
  // Cloud Auth & Sync props
  userEmail: string | null;
  cloudSyncStatus: CloudSyncStatus;
  cloudLastSyncedAt: string | null;
  cloudSyncError: string | null;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  onManualSyncCloud: () => void;
  onOpenConflictModal?: () => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function Header({
  activeTab,
  realizationCount,
  onSelectDashboard,
  onSelectTerminalSection,
  onSelectRealisasi,
  onOpenImport,
  onOpenLiteracy,
  onExportJson,
  onOpenJsonImport,
  userEmail,
  cloudSyncStatus,
  cloudLastSyncedAt,
  cloudSyncError,
  onOpenAuthModal,
  onLogout,
  onManualSyncCloud,
  onOpenConflictModal,
}: HeaderProps) {
  const navBtnClass = (isActive = false) =>
    `transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded ${
      isActive ? 'text-[#38BDF8] font-semibold' : 'hover:text-[#F8FAFC]'
    }`;

  const renderSyncStatusPill = () => {
    switch (cloudSyncStatus) {
      case 'CHECKING':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#38BDF8]">
            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            <span>Memeriksa workspace cloud...</span>
          </span>
        );
      case 'CONFLICT':
        return (
          <button
            type="button"
            onClick={onOpenConflictModal}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#2A200D] border border-[#F59E0B]/40 text-[11px] font-semibold text-[#FBBF24] hover:bg-[#3A2C12] cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>Pilih Data Cloud / Lokal</span>
          </button>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#FBBF24]">
            <span className="w-2 h-2 rounded-full bg-[#FBBF24] animate-pulse shrink-0" />
            <span>Menunggu auto-sync...</span>
          </span>
        );
      case 'SYNCING':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#38BDF8]">
            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            <span>Menyinkronkan ke Cloud...</span>
          </span>
        );
      case 'SYNCED':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#34D399]">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>
              Tersinkron Cloud
              {cloudLastSyncedAt ? ` · ${formatSyncTime(cloudLastSyncedAt)}` : ''}
            </span>
          </span>
        );
      case 'ERROR':
        return (
          <span
            title={cloudSyncError ?? 'Gagal sinkronisasi ke Supabase'}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#FDA4AF]"
          >
            <AlertTriangle className="w-3 h-3 text-[#F43F5E] shrink-0" />
            <span className="truncate max-w-[220px] sm:max-w-[320px]">
              Gagal Sync{cloudSyncError ? `: ${cloudSyncError}` : ''}
            </span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
            <CloudOff className="w-3 h-3 shrink-0" />
            <span>Mode Lokal</span>
          </span>
        );
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-[#1E293B]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={onSelectDashboard}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
        >
          Scalping Desk BEI
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden xl:flex items-center gap-4 text-[13px] font-medium text-[#94A3B8]">
          <button
            type="button"
            onClick={onSelectDashboard}
            className={navBtnClass(activeTab === 'DASHBOARD')}
          >
            Dashboard Ringkasan
          </button>
          <button
            type="button"
            onClick={() => onSelectTerminalSection('grafik')}
            className={navBtnClass(activeTab === 'TERMINAL')}
          >
            Grafik Teknikal
          </button>
          <button
            type="button"
            onClick={() => onSelectTerminalSection('eksekusi')}
            className={navBtnClass(false)}
          >
            Rencana Eksekusi
          </button>
          <button
            type="button"
            onClick={() => onSelectTerminalSection('ringkasan')}
            className={navBtnClass(false)}
          >
            Ringkasan Sinyal
          </button>
          <button
            type="button"
            onClick={() => onSelectTerminalSection('data-bersih')}
            className={navBtnClass(false)}
          >
            Data Bersih
          </button>
          <button
            type="button"
            onClick={onSelectRealisasi}
            className={navBtnClass(activeTab === 'REALISASI')}
          >
            Realisasi{realizationCount > 0 ? ` (${realizationCount})` : ''}
          </button>
          <button
            type="button"
            onClick={onOpenLiteracy}
            className={navBtnClass(false)}
          >
            Literasi
          </button>
        </nav>

        {/* Zone 3: Workspace JSON Backup/Restore + CSV Import + Cloud Login */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportJson}
            title="Ekspor seluruh ticker, dataset OHLCV harian penuh, indikator, dan realisasi ke file .json"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#111826] hover:bg-[#1A2538] border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="hidden md:inline">Ekspor JSON</span>
            <span className="md:hidden">JSON</span>
          </button>

          <button
            type="button"
            onClick={onOpenJsonImport}
            title="Impor file atau teks JSON untuk memulihkan seluruh workspace & dataset OHLCV tanpa upload CSV ulang"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#111826] hover:bg-[#1A2538] border border-[#2A3950] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <FileJson className="w-3.5 h-3.5 text-[#10B981]" />
            <span className="hidden md:inline">Impor JSON</span>
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] active:scale-[0.99] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F17]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Impor CSV</span>
          </button>

          {!userEmail && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              title="Mode Lokal aktif. Masuk atau daftar akun Supabase untuk mengaktifkan Cloud Sync otomatis."
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#E2E8F0] hover:text-[#F8FAFC] bg-[#132033] hover:bg-[#1C2E4A] border border-[#38BDF8]/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              <LogIn className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden sm:inline">Masuk Cloud</span>
              <span className="sm:hidden">Masuk</span>
            </button>
          )}
        </div>
      </div>

      {/* Integrated Cloud Account & Sync Status Strip (visible when logged in) */}
      {userEmail && (
        <div className="border-t border-[#1E293B]/80 bg-[#0D131F]/95">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[#E2E8F0] min-w-0">
                <Cloud className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <span className="font-mono text-[11px] font-medium truncate max-w-[200px] sm:max-w-none">
                  {userEmail}
                </span>
              </div>
              <span className="text-[#334155] hidden sm:inline">|</span>
              {renderSyncStatusPill()}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={
                  cloudSyncStatus === 'CHECKING' ||
                  cloudSyncStatus === 'SYNCING' ||
                  cloudSyncStatus === 'CONFLICT'
                }
                onClick={onManualSyncCloud}
                title="Unggah & sinkronkan workspace saat ini secara manual ke Supabase"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#38BDF8] hover:text-[#7DD3FC] bg-[#111C2E] hover:bg-[#17263D] border border-[#38BDF8]/35 rounded-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`w-3 h-3 ${
                    cloudSyncStatus === 'SYNCING' ? 'animate-spin' : ''
                  }`}
                />
                <span>Sync Cloud</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                title="Keluar dari akun Cloud (data tetap tersimpan di lokal browser)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:text-[#FDA4AF] bg-[#141B29] hover:bg-[#2A1219] border border-[#2A3950] hover:border-[#F43F5E]/40 rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
