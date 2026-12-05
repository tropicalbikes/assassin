import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { startProximity, usePeers } from './src/ble/proximity';
import { loadModels } from './src/face/engine';
import { log } from './src/log';
import { FacesScreen } from './src/screens/FacesScreen';
import { KillScreen } from './src/screens/KillScreen';
import { LogScreen } from './src/screens/LogScreen';
import { NearbyScreen } from './src/screens/NearbyScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { loadState, useAppState } from './src/store';
import { colors, formatMeters } from './src/ui';

const TABS = [
  { key: 'nearby', label: 'Afstand', Screen: NearbyScreen },
  { key: 'faces', label: 'Ansigter', Screen: FacesScreen },
  { key: 'kill', label: 'Drab', Screen: KillScreen },
  { key: 'log', label: 'Log', Screen: LogScreen },
  { key: 'settings', label: 'Indstil.', Screen: SettingsScreen },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  useKeepAwake();
  const { loaded } = useAppState();
  const [tab, setTab] = useState<TabKey>('nearby');

  useEffect(() => {
    loadState().then(() => {
      log('app', 'Appen er startet');
      startProximity().catch((e) => log('fejl', `Bluetooth kunne ikke starte: ${String(e)}`));
      const t0 = Date.now();
      loadModels()
        .then(() => log('app', `Ansigtsmodeller indlæst (${Date.now() - t0} ms)`))
        .catch((e) => log('fejl', `Ansigtsmodeller kunne ikke indlæses: ${String(e)}`));
    });
  }, []);

  if (!loaded) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  const Current = TABS.find((t) => t.key === tab)!.Screen;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <AttackWarning />
      <View style={{ flex: 1 }}>
        <Current />
      </View>
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={styles.tab}>
            <Text style={[styles.tabText, tab === t.key && { color: colors.text, fontWeight: '800' }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

/**
 * Hvis en anden telefon udsender "angrebssignal" mod mig, vibrerer telefonen,
 * og der vises en rød advarsel – så målet har en chance for at slippe væk.
 */
function AttackWarning() {
  const { playerId, settings } = useAppState();
  const peers = usePeers(settings, 300);
  const attacker = peers.find((p) => p.attacking === playerId) ?? null;
  const wasAttacked = useRef<string | null>(null);

  useEffect(() => {
    const id = attacker?.id ?? null;
    if (id && wasAttacked.current !== id) {
      log('angrebet', `${id} forsøger at nakke mig`, { jaeger: id, afstand_m: attacker?.distance ?? null });
      Vibration.vibrate([0, 400, 200], true);
    } else if (!id && wasAttacked.current) {
      log('angrebet', 'Angrebet stoppede');
      Vibration.cancel();
    }
    wasAttacked.current = id;
  }, [attacker?.id]);

  useEffect(() => () => Vibration.cancel(), []);

  if (!attacker) return null;
  return (
    <View style={styles.attack}>
      <Text style={styles.attackText}>⚠️ {attacker.id} prøver at nakke dig! ({formatMeters(attacker.distance)})</Text>
      <Text style={styles.attackSub}>Løb væk eller vend ansigtet bort</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
  tab: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabText: { color: colors.muted, fontSize: 13 },
  attack: { backgroundColor: colors.red, padding: 12 },
  attackText: { color: '#fff', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  attackSub: { color: '#fff', fontSize: 13, textAlign: 'center' },
});
