import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { setAttacking, usePeers, type PeerView } from '../ble/proximity';
import { analyzePhoto, bestMatch } from '../face/engine';
import { log } from '../log';
import { useAppState } from '../store';
import { Button, Chips, Help, Label, Screen, Title, colors, formatMeters } from '../ui';

type Outcome = {
  success: boolean;
  reason: string;
  bestSimilarity: number | null;
  photos: number;
  endDistance: number | null;
};

/**
 * Drab: præcis som designet.
 *   Bluetooth-afstand ≤ grænsen  +  målets ansigt genkendt  +  fingeren holdt nede i X sekunder.
 * Mens fingeren holdes nede, udsender telefonen et "angrebssignal", så målets telefon vibrerer.
 */
export function KillScreen() {
  const { faces, settings, playerId } = useAppState();
  const [permission, requestPermission] = useCameraPermissions();
  const peers = usePeers(settings, 250);
  const [targetPeer, setTargetPeer] = useState<string | null>(null);
  const [targetFace, setTargetFace] = useState<string | null>(null);
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastSim, setLastSim] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const camera = useRef<CameraView>(null);
  const holdRef = useRef<{ active: boolean; id: number }>({ active: false, id: 0 });
  const peersRef = useRef<PeerView[]>(peers);
  peersRef.current = peers;

  // Stop angrebssignal hvis skærmen forlades.
  useEffect(() => () => setAttacking(null), []);

  const peer = peers.find((p) => p.id === targetPeer) ?? null;
  const peerFresh = !!peer && peer.lastSeenAgo < 2000;
  const inRange = peerFresh && peer.distance !== null && peer.distance <= settings.killDistance;
  const reference = faces.find((f) => f.id === targetFace) ?? null;

  if (!permission) return <Screen><ActivityIndicator /></Screen>;
  if (!permission.granted) {
    return (
      <Screen>
        <Title>Drab</Title>
        <Button title="Giv adgang til kamera" onPress={requestPermission} />
      </Screen>
    );
  }

  const ready = !!targetPeer && !!reference;

  const start = async () => {
    if (!ready || !reference || !targetPeer) return;
    const id = holdRef.current.id + 1;
    holdRef.current = { active: true, id };
    setHolding(true);
    setOutcome(null);
    setLastSim(null);
    setProgress(0);
    setAttacking(targetPeer);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    const startedAt = Date.now();
    const holdMs = settings.holdSeconds * 1000;
    const sims: number[] = [];
    const distances: (number | null)[] = [];
    let photos = 0;

    const progressTimer = setInterval(() => {
      const p = peersRef.current.find((x) => x.id === targetPeer);
      distances.push(p && p.lastSeenAgo < 2000 ? p.distance : null);
      setProgress(Math.min(1, (Date.now() - startedAt) / holdMs));
    }, 100);

    // Tag billeder og genkend ansigter, så længe fingeren holdes nede.
    while (holdRef.current.active && holdRef.current.id === id && Date.now() - startedAt < holdMs) {
      try {
        const photo = await camera.current?.takePictureAsync({ quality: 0.7, shutterSound: false });
        if (!photo) break;
        const a = await analyzePhoto(photo.uri, false);
        photos++;
        const m = bestMatch(a.faces, reference.embedding);
        if (m) sims.push(m.similarity);
        setLastSim(m ? m.similarity : null);
        Haptics.selectionAsync().catch(() => {});
      } catch (e) {
        log('fejl', `Billede under drab fejlede: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // Vent til tiden er gået, hvis sidste billede blev færdigt før tid.
    while (holdRef.current.active && holdRef.current.id === id && Date.now() - startedAt < holdMs) {
      await new Promise((r) => setTimeout(r, 50));
    }
    clearInterval(progressTimer);
    if (holdRef.current.id !== id) return; // Et nyt forsøg er startet.

    const completed = holdRef.current.active;
    holdRef.current.active = false;
    setHolding(false);
    setAttacking(null);

    const end = peersRef.current.find((x) => x.id === targetPeer);
    const endDistance = end && end.lastSeenAgo < 2000 ? end.distance : null;
    const bestSimilarity = sims.length ? Math.max(...sims) : null;
    const distanceOk = endDistance !== null && endDistance <= settings.killDistance;
    const faceOk = bestSimilarity !== null && bestSimilarity >= settings.faceThreshold;

    let success = false;
    let reason: string;
    if (!completed) reason = 'Afbrudt – fingeren blev sluppet for tidligt';
    else if (!distanceOk && !faceOk) reason = 'For langt væk, og ansigtet blev ikke genkendt';
    else if (!distanceOk) reason = endDistance === null ? 'Målets telefon blev ikke fundet' : `For langt væk (${formatMeters(endDistance)})`;
    else if (!faceOk) reason = bestSimilarity === null ? 'Intet ansigt fundet i billedet' : 'Ansigtet blev ikke genkendt som målet';
    else {
      success = true;
      reason = `${reference.name} er nakket!`;
    }

    setOutcome({ success, reason, bestSimilarity, photos, endDistance });
    Haptics.notificationAsync(success ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    const valid = distances.filter((d): d is number => d !== null);
    log('drab', `${success ? 'LYKKEDES' : 'MISLYKKEDES'}: ${reason}`, {
      jaeger: playerId,
      maal_telefon: targetPeer,
      maal_ansigt: reference.name,
      lykkedes: success,
      fuldfoert: completed,
      afstand_slut_m: endDistance === null ? null : Number(endDistance.toFixed(2)),
      afstand_min_m: valid.length ? Number(Math.min(...valid).toFixed(2)) : null,
      afstand_max_m: valid.length ? Number(Math.max(...valid).toFixed(2)) : null,
      afstandsgraense_m: settings.killDistance,
      bedste_lighed: bestSimilarity === null ? null : Number(bestSimilarity.toFixed(3)),
      lighedsgraense: settings.faceThreshold,
      billeder: photos,
      billeder_med_ansigt: sims.length,
      holdetid_s: settings.holdSeconds,
    });
  };

  const release = () => {
    holdRef.current.active = false;
  };

  const ringColor = !ready ? colors.border : inRange ? colors.green : colors.red;

  return (
    <Screen scroll={false}>
      <View style={styles.top}>
        <Label>Mål-telefon</Label>
        {peers.length ? (
          <Chips
            options={peers.map((p) => p.id)}
            value={targetPeer}
            onChange={setTargetPeer}
            format={(id) => `${id} · ${formatMeters(peers.find((p) => p.id === id)?.distance ?? null)}`}
          />
        ) : (
          <Help>Ingen telefoner i nærheden. Åbn appen på mål-telefonen.</Help>
        )}
        <Label>Målets ansigt</Label>
        {faces.length ? (
          <Chips options={faces.map((f) => f.id)} value={targetFace} onChange={setTargetFace}
            format={(id) => faces.find((f) => f.id === id)?.name ?? id} />
        ) : (
          <Help>Gem først et ansigt under "Ansigter".</Help>
        )}
      </View>

      <View style={[styles.cameraWrap, { borderColor: ringColor }]}>
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
        <View style={styles.overlay} pointerEvents="none">
          <Text style={[styles.distance, { color: inRange ? colors.green : '#fff' }]}>
            {peer ? (peerFresh ? formatMeters(peer.distance) : 'væk') : '–'}
          </Text>
          <Text style={styles.overlayText}>
            Grænse {settings.killDistance} m · ansigt ≥ {settings.faceThreshold.toFixed(2)}
          </Text>
          {lastSim !== null || holding ? (
            <Text style={[styles.overlayText, { color: lastSim !== null && lastSim >= settings.faceThreshold ? colors.green : '#fff' }]}>
              Ansigt: {lastSim === null ? 'intet fundet' : lastSim.toFixed(3)}
            </Text>
          ) : null}
        </View>
        {holding ? <View style={[styles.progress, { width: `${progress * 100}%` }]} /> : null}
      </View>

      {outcome ? (
        <View style={[styles.outcome, { backgroundColor: outcome.success ? colors.green : colors.red }]}>
          <Text style={styles.outcomeTitle}>{outcome.reason}</Text>
          <Text style={styles.outcomeText}>
            Afstand {formatMeters(outcome.endDistance)} · bedste ansigtslighed{' '}
            {outcome.bestSimilarity === null ? '–' : outcome.bestSimilarity.toFixed(3)} · {outcome.photos} billeder
          </Text>
        </View>
      ) : null}

      <Pressable
        onPressIn={start}
        onPressOut={release}
        disabled={!ready}
        style={[styles.hold, { backgroundColor: !ready ? colors.border : holding ? colors.yellow : colors.red }]}
      >
        <Text style={styles.holdText}>
          {!ready ? 'Vælg mål-telefon og ansigt' : holding ? 'Hold…' : `Hold nede i ${settings.holdSeconds} s for at nakke`}
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { padding: 12, gap: 6 },
  cameraWrap: { flex: 1, marginHorizontal: 12, borderRadius: 16, overflow: 'hidden', borderWidth: 6, backgroundColor: '#000' },
  overlay: { position: 'absolute', top: 8, left: 8, right: 8, alignItems: 'center' },
  distance: { fontSize: 44, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 6 },
  overlayText: { color: '#fff', fontSize: 15, fontWeight: '600', textShadowColor: '#000', textShadowRadius: 4 },
  progress: { position: 'absolute', bottom: 0, left: 0, height: 10, backgroundColor: colors.yellow },
  outcome: { marginHorizontal: 12, marginTop: 8, padding: 10, borderRadius: 10 },
  outcomeTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  outcomeText: { color: '#fff', fontSize: 13 },
  hold: { margin: 12, paddingVertical: 22, borderRadius: 16, alignItems: 'center' },
  holdText: { color: '#fff', fontSize: 18, fontWeight: '800' },
});
