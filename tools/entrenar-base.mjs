// Uso: node tools/entrenar-base.mjs CARPETA_CON_JPG [epocas] [salida]
// Entrena con tus imágenes (arriba-!-0.jpg, ...), valida con 20 % reservado y guarda public/modelo-base.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import * as tf from '@tensorflow/tfjs';
import { caracteristicas, R } from '../src/features.js';
import * as M from '../src/model.js';

const [, , carpeta, epocasArg = '25', salida = 'public/modelo-base'] = process.argv;
const epocas = parseInt(epocasArg, 10);
await tf.setBackend('cpu');
await tf.ready(); console.log('backend:', tf.getBackend());

const items = [];
for (const f of fs.readdirSync(carpeta)) {
  const m = f.match(/^(arriba|abajo|derecha|izquierda)-!-\d+\.jpg$/); if (!m) continue;
  const img = jpeg.decode(fs.readFileSync(path.join(carpeta, f)), { useTArray: true });
  if (img.width !== R || img.height !== R) continue;
  const g = new Uint8Array(R * R); for (let i = 0; i < R * R; i++) g[i] = img.data[i * 4];
  items.push({ f: caracteristicas(g), y: M.LABELS.indexOf(m[1]) });
}
console.log('imágenes:', items.length, [0, 1, 2, 3].map(c => items.filter(i => i.y === c).length));

let sem = 42; const rnd = () => (sem = (sem * 1664525 + 1013904223) % 4294967296) / 4294967296;
const val = [], ent = [];
for (let c = 0; c < 4; c++) {
  const grupo = items.filter(i => i.y === c).sort(() => rnd() - 0.5);
  const nv = Math.round(grupo.length * 0.2); val.push(...grupo.slice(0, nv)); ent.push(...grupo.slice(nv));
}
const log = (e, n, acc) => console.log(`  época ${e}/${n} precisión ${(acc * 100).toFixed(0)} % (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
let t0 = Date.now();
if (process.env.SOLO_PRUEBA) { await M.entrenar(ent, { epocas: 1, porClase: 200, alCerrarEpoca: log }); process.exit(0); }
console.log('Entrenando con', ent.length, 'y validando con', val.length);
await M.entrenar(ent, { epocas, porClase: 400, alCerrarEpoca: (e, n, a) => e % 5 === 0 && log(e, n, a) });
const r = M.evaluar(val);
console.log('VALIDACIÓN (imágenes que no vio):', (r.acc * 100).toFixed(1) + ' %'); console.log('filas=real, cols=pred', M.LABELS); console.log(r.cm.map(f => f.join('\t')).join('\n'));
if (process.env.SOLO_VALIDAR) process.exit(0);
console.log('Entrenando el modelo final con todas las imágenes…');
await M.entrenar(items, { epocas, porClase: 400, alCerrarEpoca: (e, n, a) => e % 5 === 0 && log(e, n, a) });
console.log('Precisión del final sobre todo el conjunto:', (M.evaluar(items).acc * 100).toFixed(1) + ' %');
fs.mkdirSync(salida, { recursive: true });
await M.guardarEn(tf.io.withSaveHandler(async a => {
  fs.writeFileSync(path.join(salida, 'weights.bin'), Buffer.from(a.weightData));
  fs.writeFileSync(path.join(salida, 'model.json'), JSON.stringify({ modelTopology: a.modelTopology, format: 'layers-model', generatedBy: 'tfjs-' + tf.version.tfjs, convertedBy: null,
    weightsManifest: [{ paths: ['weights.bin'], weights: a.weightSpecs }] }));
  return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
}));
console.log('Guardado en', salida);
