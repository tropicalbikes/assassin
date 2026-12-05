import { Alert } from 'react-native';
import { restartAdvertising } from '../ble/proximity';
import { DEFAULT_SETTINGS } from '../config';
import { log } from '../log';
import { randomPlayerId, setState, updateSettings, useAppState } from '../store';
import { Button, Card, Help, Label, Row, Screen, Stepper, Title, Value, colors } from '../ui';

export function SettingsScreen() {
  const { settings: s, playerId } = useAppState();
  const set = (patch: Partial<typeof s>) => {
    updateSettings(patch);
    log('indstilling', Object.entries(patch).map(([k, v]) => `${k}=${v}`).join(', '));
  };

  return (
    <Screen>
      <Title>Indstillinger</Title>

      <Card>
        <Value>Drab</Value>
        <Stepper label="Maks. afstand" value={s.killDistance} step={0.5} min={0.5} max={20} decimals={1} unit=" m"
          onChange={(v) => set({ killDistance: v })} />
        <Stepper label="Hold nede i" value={s.holdSeconds} step={0.5} min={0.5} max={10} decimals={1} unit=" s"
          onChange={(v) => set({ holdSeconds: v })} />
        <Stepper label="Mindste ansigtslighed" value={s.faceThreshold} step={0.05} min={0.1} max={0.95} decimals={2}
          onChange={(v) => set({ faceThreshold: v })} />
        <Help>
          Ansigtslighed: 1 = identisk, 0 = intet tilfælles. Samme person giver typisk 0,55–0,95, forskellige personer
          typisk under 0,4. Brug "Ansigter"-skærmen til at finde den rigtige grænse.
        </Help>
      </Card>

      <Card>
        <Value>Afstandsberegning</Value>
        <Stepper label="Signalstyrke ved 1 m" value={s.rssiAt1m} step={1} min={-100} max={-20} unit=" dBm"
          onChange={(v) => set({ rssiAt1m: v })} />
        <Stepper label="Dæmpning (n)" value={s.pathLoss} step={0.1} min={1.5} max={5} decimals={1}
          onChange={(v) => set({ pathLoss: v })} />
        <Stepper label="Udglatning" value={s.smoothingSeconds} step={0.5} min={0.5} max={10} decimals={1} unit=" s"
          onChange={(v) => set({ smoothingSeconds: v })} />
        <Help>
          "Signalstyrke ved 1 m" sættes nemmest med "Kalibrér 1 m" på Afstand-skærmen. Dæmpning: 2 = frit udsyn
          udendørs, 3–4 = indendørs med mennesker og møbler. Udglatning: længere = roligere, men langsommere tal.
        </Help>
      </Card>

      <Card>
        <Value>Denne telefon</Value>
        <Row>
          <Label>Spiller-id</Label>
          <Value>{playerId}</Value>
        </Row>
        <Button small title="Nyt tilfældigt id" color={colors.border} onPress={() => {
          setState({ playerId: randomPlayerId() });
          restartAdvertising();
        }} />
      </Card>

      <Button title="Nulstil indstillinger" color={colors.red} onPress={() =>
        Alert.alert('Nulstil?', 'Alle indstillinger sættes tilbage til standard.', [
          { text: 'Annullér', style: 'cancel' },
          { text: 'Nulstil', style: 'destructive', onPress: () => set(DEFAULT_SETTINGS) },
        ])
      } />
    </Screen>
  );
}
