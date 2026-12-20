// Modelo pequeño que se entrena en el propio celular con los dibujos del usuario.
import * as tf from '@tensorflow/tfjs';

export const LABELS = ['arriba', 'abajo', 'derecha', 'izquierda'];
const N = 28, AUG = 12, EPOCHS = 25, RUTA = 'indexeddb://gestos-tv';
const cv = document.createElement('canvas'); cv.width = cv.height = N;
const cx = cv.getContext('2d', { willReadFrequently: true });
let model = null;

// Dibuja los trazos centrados y a escala en 28x28; con aug aplica giro, escala y desplazamiento leves.
function render(strokes, aug) {
  const pts = strokes.flat();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const s = Math.max(x1 - x0, y1 - y0, 1) * 1.2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const r = k => (aug ? (Math.random() - 0.5) * k : 0);
  const rot = r(0.35), sc = aug ? 0.85 + Math.random() * 0.25 : 1, jx = r(0.1), jy = r(0.1);
  const co = Math.cos(rot), si = Math.sin(rot);
  cx.fillStyle = '#000'; cx.fillRect(0, 0, N, N);
  cx.strokeStyle = '#fff'; cx.lineWidth = 2.2; cx.lineCap = 'round'; cx.lineJoin = 'round';
  for (const st of strokes) {
    cx.beginPath();
    st.forEach((p, i) => {
      const u = (p.x - mx) / s * sc, v = (p.y - my) / s * sc;
      const X = (u * co - v * si + 0.5 + jx) * N, Y = (u * si + v * co + 0.5 + jy) * N;
      i ? cx.lineTo(X, Y) : cx.moveTo(X, Y);
    });
    cx.stroke();
  }
  return tf.tidy(() => tf.browser.fromPixels(cv, 1).toFloat().div(255));
}

function build() {
  const m = tf.sequential();
  m.add(tf.layers.conv2d({ inputShape: [N, N, 1], filters: 8, kernelSize: 3, activation: 'relu' }));
  m.add(tf.layers.maxPooling2d({ poolSize: 2 }));
  m.add(tf.layers.conv2d({ filters: 16, kernelSize: 3, activation: 'relu' }));
  m.add(tf.layers.maxPooling2d({ poolSize: 2 }));
  m.add(tf.layers.flatten());
  m.add(tf.layers.dense({ units: 32, activation: 'relu' }));
  m.add(tf.layers.dense({ units: 4, activation: 'softmax' }));
  m.compile({ optimizer: tf.train.adam(0.003), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });
  return m;
}

export async function train(samples, onProgress) {
  const xs = [], ys = [];
  for (const s of samples) for (let k = 0; k < AUG; k++) { xs.push(render(s.strokes, k > 0)); ys.push(LABELS.indexOf(s.label)); }
  const X = tf.stack(xs); xs.forEach(t => t.dispose());
  const Y = tf.oneHot(tf.tensor1d(ys, 'int32'), 4);
  model = build();
  await model.fit(X, Y, { epochs: EPOCHS, batchSize: 32, shuffle: true,
    callbacks: { onEpochEnd: (e, l) => onProgress(e + 1, EPOCHS, l.acc ?? l.accuracy) } });
  X.dispose(); Y.dispose();
  await model.save(RUTA);
}

export async function loadSaved() {
  try { model = await tf.loadLayersModel(RUTA); return true; } catch (_) { return false; }
}
export const hasModel = () => !!model;

export function predict(strokes) {
  return tf.tidy(() => {
    const p = model.predict(render(strokes, false).expandDims(0)).dataSync();
    let i = 0; for (let k = 1; k < 4; k++) if (p[k] > p[i]) i = k;
    return { label: LABELS[i], conf: p[i] };
  });
}
