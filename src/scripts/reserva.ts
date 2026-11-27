// Flujo de reserva en cuatro pasos: lugar, servicio (con el precio de ese lugar), día y hora, y datos.
// Habla con los datos solo a través de datos.ts:
// en modo ensayo la cita se guarda en el servidor local y en real va a Supabase; en los dos se ve en /admin.
// No importa negocio.json: los datos públicos llegan en la isla #datos-reserva que pinta la página,
// así la dirección del estudio nunca viaja en el código del navegador.
import type { DatosReserva, LugarId, Servicio } from '../lib/negocio';
import { MODO, horasOcupadas, creaCita, type Cita, type Ocupada } from './datos';

type Estado = {
  paso: number;
  maximo: number;
  servicio?: string;
  adicionales: string[];
  lugar?: LugarId;
  dia?: string; // AAAA-MM-DD
  hora?: number; // horas decimales, 15.5 = 3:30 p. m.
};

const CLAVE_RESERVA = 'rs-reserva';
const pesos = (n: number) => '$' + n.toLocaleString('es-CO', { maximumFractionDigits: 0 });

const fmtDiaSemana = new Intl.DateTimeFormat('es-CO', { weekday: 'short' });
const fmtMes = new Intl.DateTimeFormat('es-CO', { month: 'short' });
const fmtLargo = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

const isoDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const deIso = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
const limpia = (s: string) => s.replace(/\.$/, '');

export function textoHora(h: number) {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  const h12 = ((hh + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'a. m.' : 'p. m.'}`;
}

// SOLO EN ENSAYO: además de las citas de prueba, se inventa una ocupación fija para que la agenda
// parezca usada (misma fecha y lugar => mismo resultado). En real solo cuentan las citas de verdad.
function ocupacionInventada(dia: string, lugar: LugarId) {
  const ocupadas = new Set<number>();
  let semilla = 0;
  for (const c of dia + lugar) semilla = (semilla * 31 + c.charCodeAt(0)) >>> 0;
  for (let h = 6; h < 22; h += 0.5) {
    semilla = (semilla * 1103515245 + 12345) >>> 0;
    if ((semilla >>> 16) % 10 < 2) ocupadas.add(h);
  }
  return ocupadas;
}

export function iniciaReserva() {
  const formulario = document.querySelector<HTMLFormElement>('#reserva');
  if (!formulario || formulario.dataset.listo) return;
  const form: HTMLFormElement = formulario;
  form.dataset.listo = '1';

  const D = JSON.parse(document.getElementById('datos-reserva')?.textContent ?? '{}') as DatosReserva & { versionLegal: string };
  const SERVICIOS = D.servicios, LUGARES = D.lugares, REGLAS = D.reglas, MARCA = D.marca;
  const PASO = REGLAS.intervaloMinutos / 60;
  const VENTANA = (REGLAS.ventanaDomicilio ?? 0) / 60;
  const enlaceWhatsapp = (texto: string) => `https://wa.me/${MARCA.whatsapp}?text=${encodeURIComponent(texto)}`;

  const $ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => [...raiz.querySelectorAll<T>(sel)];

  const e: Estado = { paso: 1, maximo: 1, adicionales: [] };
  let ocupadas: Ocupada[] = [];
  const error = $('[data-error]');
  const btnSig = $<HTMLButtonElement>('[data-siguiente]');
  const btnAtras = $<HTMLButtonElement>('[data-atras]');
  const cajaDias = $('[data-dias]');
  const cajaHoras = $('[data-horas]');

  const servicio = () => SERVICIOS.find((s) => s.id === e.servicio);
  const lugar = () => LUGARES.find((l) => l.id === e.lugar);
  const extra = (id: string) => SERVICIOS.find((s) => s.id === id);
  /** Precio de un servicio en el lugar elegido; null si ahí no se hace (o si todavía no hay lugar). */
  const precio = (s?: Servicio) => (s && e.lugar ? s.precios?.[e.lugar] ?? null : null);
  const duracion = () => (servicio()?.minutos ?? 0) + e.adicionales.reduce((t, id) => t + (extra(id)?.minutos ?? 0), 0);
  const total = () =>
    (precio(servicio()) ?? 0) + e.adicionales.reduce((t, id) => t + (precio(extra(id)) ?? 0), 0) + (lugar()?.recargo ?? 0);
  const totalTexto = () => (servicio()?.desde ? 'Desde ' : '') + pesos(total());

  const guardaEstado = () => {
    try { sessionStorage.setItem(CLAVE_RESERVA, JSON.stringify(e)); } catch { /* sin almacenamiento */ }
  };

  // ---------- ticket ----------
  function pintaTicket() {
    const pon = (k: string, v?: string) => {
      const dd = $(`[data-t="${k}"]`);
      dd.textContent = v ?? 'Sin elegir';
      dd.classList.toggle('vacio', !v);
    };
    const s = servicio();
    const extras = e.adicionales.map((id) => extra(id)?.nombre).filter(Boolean);
    pon('servicio', s ? [s.nombre, ...extras].join(' + ') : undefined);
    const l = lugar();
    pon('lugar', l ? (l.recargo ? `${l.corto} (+${pesos(l.recargo)})` : l.corto) : undefined);
    pon('dia', e.dia ? limpia(fmtLargo.format(deIso(e.dia))) : undefined);
    pon('hora', e.hora !== undefined ? `${textoHora(e.hora)}, ${duracion()} min` : undefined);
    $('[data-t="total"]').innerHTML = (servicio()?.desde ? '<small>desde</small> ' : '') + pesos(total());
    guardaEstado();
  }

  // ---------- servicios con el precio del lugar ----------
  // Lo que no se hace en el lugar elegido se esconde (y se desmarca si estaba marcado).
  function pintaServicios() {
    const l = lugar();
    $$<HTMLLabelElement>('[data-opcion]', form).forEach((op) => {
      const s = extra(op.dataset.opcion!);
      const p = precio(s);
      op.hidden = !!l && p === null;
      const input = op.querySelector('input')!;
      if (op.hidden && input.checked) input.checked = false;
      op.querySelector('[data-precio]')!.textContent =
        p === null ? '' : (s?.adicional ? '+' : '') + (s?.desde ? 'Desde ' : '') + pesos(p);
    });
    if (e.servicio && l && precio(servicio()) === null) e.servicio = undefined;
    e.adicionales = e.adicionales.filter((id) => !l || precio(extra(id)) !== null);
    const nota = $('[data-precios-de]', form);
    nota.textContent = l
      ? `Precios ${{ barberia: 'en la barbería', estudio: 'en el estudio', domicilio: 'a domicilio' }[l.id]}${l.recargo ? `, más ${pesos(l.recargo)} por el desplazamiento` : ''}.`
      : '';
  }

  // ---------- días y horas ----------
  function slots(iso: string) {
    const l = lugar();
    if (!l) return [];
    const d = deIso(iso);
    const rango = l.horario[String(d.getDay())];
    if (!rango) return [];
    const dur = duracion() / 60;
    const inventadas = MODO === 'ensayo' ? ocupacionInventada(iso, l.id) : new Set<number>();
    // Las citas ya guardadas ocupan su rango en cualquier lugar (Santiago no se divide). Un domicilio,
    // propio o ajeno, suma la ventana de llegada a cada lado: es el margen del desplazamiento.
    const tomadas = ocupadas
      .filter((c) => c.dia === iso)
      .map((c) => {
        const margen = c.domicilio || l.id === 'domicilio' ? VENTANA : 0;
        return [c.hora - margen, c.hora + c.minutos / 60 + margen];
      });
    const ahora = new Date();
    const esHoy = isoDia(ahora) === iso;
    const minimo = ahora.getHours() + ahora.getMinutes() / 60 + REGLAS.horasMargen;
    const lista: { h: number; libre: boolean }[] = [];
    for (let h = rango[0]; h + dur <= rango[1] + 1e-9; h += PASO) {
      let libre = !(esHoy && h < minimo);
      for (let t = h; t < h + dur - 1e-9 && libre; t += PASO) if (inventadas.has(Math.round(t * 2) / 2)) libre = false;
      if (libre && tomadas.some(([a, b]) => h < b - 1e-9 && h + dur > a + 1e-9)) libre = false;
      lista.push({ h, libre });
    }
    return lista;
  }

  function pintaDias() {
    const l = lugar();
    cajaDias.innerHTML = '';
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    for (let i = 0; i < REGLAS.diasVisibles; i++) {
      const d = new Date(hoy); d.setDate(hoy.getDate() + i);
      const iso = isoDia(d);
      const abre = !!l?.horario[String(d.getDay())] && slots(iso).some((s) => s.libre);
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(e.dia === iso));
      b.disabled = !abre;
      b.dataset.dia = iso;
      b.setAttribute('aria-label', limpia(fmtLargo.format(d)) + (abre ? '' : ', sin turnos'));
      b.innerHTML = `<span class="dsem">${i === 0 ? 'hoy' : limpia(fmtDiaSemana.format(d))}</span><span class="dnum">${d.getDate()}</span><span class="dmes">${limpia(fmtMes.format(d))}</span>`;
      cajaDias.append(b);
    }
  }

  function pintaHoras() {
    cajaHoras.innerHTML = '';
    if (!e.dia) {
      cajaHoras.innerHTML = '<p class="sin-horas serif">Elige un día para ver las horas libres.</p>';
      return;
    }
    for (const s of slots(e.dia)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(e.hora === s.h));
      b.disabled = !s.libre;
      b.dataset.hora = String(s.h);
      b.textContent = textoHora(s.h);
      if (!s.libre) b.setAttribute('aria-label', textoHora(s.h) + ', ocupada');
      cajaHoras.append(b);
    }
  }

  // ---------- pasos ----------
  function valida(paso: number): string | null {
    if (paso === 1 && !e.lugar) return 'Elige dónde quieres que te atienda.';
    if (paso === 2 && !e.servicio) return 'Elige un servicio para seguir.';
    if (paso === 3 && !e.dia) return 'Elige un día.';
    if (paso === 3 && e.hora === undefined) return 'Elige una hora.';
    if (paso === 4) {
      const nombre = $<HTMLInputElement>('[name="nombre"]', form);
      const tel = $<HTMLInputElement>('[name="telefono"]', form);
      const correo = $<HTMLInputElement>('[name="correo"]', form);
      const dir = $<HTMLInputElement>('[name="direccion"]', form);
      const marca = (i: HTMLInputElement, msg: string) => { i.setAttribute('aria-invalid', 'true'); i.focus(); return msg; };
      [nombre, tel, correo, dir].forEach((i) => i.removeAttribute('aria-invalid'));
      if (nombre.value.trim().length < 2) return marca(nombre, 'Escribe tu nombre.');
      const digitos = tel.value.replace(/\D/g, '').replace(/^57/, '');
      if (!/^3\d{9}$/.test(digitos)) return marca(tel, 'Escribe un celular de 10 dígitos, como 300 123 4567.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo.value.trim())) return marca(correo, 'Escribe un correo válido.');
      if (e.lugar === 'domicilio' && dir.value.trim().length < 6) return marca(dir, 'Escribe la dirección a la que debe ir Santiago.');
      const falta = $$<HTMLInputElement>('[data-obligatoria]', form).filter((c) => !c.checked);
      if (falta.length) { falta[0].focus(); return 'Para reservar, acepta los términos y el uso de tus datos (o toca «Aceptar todo»).'; }
    }
    return null;
  }

  function irA(paso: number) {
    e.paso = paso;
    e.maximo = Math.max(e.maximo, paso);
    $$<HTMLFieldSetElement>('.paso', form).forEach((f) => (f.hidden = Number(f.dataset.paso) !== paso));
    $$<HTMLButtonElement>('[data-ir]', form).forEach((b) => {
      const n = Number(b.dataset.ir);
      b.disabled = n > e.maximo;
      if (n === paso) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('listo', n !== paso && n <= e.maximo);
    });
    btnAtras.hidden = paso === 1;
    btnSig.textContent = paso === 4 ? 'Confirmar reserva' : 'Continuar';
    $('[data-solo-domicilio]', form).hidden = e.lugar !== 'domicilio';
    if (paso === 2) pintaServicios();
    if (paso === 3) { pintaDias(); pintaHoras(); }
    error.textContent = '';
    guardaEstado();
    const principal = document.querySelector('main');
    if (principal) principal.scrollTop = 0;
  }

  function siguiente() {
    const fallo = valida(e.paso);
    if (fallo) { error.textContent = fallo; return; }
    if (e.paso < 4) irA(e.paso + 1);
    else void envia();
  }

  async function envia() {
    const s = servicio()!, l = lugar()!;
    const val = (n: string) => $<HTMLInputElement>(`[name="${n}"]`, form).value.trim();
    const cita: Cita = {
      servicio: s.id,
      adicionales: [...e.adicionales],
      lugar: l.id,
      dia: e.dia!,
      hora: e.hora!,
      minutos: duracion(),
      total: total(),
      totalDesde: !!s.desde,
      cliente: {
        nombre: val('nombre'),
        correo: val('correo').toLowerCase(),
        telefono: val('telefono').replace(/\D/g, '').replace(/^57/, ''),
        ...(l.id === 'domicilio' ? { direccion: val('direccion') } : {}),
      },
      nota: val('nota'),
      sitio: $<HTMLInputElement>('[name="sitio"]', form).value,
      // sin cuenta, la autorización se da (y queda constancia) en cada reserva
      consentimiento: {
        version: D.versionLegal,
        terminos: true,
        datos: true,
        novedades: $<HTMLInputElement>('[name="acepto-novedades"]', form).checked,
        fecha: new Date().toISOString(),
      },
    };

    btnSig.disabled = true;
    btnSig.textContent = 'Reservando…';
    let direccionLugar = l.direccion;
    try {
      // el servidor recalcula precio y duración, y devuelve la dirección exacta del lugar (también la del estudio)
      const guardada = await creaCita(cita);
      direccionLugar = guardada.direccionLugar || l.direccion;
      cita.total = guardada.total;
      cita.minutos = guardada.minutos;
    } catch (err) {
      error.textContent = 'No se pudo guardar la cita: ' + (err as Error).message;
      btnSig.disabled = false;
      btnSig.textContent = 'Confirmar reserva';
      return;
    }
    ocupadas.push({ dia: cita.dia, hora: cita.hora, minutos: cita.minutos, domicilio: l.id === 'domicilio' });
    try { sessionStorage.removeItem(CLAVE_RESERVA); } catch { /* nada */ }

    const nombre = cita.cliente.nombre.split(/\s+/)[0];
    const dia = limpia(fmtLargo.format(deIso(cita.dia))).replace(',', '');
    const cuando = `${dia} a las ${textoHora(cita.hora)}`;
    const precio = `${s.nombre}, ${cita.minutos} minutos, ${totalTexto()}${s.desde ? ' (el precio final depende del largo del cabello)' : ''}.`;
    $('[data-hecho-texto]').textContent =
      l.id === 'domicilio'
        ? `${nombre}, Santiago llega a tu casa (${cita.cliente.direccion}) el ${dia} entre las ${textoHora(cita.hora - VENTANA)} y las ${textoHora(cita.hora + VENTANA)} ${precio}`
        : `${nombre}, Santiago te espera el ${cuando} en ${l.id === 'estudio' ? 'su estudio' : 'la barbería'}: ${direccionLugar || l.donde}. Hay ${REGLAS.minutosTolerancia} minutos de tolerancia. ${precio}`;

    const inicio = deIso(cita.dia); inicio.setHours(Math.floor(cita.hora), Math.round((cita.hora % 1) * 60));
    const fin = new Date(inicio.getTime() + cita.minutos * 60000);
    const g = (d: Date) => isoDia(d).replace(/-/g, '') + 'T' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '00';
    const cal = new URL('https://calendar.google.com/calendar/render');
    cal.searchParams.set('action', 'TEMPLATE');
    cal.searchParams.set('text', `${s.nombre} con ${MARCA.barbero} (Red Style)`);
    cal.searchParams.set('dates', `${g(inicio)}/${g(fin)}`);
    cal.searchParams.set('details', `Reserva en Red Style. Total: ${totalTexto()}.`);
    const lugarCal = l.id === 'domicilio' ? cita.cliente.direccion : direccionLugar;
    if (lugarCal) cal.searchParams.set('location', lugarCal);
    $<HTMLAnchorElement>('[data-calendario]').href = cal.toString();
    $<HTMLAnchorElement>('[data-whatsapp]').href = enlaceWhatsapp(`Hola Santiago, reservé ${s.nombre} el ${cuando}.`);

    form.hidden = true;
    const hecho = $('[data-hecho]');
    hecho.hidden = false;
    hecho.focus();
    btnSig.disabled = false;
  }

  // ---------- eventos ----------
  form.addEventListener('change', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.name === 'servicio') { e.servicio = t.value; e.hora = undefined; e.maximo = Math.min(e.maximo, 3); }
    if (t.name === 'adicional') { e.adicionales = $$<HTMLInputElement>('[name="adicional"]:checked', form).map((i) => i.value); e.hora = undefined; e.maximo = Math.min(e.maximo, 3); }
    if (t.name === 'lugar') {
      e.lugar = t.value as LugarId; e.dia = undefined; e.hora = undefined;
      pintaServicios(); // puede soltar el servicio si en este lugar no se hace
      e.maximo = Math.min(e.maximo, e.servicio ? 3 : 2);
    }
    error.textContent = '';
    pintaTicket();
  });

  cajaDias.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-dia]');
    if (!b || b.disabled) return;
    e.dia = b.dataset.dia; e.hora = undefined;
    $$('button', cajaDias).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    pintaHoras(); pintaTicket(); error.textContent = '';
  });

  cajaHoras.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-hora]');
    if (!b || b.disabled) return;
    e.hora = Number(b.dataset.hora);
    $$('button', cajaHoras).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    pintaTicket(); error.textContent = '';
  });

  btnSig.addEventListener('click', siguiente);
  btnAtras.addEventListener('click', () => irA(e.paso - 1));
  $$<HTMLButtonElement>('[data-ir]', form).forEach((b) => b.addEventListener('click', () => {
    const n = Number(b.dataset.ir);
    if (n < e.paso || !valida(e.paso)) irA(n);
  }));
  form.addEventListener('keydown', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (ev.key === 'Enter' && t.tagName === 'INPUT' && t.type !== 'checkbox' && t.type !== 'radio') {
      ev.preventDefault(); siguiente();
    }
  });

  $('[data-otra]').addEventListener('click', () => {
    form.reset();
    Object.assign(e, { paso: 1, maximo: 1, servicio: undefined, adicionales: [], lugar: undefined, dia: undefined, hora: undefined });
    $('[data-hecho]').hidden = true;
    form.hidden = false;
    pintaTicket(); irA(1);
  });

  // ---------- llegada: ?servicio= / ?lugar= o una reserva a medias de esta pestaña ----------
  const marca = (nombre: string, valor: string) => {
    const r = form.querySelector<HTMLInputElement>(`[name="${nombre}"][value="${CSS.escape(valor)}"]`);
    if (r) r.checked = true;
    return !!r;
  };
  const q = new URLSearchParams(location.search);
  const qs = q.get('servicio'), ql = q.get('lugar');
  let previo: Estado | null = null;
  try { previo = JSON.parse(sessionStorage.getItem(CLAVE_RESERVA) ?? 'null'); } catch { /* nada */ }

  if (!qs && !ql && previo?.lugar) {
    if (marca('lugar', previo.lugar)) e.lugar = previo.lugar;
    if (previo.servicio && marca('servicio', previo.servicio)) e.servicio = previo.servicio;
    for (const a of previo.adicionales ?? []) if (marca('adicional', a)) e.adicionales.push(a);
    pintaServicios();
    e.dia = previo.dia; e.hora = previo.hora;
    e.maximo = Math.min(previo.maximo ?? 1, e.lugar ? (e.servicio ? 4 : 2) : 1);
    pintaTicket();
    irA(Math.min(previo.paso ?? 1, e.maximo));
  } else {
    // Desde Servicios llega ?lugar=…&servicio=…; desde Inicio o Contacto, solo ?lugar=…
    if (ql && marca('lugar', ql)) e.lugar = ql as LugarId;
    if (qs && marca('servicio', qs)) e.servicio = qs;
    pintaServicios(); // si el servicio no se hace en ese lugar, lo suelta
    pintaTicket();
    if (e.lugar && e.servicio) { e.maximo = 3; irA(3); }
    else if (e.lugar) { e.maximo = 2; irA(2); }
    else irA(1);
  }

  // Lo que llega por la red, sin frenar la página: las horas ya tomadas (sin nombres), para no ofrecerlas.
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const ultimo = new Date(hoy); ultimo.setDate(hoy.getDate() + REGLAS.diasVisibles);
  void horasOcupadas(isoDia(hoy), isoDia(ultimo))
    .then((o) => {
      ocupadas = o;
      if (e.paso === 3) { pintaDias(); pintaHoras(); }
    })
    .catch((err) => { if (e.paso === 3) error.textContent = 'No se pudo revisar la agenda: ' + (err as Error).message; });
}
