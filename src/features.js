// Preparación de imágenes compartida por la app y por el script de entrenamiento.
export const R = 224, N = 28, K = 4, MARGEN = 1.2;
export const LADO = 120, GROSOR = 5.8; // medidos en tus imágenes de entrenamiento (px de 224)

// gris: Uint8Array R*R (tinta clara sobre fondo negro). Recorta al trazo y reduce a N x N.
export function caracteristicas(gris) {
  let x0 = R, x1 = -1, y0 = R, y1 = -1;
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if (gris[y * R + x] > 128) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const out = new Float32Array(N * N);
  if (x1 < 0) return out;
  const s = Math.max(x1 - x0, y1 - y0, 1) * MARGEN, ox = (x0 + x1) / 2 - s / 2, oy = (y0 + y1) / 2 - s / 2, paso = s / N / K;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    let t = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const px = Math.floor(ox + (j * K + b + 0.5) * paso), py = Math.floor(oy + (i * K + a + 0.5) * paso);
      if (px >= 0 && px < R && py >= 0 && py < R) t += gris[py * R + px];
    }
    out[i * N + j] = t / (K * K * 255);
  }
  return out;
}

function muestra(f, x, y) {
  if (x < 0 || y < 0 || x > N - 1 || y > N - 1) return 0;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, N - 1), y1 = Math.min(y0 + 1, N - 1), tx = x - x0, ty = y - y0;
  return (f[y0 * N + x0] * (1 - tx) + f[y0 * N + x1] * tx) * (1 - ty) + (f[y1 * N + x0] * (1 - tx) + f[y1 * N + x1] * tx) * ty;
}
// Giro, escala, desplazamiento y espejos sobre la imagen N x N.
export function deformar(f, { rot = 0, esc = 1, dx = 0, dy = 0, flipH = false, flipV = false } = {}) {
  const out = new Float32Array(N * N), c = (N - 1) / 2, co = Math.cos(rot), si = Math.sin(rot);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = (j - c - dx) / esc, v = (i - c - dy) / esc;
    let X = u * co + v * si + c, Y = -u * si + v * co + c;
    if (flipH) X = N - 1 - X;
    if (flipV) Y = N - 1 - Y;
    out[i * N + j] = muestra(f, X, Y);
  }
  return out;
}
export const azar = () => ({ rot: (Math.random() - 0.5) * 0.35, esc: 0.9 + Math.random() * 0.2, dx: (Math.random() - 0.5) * 4, dy: (Math.random() - 0.5) * 4 });
