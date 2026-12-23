# Gestos TV (Capacitor)

Dibujas una flecha y la app manda la tecla (UP/DOWN/LEFT/RIGHT) a tu puente IR por WiFi
(`GET /ir?key=UP&repeat=1`, el mismo contrato del ESP32 y del Pico W).

Dos clasificadores en refuerzo:
1. Geometría: hacia dónde se movió el dedo. Funciona sin entrenar nada.
2. Modelo propio: en "Enseñar" dibujas ~20 flechas por dirección y "Entrenar" lo crea en el celular.
Si coinciden, se envía. Si discrepan, gana el más seguro y solo si supera 85 %.

Compilar: sube la carpeta a GitHub (rama main) y descarga los artefactos de Actions
(`gestos-tv-apk` y `gestos-tv-ipa`). El IPA va sin firma: instálalo con Sideloadly o AltStore.
Local: `npm install && npm run dev`.


## Versión liquid
Capacitor 8 (Node 22, JDK 21, Xcode 26). En iOS la barra inferior es nativa (Liquid Glass en iOS 26+) gracias a `@capawesome/capacitor-tab-bar` 0.1.x. En Android y web sigue la barra de vidrio CSS.

## Modelo base y refuerzo
`public/modelo-base/` es un modelo entrenado con tus dibujos (`node tools/entrenar-base.mjs CARPETA_JPG 30`).
En Ajustes, "Refuerzo geométrico" combina el modelo con la geometría del trazo; apagado, decide solo el modelo.
"Enseñar" afina el modelo con tus muestras y "Volver al modelo base" descarta ese ajuste.
