// Modelo base (entrenado con tus dibujos) que se puede afinar en el propio celular.
import * as tf from '@tensorflow/tfjs';
import { N, deformar, azar } from './features.js';
import { entrada } from './raster.js';

export const LABELS = ['arriba', 'abajo', 'derecha', 'izquierda'];
const RUTA = 'indexeddb://gestos-tv', BASE = 'modelo-base/model.json';
let model = null;

export function construir() {
  const m = tf.sequential();
  m.add(tf.layers.flatten({ inputShape: [N, N, 1] }));
  m.add(tf.layers.dense({ units: 128, activation: 'relu' }));
  m.add(tf.layers.dropout({ rate: 0.3 }));
  m.add(tf.layers.dense({ units: 48, activation: 'relu' }));
  m.add(tf.layers.dense({ units: 4, activation: 'softmax' }));
  return m;
}
const compilar = (m, lr) => m.compile({ optimizer: tf.train.adam(lr), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });

// Un espejo horizontal cambia derecha<->izquierda y uno vertical arriba<->abajo: así se equilibran las clases.
const etiquetaEspejo = (y, h, v) => { if (h && (y === 2 || y === 3)) y = 5 - y; if (v && (y === 0 || y === 1)) y = 1 - y; return y; };
function conjunto(items, porClase) {
  const xs = [], ys = [];
  for (let c = 0; c < 4; c++) {
    const cand = [];
    items.forEach((it, i) => { for (const h of [false, true]) for (const v of [false, true]) if (etiquetaEspejo(it.y, h, v) === c) cand.push([i, h, v]); });
    if (!cand.length) continue;
    for (let k = 0; k < porClase; k++) {
      const [i, h, v] = cand[Math.floor(Math.random() * cand.length)];
      xs.push(deformar(items[i].f, { ...azar(), flipH: h, flipV: v })); ys.push(c);
    }
  }
  const flat = new Float32Array(xs.length * N * N);
  xs.forEach((f, i) => flat.set(f, i * N * N));
  return { xs: tf.tensor4d(flat, [xs.length, N, N, 1]), ys: tf.oneHot(tf.tensor1d(ys, 'int32'), 4) };
}

// items: [{ f: Float32Array N*N, y: 0..3 }]
export async function entrenar(items, { epocas = 25, lr = 0.003, porClase = 400, afinar = false, alCerrarEpoca } = {}) {
  const { xs, ys } = conjunto(items, porClase);
  if (!(afinar && model)) model = construir();
  compilar(model, lr);
  try {
    await model.fit(xs, ys, { epochs: epocas, batchSize: 32, shuffle: true,
      callbacks: { onEpochEnd: (e, l) => alCerrarEpoca && alCerrarEpoca(e + 1, epocas, l.acc ?? l.accuracy) } });
  } finally { xs.dispose(); ys.dispose(); }
}
function clasificar(f) {
  return tf.tidy(() => {
    const p = model.predict(tf.tensor4d(f, [1, N, N, 1])).dataSync();
    let i = 0; for (let k = 1; k < 4; k++) if (p[k] > p[i]) i = k;
    return { i, conf: p[i] };
  });
}
export function evaluar(items) {
  const cm = [0, 1, 2, 3].map(() => [0, 0, 0, 0]); let ok = 0;
  for (const it of items) { const p = clasificar(it.f); cm[it.y][p.i]++; if (p.i === it.y) ok++; }
  return { acc: ok / items.length, cm };
}
export const guardarEn = destino => model.save(destino);

// ---- Uso dentro de la app ----
export async function train(samples, onProgress) {
  const items = samples.map(s => ({ f: entrada(s.strokes), y: LABELS.indexOf(s.label) }));
  await entrenar(items, { afinar: !!model, epocas: model ? 12 : 25, lr: model ? 0.0005 : 0.003, porClase: 300, alCerrarEpoca: onProgress });
  await model.save(RUTA);
}
async function cargarBase() { try { model = await tf.loadLayersModel(BASE); return true; } catch (_) { return false; } }
export async function loadSaved() {
  try { model = await tf.loadLayersModel(RUTA); return 'guardado'; } catch (_) { /* no hay uno afinado */ }
  return (await cargarBase()) ? 'base' : null;
}
export async function resetBase() { try { await tf.io.removeModel(RUTA); } catch (_) {} return cargarBase(); }
export const hasModel = () => !!model;
export function predict(strokes) { const r = clasificar(entrada(strokes)); return { label: LABELS[r.i], conf: r.conf }; }
