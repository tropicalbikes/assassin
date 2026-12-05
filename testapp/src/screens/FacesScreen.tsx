import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Text, TextInput, View } from 'react-native';
import { analyzePhoto, cosineSimilarity, type FaceAnalysis } from '../face/engine';
import { log } from '../log';
import { getState, setState, useAppState } from '../store';
import { Button, Card, Help, Label, Row, Screen, Title, Value, colors } from '../ui';

/**
 * Ansigter: gem referencebilleder af personer, og test om appen kan
 * genkende dem igen – på forskellige afstande, i forskelligt lys osv.
 */
export function FacesScreen() {
  const { faces, settings } = useAppState();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('front');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<FaceAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<CameraView>(null);

  if (!permission) return <Screen><ActivityIndicator /></Screen>;
  if (!permission.granted) {
    return (
      <Screen>
        <Title>Ansigter</Title>
        <Help>Appen skal bruge kameraet for at teste ansigtsgenkendelse.</Help>
        <Button title="Giv adgang til kamera" onPress={requestPermission} />
      </Screen>
    );
  }

  const snap = async (): Promise<FaceAnalysis | null> => {
    if (!camera.current) return null;
    setBusy(true);
    setError(null);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      const analysis = await analyzePhoto(photo.uri);
      setResult(analysis);
      return analysis;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      log('fejl', `Ansigtsanalyse fejlede: ${msg}`);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveReference = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Skriv personens navn først.');
      return;
    }
    const a = await snap();
    if (!a) return;
    const face = a.faces[0];
    if (!face) {
      setError('Intet ansigt fundet. Prøv igen tættere på og i bedre lys.');
      return;
    }
    const ref = {
      id: `${Date.now()}`,
      name: trimmed,
      embedding: face.embedding,
      thumbnail: face.crop ?? '',
      createdAt: Date.now(),
    };
    setState({ faces: [...getState().faces, ref] });
    log('ansigt', `Reference gemt: ${trimmed}`, { navn: trimmed, sikkerhed: face.detectionScore, bredde_px: face.widthPx });
    setName('');
  };

  const test = async () => {
    const a = await snap();
    if (!a) return;
    const face = a.faces[0];
    const sims = face
      ? faces.map((f) => ({ name: f.name, sim: cosineSimilarity(face.embedding, f.embedding) })).sort((x, y) => y.sim - x.sim)
      : [];
    log('ansigt', face ? `Test: bedste match ${sims[0]?.name ?? '–'} ${sims[0]?.sim.toFixed(3) ?? ''}` : 'Test: intet ansigt', {
      ansigter: a.facesFound,
      bedste_navn: sims[0]?.name,
      bedste_lighed: sims[0] ? Number(sims[0].sim.toFixed(3)) : null,
      naestbedste_lighed: sims[1] ? Number(sims[1].sim.toFixed(3)) : null,
      bredde_px: face?.widthPx,
      tid_ms: a.timings.totalMs,
      model: a.note,
    });
  };

  const face = result?.faces[0];
  const sims = face
    ? faces.map((f) => ({ ...f, sim: cosineSimilarity(face.embedding, f.embedding) })).sort((x, y) => y.sim - x.sim)
    : [];

  return (
    <Screen>
      <Title>Ansigter</Title>
      <Help>
        1) Gem et referencebillede af hver testperson. 2) Tryk "Test genkendelse" på forskellige afstande, i
        forskelligt lys og fra forskellige vinkler, og se lighedstallet. Over {settings.faceThreshold.toFixed(2)} tæller som
        et match (kan ændres under Indstillinger).
      </Help>

      <View style={{ height: 360, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView ref={camera} style={{ flex: 1 }} facing={facing} />
        {busy ? (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" color="#fff" />
          </View>
        ) : null}
      </View>
      <Row>
        <Button small title={facing === 'front' ? 'Skift til bagkamera' : 'Skift til frontkamera'} color={colors.border}
          onPress={() => setFacing(facing === 'front' ? 'back' : 'front')} />
      </Row>

      <Card>
        <Value>Gem reference</Value>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Personens navn"
          placeholderTextColor={colors.muted}
          style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10 }}
        />
        <Button title="Tag referencebillede" onPress={saveReference} disabled={busy} color={colors.green} />
      </Card>

      <Button title="Test genkendelse" onPress={test} disabled={busy || faces.length === 0} />
      {error ? <Text style={{ color: colors.red }}>{error}</Text> : null}

      {result ? (
        <Card>
          <Value>Resultat</Value>
          <Label>
            {result.facesFound} ansigt(er) fundet ({result.note}) · {result.timings.totalMs} ms (læs {result.timings.decodeMs}, find{' '}
            {result.timings.detectMs}, genkend {result.timings.embedMs})
          </Label>
          {face ? (
            <Row style={{ alignItems: 'flex-start' }}>
              {face.crop ? <Image source={{ uri: face.crop }} style={{ width: 112, height: 112, borderRadius: 8 }} /> : null}
              <View style={{ flex: 1, gap: 4 }}>
                <Label>Ansigtsbredde: {face.widthPx} px · sikkerhed {face.detectionScore.toFixed(2)}</Label>
                {sims.map((s) => (
                  <Text key={s.id} style={{ color: s.sim >= settings.faceThreshold ? colors.green : colors.text, fontSize: 15 }}>
                    {s.name}: {s.sim.toFixed(3)} {s.sim >= settings.faceThreshold ? '✓' : ''}
                  </Text>
                ))}
              </View>
            </Row>
          ) : (
            <Text style={{ color: colors.yellow }}>Intet ansigt fundet.</Text>
          )}
        </Card>
      ) : null}

      <Title>Gemte ansigter ({faces.length})</Title>
      {faces.map((f) => (
        <Card key={f.id}>
          <Row>
            {f.thumbnail ? <Image source={{ uri: f.thumbnail }} style={{ width: 56, height: 56, borderRadius: 6 }} /> : null}
            <Value>{f.name}</Value>
            <View style={{ flex: 1 }} />
            <Button small title="Slet" color={colors.red}
              onPress={() => setState({ faces: getState().faces.filter((x) => x.id !== f.id) })} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
