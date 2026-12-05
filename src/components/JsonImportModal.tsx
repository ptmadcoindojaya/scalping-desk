import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  Upload,
  X,
} from 'lucide-react';
import { formatIdr } from '../engine/beiTick';
import {
  parseAndValidateWorkspaceSnapshot,
  WorkspaceImportValidationResult,
} from '../engine/workspaceSnapshot';

interface JsonImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportJson: () => void;
  onConfirmImport: (validated: WorkspaceImportValidationResult) => void;
}

export function JsonImportModal({
  isOpen,
  onClose,
  onExportJson,
  onConfirmImport,
}: JsonImportModalProps) {
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [validation, setValidation] =
    useState<WorkspaceImportValidationResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const evaluateText = (text: string, label: string | null) => {
    setRawJson(text);
    setFileName(label);
    if (!text.trim()) {
      setValidation(null);
      return;
    }
    setValidation(parseAndValidateWorkspaceSnapshot(text));
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      evaluateText(text, file.name);
    };
    reader.onerror = () => {
      setValidation({
        ok: false,
        error: 'Gagal membaca file JSON. Pastikan file berformat .json yang valid.',
        warnings: [],
      });
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleApply = () => {
    const result = validation ?? parseAndValidateWorkspaceSnapshot(rawJson);
    setValidation(result);
    if (!result.ok) return;

    onConfirmImport(result);
    setRawJson('');
    setFileName(null);
    setValidation(null);
    onClose();
  };

  const handleClose = () => {
    setRawJson('');
    setFileName(null);
    setValidation(null);
    onClose();
  };

  const fmtFee = (v: number) => v.toFixed(2).replace('.', ',');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-import-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#111826] border border-[#2A3950] rounded-xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-5 h-5 text-[#38BDF8] shrink-0" />
            <div>
              <h2
                id="json-import-modal-title"
                className="font-display text-base font-bold text-[#F8FAFC]"
              >
                Impor &amp; Backup Workspace JSON
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Muat ulang seluruh ticker (maks. 5), dataset OHLCV harian penuh, EMA/MA/Fibo, Realisasi, dan biaya transaksi tanpa perlu upload CSV ulang.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup dialog impor JSON"
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* File dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[#38BDF8] bg-[#38BDF8]/10'
                : 'border-[#2A3950] bg-[#0D131F] hover:border-[#38BDF8]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload className="w-6 h-6 text-[#38BDF8] mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#F8FAFC]">
              {fileName
                ? `File terpilih: ${fileName}`
                : 'Pilih atau seret file .json hasil Ekspor JSON ke sini'}
            </div>
            <p className="text-xs text-[#94A3B8] mt-1">
              Contoh: <span className="font-mono text-[#CBD5E1]">scalping-desk-bei-2026-12-01.json</span>
            </p>
          </div>

          {/* Paste JSON textarea */}
          <div>
            <label
              htmlFor="json-paste-input"
              className="block text-xs font-medium text-[#CBD5E1] mb-1.5"
            >
              Atau tempel teks JSON secara langsung:
            </label>
            <textarea
              id="json-paste-input"
              rows={5}
              value={rawJson}
              onChange={(e) => evaluateText(e.target.value, null)}
              placeholder='{"schemaVersion": 1, "appName": "Scalping Desk BEI", "tickers": [ ... ]}'
              className="w-full px-3 py-2.5 text-xs font-mono text-[#E2E8F0] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8] resize-y"
            />
          </div>

          {/* Validation error */}
          {validation && !validation.ok && validation.error && (
            <div className="p-3.5 rounded-lg bg-[#2A1219] border border-[#F43F5E]/40 flex items-start gap-2.5 text-xs text-[#FDA4AF]">
              <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{validation.error}</p>
            </div>
          )}

          {/* Validation preview summary */}
          {validation && validation.ok && validation.stats && validation.settings && validation.tickers && (
            <div className="p-4 rounded-xl bg-[#0D1E1A]/60 border border-[#10B981]/35 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#34D399]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Snapshot JSON Valid &amp; Siap Dimuat</span>
                </div>
                {validation.metadata?.exportedAt && (
                  <span className="text-[11px] font-mono text-[#94A3B8]">
                    Ekspor: {new Date(validation.metadata.exportedAt).toLocaleString('id-ID')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
                <div className="bg-[#0B0F17]/80 border border-[#1E293B] rounded-lg p-2.5">
                  <div className="font-sans text-[11px] text-[#94A3B8]">Ticker</div>
                  <div className="text-sm font-bold text-[#F8FAFC] mt-0.5">
                    {validation.stats.tickerCount} emiten
                  </div>
                </div>
                <div className="bg-[#0B0F17]/80 border border-[#1E293B] rounded-lg p-2.5">
                  <div className="font-sans text-[11px] text-[#94A3B8]">Dataset OHLCV</div>
                  <div className="text-sm font-bold text-[#38BDF8] mt-0.5">
                    {new Intl.NumberFormat('id-ID').format(validation.stats.totalCandles)} hari
                  </div>
                </div>
                <div className="bg-[#0B0F17]/80 border border-[#1E293B] rounded-lg p-2.5">
                  <div className="font-sans text-[11px] text-[#94A3B8]">Catatan Realisasi</div>
                  <div className="text-sm font-bold text-[#FBBF24] mt-0.5">
                    {validation.stats.totalRealizations} baris
                  </div>
                </div>
                <div className="bg-[#0B0F17]/80 border border-[#1E293B] rounded-lg p-2.5">
                  <div className="font-sans text-[11px] text-[#94A3B8]">Modal / Fee</div>
                  <div className="text-xs font-bold text-[#E2E8F0] mt-0.5">
                    {formatIdr(validation.settings.capital)}
                  </div>
                  <div className="text-[10px] text-[#94A3B8]">
                    {fmtFee(validation.settings.buyFeePercent)}% / {fmtFee(validation.settings.sellFeePercent)}%
                  </div>
                </div>
              </div>

              {/* Ticker breakdown list */}
              <div className="space-y-1 text-xs">
                <div className="text-[11px] text-[#94A3B8]">
                  Rincian ticker (sesuai urutan di file JSON):
                </div>
                <div className="divide-y divide-[#1E293B]/70 bg-[#0B0F17]/70 border border-[#1E293B] rounded-lg px-3 py-1">
                  {validation.tickers.map((t, idx) => (
                    <div
                      key={t.config.symbol}
                      className="py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] text-[#64748B]">
                          #{idx + 1}
                        </span>
                        <span className="font-mono font-bold text-[#F8FAFC]">
                          {t.config.symbol}
                        </span>
                        <span className="text-[11px] text-[#94A3B8] truncate">
                          {t.dataSourceLabel}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[#CBD5E1] shrink-0">
                        {t.candles.length > 0
                          ? `${t.candles.length} candle`
                          : 'Belum ada OHLCV'}
                        {t.realizations.length > 0
                          ? ` · ${t.realizations.length} realisasi`
                          : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {validation.warnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-[#2A200D] border border-[#F59E0B]/40 text-[11px] text-[#FDE68A] space-y-1">
                  {validation.warnings.map((w, idx) => (
                    <div key={idx}>• {w}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#1E293B] bg-[#0D131F] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#1A2333] hover:bg-[#243045] border border-[#2A3950] rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Ekspor JSON Saat Ini</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!validation?.ok}
              onClick={handleApply}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                validation?.ok
                  ? 'text-[#0B0F17] bg-[#10B981] hover:bg-[#34D399] cursor-pointer'
                  : 'text-[#64748B] bg-[#1E293B] cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Muat &amp; Sinkronkan Workspace</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
