import { Buffer } from 'buffer';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import jpeg from 'jpeg-js';
import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import {
  FULL_RANGE,
  SHORT_RANGE,
  alignFace,
  cosineSimilarity,
  decodeDetections,
  findFaces,
  l2normalize,
  makeDetectorInput,
  type DetectedFace,
  type DetectorConfig,
  type RgbaImage,
} from './pipeline';

/**
 * Kobler kamerabilleder sammen med modellerne:
 *   foto -> nedskaleret JPEG -> pixels -> find ansigt -> ret op -> ansigtsvektor.
 * Alt kører på telefonen. Intet billede sendes nogen steder hen.
 */

type Models = { full: TensorflowModel; short: TensorflowModel; embed: TensorflowModel };

let modelsPromise: Promise<Models> | null = null;

export function loadModels(): Promise<Models> {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      const [full, short, embed] = await Promise.all([
        loadTensorflowModel(require('../../assets/models/face_detection_full_range.tflite'), []),
        loadTensorflowModel(require('../../assets/models/face_detection_short_range.tflite'), []),
        loadTensorflowModel(require('../../assets/models/mobilefacenet.tflite'), []),
      ]);
      return { full, short, embed };
    })();
    modelsPromise.catch(() => {
      modelsPromise = null;
    });
  }
  return modelsPromise;
}

function toFloat32(buf: ArrayBuffer): Float32Array {
  return new Float32Array(buf);
}

async function runDetector(model: TensorflowModel, cfg: DetectorConfig, img: RgbaImage): Promise<DetectedFace[]> {
  const { input, letterbox } = makeDetectorInput(img, cfg);
  const outputs = (await model.run([input.buffer as ArrayBuffer])).map(toFloat32);
  // Find regressors (16 tal pr. anker) og scores (1 tal pr. anker) ud fra størrelsen.
  const sorted = [...outputs].sort((a, b) => b.length - a.length);
  return decodeDetections(sorted[0], sorted[1], letterbox, cfg);
}

/** Bredde billederne skaleres ned til før analyse. Mindre = hurtigere, men ansigter på afstand bliver små. */
const ANALYSIS_WIDTH = 720;

async function photoToRgba(uri: string): Promise<RgbaImage> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: ANALYSIS_WIDTH });
  const ref = await ctx.renderAsync();
  const saved = await ref.saveAsync({ base64: true, compress: 0.9, format: SaveFormat.JPEG });
  if (!saved.base64) throw new Error('Kunne ikke læse billedet');
  const decoded = jpeg.decode(Buffer.from(saved.base64, 'base64'), {
    useTArray: true,
    formatAsRGBA: true,
    maxMemoryUsageInMB: 256,
  });
  return { width: decoded.width, height: decoded.height, data: decoded.data };
}

function rgbaToDataUri(img: RgbaImage): string {
  const encoded = jpeg.encode({ width: img.width, height: img.height, data: Buffer.from(img.data) }, 85);
  return `data:image/jpeg;base64,${Buffer.from(encoded.data).toString('base64')}`;
}

export type AnalyzedFace = {
  /** Normaliseret ansigtsvektor. */
  embedding: number[];
  /** Det udskårne ansigt, som modellen så det (data-URI), eller null. */
  crop: string | null;
  /** Sandsynlighed for at det er et ansigt. */
  detectionScore: number;
  /** Ansigtets bredde i pixels (i det nedskalerede billede). Siger noget om afstanden. */
  widthPx: number;
};

export type FaceAnalysis = {
  facesFound: number;
  /** Op til MAX_FACES ansigter, største (tætteste) først. */
  faces: AnalyzedFace[];
  note: string;
  timings: { decodeMs: number; detectMs: number; embedMs: number; totalMs: number };
};

/** Højst så mange ansigter pr. billede får beregnet en ansigtsvektor. */
const MAX_FACES = 3;

/** Analyserer et foto: finder ansigterne og beregner deres ansigtsvektorer. */
export async function analyzePhoto(uri: string, wantCrop = true): Promise<FaceAnalysis> {
  const t0 = Date.now();
  const models = await loadModels();
  const img = await photoToRgba(uri);
  const t1 = Date.now();
  const found = await findFaces(img, {
    full: (i) => runDetector(models.full, FULL_RANGE, i),
    short: (i) => runDetector(models.short, SHORT_RANGE, i),
  });
  const t2 = Date.now();
  const bySize = [...found.faces].sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
  const faces: AnalyzedFace[] = [];
  for (const face of bySize.slice(0, MAX_FACES)) {
    const { input, preview } = alignFace(found.image, face);
    const [out] = await models.embed.run([input.buffer as ArrayBuffer]);
    faces.push({
      embedding: l2normalize(toFloat32(out)),
      crop: wantCrop ? rgbaToDataUri(preview) : null,
      detectionScore: face.score,
      widthPx: Math.round(face.box.width),
    });
  }
  const t3 = Date.now();
  return {
    facesFound: found.faces.length,
    faces,
    note: found.note,
    timings: { decodeMs: t1 - t0, detectMs: t2 - t1, embedMs: t3 - t2, totalMs: t3 - t0 },
  };
}

/** Bedste lighed mellem et af ansigterne og referencen, og hvilket ansigt det var. */
export function bestMatch(faces: AnalyzedFace[], reference: number[]): { similarity: number; index: number } | null {
  let best: { similarity: number; index: number } | null = null;
  faces.forEach((f, index) => {
    const similarity = cosineSimilarity(f.embedding, reference);
    if (!best || similarity > best.similarity) best = { similarity, index };
  });
  return best;
}

export { cosineSimilarity };
