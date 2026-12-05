/**
 * Fraksi Harga BEI (Bursa Efek Indonesia / IDX Tick Size Rules)
 * - < Rp200              : Rp1
 * - Rp200 s/d < Rp500    : Rp2
 * - Rp500 s/d < Rp2.000  : Rp5
 * - Rp2.000 s/d < Rp5.000: Rp10
 * - >= Rp5.000           : Rp25
 */
export function getBeiTickSize(price: number): number {
  if (price < 200) return 1;
  if (price < 500) return 2;
  if (price < 2000) return 5;
  if (price < 5000) return 10;
  return 25;
}

export function snapToBeiTick(
  price: number,
  mode: 'nearest' | 'floor' | 'ceil' = 'nearest'
): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  const tick = getBeiTickSize(price);
  let snapped: number;
  if (mode === 'floor') {
    snapped = Math.floor(price / tick) * tick;
  } else if (mode === 'ceil') {
    snapped = Math.ceil(price / tick) * tick;
  } else {
    snapped = Math.round(price / tick) * tick;
  }
  return Math.max(tick, snapped);
}

/**
 * Step a price up or down by N valid BEI ticks, properly crossing bracket boundaries.
 */
export function stepBeiTicks(price: number, steps: number): number {
  let current = snapToBeiTick(price, 'nearest');
  const direction = steps >= 0 ? 1 : -1;
  const count = Math.abs(Math.trunc(steps));

  for (let i = 0; i < count; i++) {
    if (direction > 0) {
      current += getBeiTickSize(current);
    } else {
      const belowTick = getBeiTickSize(Math.max(1, current - 1));
      current = Math.max(1, current - belowTick);
    }
  }
  return current;
}

export function countBeiTicksBetween(lowerPrice: number, upperPrice: number): number {
  if (upperPrice <= lowerPrice) return 0;
  let current = snapToBeiTick(lowerPrice, 'nearest');
  const target = snapToBeiTick(upperPrice, 'nearest');
  let ticks = 0;
  let guard = 0;
  while (current < target && guard < 2000) {
    current += getBeiTickSize(current);
    ticks++;
    guard++;
  }
  return ticks;
}

export function formatIdr(value: number, withPrefix = true): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  const sign = rounded < 0 ? '-' : '';
  return withPrefix ? `${sign}Rp${formatted}` : `${sign}${formatted}`;
}

export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const isInt = Math.abs(value - Math.round(value)) < 0.001;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: isInt ? 0 : 2,
    maximumFractionDigits: isInt ? 0 : 2,
  }).format(value);
}

export function formatPercent(value: number, showSign = true): string {
  if (!Number.isFinite(value)) return '—';
  const sign = showSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2).replace('.', ',')}%`;
}

export function formatVolumeCompact(volume: number): string {
  if (!Number.isFinite(volume) || volume <= 0) return '0';
  if (volume >= 1_000_000_000) {
    return `${(volume / 1_000_000_000).toFixed(2).replace('.', ',')}B`;
  }
  if (volume >= 1_000_000) {
    return `${(volume / 1_000_000).toFixed(2).replace('.', ',')}M`;
  }
  if (volume >= 1_000) {
    return `${(volume / 1_000).toFixed(1).replace('.', ',')}K`;
  }
  return String(Math.round(volume));
}
