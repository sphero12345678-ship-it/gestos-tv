// Clasificador geométrico: decide la dirección a partir del movimiento del trazo.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const largo = s => s.reduce((t, p, i) => (i ? t + dist(s[i - 1], p) : 0), 0);

export function classifyGeometry(strokes) {
  const s = strokes.filter(t => t.length > 2).sort((a, b) => largo(b) - largo(a))[0];
  if (!s) return null;
  const len = largo(s);
  if (len < 40) return null;
  const a = s[0], b = s[s.length - 1], net = dist(a, b);
  const recto = net / len >= 0.85;
  let dx, dy;
  if (recto) {            // trazo casi recto: va de la cola a la punta
    dx = b.x - a.x; dy = b.y - a.y;
  } else {                // trazo doblado (">" en un solo trazo): la punta es el punto más lejano a la cuerda
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let far = s[0], fd = -1;
    for (const p of s) { const d = dist(p, m); if (d > fd) { fd = d; far = p; } }
    dx = far.x - m.x; dy = far.y - m.y;
  }
  const ang = Math.atan2(dy, dx) * 180 / Math.PI;   // 0 = derecha, 90 = abajo
  let label = 'derecha', desv = 999;
  for (const [l, d] of [['derecha', 0], ['abajo', 90], ['izquierda', 180], ['arriba', -90]]) {
    const e = Math.abs(((ang - d + 540) % 360) - 180);
    if (e < desv) { desv = e; label = l; }
  }
  return { label, conf: Math.max(0, 1 - desv / 45) * (recto ? 1 : 0.85) };
}
