import { requireNativeModule } from 'expo-modules-core';

type BleAdvertiserNative = {
  startAdvertising(serviceUuid: string, playerId: string): Promise<void>;
  stopAdvertising(): Promise<void>;
  isAdvertising(): boolean;
};

const Native = requireNativeModule<BleAdvertiserNative>('BleAdvertiser');

/** Starter udsendelse af Bluetooth-signal med spillerens id. */
export function startAdvertising(serviceUuid: string, playerId: string): Promise<void> {
  return Native.startAdvertising(serviceUuid, playerId);
}

export function stopAdvertising(): Promise<void> {
  return Native.stopAdvertising();
}

export function isAdvertising(): boolean {
  return Native.isAdvertising();
}
