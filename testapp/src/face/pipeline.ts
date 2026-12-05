/**
 * Ren TypeScript-kode til ansigtsfinding og ansigtsgenkendelse.
 *
 * Intet her afhænger af React Native, så det kan testes i Node
 * (se scripts/face-test/test-face.mts). Selve modelkørslen sker udenfor:
 * funktionerne laver input-tensorer og fortolker output-tensorer.
 *
 * Modeller:
 *  - Ansigtsfinding: MediaPipe BlazeFace "full range" (192x192, op til ~5 m).
 *  - Ansigtsgenkendelse: MobileFaceNet (112x112 -> 192-dim. vektor).
 */

export type RgbaImage = {
  width: number;
  height: number;
  /** RGBA, 4 bytes pr. pixel, rækkefølge række for række. */
  data: Uint8Array;
};

export type Point = { x: number; y: number };

export type DetectedFace = {
  /** Sandsynlighed 0..1 for at det er et ansigt. */
  score: number;
  /** Boks i billedets pixels. */
  box: { x: number; y: number; width: number; height: number };
  /**
   * 6 punkter i billedets pixels:
   * 0 højre øje, 1 venstre øje, 2 næsetip, 3 mundens midte, 4 højre øre, 5 venstre øre
   * (personens højre/venstre).
   */
  keypoints: Point[];
};

export type DetectorConfig = {
  inputSize: number;
  /** SSD-ankre som i MediaPipe's SsdAnchorsCalculator med fixed_anchor_size. */
  strides: number[];
  anchorsPerLayer: number;
  /**
   * Ekstra tom kant omkring billedet (andel af største side). Hjælper når
   * ansigtet fylder hele billedet, fx ved nærbilleder.
   */
  margin: number;
};

/** MediaPipe face_detection_full_range.tflite */
export const FULL_RANGE: DetectorConfig = {
  inputSize: 192,
  strides: [4],
  anchorsPerLayer: 1,
  margin: 0,
};

/** MediaPipe face_detection_short_range.tflite (til nærbilleder, op til ~2 m). */
export const SHORT_RANGE: DetectorConfig = {
  inputSize: 128,
  strides: [8, 16, 16, 16],
  anchorsPerLayer: 2,
  margin: 0.25,
};

export const EMBEDDING_SIZE = 112;

// ---------------------------------------------------------------------------
// Billedhjælpere
// ---------------------------------------------------------------------------

/** Bilineær opslag af én kanal. Uden for billedet returneres `outside`. */
function sample(img: RgbaImage, x: number, y: number, c: number, outside: number): number {
  if (x < -0.5 || y < -0.5 || x > img.width - 0.5 || y > img.height - 0.5) return outside;
  const x0 = Math.max(0, Math.min(img.width - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(img.height - 1, Math.floor(y)));
  const x1 = Math.min(img.width - 1, x0 + 1);
  const y1 = Math.min(img.height - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0));
  const fy = Math.max(0, Math.min(1, y - y0));
  const d = img.data;
  const w = img.width;
  const a = d[(y0 * w + x0) * 4 + c];
  const b = d[(y0 * w + x1) * 4 + c];
  const cc = d[(y1 * w + x0) * 4 + c];
  const dd = d[(y1 * w + x1) * 4 + c];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + cc * (1 - fx) * fy + dd * fx * fy;
}

/** Drejer et billede 90° (med uret hvis cw=true). */
export function rotate90(img: RgbaImage, cw: boolean): RgbaImage {
  const { width: w, height: h, data } = img;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Nyt billede har bredde h og højde w.
      const nx = cw ? h - 1 - y : y;
      const ny = cw ? x : w - 1 - x;
      const si = (y * w + x) * 4;
      const di = (ny * h + nx) * 4;
      out[di] = data[si];
      out[di + 1] = data[si + 1];
      out[di + 2] = data[si + 2];
      out[di + 3] = data[si + 3];
    }
  }
  return { width: h, height: w, data: out };
}

// ---------------------------------------------------------------------------
// Ansigtsfinding (BlazeFace)
// ---------------------------------------------------------------------------

export type Letterbox = { scale: number; padX: number; padY: number; size: number };

/**
 * Laver input til ansigtsfinderen: billedet skaleres ned, så det passer i et
 * kvadrat (med sorte kanter), og pixels normaliseres til [-1, 1].
 */
export function makeDetectorInput(
  img: RgbaImage,
  cfg: DetectorConfig = FULL_RANGE,
): { input: Float32Array; letterbox: Letterbox } {
  const size = cfg.inputSize;
  const scale = size / (Math.max(img.width, img.height) * (1 + 2 * cfg.margin));
  const padX = (size - img.width * scale) / 2;
  const padY = (size - img.height * scale) / 2;
  const input = new Float32Array(size * size * 3);
  for (let oy = 0; oy < size; oy++) {
    const sy = (oy + 0.5 - padY) / scale - 0.5;
    for (let ox = 0; ox < size; ox++) {
      const sx = (ox + 0.5 - padX) / scale - 0.5;
      const i = (oy * size + ox) * 3;
      for (let c = 0; c < 3; c++) {
        input[i + c] = sample(img, sx, sy, c, 0) / 127.5 - 1;
      }
    }
  }
  return { input, letterbox: { scale, padX, padY, size } };
}

/** Ankercentre (normaliseret 0..1), i samme rækkefølge som modellens output. */
export function generateAnchors(cfg: DetectorConfig): Float32Array {
  const centers: number[] = [];
  let layer = 0;
  while (layer < cfg.strides.length) {
    const stride = cfg.strides[layer];
    let count = 0;
    let last = layer;
    while (last < cfg.strides.length && cfg.strides[last] === stride) {
      count += cfg.anchorsPerLayer;
      last++;
    }
    const grid = Math.ceil(cfg.inputSize / stride);
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        for (let k = 0; k < count; k++) {
          centers.push((x + 0.5) / grid, (y + 0.5) / grid);
        }
      }
    }
    layer = last;
  }
  return Float32Array.from(centers);
}

const anchorCache = new Map<DetectorConfig, Float32Array>();

function anchorsFor(cfg: DetectorConfig): Float32Array {
  let a = anchorCache.get(cfg);
  if (!a) {
    a = generateAnchors(cfg);
    anchorCache.set(cfg, a);
  }
  return a;
}

function iou(a: DetectedFace['box'], b: DetectedFace['box']): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Fortolker modellens output til ansigter i billedets koordinater.
 * @param regressors output 0, længde N*16
 * @param scores output 1, længde N (rå logits)
 */
export function decodeDetections(
  regressors: Float32Array,
  scores: Float32Array,
  letterbox: Letterbox,
  cfg: DetectorConfig = FULL_RANGE,
  minScore = 0.5,
  iouThreshold = 0.3,
): DetectedFace[] {
  const anchors = anchorsFor(cfg);
  const n = anchors.length / 2;
  if (scores.length < n || regressors.length < n * 16) {
    throw new Error(`Uventet output-størrelse: ${scores.length} scores, ${regressors.length} regressors, ${n} ankre`);
  }
  const s = cfg.inputSize;
  const { scale, padX, padY } = letterbox;
  // Fra modellens normaliserede koordinater til billedets pixels.
  const toImgX = (v: number) => (v * s - padX) / scale;
  const toImgY = (v: number) => (v * s - padY) / scale;

  const candidates: DetectedFace[] = [];
  for (let i = 0; i < n; i++) {
    const logit = Math.max(-100, Math.min(100, scores[i]));
    const score = 1 / (1 + Math.exp(-logit));
    if (score < minScore) continue;
    const ax = anchors[i * 2];
    const ay = anchors[i * 2 + 1];
    const r = i * 16;
    const cx = regressors[r] / s + ax;
    const cy = regressors[r + 1] / s + ay;
    const w = regressors[r + 2] / s;
    const h = regressors[r + 3] / s;
    const x0 = toImgX(cx - w / 2);
    const y0 = toImgY(cy - h / 2);
    const x1 = toImgX(cx + w / 2);
    const y1 = toImgY(cy + h / 2);
    const keypoints: Point[] = [];
    for (let k = 0; k < 6; k++) {
      keypoints.push({
        x: toImgX(regressors[r + 4 + k * 2] / s + ax),
        y: toImgY(regressors[r + 5 + k * 2] / s + ay),
      });
    }
    candidates.push({ score, box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, keypoints });
  }

  candidates.sort((a, b) => b.score - a.score);
  const kept: DetectedFace[] = [];
  for (const c of candidates) {
    if (kept.every((k) => iou(k.box, c.box) < iouThreshold)) kept.push(c);
  }
  return kept;
}

type MaybePromise<T> = T | Promise<T>;

export type Detectors = {
  /** Finder ansigter på afstand (op til ~5 m). */
  full: (img: RgbaImage) => MaybePromise<DetectedFace[]>;
  /** Finder ansigter helt tæt på (fx en selfie). Bruges hvis `full` ikke finder noget. */
  short: (img: RgbaImage) => MaybePromise<DetectedFace[]>;
};

export type FindResult = {
  /** Billedet ansigterne blev fundet i (evt. drejet). */
  image: RgbaImage;
  faces: DetectedFace[];
  /** Kort beskrivelse til log: hvilken model og evt. drejning. */
  note: string;
};

/** Hvis bedste ansigt har lavere sandsynlighed end dette, prøves også drejede billeder. */
const CONFIDENT_SCORE = 0.6;
/** Et drejet billede vælges kun, hvis det er tydeligt bedre end det oprindelige. */
const ROTATION_MARGIN = 0.15;

/**
 * Finder ansigter robust:
 *  1. Prøver modellen til afstand, og derefter modellen til nærbilleder.
 *  2. Er resultatet usikkert, prøves billedet også drejet 90° begge veje
 *     (hvis telefonen har gemt billedet på siden), og det bedste vælges.
 */
export async function findFaces(img: RgbaImage, det: Detectors): Promise<FindResult> {
  const tryImage = async (image: RgbaImage, rot: string): Promise<FindResult> => {
    let faces = await det.full(image);
    let model = 'afstand';
    if (faces.length === 0) {
      faces = await det.short(image);
      model = 'nær';
    }
    return { image, faces, note: `${model}${rot}` };
  };
  const best = (r: FindResult) => (r.faces.length ? r.faces[0].score : 0);

  let result = await tryImage(img, '');
  if (best(result) >= CONFIDENT_SCORE) return result;
  for (const cw of [true, false]) {
    const r = await tryImage(rotate90(img, cw), cw ? ', drejet 90° med uret' : ', drejet 90° mod uret');
    if (best(r) > best(result) + (result.faces.length ? ROTATION_MARGIN : 0)) result = r;
    if (best(result) >= CONFIDENT_SCORE) break;
  }
  return result;
}

/** Det største ansigt (tættest på kameraet), eller null. */
export function largestFace(faces: DetectedFace[]): DetectedFace | null {
  return faces.reduce<DetectedFace | null>(
    (a, b) => (a && a.box.width * a.box.height >= b.box.width * b.box.height ? a : b),
    null,
  );
}

// ---------------------------------------------------------------------------
// Ansigtsgenkendelse (MobileFaceNet)
// ---------------------------------------------------------------------------

/** Standardplacering af øjne, næse og mund i et 112x112 ansigt (ArcFace-skabelon). */
const TEMPLATE = {
  eyeLeftInImage: { x: 38.2946, y: 51.6963 },
  eyeRightInImage: { x: 73.5318, y: 51.5014 },
  nose: { x: 56.0252, y: 71.7366 },
  mouth: { x: (41.5493 + 70.7299) / 2, y: (92.3655 + 92.2041) / 2 },
};

/**
 * Finder den similaritetstransformation (rotation, skalering, flytning),
 * der bedst flytter `dst`-punkter over i `src`-punkter (mindste kvadraters metode).
 * Returnerer en funktion: punkt i det udskårne ansigt -> punkt i originalbilledet.
 */
function fitSimilarity(dst: Point[], src: Point[]): (p: Point) => Point {
  const n = dst.length;
  let mdx = 0, mdy = 0, msx = 0, msy = 0;
  for (let i = 0; i < n; i++) {
    mdx += dst[i].x; mdy += dst[i].y; msx += src[i].x; msy += src[i].y;
  }
  mdx /= n; mdy /= n; msx /= n; msy /= n;
  let num1 = 0, num2 = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const dx = dst[i].x - mdx, dy = dst[i].y - mdy;
    const sx = src[i].x - msx, sy = src[i].y - msy;
    num1 += dx * sx + dy * sy;
    num2 += dx * sy - dy * sx;
    den += dx * dx + dy * dy;
  }
  const a = num1 / den;
  const b = num2 / den;
  const tx = msx - (a * mdx - b * mdy);
  const ty = msy - (b * mdx + a * mdy);
  return (p) => ({ x: a * p.x - b * p.y + tx, y: b * p.x + a * p.y + ty });
}

/**
 * Skærer ansigtet ud, retter det op efter øjne, næse og mund og skalerer
 * til 112x112. Returnerer både modellens input og et RGBA-billede, der kan
 * vises på skærmen, så man kan se, hvad modellen fik.
 */
export function alignFace(
  img: RgbaImage,
  face: DetectedFace,
): { input: Float32Array; preview: RgbaImage } {
  const [k0, k1, nose, mouth] = face.keypoints;
  const [eyeL, eyeR] = k0.x <= k1.x ? [k0, k1] : [k1, k0];
  const map = fitSimilarity(
    [TEMPLATE.eyeLeftInImage, TEMPLATE.eyeRightInImage, TEMPLATE.nose, TEMPLATE.mouth],
    [eyeL, eyeR, nose, mouth],
  );
  const size = EMBEDDING_SIZE;
  const input = new Float32Array(size * size * 3);
  const preview = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = map({ x: x + 0.5, y: y + 0.5 });
      const i = y * size + x;
      for (let c = 0; c < 3; c++) {
        const v = sample(img, p.x - 0.5, p.y - 0.5, c, 0);
        input[i * 3 + c] = (v - 127.5) / 128;
        preview[i * 4 + c] = Math.round(v);
      }
      preview[i * 4 + 3] = 255;
    }
  }
  return { input, preview: { width: size, height: size, data: preview } };
}

/** Normaliserer en vektor til længde 1. */
export function l2normalize(v: Float32Array | number[]): number[] {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  const norm = Math.sqrt(sum) || 1;
  return Array.from(v, (x) => x / norm);
}

/** Cosinus-lighed mellem to normaliserede vektorer: 1 = ens, 0 = intet tilfælles. */
export function cosineSimilarity(a: number[], b: number[]): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}
