/** Median: robust mod enkelte vilde målinger. */
export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Omtrentlig afstand i meter ud fra signalstyrke (log-distance-modellen):
 *   afstand = 10 ^ ((RSSI ved 1 m − RSSI) / (10 · n))
 * Bluetooth-afstand er upræcis: kroppe, tasker og vægge dæmper signalet.
 */
export function estimateDistance(rssi: number, rssiAt1m: number, pathLoss: number): number {
  return Math.pow(10, (rssiAt1m - rssi) / (10 * pathLoss));
}
