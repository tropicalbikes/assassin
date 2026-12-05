import { Buffer } from 'buffer';
import { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, ScanMode, State, type Device } from 'react-native-ble-plx';
import * as Advertiser from '../../modules/ble-advertiser';
import { ATTACK_SEPARATOR, NAME_PREFIX, SERVICE_UUID, type Settings } from '../config';
import { log } from '../log';
import { getState } from '../store';
import { estimateDistance, median } from './distance';

/**
 * Bluetooth-nærhed:
 *  - Telefonen udsender sit spiller-id (via modules/ble-advertiser).
 *  - Telefonen lytter efter andre telefoner med testappen og måler signalstyrken (RSSI).
 *  - Ud fra signalstyrken beregnes en omtrentlig afstand.
 */

export type Peer = {
  /** Spiller-id (4 tegn) eller telefonens Bluetooth-id, hvis id'et ikke kunne læses. */
  id: string;
  /** Hvis den anden telefon er ved at nakke nogen: målets id. */
  attacking: string | null;
  /** Rå målinger: [tid, rssi]. */
  samples: [number, number][];
  lastSeen: number;
  platformHint: 'ios' | 'android' | '?';
};

export type PeerView = {
  id: string;
  attacking: string | null;
  rssi: number | null;
  distance: number | null;
  lastSeenAgo: number;
  sampleCount: number;
  platformHint: Peer['platformHint'];
};

export type ProximityStatus = {
  bluetooth: string;
  scanning: boolean;
  advertising: boolean;
  error: string | null;
};

const peers = new Map<string, Peer>();
let manager: BleManager | null = null;
let status: ProximityStatus = { bluetooth: 'ukendt', scanning: false, advertising: false, error: null };
let started = false;
let currentAdvert = '';
const statusListeners = new Set<() => void>();

function setStatus(patch: Partial<ProximityStatus>) {
  status = { ...status, ...patch };
  for (const l of statusListeners) l();
}

/** Spørger om tilladelser på Android. iPhone spørger selv første gang. */
async function requestAndroidPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const P = PermissionsAndroid.PERMISSIONS;
  const wanted =
    Number(Platform.Version) >= 31
      ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT, P.BLUETOOTH_ADVERTISE, P.ACCESS_FINE_LOCATION]
      : [P.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  const denied = wanted.filter((p) => result[p] !== PermissionsAndroid.RESULTS.GRANTED);
  // Placering er ikke strengt nødvendig på Android 12+, så den må gerne afvises.
  const critical = denied.filter((p) => Number(Platform.Version) < 31 || p !== P.ACCESS_FINE_LOCATION);
  if (critical.length) {
    setStatus({ error: `Mangler tilladelser: ${critical.map((p) => p.split('.').pop()).join(', ')}` });
    return false;
  }
  return true;
}

/** Læser spiller-id (og evt. angrebsmål) ud af et Bluetooth-fund. */
function parseDevice(device: Device): { id: string; attacking: string | null; hint: Peer['platformHint'] } {
  let payload: string | null = null;
  let hint: Peer['platformHint'] = '?';
  if (device.localName?.startsWith(NAME_PREFIX)) {
    payload = device.localName.slice(NAME_PREFIX.length);
    hint = 'ios';
  } else if (device.serviceData) {
    for (const [uuid, b64] of Object.entries(device.serviceData)) {
      if (uuid.toLowerCase() === SERVICE_UUID && b64) {
        payload = Buffer.from(b64, 'base64').toString('utf8');
        hint = 'android';
      }
    }
  }
  if (!payload) return { id: `?${device.id.slice(-5)}`, attacking: null, hint };
  const [id, attacking] = payload.split(ATTACK_SEPARATOR);
  return { id, attacking: attacking || null, hint };
}

function onDevice(device: Device) {
  if (device.rssi == null || device.rssi >= 0) return;
  const { id, attacking, hint } = parseDevice(device);
  const now = Date.now();
  let p = peers.get(id);
  if (!p) {
    p = { id, attacking, samples: [], lastSeen: now, platformHint: hint };
    peers.set(id, p);
    log('bluetooth', `Ny telefon fundet: ${id}`, { peer: id, rssi: device.rssi, platform: hint });
  }
  if (p.attacking !== attacking) {
    p.attacking = attacking;
    if (attacking) log('bluetooth', `${id} angriber ${attacking}`, { peer: id, target: attacking });
  }
  if (hint !== '?') p.platformHint = hint;
  p.lastSeen = now;
  p.samples.push([now, device.rssi]);
  // Gem højst 30 sekunders målinger.
  while (p.samples.length && p.samples[0][0] < now - 30000) p.samples.shift();
}

async function advertise(payload: string) {
  if (payload === currentAdvert && status.advertising) return;
  currentAdvert = payload;
  try {
    await Advertiser.startAdvertising(SERVICE_UUID, payload);
    if (currentAdvert === payload) setStatus({ advertising: true });
  } catch (e) {
    if (currentAdvert !== payload) return; // Erstattet af et nyere kald.
    const msg = e instanceof Error ? e.message : String(e);
    setStatus({ advertising: false, error: `Udsendelse fejlede: ${msg}` });
    log('fejl', `Bluetooth-udsendelse fejlede: ${msg}`);
  }
}

/** Starter udsendelse og lytning. Kan kaldes flere gange. */
export async function startProximity(): Promise<void> {
  if (started) return;
  started = true;
  if (!(await requestAndroidPermissions())) {
    started = false;
    return;
  }
  manager = manager ?? new BleManager();
  manager.onStateChange((s) => {
    setStatus({ bluetooth: s });
    if (s === State.PoweredOn) {
      startScan();
      advertise(getState().playerId);
    } else {
      setStatus({ scanning: false, advertising: false });
    }
  }, true);
}

function startScan() {
  if (!manager || status.scanning) return;
  setStatus({ scanning: true, error: null });
  manager
    .startDeviceScan([SERVICE_UUID], { allowDuplicates: true, scanMode: ScanMode.LowLatency }, (error, device) => {
      if (error) {
        setStatus({ scanning: false, error: `Scanning fejlede: ${error.message}` });
        log('fejl', `Bluetooth-scanning fejlede: ${error.message}`);
        return;
      }
      if (device) onDevice(device);
    })
    .catch((e: Error) => {
      setStatus({ scanning: false, error: `Scanning fejlede: ${e.message}` });
    });
}

/** Genstarter udsendelse med nyt spiller-id. */
export function restartAdvertising() {
  if (status.bluetooth === State.PoweredOn) advertise(getState().playerId);
}

/** Mens et drab er i gang, udsender telefonen "<mit id>><målets id>", så målet kan mærke det. */
export function setAttacking(targetId: string | null) {
  const me = getState().playerId;
  advertise(targetId ? `${me}${ATTACK_SEPARATOR}${targetId}` : me);
}

export function viewPeer(p: Peer, settings: Settings, now = Date.now()): PeerView {
  const recent = p.samples.filter(([t]) => t >= now - settings.smoothingSeconds * 1000).map(([, r]) => r);
  const rssi = recent.length ? median(recent) : null;
  return {
    id: p.id,
    attacking: now - p.lastSeen < 3000 ? p.attacking : null,
    rssi,
    distance: rssi === null ? null : estimateDistance(rssi, settings.rssiAt1m, settings.pathLoss),
    lastSeenAgo: now - p.lastSeen,
    sampleCount: recent.length,
    platformHint: p.platformHint,
  };
}

export function getPeers(): Peer[] {
  return Array.from(peers.values());
}

/** RSSI-målinger for én telefon over de seneste `seconds` sekunder (til kalibrering). */
export function recentRssi(id: string, seconds: number): number[] {
  const p = peers.get(id);
  const since = Date.now() - seconds * 1000;
  return p ? p.samples.filter(([t]) => t >= since).map(([, r]) => r) : [];
}

/** Opdaterer listen over telefoner i nærheden et par gange i sekundet. */
export function usePeers(settings: Settings, intervalMs = 400): PeerView[] {
  const [list, setList] = useState<PeerView[]>([]);
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      setList(
        getPeers()
          .filter((p) => now - p.lastSeen < 60000)
          .map((p) => viewPeer(p, settings, now))
          .sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9)),
      );
    };
    tick();
    const t = setInterval(tick, intervalMs);
    return () => clearInterval(t);
  }, [settings, intervalMs]);
  return list;
}

export function useProximityStatus(): ProximityStatus {
  const [s, setS] = useState(status);
  useEffect(() => {
    const l = () => setS(status);
    statusListeners.add(l);
    l();
    return () => {
      statusListeners.delete(l);
    };
  }, []);
  return s;
}
