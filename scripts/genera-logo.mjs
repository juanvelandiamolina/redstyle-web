// Genera el logo de Red Style: las letras salen de Unbounded Black convertidas en trazos
// y la Y se sustituye por una navaja barbera clásica abierta:
//   brazo izquierdo = la cacha (mango), con su remache;
//   brazo derecho   = la hoja, con el filo asentado y el talón;
//   palo            = la espiga de acero, con las estrías (jimps) para el dedo;
//   en el cruce     = el perno sobre el que gira la hoja.
//
// Salidas:
//   src/marca/logo.json        -> trazos que usa el componente Logo.astro
//   public/marca/*.svg         -> archivos sueltos (oscuro, claro, una tinta, isotipo, favicon)
//
// Uso: npm run logo
import opentype from 'opentype.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const FUENTE = 'node_modules/@fontsource/unbounded/files/unbounded-latin-900-normal.woff';
const buf = readFileSync(FUENTE);
const fuente = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

const CAP = 750;           // altura de mayúscula (y=0 arriba, y=750 línea base)
const TRACKING = 14;       // aire extra entre letras
const AJUSTE_Y = -60;      // la cacha redondeada deja aire arriba a la izquierda: se acerca la Y a la T
const AJUSTE_TRAS_Y = -105; // la punta redonda de la hoja también: se acerca la L
const COLORES = {
  rojo: '#D8182F',
  rojoLetrero: '#EC1E34',
  cuero: '#3A0C12',
  talco: '#F6E4E1',
  tinta: '#22090D',
};

const r1 = (n) => Math.round(n * 10) / 10;
const p = (x, y) => `${r1(x)} ${r1(y)}`;

// ---------- geometría de la navaja ----------
function yNavaja({ bisel = 46, hueco = 15 } = {}) {
  // Silueta de la Y de Unbounded Black (simétrica sobre x=478)
  const B = [349, 449], E = [478, 252], F = [673, 0], G = [956, 0], H = [607, 449];

  // --- hoja: el filo va por el borde exterior G->H ---
  const d = [-0.6133, 0.7898];              // dirección G->H
  const n = [-0.7898, -0.6133];             // normal hacia dentro de la hoja
  const desde = (P, t, k = 0) => [P[0] + n[0] * t + d[0] * k, P[1] + n[1] * t + d[1] * k];
  const aY0 = (P) => { const s = -P[1] / d[1]; return [P[0] + d[0] * s, 0]; }; // lleva un punto a y=0 por la dirección d

  // punta redonda: semicírculo perpendicular a la hoja que toca la altura de mayúscula
  const RH = 111.5;                                       // medio ancho de la hoja
  const arriba = [0.6133, -0.7898];                       // eje de la hoja hacia la punta
  const k2 = [0.7898, 0.6133];                            // de lomo (-) a filo (+)
  const sAx = RH / 0.7898;
  const Ct = [814.5 - 0.6133 * sAx, RH];                  // centro de la punta
  const enPunta = (kk, aa) => [Ct[0] + k2[0] * kk + arriba[0] * aa, Ct[1] + k2[1] * kk + arriba[1] * aa];
  const lomoPunta = enPunta(-RH, 0);
  const filoPunta = enPunta(RH, 0);
  const kF = RH - bisel, kC = RH - bisel - hueco;
  const filoArriba = enPunta(kF, Math.sqrt(RH * RH - kF * kF));
  const cuerpoArriba = enPunta(kC, Math.sqrt(RH * RH - kC * kC));
  const filoTalon = desde(H, bisel);
  const filo = `M${p(...filoArriba)}A${RH} ${RH} 0 0 1 ${p(...filoPunta)}L${p(...H)}L${p(...filoTalon)}Z`;

  const talon = desde(H, bisel + hueco, hueco);           // esquina interior del talón
  const talonPalo = [607, H[1] + hueco * 0.7898 + (607 - (H[0] + d[0] * hueco)) * (0.6133 / 0.7898)];

  // --- espiga: estrías en los dos cantos y esquinas de abajo redondeadas ---
  const estrias = [592, 620, 648, 676];
  const re = 10, rb = 30;
  let acero = `M349 ${750 - rb}`;
  for (const y of [...estrias].reverse()) acero += `L349 ${y + re}A${re} ${re} 0 0 0 349 ${y - re}`;
  acero += `L${p(...B)}L${p(...E)}L${p(...lomoPunta)}A${RH} ${RH} 0 0 1 ${p(...cuerpoArriba)}L${p(...talon)}L${p(...talonPalo)}`;
  for (const y of estrias) acero += `L607 ${y - re}A${re} ${re} 0 0 0 607 ${y + re}`;
  acero += `L607 ${750 - rb}A${rb} ${rb} 0 0 1 ${607 - rb} 750L${349 + rb} 750A${rb} ${rb} 0 0 1 349 ${750 - rb}Z`;

  // reflejo del vaciado de la hoja: una línea paralela al filo
  const vaciado = `M${p(...enPunta(-8, 40))}L${p(...enPunta(-8, -300))}`;

  // --- cacha: cápsula sobre el eje del brazo izquierdo ---
  const u = [0.6133, 0.7898];               // eje del brazo, hacia abajo a la derecha
  const m = [(B[0] + E[0]) / 2, (B[1] + E[1]) / 2];
  const R = 86;                             // la cacha es más fina que la hoja
  const alto = [m[0] - (m[1] - R) / u[1] * u[0], R];          // centro del extremo de arriba (toca y=0)
  const pivote = [m[0] + u[0] * 60, m[1] + u[1] * 60];         // perno: el extremo de abajo
  const k = [0.7898, -0.6133];              // perpendicular al eje
  const capsula = (r) => {
    const a1 = [alto[0] + k[0] * r, alto[1] + k[1] * r], a2 = [alto[0] - k[0] * r, alto[1] - k[1] * r];
    const b1 = [pivote[0] + k[0] * r, pivote[1] + k[1] * r], b2 = [pivote[0] - k[0] * r, pivote[1] - k[1] * r];
    return `M${p(...a1)}L${p(...b1)}A${r} ${r} 0 0 1 ${p(...b2)}L${p(...a2)}A${r} ${r} 0 0 1 ${p(...a1)}Z`;
  };
  const circulo = (c, r) => `M${p(c[0] + r, c[1])}A${r} ${r} 0 1 0 ${p(c[0] - r, c[1])}A${r} ${r} 0 1 0 ${p(c[0] + r, c[1])}Z`;

  const cacha = capsula(R);
  const cachaHueco = capsula(R + hueco);
  // a una tinta los pernos se ven como anillos: agujero + punto
  const cachaUnaTinta = cacha + circulo(pivote, 40) + circulo(alto, 20);
  const pernosUnaTinta = circulo(pivote, 25) + circulo(alto, 9);
  const brillo = `M${p(alto[0] - k[0] * 58 + u[0] * 22, alto[1] - k[1] * 58 + u[1] * 22)}L${p(pivote[0] - k[0] * 58 - u[0] * 70, pivote[1] - k[1] * 58 - u[1] * 70)}`;

  return {
    acero, filo, vaciado, cacha, cachaHueco, cachaUnaTinta, pernosUnaTinta, brillo,
    pivote: { cx: r1(pivote[0]), cy: r1(pivote[1]) },
    remache: { cx: r1(alto[0]), cy: r1(alto[1]) },
    ancho: 956,
  };
}

// ---------- palabra ----------
function recorre(texto, x0, alPonerLetra) {
  let x = x0, prev = null;
  for (const ch of texto) {
    const g = fuente.charToGlyph(ch);
    if (prev) x += fuente.getKerningValue(prev, g);
    if (ch === 'Y') x += AJUSTE_Y;
    alPonerLetra(ch, g, x);
    x += g.advanceWidth + TRACKING + (ch === 'Y' ? AJUSTE_TRAS_Y : 0);
    prev = g;
  }
  return x - TRACKING;
}

function compone(texto, x0 = 0) {
  const piezas = [];
  const fin = recorre(texto, x0, (ch, g, x) => {
    if (ch === 'Y') piezas.push({ tipo: 'y', x: r1(x) });
    else if (ch !== ' ') piezas.push({ tipo: 'letra', ch, d: g.getPath(x, CAP, 1000).toPathData(1) });
  });
  return { piezas, fin };
}

function caja(texto) {
  let x1 = Infinity, x2 = -Infinity;
  recorre(texto, 0, (ch, g, x) => {
    if (ch === ' ') return;
    const bb = ch === 'Y' ? { x1: 124, x2: 840 } : g.getBoundingBox();
    x1 = Math.min(x1, x + bb.x1);
    x2 = Math.max(x2, x + bb.x2);
  });
  return { x1, x2, ancho: x2 - x1 };
}

const Y = yNavaja();

// Horizontal: RED STYLE en una línea
const red = caja('RED');
const style = caja('STYLE');
const hRed = compone('RED', -red.x1);
const espacio = fuente.charToGlyph(' ').advanceWidth + TRACKING * 2;
const xStyle = hRed.fin + espacio;
const hStyle = compone('STYLE', xStyle - style.x1);
const anchoH = xStyle + style.ancho;

// Apilado: RED escalado hasta el ancho de STYLE, encima
const escalaRed = style.ancho / red.ancho;
const separacion = 120;
const aRed = compone('RED', -red.x1);
const aStyle = compone('STYLE', -style.x1);
const altoApilado = CAP * escalaRed + separacion + CAP;

const datos = {
  cap: CAP,
  y: Y,
  horizontal: { ancho: Math.ceil(anchoH), alto: CAP, red: hRed.piezas, style: hStyle.piezas },
  apilado: {
    ancho: Math.ceil(style.ancho), alto: Math.ceil(altoApilado),
    escalaRed: Math.round(escalaRed * 1000) / 1000, separacion,
    red: aRed.piezas, style: aStyle.piezas,
  },
  colores: COLORES,
};

mkdirSync('src/marca', { recursive: true });
writeFileSync('src/marca/logo.json', JSON.stringify(datos));

// ---------- SVG sueltos ----------
// acero claro para fondos oscuros; acero oscuro para fondos claros (si no, la hoja se apaga)
const ACERO = {
  claro: { c: ['#E4E8EC', '#9DA5AD', '#F4F6F8', '#B4BBC2', '#7E868E'], f: ['#FFFFFF', '#C3CAD1'] },
  oscuro: { c: ['#B9C0C7', '#5D656D', '#D5DAE0', '#727A82', '#3F464D'], f: ['#E9EDF1', '#8E969E'] },
};
const CACHA = { hueso: ['#F4EDE1', '#C9B99F'], negra: ['#3A2A2C', '#0B0405'] };

const defs = (id, tono = 'claro', cacha = 'hueso') => {
  const a = ACERO[tono], c = CACHA[cacha];
  return `
  <linearGradient id="${id}-c" x1="0" y1="0" x2="956" y2="750" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${a.c[0]}"/><stop offset=".42" stop-color="${a.c[1]}"/>
    <stop offset=".5" stop-color="${a.c[2]}"/><stop offset=".62" stop-color="${a.c[3]}"/>
    <stop offset="1" stop-color="${a.c[4]}"/>
  </linearGradient>
  <linearGradient id="${id}-f" x1="956" y1="0" x2="607" y2="449" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${a.f[0]}"/><stop offset="1" stop-color="${a.f[1]}"/>
  </linearGradient>
  <linearGradient id="${id}-m" x1="120" y1="0" x2="560" y2="500" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/>
  </linearGradient>
  <mask id="${id}-k" maskUnits="userSpaceOnUse" x="-60" y="-60" width="1080" height="870">
    <rect x="-60" y="-60" width="1080" height="870" fill="#fff"/><path d="${Y.cachaHueco}" fill="#000"/>
  </mask>`;
};

function ySvg(x, id, unaTinta) {
  const t = `translate(${r1(x)} 0)`;
  if (unaTinta) {
    return `<g transform="${t}"><g mask="url(#${id}-k)"><path d="${Y.acero}"/><path d="${Y.filo}"/></g>` +
      `<path fill-rule="evenodd" d="${Y.cachaUnaTinta}"/><path d="${Y.pernosUnaTinta}"/></g>`;
  }
  return `<g transform="${t}">` +
    `<g mask="url(#${id}-k)"><path fill="url(#${id}-c)" d="${Y.acero}"/><path fill="url(#${id}-f)" d="${Y.filo}"/>` +
    `<path d="${Y.vaciado}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="7" stroke-linecap="round"/></g>` +
    `<path fill="url(#${id}-m)" d="${Y.cacha}"/>` +
    `<path d="${Y.brillo}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="16" stroke-linecap="round"/>` +
    `<circle cx="${Y.pivote.cx}" cy="${Y.pivote.cy}" r="40" fill="url(#${id}-c)"/>` +
    `<circle cx="${Y.pivote.cx}" cy="${Y.pivote.cy}" r="16" fill="#5F676F"/>` +
    `<circle cx="${Y.remache.cx}" cy="${Y.remache.cy}" r="20" fill="url(#${id}-c)"/>` +
    `</g>`;
}

function letras(piezas, color, id, unaTinta) {
  return `<g fill="${color}">` + piezas.map((q) => (q.tipo === 'y' ? ySvg(q.x, id, unaTinta) : `<path d="${q.d}"/>`)).join('') + '</g>';
}

function svgHorizontal({ fondo, cRed, cStyle, unaTinta = false, margen = 120, tono = 'claro', cacha = 'hueso' }) {
  const id = 'a';
  const w = anchoH + margen * 2, h = CAP + margen * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(w)} ${h}" role="img" aria-label="Red Style">` +
    `<defs>${defs(id, tono, cacha)}</defs>` +
    (fondo ? `<rect width="100%" height="100%" fill="${fondo}"/>` : '') +
    `<g transform="translate(${margen} ${margen})">` +
    letras(hRed.piezas, cRed, id, unaTinta) + letras(hStyle.piezas, cStyle, id, unaTinta) +
    `</g></svg>`;
}

function svgApilado({ fondo, cRed, cStyle, unaTinta = false, margen = 140, tono = 'claro', cacha = 'hueso' }) {
  const id = 'b';
  const w = style.ancho + margen * 2, h = altoApilado + margen * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}" role="img" aria-label="Red Style">` +
    `<defs>${defs(id, tono, cacha)}</defs>` +
    (fondo ? `<rect width="100%" height="100%" fill="${fondo}"/>` : '') +
    `<g transform="translate(${margen} ${margen})">` +
    `<g transform="scale(${escalaRed})">${letras(aRed.piezas, cRed, id, unaTinta)}</g>` +
    `<g transform="translate(0 ${r1(CAP * escalaRed + separacion)})">${letras(aStyle.piezas, cStyle, id, unaTinta)}</g>` +
    `</g></svg>`;
}

function svgIsotipo({ fondo, cacha, redondo = 180 }) {
  const lado = 1200, esc = 1.05, ox = (lado - (124 + 840) * esc) / 2, oy = (lado - 750 * esc) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" role="img" aria-label="Red Style">` +
    `<defs>${defs('c', 'claro', cacha)}</defs>` +
    `<rect width="${lado}" height="${lado}" rx="${redondo}" fill="${fondo}"/>` +
    `<g transform="translate(${r1(ox)} ${r1(oy)}) scale(${esc})">${ySvg(0, 'c', false)}</g></svg>`;
}

mkdirSync('public/marca', { recursive: true });
const salida = {
  'red-style-horizontal-oscuro.svg': svgHorizontal({ fondo: COLORES.cuero, cRed: COLORES.rojoLetrero, cStyle: COLORES.talco }),
  'red-style-horizontal-claro.svg': svgHorizontal({ fondo: COLORES.talco, cRed: COLORES.rojo, cStyle: COLORES.tinta, tono: 'oscuro', cacha: 'negra' }),
  'red-style-horizontal-una-tinta.svg': svgHorizontal({ cRed: COLORES.tinta, cStyle: COLORES.tinta, unaTinta: true }),
  'red-style-apilado-oscuro.svg': svgApilado({ fondo: COLORES.cuero, cRed: COLORES.rojoLetrero, cStyle: COLORES.talco }),
  'red-style-apilado-claro.svg': svgApilado({ fondo: COLORES.talco, cRed: COLORES.rojo, cStyle: COLORES.tinta, tono: 'oscuro', cacha: 'negra' }),
  'red-style-apilado-una-tinta.svg': svgApilado({ cRed: COLORES.tinta, cStyle: COLORES.tinta, unaTinta: true }),
  'isotipo-rojo.svg': svgIsotipo({ fondo: COLORES.rojo, cacha: 'negra' }),
  'isotipo-cuero.svg': svgIsotipo({ fondo: COLORES.cuero, cacha: 'hueso' }),
};
for (const [nombre, svg] of Object.entries(salida)) writeFileSync(`public/marca/${nombre}`, svg);
writeFileSync('public/favicon.svg', salida['isotipo-cuero.svg']);

console.log('Logo generado:', Object.keys(salida).length, 'SVG; horizontal', Math.ceil(anchoH), 'x', CAP, '; apilado escala RED', escalaRed.toFixed(3));
console.log('perno', Y.pivote, 'remache', Y.remache);
