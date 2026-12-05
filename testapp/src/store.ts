import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, type Settings } from './config';

/**
 * Meget lille fælles tilstand for appen, gemt på telefonen:
 * indstillinger, mit spiller-id og gemte ansigter.
 */

export type FaceReference = {
  id: string;
  name: string;
  /** Normaliseret ansigtsvektor (192 tal). */
  embedding: number[];
  /** Lille JPEG (data-URI) af det udskårne ansigt, så man kan se hvem det er. */
  thumbnail: string;
  createdAt: number;
};

type State = {
  loaded: boolean;
  playerId: string;
  settings: Settings;
  faces: FaceReference[];
};

const KEY = 'assassin-test-state-v1';

let state: State = {
  loaded: false,
  playerId: '',
  settings: DEFAULT_SETTINGS,
  faces: [],
};
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function persist() {
  const { playerId, settings, faces } = state;
  AsyncStorage.setItem(KEY, JSON.stringify({ playerId, settings, faces })).catch(() => {});
}

/** Tilfældigt id på 4 tegn uden tegn, der let forveksles (0/O, 1/I). */
export function randomPlayerId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export async function loadState(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : {};
    state = {
      loaded: true,
      playerId: typeof saved.playerId === 'string' && saved.playerId ? saved.playerId : randomPlayerId(),
      settings: { ...DEFAULT_SETTINGS, ...(saved.settings ?? {}) },
      faces: Array.isArray(saved.faces) ? saved.faces : [],
    };
  } catch {
    state = { ...state, loaded: true, playerId: state.playerId || randomPlayerId() };
  }
  persist();
  emit();
}

export function getState(): State {
  return state;
}

export function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  persist();
  emit();
}

export function updateSettings(patch: Partial<Settings>) {
  setState({ settings: { ...state.settings, ...patch } });
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState(): State {
  return useSyncExternalStore(subscribe, getState);
}
