import { CheckCircle2, Clock, Minus, Plus, RotateCcw, ShieldAlert } from 'lucide-react';
import {
  formatIdr,
  formatPercent,
  formatPrice,
  stepBeiTicks,
} from '../engine/beiTick';
import { TradePlanOverrides } from '../engine/tradePlanner';
import { PositionSizing, TradePlan } from '../types/trading';

interface ExecutionPanelProps {
  symbol: string;
  tradePlan: TradePlan | null;
  sizing: PositionSizing | null;
  capital: number;
  riskPercent: number;
  buyFeePercent: number;
  sellFeePercent: number;
  onCapitalChange: (val: number) => void;
  onRiskPercentChange: (val: number) => void;
  onBuyFeePercentChange: (val: number) => void;
  onSellFeePercentChange: (val: number) => void;
  overrides: TradePlanOverrides;
  onUpdateOverrides: (next: TradePlanOverrides) => void;
  onResetOverrides: () => void;
}

const RISK_PRESETS = [0.5, 1.0, 1.5, 2.0, 2.5];

export function ExecutionPanel({
  symbol,
  tradePlan,
  sizing,
  capital,
  riskPercent,
  buyFeePercent,
  sellFeePercent,
  onCapitalChange,
  onRiskPercentChange,
  onBuyFeePercentChange,
  onSellFeePercentChange,
  overrides,
  onUpdateOverrides,
  onResetOverrides,
}: ExecutionPanelProps) {
  const hasManualOverride = Boolean(
    overrides.cutLossPrice || overrides.buyPrice || overrides.tp1Price || overrides.tp2Price
  );

  if (!tradePlan || !sizing) {
    return (
      <aside
        id="eksekusi"
        className="bg-[#111826] border border-[#1E293B] rounded-xl p-6 text-sm text-[#94A3B8]"
      >
        Rencana eksekusi <span className="font-mono font-semibold text-[#E2E8F0]">{symbol}</span> akan tampil otomatis setelah data historis tersedia.
      </aside>
    );
  }

  const adjustPrice = (
    field: keyof TradePlanOverrides,
    currentVal: number,
    steps: number
  ) => {
    const nextVal = stepBeiTicks(currentVal, steps);
    onUpdateOverrides({
      ...overrides,
      [field]: nextVal,
    });
  };

  const handleCapitalInput = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    const parsed = digits ? Number(digits) : 0;
    onCapitalChange(parsed);
  };

  const formatFeePct = (val: number) => val.toFixed(2).replace('.', ',');

  const formatSignedNetRp = (val: number) =>
    val >= 0 ? `+${formatIdr(val)}` : formatIdr(val);

  const formatSignedNetPct = (val: number) =>
    `${val >= 0 ? '+' : ''}${val.toFixed(2).replace('.', ',')}%`;

  return (
    <aside
      id="eksekusi"
      className="bg-[#111826] border border-[#1E293B] rounded-xl overflow-hidden flex flex-col"
    >
      {/* Panel Header */}
      <div className="px-5 py-3.5 border-b border-[#1E293B] flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Rencana Eksekusi Scalping
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Prioritas risiko · Fraksi harga BEI Rp{tradePlan.buy.tickSize}
          </p>
        </div>

        {hasManualOverride && (
          <button
            type="button"
            onClick={onResetOverrides}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#38BDF8] hover:bg-[#1A2538] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Otomatis</span>
          </button>
        )}
      </div>

      {/* DYNAMIC RECOMMENDATION STATUS: BUY vs TUNGGU */}
      {(() => {
        const rec = tradePlan.recommendation;
        const isWait = rec.action === 'WAIT';
        return (
          <div
            className={`px-5 py-4 border-b border-[#1E293B] space-y-2.5 ${
              isWait ? 'bg-[#1A160E]/80' : 'bg-[#0D1E1A]/70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isWait ? (
                  <Clock className="w-4 h-4 text-[#F59E0B] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                )}
                <span className="text-xs font-medium text-[#94A3B8]">
                  Status Rekomendasi {symbol}
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 text-xs font-mono font-bold tracking-wide rounded border ${
                  isWait
                    ? 'bg-[#2A200D] border-[#F59E0B]/50 text-[#FBBF24]'
                    : 'bg-[#0D2B22] border-[#10B981]/50 text-[#34D399]'
                }`}
              >
                {rec.label}
              </span>
            </div>

            <div className="space-y-2 text-xs leading-relaxed">
              <div>
                <div
                  className={`text-[11px] font-semibold mb-1 ${
                    isWait ? 'text-[#FBBF24]' : 'text-[#34D399]'
                  }`}
                >
                  {isWait
                    ? 'Kenapa Jangan Buru-Buru Masuk Sekarang:'
                    : 'Kenapa Setup Ini Layak Diincar:'}
                </div>
                <ul className="space-y-1 text-[#CBD5E1]">
                  {rec.reasons.map((r, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span
                        aria-hidden="true"
                        className={isWait ? 'text-[#F59E0B]' : 'text-[#10B981]'}
                      >
                        ·
                      </span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {rec.confirmationTriggers.length > 0 && (
                <div className="pt-2 border-t border-[#1E293B]/80">
                  <div className="text-[11px] font-semibold text-[#38BDF8] mb-1">
                    {isWait
                      ? 'Syarat Wajib Tembus Sebelum Boleh BUY:'
                      : 'Aturan Main Eksekusi:'}
                  </div>
                  <ul className="space-y-1 text-[#E2E8F0]">
                    {rec.confirmationTriggers.map((t, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span aria-hidden="true" className="text-[#38BDF8]">
                          →
                        </span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isWait && (
                <p className="text-[11px] text-[#94A3B8]">
                  Peta angka Cut Loss, Harga Buy bersyarat, Take Profit, dan lot net (sudah potong fee beli/jual) tetap disiapin di bawah biar pas konfirmasi tembus, lu tinggal eksekusi tanpa panik.
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* STRICT PRIORITY ORDER: 1. CUT LOSS -> 2. HARGA BUY -> 3. TAKE PROFIT */}
      <div className="divide-y divide-[#1E293B]">
        {/* 01. CUT LOSS (WAJIB PERTAMA) */}
        <div className="px-5 py-4 bg-[#17111A]/60">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FB7185]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>01. Cut Loss — Batas Risiko Utama</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2.5">
                <span className="font-mono tabular-nums text-2xl font-bold text-[#F43F5E]">
                  {formatIdr(tradePlan.cutLoss.price)}
                </span>
                <span className="font-mono tabular-nums text-xs font-semibold text-[#FDA4AF]">
                  -{tradePlan.cutLoss.distancePct.toFixed(2).replace('.', ',')}% ·{' '}
                  {tradePlan.cutLoss.distanceTicks} tick
                </span>
              </div>
            </div>

            {/* BEI Tick Fine Stepper */}
            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => adjustPrice('cutLossPrice', tradePlan.cutLoss.price, -1)}
                title="Turunkan 1 tick BEI"
                aria-label="Turunkan Cut Loss 1 tick BEI"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => adjustPrice('cutLossPrice', tradePlan.cutLoss.price, 1)}
                title="Naikkan 1 tick BEI"
                aria-label="Naikkan Cut Loss 1 tick BEI"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="mt-1.5 text-xs text-[#94A3B8] leading-relaxed">
            {tradePlan.cutLoss.basis} · Jarak risiko{' '}
            <span className="font-mono tabular-nums text-[#E2E8F0]">
              Rp{formatPrice(tradePlan.cutLoss.distanceRp)}/lbr
            </span>{' '}
            ({tradePlan.cutLoss.atrMultiplier.toFixed(2).replace('.', ',')}× ATR).{' '}
            <span className="text-[#FDA4AF]/90">
              Jebol level ini wajib buang — jangan ngeyel nahan loss sampai modal kempes!
            </span>
          </p>
        </div>

        {/* 02. HARGA BUY (KEDUA) */}
        <div className="px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#FBBF24]">
                {tradePlan.recommendation.action === 'WAIT'
                  ? '02. Harga Buy Bersyarat — Jika Konfirmasi Tercapai'
                  : '02. Harga Buy — Area Entry'}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                <span className="font-mono tabular-nums text-2xl font-bold text-[#F8FAFC]">
                  {formatIdr(tradePlan.buy.entryPrice)}
                </span>
                <span className="font-mono tabular-nums text-xs text-[#CBD5E1]">
                  Rentang {formatPrice(tradePlan.buy.zoneLow)}–{formatPrice(tradePlan.buy.zoneHigh)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => adjustPrice('buyPrice', tradePlan.buy.entryPrice, -1)}
                title="Turunkan 1 tick BEI"
                aria-label="Turunkan Harga Buy 1 tick BEI"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => adjustPrice('buyPrice', tradePlan.buy.entryPrice, 1)}
                title="Naikkan 1 tick BEI"
                aria-label="Naikkan Harga Buy 1 tick BEI"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="mt-1.5 text-xs text-[#94A3B8] leading-relaxed">
            {tradePlan.buy.basis} · Selisih dari penutupan terakhir:{' '}
            <span className="font-mono tabular-nums text-[#E2E8F0]">
              {formatPercent(tradePlan.buy.diffFromClosePct)}
            </span>
            .{' '}
            <span className="text-[#FDE68A]/90">
              Antre sabar di area ini, jangan gatel hajar kanan di pucuk!
            </span>
          </p>
        </div>

        {/* 03. TAKE PROFIT / TP1 & TP2 (KETIGA) */}
        <div className="px-5 py-4">
          <div className="text-xs font-semibold text-[#34D399]">
            03. Take Profit — Target Jual Bertahap
          </div>

          <div className="mt-2.5 space-y-3">
            {/* TP 1 */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-xs font-mono font-semibold text-[#94A3B8]">TP1</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-[#10B981]">
                    {formatIdr(tradePlan.takeProfit.tp1.price)}
                  </span>
                  <span className="font-mono tabular-nums text-xs text-[#6EE7B7]">
                    {formatPercent(tradePlan.takeProfit.tp1.gainPct)} · R:R 1:
                    {tradePlan.takeProfit.tp1.rrRatio.toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tradePlan.takeProfit.tp1.basis} (+{tradePlan.takeProfit.tp1.gainTicks} tick)
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => adjustPrice('tp1Price', tradePlan.takeProfit.tp1.price, -1)}
                  aria-label="Turunkan TP1 1 tick BEI"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustPrice('tp1Price', tradePlan.takeProfit.tp1.price, 1)}
                  aria-label="Naikkan TP1 1 tick BEI"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* TP 2 */}
            <div className="pt-2.5 border-t border-[#1E293B]/70 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-xs font-mono font-semibold text-[#94A3B8]">TP2</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-[#14B8A6]">
                    {formatIdr(tradePlan.takeProfit.tp2.price)}
                  </span>
                  <span className="font-mono tabular-nums text-xs text-[#5EEAD4]">
                    {formatPercent(tradePlan.takeProfit.tp2.gainPct)} · R:R 1:
                    {tradePlan.takeProfit.tp2.rrRatio.toFixed(2).replace('.', ',')}
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tradePlan.takeProfit.tp2.basis} (+{tradePlan.takeProfit.tp2.gainTicks} tick)
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => adjustPrice('tp2Price', tradePlan.takeProfit.tp2.price, -1)}
                  aria-label="Turunkan TP2 1 tick BEI"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustPrice('tp2Price', tradePlan.takeProfit.tp2.price, 1)}
                  aria-label="Naikkan TP2 1 tick BEI"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[#1A2333] hover:bg-[#263348] border border-[#2A3950] text-[#CBD5E1] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <p className="mt-2.5 text-[11px] text-[#6EE7B7]/85 leading-relaxed">
            Target udah kena? Langsung bungkus bertahap biar cuan bersih setelah fee {formatFeePct(buyFeePercent)}% + {formatFeePct(sellFeePercent)}% nggak balik jadi angan-angan!
          </p>
        </div>

        {/* KALKULATOR UKURAN POSISI (NET AFTER BROKER FEE) */}
        <div className="px-5 py-4 bg-[#0D131F]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
              Kalkulator Ukuran Posisi (Net)
            </h3>
            <span className="text-xs text-[#64748B] font-mono">1 Lot = 100 lbr</span>
          </div>

          {/* Inputs: Modal Awal, Risiko Maksimal, Biaya Beli & Biaya Jual */}
          <div className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="modal-awal"
                className="block text-xs text-[#94A3B8] mb-1"
              >
                Modal Awal (IDR)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#64748B]">
                  Rp
                </span>
                <input
                  id="modal-awal"
                  type="text"
                  inputMode="numeric"
                  value={new Intl.NumberFormat('id-ID').format(capital)}
                  onChange={(e) => handleCapitalInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums font-semibold text-[#F8FAFC] bg-[#111826] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="risiko-persen" className="text-[#94A3B8]">
                  Risiko Maksimal / Trade
                </label>
                <span className="font-mono tabular-nums text-[#F43F5E] font-semibold">
                  {riskPercent.toFixed(1).replace('.', ',')}% ({formatIdr(sizing.riskBudgetRp)})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center gap-1 p-1 bg-[#111826] border border-[#1E293B] rounded-lg">
                  {RISK_PRESETS.map((preset) => {
                    const active = Math.abs(riskPercent - preset) < 0.01;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onRiskPercentChange(preset)}
                        className={`flex-1 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1E293B] text-[#38BDF8]'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {preset.toFixed(1).replace('.', ',')}%
                      </button>
                    );
                  })}
                </div>
                <input
                  id="risiko-persen"
                  type="number"
                  step={0.1}
                  min={0.1}
                  max={10}
                  value={riskPercent}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 0.1 && v <= 10) {
                      onRiskPercentChange(v);
                    }
                  }}
                  aria-label="Persentase risiko kustom"
                  className="w-16 px-2 py-1.5 text-xs font-mono tabular-nums text-right text-[#F8FAFC] bg-[#111826] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            {/* Broker Fee Parameters (Editable) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="biaya-beli"
                  className="block text-[11px] text-[#94A3B8] mb-1"
                >
                  Biaya Beli (Buy Fee %)
                </label>
                <div className="relative">
                  <input
                    id="biaya-beli"
                    type="number"
                    step={0.01}
                    min={0}
                    max={5}
                    value={buyFeePercent}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0 && v <= 5) {
                        onBuyFeePercentChange(v);
                      }
                    }}
                    className="w-full pl-3 pr-7 py-1.5 text-xs font-mono tabular-nums font-medium text-[#F8FAFC] bg-[#111826] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#64748B]">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="biaya-jual"
                  className="block text-[11px] text-[#94A3B8] mb-1"
                >
                  Biaya Jual (Sell Fee %)
                </label>
                <div className="relative">
                  <input
                    id="biaya-jual"
                    type="number"
                    step={0.01}
                    min={0}
                    max={5}
                    value={sellFeePercent}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v) && v >= 0 && v <= 5) {
                        onSellFeePercentChange(v);
                      }
                    }}
                    className="w-full pl-3 pr-7 py-1.5 text-xs font-mono tabular-nums font-medium text-[#F8FAFC] bg-[#111826] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#64748B]">
                    %
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Position Sizing Output Metrics (All Net) */}
          <div className="mt-4 pt-3.5 border-t border-[#1E293B] space-y-2.5 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="text-[#94A3B8]">Ukuran Posisi Optimal</span>
                <div className="text-[11px] text-[#64748B] font-mono tabular-nums">
                  Risiko net Rp{formatPrice(Math.round(sizing.riskPerShare))}/lbr
                </div>
              </div>
              <div className="text-right">
                <span className="font-mono tabular-nums text-lg font-bold text-[#38BDF8]">
                  {sizing.recommendedLots} Lot
                </span>
                <span className="ml-1.5 font-mono tabular-nums text-[#94A3B8]">
                  ({new Intl.NumberFormat('id-ID').format(sizing.totalShares)} lbr)
                </span>
              </div>
            </div>

            {sizing.cappedBy === 'CAPITAL' && (
              <p className="text-[11px] text-[#FBBF24]">
                Dibatasi oleh kapasitas modal + fee beli (maks. {sizing.maxLotsByCapital} lot dari modal vs {sizing.maxLotsByRisk} lot dari batas risiko bersih).
              </p>
            )}
            {sizing.cappedBy === 'INSUFFICIENT' && (
              <p className="text-[11px] text-[#F43F5E]">
                Modal atau batas risiko belum cukup untuk membeli minimal 1 lot ({formatIdr(tradePlan.buy.entryPrice * 100 * (1 + sizing.buyFeePercent / 100))}).
              </p>
            )}

            {/* Modal Keluar, Sisa Kas, & Breakeven */}
            <div className="pt-2.5 border-t border-[#1E293B]/60 space-y-2 font-mono tabular-nums">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-sans text-[#94A3B8]">Total Modal Keluar</span>
                  <div className="text-[10px] text-[#64748B]">
                    Gross {formatIdr(sizing.buyGrossRp)} + Fee {formatIdr(sizing.buyFeeRp)}
                  </div>
                </div>
                <span className="text-[#E2E8F0] font-medium text-right">
                  {formatIdr(sizing.capitalUsedRp)}{' '}
                  <span className="text-[#64748B]">
                    ({sizing.capitalUsedPct.toFixed(1).replace('.', ',')}%)
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-sans text-[#94A3B8]">Sisa Kas Tersedia</span>
                <span className="text-[#CBD5E1]">{formatIdr(sizing.remainingCashRp)}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-sans text-[#CBD5E1]">Harga Impas / Breakeven</span>
                <span className="text-[#FBBF24] font-semibold">
                  {formatIdr(sizing.breakevenPrice)}{' '}
                  <span className="text-[#94A3B8] font-normal">
                    (+{sizing.breakevenDiffTicks} tick / +{sizing.breakevenDiffPct.toFixed(2).replace('.', ',')}%)
                  </span>
                </span>
              </div>
            </div>

            {/* Net PnL Breakdown per Scenario */}
            <div className="pt-2.5 border-t border-[#1E293B]/60 space-y-2.5 font-mono tabular-nums">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-sans text-[#FDA4AF]">Rugi Bersih di Cut Loss</span>
                  <div className="text-[10px] text-[#64748B]">
                    Total fee beli + jual {formatIdr(sizing.totalFeeCL)}
                  </div>
                </div>
                <span className="text-[#F43F5E] font-semibold text-right">
                  -{formatIdr(sizing.estimatedLossAtCL)}{' '}
                  <span className="text-[#FDA4AF]/80 font-normal">
                    (-{sizing.estimatedLossPctCapital.toFixed(2).replace('.', ',')}%)
                  </span>
                </span>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-sans text-[#6EE7B7]">Untung Bersih di TP1</span>
                  <div className="text-[10px] text-[#64748B]">
                    Total fee beli + jual {formatIdr(sizing.totalFeeTP1)}
                  </div>
                </div>
                <span
                  className={`font-semibold text-right ${
                    sizing.estimatedProfitTP1 >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                  }`}
                >
                  {formatSignedNetRp(sizing.estimatedProfitTP1)}{' '}
                  <span className="text-[#6EE7B7]/80 font-normal">
                    ({formatSignedNetPct(sizing.estimatedProfitTP1PctCapital)})
                  </span>
                </span>
              </div>

              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-sans text-[#5EEAD4]">Untung Bersih di TP2</span>
                  <div className="text-[10px] text-[#64748B]">
                    Total fee beli + jual {formatIdr(sizing.totalFeeTP2)}
                  </div>
                </div>
                <span
                  className={`font-semibold text-right ${
                    sizing.estimatedProfitTP2 >= 0 ? 'text-[#14B8A6]' : 'text-[#F43F5E]'
                  }`}
                >
                  {formatSignedNetRp(sizing.estimatedProfitTP2)}{' '}
                  <span className="text-[#5EEAD4]/80 font-normal">
                    ({formatSignedNetPct(sizing.estimatedProfitTP2PctCapital)})
                  </span>
                </span>
              </div>

              <div className="pt-2 border-t border-[#1E293B]/60 flex items-start justify-between gap-2">
                <div>
                  <span className="font-sans text-[#94A3B8]">
                    Split Bersih (50% TP1 + 50% TP2)
                  </span>
                  <div className="text-[10px] text-[#64748B]">
                    Total fee beli + jual {formatIdr(sizing.totalFeeSplit)}
                  </div>
                </div>
                <span
                  className={`font-semibold text-right ${
                    sizing.estimatedProfitSplit >= 0 ? 'text-[#34D399]' : 'text-[#F43F5E]'
                  }`}
                >
                  {formatSignedNetRp(sizing.estimatedProfitSplit)}{' '}
                  <span className="text-[#64748B] font-normal">
                    ({formatSignedNetPct(sizing.estimatedProfitSplitPctCapital)})
                  </span>
                </span>
              </div>
            </div>

            <p className="pt-1 text-[11px] text-[#64748B] leading-relaxed">
              Perhitungan sudah bersifat bersih (net) setelah biaya beli{' '}
              {formatFeePct(sizing.buyFeePercent)}% dan biaya jual{' '}
              {formatFeePct(sizing.sellFeePercent)}%.
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
