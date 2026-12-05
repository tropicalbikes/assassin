import { useEffect, useRef, useState } from 'react';
import { Alert, Text, TextInput } from 'react-native';
import { median } from '../ble/distance';
import { recentRssi, usePeers, useProximityStatus } from '../ble/proximity';
import { log } from '../log';
import { updateSettings, useAppState } from '../store';
import { Button, Card, Chips, Help, Label, Row, Screen, Title, Value, colors, formatMeters } from '../ui';

const ACTUAL_DISTANCES = [0.5, 1, 2, 3, 5, 10, 20];

/**
 * Afstand: viser telefoner i nærheden og den beregnede afstand.
 * Har en "måleserie", hvor man angiver den faktiske afstand, så vi bagefter
 * kan se, hvor præcis Bluetooth-afstanden er.
 */
export function NearbyScreen() {
  const { playerId, settings } = useAppState();
  const status = useProximityStatus();
  const peers = usePeers(settings);
  const [recording, setRecording] = useState(false);
  const [actual, setActual] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const peersRef = useRef(peers);
  peersRef.current = peers;

  // Under en måleserie logges alle telefoners afstand hvert sekund.
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      for (const p of peersRef.current) {
        if (p.lastSeenAgo > 3000) continue;
        log('afstand', `${p.id}: ${formatMeters(p.distance)}`, {
          peer: p.id,
          rssi: p.rssi,
          beregnet_m: p.distance === null ? null : Number(p.distance.toFixed(2)),
          faktisk_m: actual,
          note,
          maalinger: p.sampleCount,
          platform: p.platformHint,
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [recording, actual, note]);

  const calibrate = (id: string) => {
    Alert.alert(
      'Kalibrér afstand',
      `Hold telefonerne præcis 1 meter fra hinanden i 5 sekunder (som I normalt bærer dem). Måler signalet fra ${id}.`,
      [
        { text: 'Annullér', style: 'cancel' },
        {
          text: 'Start',
          onPress: () =>
            setTimeout(() => {
              const values = recentRssi(id, 5);
              if (values.length < 5) {
                Alert.alert('For få målinger', `Kun ${values.length} målinger på 5 sekunder. Prøv igen.`);
                return;
              }
              const rssiAt1m = Math.round(median(values));
              updateSettings({ rssiAt1m });
              log('kalibrering', `RSSI ved 1 m sat til ${rssiAt1m}`, { peer: id, rssi_1m: rssiAt1m, maalinger: values.length });
              Alert.alert('Kalibreret', `Signalstyrke ved 1 m: ${rssiAt1m} (${values.length} målinger).`);
            }, 5000),
        },
      ],
    );
  };

  return (
    <Screen>
      <Title>Afstand</Title>
      <Card>
        <Row>
          <Label>Mit spiller-id</Label>
          <Value>{playerId}</Value>
        </Row>
        <Row>
          <Label>Bluetooth</Label>
          <Value color={status.bluetooth === 'PoweredOn' ? colors.green : colors.red}>{status.bluetooth}</Value>
          <Label>Lytter</Label>
          <Value color={status.scanning ? colors.green : colors.red}>{status.scanning ? 'ja' : 'nej'}</Value>
          <Label>Udsender</Label>
          <Value color={status.advertising ? colors.green : colors.red}>{status.advertising ? 'ja' : 'nej'}</Value>
        </Row>
        {status.error ? <Text style={{ color: colors.red }}>{status.error}</Text> : null}
      </Card>

      <Help>
        Andre telefoner med appen åben dukker op her. Hold appen åben på begge telefoner. På iPhone virker
        udsendelsen kun, mens appen er i forgrunden.
      </Help>

      {peers.length === 0 ? (
        <Card>
          <Text style={{ color: colors.muted }}>Ingen telefoner fundet endnu…</Text>
        </Card>
      ) : (
        peers.map((p) => {
          const near = p.distance !== null && p.distance <= settings.killDistance;
          const stale = p.lastSeenAgo > 3000;
          return (
            <Card key={p.id} style={{ borderColor: stale ? colors.border : near ? colors.green : colors.red }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Value>
                  {p.id} <Text style={{ color: colors.muted, fontSize: 13 }}>({p.platformHint})</Text>
                </Value>
                <Text style={{ color: stale ? colors.muted : near ? colors.green : colors.text, fontSize: 28, fontWeight: '800' }}>
                  {stale ? 'væk' : formatMeters(p.distance)}
                </Text>
              </Row>
              <Row>
                <Label>RSSI {p.rssi === null ? '–' : p.rssi.toFixed(0)}</Label>
                <Label>· {p.sampleCount} målinger/{settings.smoothingSeconds}s</Label>
                <Label>· set for {(p.lastSeenAgo / 1000).toFixed(1)}s siden</Label>
              </Row>
              {p.attacking ? <Text style={{ color: colors.yellow }}>Angriber {p.attacking}</Text> : null}
              <Button small title="Kalibrér 1 m" onPress={() => calibrate(p.id)} color={colors.border} />
            </Card>
          );
        })
      )}

      <Card>
        <Value>Måleserie</Value>
        <Help>
          Vælg den faktiske afstand mellem telefonerne og start. Appen logger den beregnede afstand hvert sekund,
          så vi kan sammenligne. Skriv gerne en note, fx "lomme", "væg imellem", "udenfor".
        </Help>
        <Label>Faktisk afstand (m)</Label>
        <Chips options={ACTUAL_DISTANCES} value={actual} onChange={setActual} format={(v) => `${v} m`} />
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note (valgfri)"
          placeholderTextColor={colors.muted}
          style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10 }}
        />
        <Button
          title={recording ? 'Stop måleserie' : 'Start måleserie'}
          color={recording ? colors.red : colors.green}
          onPress={() => {
            log('note', recording ? 'Måleserie stoppet' : 'Måleserie startet', { faktisk_m: actual, note });
            setRecording(!recording);
          }}
        />
      </Card>
    </Screen>
  );
}
