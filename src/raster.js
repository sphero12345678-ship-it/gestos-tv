// Dibuja los trazos como en tus imágenes de entrenamiento (224x224, blanco sobre negro) y los prepara.
import { R, LADO, GROSOR, caracteristicas } from './features.js';
let cv, cx;
export function entrada(strokes) {
  if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = R; cx = cv.getContext('2d', { willReadFrequently: true }); }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of strokes.flat()) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const k = LADO / Math.max(x1 - x0, y1 - y0, 1), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  cx.fillStyle = '#000'; cx.fillRect(0, 0, R, R);
  cx.strokeStyle = '#fff'; cx.lineWidth = GROSOR; cx.lineCap = 'round'; cx.lineJoin = 'round';
  for (const st of strokes) {
    cx.beginPath();
    st.forEach((p, i) => { const X = (p.x - mx) * k + R / 2, Y = (p.y - my) * k + R / 2; i ? cx.lineTo(X, Y) : cx.moveTo(X, Y); });
    cx.stroke();
  }
  const d = cx.getImageData(0, 0, R, R).data, g = new Uint8Array(R * R);
  for (let i = 0; i < R * R; i++) g[i] = d[i * 4];
  return caracteristicas(g);
}
