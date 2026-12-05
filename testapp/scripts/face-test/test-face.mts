/**
 * Tester ansigtskoden (src/face/pipeline.ts) mod de rigtige modeller på en computer.
 * Modellerne køres med Python (pip install ai-edge-litert numpy).
 *
 *   node scripts/face-test/test-face.mts <mappe med .jpg-billeder>
 *
 * Billeder af samme person skal hedde fx anna1.jpg, anna2.jpg (navn + tal).
 * Udskårne ansigter gemmes i scripts/face-test/out/ (ignoreres af git).
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import * as P from '../../src/face/pipeline.ts';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(HERE, '../../package.json'));
const jpeg = require('jpeg-js');
const MODELS = resolve(HERE, '../../assets/models');
const DIR = resolve(process.argv[2] ?? 'billeder');
const TMP = resolve(HERE, 'out');
execFileSync('mkdir', ['-p', TMP]);

function run(model: string, input: Float32Array, n: number): Float32Array[] {
  writeFileSync(`${TMP}/in.bin`, Buffer.from(input.buffer));
  execFileSync('python3', [resolve(HERE, 'run_tflite.py'), `${MODELS}/${model}`, `${TMP}/in.bin`, `${TMP}/out`]);
  const outs: Float32Array[] = [];
  for (let k = 0; k < n; k++) {
    const b = readFileSync(`${TMP}/out${k}.bin`);
    outs.push(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4));
  }
  return outs;
}

function detectWith(img: P.RgbaImage, cfg: P.DetectorConfig, model: string) {
  const { input, letterbox } = P.makeDetectorInput(img, cfg);
  const [reg, cls] = run(model, input, 2);
  return P.decodeDetections(reg, cls, letterbox, cfg);
}
const det = { full: (i: P.RgbaImage) => detectWith(i, P.FULL_RANGE, 'face_detection_full_range.tflite'), short: (i: P.RgbaImage) => detectWith(i, P.SHORT_RANGE, 'face_detection_short_range.tflite') };

function findBest(img: P.RgbaImage) { return P.findFaces(img, det); }

function embed(img: P.RgbaImage, face: P.DetectedFace, name: string) {
  const { input, preview } = P.alignFace(img, face);
  writeFileSync(`${TMP}/crop_${name}.jpg`, jpeg.encode({ ...preview, data: Buffer.from(preview.data) }, 90).data);
  const [e] = run('mobilefacenet.tflite', input, 1);
  return P.l2normalize(e);
}

const embs: Record<string, number[]> = {};
for (const f of readdirSync(DIR).filter((f) => f.endsWith('.jpg')).sort()) {
  let img: P.RgbaImage = jpeg.decode(readFileSync(`${DIR}/${f}`), { useTArray: true, formatAsRGBA: true });
  const res = await findBest(img); img = res.image; const faces = res.faces; const rot = ` [${res.note}]`;
  const desc = faces.map((x) => `${x.score.toFixed(2)}@[${x.box.x.toFixed(0)},${x.box.y.toFixed(0)},${x.box.width.toFixed(0)}x${x.box.height.toFixed(0)}]`).join(' ');
  console.log(`${f} ${img.width}x${img.height}: ${faces.length} ansigt(er)${rot} ${desc}`);
  if (faces.length) {
    const biggest = faces.reduce((a, b) => (a.box.width > b.box.width ? a : b));
    embs[f.replace('.jpg', '')] = embed(img, biggest, f.replace('.jpg', ''));
  }
}

const names = Object.keys(embs);
const person = (n: string) => n.replace(/^fa_|^t_/, '').replace(/_.*$/, '').replace(/\d+$/, '');
const same: number[] = [], diff: number[] = [];
for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
  if (names[i].startsWith('fa_bbt') || names[j].startsWith('fa_bbt')) continue;
  const s = P.cosineSimilarity(embs[names[i]], embs[names[j]]);
  (person(names[i]) === person(names[j]) ? same : diff).push(s);
  if (person(names[i]) === person(names[j])) console.log(`SAMME  ${names[i]} ~ ${names[j]}: ${s.toFixed(3)}`);
}
const st = (a: number[]) => `min ${Math.min(...a).toFixed(3)} max ${Math.max(...a).toFixed(3)} snit ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3)}`;
console.log(`Samme person (${same.length}): ${st(same)}`);
console.log(`Forskellige (${diff.length}): ${st(diff)}`);
