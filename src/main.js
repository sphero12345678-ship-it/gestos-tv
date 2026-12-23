import { classifyGeometry } from './geometry.js';
import * as M from './model.js';
import { Capacitor } from '@capacitor/core';
import { TabBar } from '@capawesome/capacitor-tab-bar';

const $ = id => document.getElementById(id);
const cv = $('lienzo'), ctx = cv.getContext('2d');
const KEY = { arriba: 'UP', abajo: 'DOWN', derecha: 'RIGHT', izquierda: 'LEFT' };
const FLECHA = { arriba: '↑', abajo: '↓', derecha: '→', izquierda: '←' };
let strokes = [], cur = null, timer = null, clearTimer = null, terminado = false;
let ensenando = false, dirSel = 'arriba';
let muestras = JSON.parse(localStorage.getItem('gestos.muestras') || '[]');
let ip = localStorage.getItem('gestos.ip') || '';
$('ip').value = ip;

const msg = (t, d) => { $('resultado').textContent = t; if (d !== undefined) $('detalle').textContent = d; };

// ---- Lienzo ----
function redraw() {
  const r = cv.getBoundingClientRect();
  ctx.clearRect(0, 0, r.width, r.height);
  ctx.strokeStyle = '#f2efe6'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) { ctx.beginPath(); s.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); }
}
function resize() {
  const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  ctx.setTransform(d, 0, 0, d, 0, 0); redraw();
}
new ResizeObserver(resize).observe(cv);
function limpiar() { strokes = []; cur = null; terminado = false; redraw(); }
const pt = e => { const r = cv.getBoundingClientRect(); return { x: Math.round(e.clientX - r.left), y: Math.round(e.clientY - r.top) }; };

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); clearTimeout(timer); clearTimeout(clearTimer);
  if (terminado) limpiar();
  cur = [pt(e)]; strokes.push(cur);
});
cv.addEventListener('pointermove', e => { if (cur) { cur.push(pt(e)); redraw(); } });
const fin = () => { if (!cur) return; cur = null; timer = setTimeout(terminar, 600); }; // espera 600 ms por si hay más trazos
cv.addEventListener('pointerup', fin);
cv.addEventListener('pointercancel', fin);

function terminar() {
  terminado = true;
  const validos = strokes.filter(s => s.length > 2);
  if (validos.length) (ensenando ? guardarMuestra(validos) : decidir(validos));
  clearTimer = setTimeout(limpiar, 900);
}

// ---- Decisión: geometría + modelo ----
function decidir(validos) {
  const usaGeo = $('geo').checked;
  const g = usaGeo ? classifyGeometry(validos) : null;
  const m = M.hasModel() ? M.predict(validos) : null;
  let res = null;
  if (!usaGeo) res = m && m.conf >= 0.7 ? m : null;                              // solo modelo
  else if (g && m && g.label === m.label) res = { label: g.label, conf: Math.max(g.conf, m.conf) };
  else if (g && !m) res = g.conf >= 0.6 ? g : null;
  else if (!g && m) res = m.conf >= 0.8 ? m : null;
  else if (g && m) { const w = g.conf >= m.conf ? g : m; res = w.conf >= 0.85 ? w : null; }
  const f = x => (x ? `${x.label} ${Math.round(x.conf * 100)} %` : '—');
  const detalle = `refuerzo ${usaGeo ? 'activado' : 'desactivado'} · geometría: ${usaGeo ? f(g) : 'apagada'} · modelo: ${M.hasModel() ? f(m) : 'no disponible'}`;
  if (!res) return msg('No estoy seguro, intenta de nuevo', detalle);
  msg(`${FLECHA[res.label]} ${res.label}`, detalle);
  enviar(KEY[res.label]);
}

// ---- Envío al puente IR (ESP32 o Pico W) ----
async function enviar(key) {
  if (!ip) return msg($('resultado').textContent, 'Falta la IP del puente (Ajustes)');
  try {
    const r = await fetch(`http://${ip}/ir?key=${key}&repeat=1`);
    $('detalle').textContent += r.ok ? ` · enviado ${key}` : ` · el puente respondió ${r.status}`;
  } catch (_) { $('detalle').textContent += ' · no se pudo contactar al puente'; }
}

// ---- Enseñar ----
function contadores() {
  document.querySelectorAll('#dirs button').forEach(b => {
    const l = b.dataset.l; b.textContent = `${FLECHA[l]} ${l} (${muestras.filter(m => m.label === l).length})`;
    b.classList.toggle('on', l === dirSel);
  });
}
M.LABELS.forEach(l => { const b = document.createElement('button'); b.dataset.l = l; b.onclick = () => { dirSel = l; contadores(); }; $('dirs').appendChild(b); });
contadores();
function guardarMuestra(validos) {
  muestras.push({ label: dirSel, strokes: validos });
  try { localStorage.setItem('gestos.muestras', JSON.stringify(muestras)); } catch (_) { msg('Memoria llena: borra muestras', ''); }
  contadores(); msg(`Guardada: ${dirSel}`, '');
}
$('entrenar').onclick = async () => {
  const faltan = M.LABELS.filter(l => muestras.filter(m => m.label === l).length < 5);
  if (faltan.length) { $('estadoModelo').textContent = 'Faltan muestras (mínimo 5) en: ' + faltan.join(', '); return; }
  try {
    await M.train(muestras, (e, n, acc) => { $('estadoModelo').textContent = `Entrenando ${e}/${n} · precisión sobre tus muestras ${Math.round(acc * 100)} %`; });
    $('estadoModelo').textContent += ' · modelo guardado';
  } catch (err) { $('estadoModelo').textContent = 'Error al entrenar: ' + err.message; }
};
$('borrarMuestras').onclick = () => { muestras = []; localStorage.removeItem('gestos.muestras'); contadores(); };
const fuenteTxt = { guardado: 'Modelo afinado con tus muestras', base: 'Modelo base cargado' };
M.loadSaved().then(f => { $('estadoModelo').textContent = fuenteTxt[f] || 'Sin modelo: solo geometría'; });
$('restablecer').onclick = async () => { $('estadoModelo').textContent = (await M.resetBase()) ? 'Modelo base restablecido' : 'No se pudo cargar el modelo base'; };
$('geo').checked = localStorage.getItem('gestos.geo') !== '0';
$('geo').onchange = () => { localStorage.setItem('gestos.geo', $('geo').checked ? '1' : '0'); $('detalle').textContent = 'Refuerzo geométrico ' + ($('geo').checked ? 'activado' : 'desactivado'); };

// ---- Botones y ajustes ----
$('borrar').onclick = limpiar;
let vista = 'dibujar';
function mostrar(v) {
  vista = v; ensenando = v === 'ensenar';
  $('pEnsenar').hidden = v !== 'ensenar'; $('pAjustes').hidden = v !== 'ajustes';
  $('bEnsenar').classList.toggle('on', v === 'ensenar'); $('bAjustes').classList.toggle('on', v === 'ajustes');
}
$('bEnsenar').onclick = () => mostrar(vista === 'ensenar' ? 'dibujar' : 'ensenar');
$('bAjustes').onclick = () => mostrar(vista === 'ajustes' ? 'dibujar' : 'ajustes');
$('borrarFlota').onclick = limpiar;
$('guardarIp').onclick = () => { ip = $('ip').value.trim(); localStorage.setItem('gestos.ip', ip); msg('IP guardada', ip); };
$('probar').onclick = () => { msg('Probando…', ''); enviar('RIGHT'); };

// ---- iOS: barra de pestañas nativa con Liquid Glass (iOS 26 o superior; en versiones previas usa la clásica) ----
if (Capacitor.getPlatform() === 'ios') {
  document.documentElement.classList.add('ios');
  (async () => {
    try {
      await TabBar.addListener('tabSelected', ({ id }) => mostrar(id));
      await TabBar.setTabs({
        tabs: [
          { id: 'dibujar', title: 'Dibujar', systemImage: 'pencil' },
          { id: 'ensenar', title: 'Enseñar', systemImage: 'graduationcap.fill' },
          { id: 'ajustes', title: 'Ajustes', systemImage: 'gearshape.fill' },
        ],
        selectedTabId: 'dibujar',
      });
      await TabBar.show();
    } catch (_) { document.documentElement.classList.remove('ios'); } // si falla, vuelve la barra web
  })();
}

// Bloquear el zoom por pellizco en iOS (ignora user-scalable=no)
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
