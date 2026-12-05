/** Fælles Bluetooth-service-UUID, som alle telefoner med testappen udsender. */
export const SERVICE_UUID = 'a55a0001-7e57-4a55-a55a-000000000001';

/** Prefix i Bluetooth-navnet på iPhone: "ASN-<id>". */
export const NAME_PREFIX = 'ASN-';

/** Skilletegn i signalet, når man er ved at nakke nogen: "<mit id>><målets id>". */
export const ATTACK_SEPARATOR = '>';

export type Settings = {
  /** Maks. afstand i meter for at et drab tæller. */
  killDistance: number;
  /** Hvor mange sekunder fingeren skal holdes nede. */
  holdSeconds: number;
  /** Mindste ansigtslighed (0..1) for at det tæller som målets ansigt. */
  faceThreshold: number;
  /** Signalstyrke (RSSI) målt på 1 meters afstand. Bruges til at beregne afstand. */
  rssiAt1m: number;
  /** Hvor hurtigt signalet aftager med afstanden (2 = frit udsyn, 3–4 = indendørs). */
  pathLoss: number;
  /** Hvor mange sekunders målinger der bruges til at udglatte afstanden. */
  smoothingSeconds: number;
};

export const DEFAULT_SETTINGS: Settings = {
  killDistance: 3,
  holdSeconds: 3,
  faceThreshold: 0.5,
  rssiAt1m: -59,
  pathLoss: 2.0,
  smoothingSeconds: 2,
};
