import { Alert, FlatList, Text, View } from 'react-native';
import { clearLog, shareLog, useLog } from '../log';
import { useAppState } from '../store';
import { Button, Help, Row, Title, colors } from '../ui';

const KIND_COLORS: Record<string, string> = {
  drab: colors.red,
  ansigt: colors.blue,
  afstand: colors.muted,
  fejl: colors.yellow,
  angrebet: colors.red,
};

/** Log: alt hvad der er sket under testen. Kan deles som CSV-fil. */
export function LogScreen() {
  const entries = useLog();
  const { playerId } = useAppState();
  const reversed = [...entries].reverse();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16, gap: 10 }}>
      <Title>Log ({entries.length})</Title>
      <Help>Del loggen efter hver test (fx via mail eller AirDrop), så vi kan se resultaterne.</Help>
      <Row>
        <Button
          title="Del som CSV"
          onPress={() =>
            shareLog(playerId).catch((e) => Alert.alert('Kunne ikke dele', e instanceof Error ? e.message : String(e)))
          }
          disabled={entries.length === 0}
        />
        <Button
          title="Ryd"
          color={colors.red}
          onPress={() =>
            Alert.alert('Ryd log?', 'Alle log-linjer slettes.', [
              { text: 'Annullér', style: 'cancel' },
              { text: 'Ryd', style: 'destructive', onPress: clearLog },
            ])
          }
        />
      </Row>
      <FlatList
        data={reversed}
        keyExtractor={(e, i) => `${e.time}-${i}`}
        renderItem={({ item }) => (
          <Text style={{ color: colors.text, fontSize: 13, paddingVertical: 3 }}>
            <Text style={{ color: colors.muted }}>{new Date(item.time).toLocaleTimeString('da-DK')} </Text>
            <Text style={{ color: KIND_COLORS[item.kind] ?? colors.text, fontWeight: '700' }}>{item.kind} </Text>
            {item.message}
          </Text>
        )}
      />
    </View>
  );
}
