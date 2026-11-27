// Panel de administración. Pinta cada pestaña a partir de una copia de los datos del negocio,
// la edita en memoria y la guarda entera con «Guardar cambios». Solo habla con datos.ts.
import type { Negocio, Servicio, Lugar, FotoCliente, LugarId } from '../lib/negocio';
import {
  MODO, leeNegocio, guardaNegocio, subeFoto, borraFoto, leeCitas, cancelaCita,
  leeOpiniones, revisaOpinion, borraOpinion,
  adminActual, entraAdmin, saleAdmin, cambiaClave, type Cita, type OpinionRecibida,
} from './datos';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ORDEN = [1, 2, 3, 4, 5, 6, 0];
const CLAVE_AVISO = 'rs-panel-aviso';

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pesos = (n: number) => '$' + Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 0 });
const aHora = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const deHora = (s: string) => { const [h, m] = s.split(':').map(Number); return h + (m || 0) / 60; };
const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'servicio';
const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function ponRuta(obj: any, ruta: string, valor: unknown) {
  const partes = ruta.split('.');
  let o = obj;
  for (let i = 0; i < partes.length - 1; i++) o = o[partes[i]];
  o[partes[partes.length - 1]] = valor;
}
function leeRuta(obj: any, ruta: string) {
  return ruta.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
}

// Reduce una imagen a 1600 px como máximo y la pasa a WebP antes de subirla.
async function reduce(archivo: File, lado = 1600): Promise<Blob> {
  const img = await createImageBitmap(archivo);
  const factor = Math.min(1, lado / Math.max(img.width, img.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(img.width * factor);
  lienzo.height = Math.round(img.height * factor);
  lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo leer la imagen'))), 'image/webp', 0.85));
}

export function iniciaPanel() {
  const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string) => [...document.querySelectorAll<T>(sel)];

  let original: Negocio | null = null;
  let n: Negocio | null = null;
  let citas: Cita[] = [];
  let opiniones: OpinionRecibida[] = [];
  let porBorrar: string[] = []; // fotos quitadas: se borran del almacenamiento al guardar
  let sucio = false;

  // ---------- sesión ----------
  async function entra() {
    let sesion = null as Awaited<ReturnType<typeof adminActual>>;
    try { sesion = await adminActual(); } catch (e) { $('[data-aviso-entrar]').textContent = (e as Error).message; }
    const dentro = !!sesion?.esAdmin;
    $('[data-entrar]').hidden = dentro;
    $('[data-panel]').hidden = !dentro;
    $('[data-sesion]').hidden = !sesion;
    if (sesion) {
      $('[data-admin-nombre]').textContent = sesion.cuenta.correo;
      $<HTMLInputElement>('[data-clave-usuario]').value = sesion.cuenta.correo; // para el gestor de contraseñas
    }
    // Entró, pero ese correo no está en la lista de administradores (public.administradores).
    if (sesion && !dentro) {
      $('[data-aviso-entrar]').textContent = `${sesion.cuenta.correo} no es administrador. Sal y entra con otra cuenta.`;
    }
    if (dentro) await carga();
  }
  $<HTMLFormElement>('[data-entrar-form]').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget as HTMLFormElement;
    const boton = f.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const correo = (f.elements.namedItem('correo') as HTMLInputElement).value;
    const clave = (f.elements.namedItem('clave') as HTMLInputElement).value;
    $('[data-aviso-entrar]').textContent = '';
    if (!correo.trim() || !clave) { $('[data-aviso-entrar]').textContent = 'Escribe tu correo y tu contraseña.'; return; }
    boton.disabled = true;
    try { await entraAdmin(correo, clave); await entra(); } catch (e) { $('[data-aviso-entrar]').textContent = (e as Error).message; }
    finally { boton.disabled = false; }
  });
  $('[data-salir-admin]').addEventListener('click', async () => { await saleAdmin().catch(() => {}); location.reload(); });

  $<HTMLFormElement>('[data-form-clave]').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget as HTMLFormElement;
    const aviso = $('[data-aviso-clave]');
    const nueva = (f.elements.namedItem('nueva') as HTMLInputElement).value;
    const repite = (f.elements.namedItem('repite') as HTMLInputElement).value;
    aviso.classList.remove('bien');
    if (nueva.length < 8) { aviso.textContent = 'Usa al menos 8 caracteres.'; return; }
    if (nueva !== repite) { aviso.textContent = 'Las dos contraseñas no coinciden.'; return; }
    try {
      await cambiaClave(nueva);
      f.reset();
      $<HTMLInputElement>('[data-clave-usuario]').value = $('[data-admin-nombre]').textContent ?? ''; // reset() lo vacía
      aviso.textContent = MODO === 'ensayo' ? 'En ensayo no hay contraseña que cambiar, pero así se vería.' : 'Listo: desde ahora entras con la contraseña nueva.';
      aviso.classList.add('bien');
    } catch (e) { aviso.textContent = (e as Error).message; }
  });

  // ---------- carga y pestañas ----------
  async function carga() {
    try {
      original = await leeNegocio();
      // Datos de antes de los precios por lugar: un solo precio que vale en todos los lugares.
      for (const s of original.servicios as (Servicio & { precio?: number })[]) {
        if (!s.precios) s.precios = { barberia: s.precio ?? null, estudio: s.precio ?? null, domicilio: s.precio ?? null };
        delete s.precio;
      }
      delete original.opiniones; // las publicadas salen de la tabla de opiniones, no de aquí
      n = copia(original);
      citas = await leeCitas();
      opiniones = await leeOpiniones();
    } catch (e) {
      $('[data-estado]').textContent = 'No se pudieron leer los datos: ' + (e as Error).message;
      return;
    }
    porBorrar = [];
    pintaTodo();
    marca(false);
    try {
      const aviso = sessionStorage.getItem(CLAVE_AVISO);
      if (aviso) { $('[data-estado]').textContent = aviso; sessionStorage.removeItem(CLAVE_AVISO); }
    } catch { /* nada */ }
    abre(location.hash.slice(1) || 'citas');
  }

  function abre(id: string) {
    if (!$$('[data-hoja]').some((h) => h.dataset.hoja === id)) id = 'citas';
    $$('[data-hoja]').forEach((h) => (h.hidden = h.dataset.hoja !== id));
    $$<HTMLButtonElement>('[data-pestana]').forEach((b) => {
      if (b.dataset.pestana === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // Citas y opiniones se cambian al momento, con sus propios botones: no pasan por «Guardar cambios».
    $('[data-guardar]').hidden = id === 'citas' || id === 'opiniones' || id === 'clave';
    history.replaceState(null, '', '#' + id);
  }
  $$<HTMLButtonElement>('[data-pestana]').forEach((b) => b.addEventListener('click', () => abre(b.dataset.pestana!)));

  function marca(cambio: boolean) {
    sucio = cambio;
    $('[data-guardar]').classList.toggle('sucio', cambio);
    $<HTMLButtonElement>('[data-guardar-btn]').disabled = !cambio;
    $<HTMLButtonElement>('[data-descartar]').disabled = !cambio;
    if (cambio) $('[data-estado]').textContent = 'Hay cambios sin guardar';
    else if ($('[data-estado]').textContent === 'Hay cambios sin guardar') $('[data-estado]').textContent = 'Sin cambios';
    $('[data-errores]').hidden = true;
  }

  function pintaTodo() {
    pintaCitas(); pintaServicios(); pintaLugares(); pintaFotos(); pintaHistoria(); pintaOpiniones(); pintaNegocio(); pintaReglas();
  }

  // Campo de texto o número ligado a una ruta de los datos.
  // tipo «precio»: número o vacío (vacío = null, «no se hace en ese lugar»).
  const campo = (etiqueta: string, ruta: string, opc: { tipo?: 'texto' | 'numero' | 'precio' | 'area'; ayuda?: string; ancho?: boolean } = {}) => {
    const v = leeRuta(n, ruta);
    const ayuda = opc.ayuda ? ` <small>${esc(opc.ayuda)}</small>` : '';
    const tipos = {
      numero: 'type="number" min="0" inputmode="numeric" data-tipo="numero"',
      precio: 'type="number" min="0" step="1000" inputmode="numeric" data-tipo="precio" placeholder="No se hace"',
      texto: 'type="text"',
    };
    const control = opc.tipo === 'area'
      ? `<textarea data-ruta="${ruta}" rows="3">${esc(v)}</textarea>`
      : `<input data-ruta="${ruta}" ${tipos[opc.tipo ?? 'texto']} value="${esc(v)}" />`;
    return `<label class="campo"${opc.ancho ? ' style="grid-column:1/-1"' : ''}><span>${esc(etiqueta)}${ayuda}</span>${control}</label>`;
  };
  const casilla = (etiqueta: string, ruta: string) =>
    `<label class="marca-check"><input type="checkbox" data-ruta="${ruta}" data-tipo="bool" ${leeRuta(n, ruta) ? 'checked' : ''} /> ${esc(etiqueta)}</label>`;

  // ---------- citas ----------
  function pintaCitas() {
    const caja = $('[data-citas]');
    if (!citas.length) {
      caja.innerHTML = `<p class="vacio-panel">Todavía no hay citas. ${MODO === 'ensayo' ? 'Haz una reserva de prueba en la web y aparecerá aquí.' : ''}</p>`;
      return;
    }
    const hoy = new Date().toISOString().slice(0, 10);
    const orden = [...citas].sort((a, b) => {
      const pa = a.dia < hoy, pb = b.dia < hoy;
      if (pa !== pb) return pa ? 1 : -1;
      return (a.dia + a.hora).localeCompare(b.dia + b.hora) * (pa ? -1 : 1);
    });
    const nombreServicio = (id: string) => n!.servicios.find((s) => s.id === id)?.nombre ?? id;
    const nombreLugar = (id: string) => n!.lugares.find((l) => l.id === id)?.corto ?? id;
    const fecha = (d: string) => new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00'));
    const hora = (h: number) => {
      const hh = Math.floor(h), mm = Math.round((h % 1) * 60);
      return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'a. m.' : 'p. m.'}`;
    };
    caja.innerHTML = `<table class="citas"><thead><tr><th>Cuándo</th><th>Cliente</th><th>Servicio</th><th>Lugar</th><th>Total</th><th>Autorización</th><th></th></tr></thead><tbody>${orden
      .map((c) => {
        const k = c.consentimiento;
        const cancelada = c.estado === 'cancelada';
        return `<tr class="${c.dia < hoy || cancelada ? 'pasada' : ''}">
          <td><strong>${esc(fecha(c.dia))}</strong><br />${esc(hora(c.hora))}, ${c.minutos} min${cancelada ? '<br /><span class="chip">Cancelada</span>' : ''}</td>
          <td><strong>${esc(c.cliente.nombre)}</strong><br /><a href="https://wa.me/57${esc(c.cliente.telefono)}" target="_blank" rel="noopener">${esc(c.cliente.telefono)}</a><br /><span class="serif">${esc(c.cliente.correo)}</span></td>
          <td>${esc([c.servicio, ...c.adicionales].map(nombreServicio).join(' + '))}${c.nota ? `<br /><span class="serif">«${esc(c.nota)}»</span>` : ''}</td>
          <td>${esc(nombreLugar(c.lugar))}${c.cliente.direccion ? `<br /><span class="serif">${esc(c.cliente.direccion)}</span>` : ''}</td>
          <td>${c.totalDesde ? 'Desde ' : ''}${pesos(c.total)}</td>
          <td>${k ? `<span class="chip si">v${esc(k.version)}</span><span class="chip ${k.novedades ? 'si' : ''}">${k.novedades ? 'Acepta promociones' : 'Sin promociones'}</span><br /><small>${esc(new Date(k.fecha).toLocaleString('es-CO'))}${k.ip ? ' · IP ' + esc(k.ip) : ''}</small>` : '<span class="chip">Sin constancia</span>'}</td>
          <td>${cancelada ? '' : `<button type="button" class="mini peligro" data-accion="cancelar-cita" data-id="${esc(c.id)}">${MODO === 'ensayo' ? 'Borrar' : 'Cancelar'}</button>`}</td>
        </tr>`;
      })
      .join('')}</tbody></table>`;
  }

  // ---------- servicios ----------
  function pintaServicios() {
    $('[data-servicios]').innerHTML = `<div class="lista-servicios">${n!.servicios
      .map((s: Servicio, i: number) => `
        <div class="tarjeta servicio ${s.adicional ? 'adicional' : ''}">
          <div class="stack">
            <div class="fila-campos">
              ${campo('Nombre', `servicios.${i}.nombre`)}
              ${campo('Qué incluye', `servicios.${i}.detalle`)}
              ${campo('Minutos', `servicios.${i}.minutos`, { tipo: 'numero' })}
            </div>
            <div class="fila-campos precios-lugar" role="group" aria-label="Precio de ${esc(s.nombre)} en cada lugar">
              ${n!.lugares.map((l) => campo(`Precio ${l.id === 'domicilio' ? 'a domicilio' : 'en ' + l.corto.toLowerCase()}`, `servicios.${i}.precios.${l.id}`, { tipo: 'precio' })).join('')}
            </div>
            <div class="botones">
              ${casilla('Precio base («desde»): el final puede variar', `servicios.${i}.desde`)}
              ${casilla('Adicional: se suma a otro servicio', `servicios.${i}.adicional`)}
            </div>
          </div>
          <div class="servicio-acciones">
            <button type="button" class="mini" data-accion="subir-servicio" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(s.nombre)}">Subir</button>
            <button type="button" class="mini" data-accion="bajar-servicio" data-i="${i}" ${i === n!.servicios.length - 1 ? 'disabled' : ''} aria-label="Bajar ${esc(s.nombre)}">Bajar</button>
            <button type="button" class="mini peligro" data-accion="quitar-servicio" data-i="${i}">Quitar</button>
          </div>
        </div>`)
      .join('')}</div>`;
  }

  // ---------- lugares y horarios ----------
  function pintaLugares() {
    $('[data-lugares]').innerHTML = n!.lugares
      .map((l: Lugar, i: number) => {
        const p = `lugares.${i}`;
        const filas = ORDEN.map((d) => {
          const r = l.horario[String(d)];
          return `<div class="horario-fila">
            <label class="marca-check"><input type="checkbox" data-horario="${i}" data-dia="${d}" data-parte="activo" ${r ? 'checked' : ''} /> ${DIAS[d]}</label>
            <input type="time" step="1800" aria-label="${DIAS[d]}: abre" data-horario="${i}" data-dia="${d}" data-parte="abre" value="${r ? aHora(r[0]) : '09:00'}" ${r ? '' : 'disabled'} />
            <input type="time" step="1800" aria-label="${DIAS[d]}: cierra" data-horario="${i}" data-dia="${d}" data-parte="cierra" value="${r ? aHora(r[1]) : '18:00'}" ${r ? '' : 'disabled'} />
          </div>`;
        }).join('');
        const esDomicilio = l.id === 'domicilio';
        return `<article class="tarjeta ${l.activo ? '' : 'apagado'}">
          <div class="lugar-cabeza"><h2>${esc(l.nombre)}</h2>${casilla('Ofrecer este lugar', `${p}.activo`)}</div>
          <div class="lugar-cuerpo">
            <div class="stack">
              <div class="fila-campos">
                ${campo('Nombre en la web', `${p}.nombre`)}
                ${campo('Nombre corto', `${p}.corto`)}
              </div>
              ${campo(esDomicilio ? 'Lo que se ve en la web' : 'Lo que se ve en la web (barrio o nombre del sitio)', `${p}.donde`)}
              ${esDomicilio ? '' : campo('Dirección exacta', `${p}.direccion`, { ayuda: 'Le llega al cliente al confirmar la cita.' })}
              ${esDomicilio ? '' : casilla('Mostrar la dirección exacta en la web', `${p}.mostrarDireccion`)}
              ${campo('Nota', `${p}.nota`, { tipo: 'area' })}
              ${esDomicilio ? `<div class="fila-campos">${campo('Recargo (COP)', `${p}.recargo`, { tipo: 'numero' })}${campo('Zonas que cubre', `${p}.zonas`)}</div>` : ''}
            </div>
            <div class="horario" role="group" aria-label="Horario de ${esc(l.nombre)}">
              <p class="campo"><span>Horario</span></p>
              ${filas}
            </div>
          </div>
        </article>`;
      })
      .join('');
  }

  // ---------- fotos ----------
  function pintaFotos() {
    const f = n!.fotos;
    const permiso = `Hola, soy ${n!.marca.barbero} de Red Style. ¿Me autorizas a publicar fotos de tu corte, en las que se puede ver tu cara, en la web de Red Style y en mi Instagram? No hay pago de por medio y puedes pedirme que las quite cuando quieras. Si estás de acuerdo, respóndeme «Sí, autorizo».`;
    $('[data-fotos]').innerHTML = `
      <div class="tarjeta fotos-barbero">
        <div class="marco">${f.barbero ? `<img src="${esc(f.barbero)}" alt="Foto de ${esc(n!.marca.barbero)}" />` : 'Sin foto. En la web se ve el logo.'}</div>
        <div class="stack">
          <h2 class="campo"><span>Foto de ${esc(n!.marca.barbero)}</span></h2>
          <p class="serif">Sale en la sección Historia. Mejor vertical, trabajando o en el estudio.</p>
          <div class="botones">
            <label class="boton boton-rojo subir">${f.barbero ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/jpeg,image/png,image/webp" data-subir="barbero" /></label>
            ${f.barbero ? '<button type="button" class="mini peligro" data-accion="quitar-barbero">Quitar</button>' : ''}
          </div>
        </div>
      </div>
      <div class="tarjeta">
        <div class="lugar-cabeza">
          <h2>Fotos de clientes</h2>
          <label class="boton boton-linea subir">Subir fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-subir="clientes" /></label>
        </div>
        <p class="serif">Una foto en la que se ve la cara es un dato sensible: antes de marcarla como autorizada, pídele permiso al cliente por escrito y guarda su respuesta. Nunca publiques fotos de menores.</p>
        <div class="permiso">${esc(permiso)}<div class="botones" style="margin-top:10px"><button type="button" class="mini" data-accion="copiar-permiso">Copiar mensaje para WhatsApp</button></div></div>
        <div class="galeria">${f.clientes.length ? f.clientes
          .map((c: FotoCliente, i: number) => `
            <div class="foto-cliente ${c.autorizada ? '' : 'sin-permiso'}">
              <img src="${esc(c.url)}" alt="${esc(c.pie || 'Foto de cliente')}" />
              <span class="estado-foto ${c.autorizada ? 'si' : 'no'}">${c.autorizada ? 'Se ve en la web' : 'No se ve en la web'}</span>
              ${casilla('El cliente autorizó publicarla', `fotos.clientes.${i}.autorizada`)}
              ${campo('Pie de foto', `fotos.clientes.${i}.pie`)}
              <button type="button" class="mini peligro" data-accion="quitar-foto" data-i="${i}">Quitar</button>
            </div>`)
          .join('') : '<p class="serif">Todavía no hay fotos de clientes.</p>'}</div>
      </div>`;
  }

  // ---------- historia ----------
  function pintaHistoria() {
    const h = n!.historia;
    $('[data-historia]').innerHTML = `
      <div class="tarjeta stack">
        <h2 class="campo"><span>Párrafos</span></h2>
        ${h.parrafos.map((_, i) => `<div class="stack">${campo(`Párrafo ${i + 1}`, `historia.parrafos.${i}`, { tipo: 'area' })}<button type="button" class="mini peligro" style="justify-self:start" data-accion="quitar-parrafo" data-i="${i}">Quitar párrafo</button></div>`).join('')}
        <button type="button" class="boton boton-linea" style="justify-self:start" data-accion="agregar-parrafo">Agregar párrafo</button>
      </div>
      <div class="tarjeta stack" style="margin-top:14px">
        <h2 class="campo"><span>Cómo trabaja (tres frases cortas)</span></h2>
        ${h.puntos.map((_, i) => `<div class="fila-campos">${campo('Título', `historia.puntos.${i}.titulo`)}${campo('Texto', `historia.puntos.${i}.texto`)}</div>`).join('')}
      </div>`;
  }

  // ---------- opiniones ----------
  // Las dejan los clientes en /opiniones. Aquí se publican, se rechazan o se borran, al momento.
  const VISIBLES = 4; // las que caben en la página de opiniones
  function pintaOpiniones() {
    const fecha = (iso: string) => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
    const grupo = (estado: OpinionRecibida['estado']) => opiniones.filter((o) => o.estado === estado);
    const pendientes = grupo('pendiente'), publicadas = grupo('publicada'), rechazadas = grupo('rechazada');
    // la web muestra las publicadas más recientes primero, como negocio_publico()
    publicadas.sort((a, b) => (b.revisada ?? b.creada).localeCompare(a.revisada ?? a.creada));
    const tarjeta = (o: OpinionRecibida, i = -1) => {
      const botones = {
        pendiente: `<button type="button" class="boton boton-rojo chico" data-accion="publicar-opinion" data-id="${esc(o.id)}">Publicar</button>
                    <button type="button" class="mini" data-accion="rechazar-opinion" data-id="${esc(o.id)}">Rechazar</button>`,
        publicada: `<button type="button" class="mini" data-accion="rechazar-opinion" data-id="${esc(o.id)}">Quitar de la web</button>`,
        rechazada: `<button type="button" class="mini" data-accion="publicar-opinion" data-id="${esc(o.id)}">Publicar</button>`,
      }[o.estado];
      const enWeb = o.estado === 'publicada' ? (i < VISIBLES ? '<span class="estado-foto si">Se ve en la web</span>' : `<span class="estado-foto no">Publicada, pero solo caben ${VISIBLES}</span>`) : '';
      const responder = o.correo
        ? `<a href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(o.correo)}&su=${encodeURIComponent('Tu opinión en Red Style')}" target="_blank" rel="noopener">${esc(o.correo)}</a>`
        : '<span>Sin correo</span>';
      return `<article class="tarjeta opinion-recibida ${o.estado}">
        <p class="opinion-cabeza"><strong>${esc(o.nombre)}</strong>${o.servicio ? ` · ${esc(o.servicio)}` : ''} · <span>${esc(fecha(o.creada))}</span> ${enWeb}</p>
        <blockquote class="serif">«${esc(o.texto)}»</blockquote>
        <p class="opinion-correo">${responder}</p>
        <div class="botones">${botones}<button type="button" class="mini peligro" data-accion="borrar-opinion" data-id="${esc(o.id)}">Borrar</button></div>
      </article>`;
    };
    const seccion = (titulo: string, nota: string, lista: OpinionRecibida[], vacio: string, conOrden = false) => `
      <h2 class="opiniones-titulo">${titulo} <span>${lista.length}</span></h2>
      ${nota ? `<p class="serif opiniones-nota">${nota}</p>` : ''}
      <div class="lista-servicios">${lista.length ? lista.map((o, i) => tarjeta(o, conOrden ? i : -1)).join('') : `<p class="vacio-panel">${vacio}</p>`}</div>`;
    $('[data-opiniones]').innerHTML =
      seccion('Por revisar', 'Publica solo opiniones de clientes reales. Si alguien pide que se quite la suya, bórrala.', pendientes, 'No hay opiniones nuevas.') +
      seccion('Publicadas', `En la web salen las ${VISIBLES} más recientes.`, publicadas, 'Todavía no hay ninguna publicada.', true) +
      (rechazadas.length ? seccion('Rechazadas', 'Se borran solas a los 30 días.', rechazadas, '') : '');
    const boton = $$<HTMLButtonElement>('[data-pestana="opiniones"]')[0];
    if (boton) boton.textContent = pendientes.length ? `Opiniones (${pendientes.length})` : 'Opiniones';
  }

  // ---------- contacto y empresa ----------
  function pintaNegocio() {
    $('[data-negocio]').innerHTML = `
      <div class="tarjeta stack">
        <h2 class="campo"><span>Contacto en la web</span></h2>
        <div class="fila-campos">
          ${campo('Nombre del barbero', 'marca.barbero')}
          ${campo('Ciudad', 'marca.ciudad')}
          ${campo('WhatsApp', 'marca.whatsapp', { ayuda: 'Con indicativo, sin + ni espacios: 573001234567' })}
          ${campo('Instagram', 'marca.instagram', { ayuda: 'Sin @' })}
          ${campo('Correo', 'marca.correo')}
        </div>
      </div>
      <div class="tarjeta stack" style="margin-top:14px">
        <h2 class="campo"><span>Responsable de los datos (empresa)</span></h2>
        <p class="serif">Aparece en la Política de tratamiento de datos, en los Términos y en Contacto. La ley pide identificar a quien trata los datos.</p>
        <div class="fila-campos">
          ${campo('Nombre completo', 'responsable.nombre')}
          ${campo('Tipo de documento', 'responsable.tipoDocumento')}
          ${campo('Número de documento', 'responsable.documento')}
          ${campo('NIT', 'responsable.nit', { ayuda: 'Si tiene' })}
          ${campo('Dirección para notificaciones', 'responsable.direccion')}
          ${campo('Correo para datos personales', 'responsable.correo')}
          ${campo('Teléfono', 'responsable.telefono')}
        </div>
      </div>`;
  }

  // ---------- reglas ----------
  function pintaReglas() {
    $('[data-reglas]').innerHTML = `
      <div class="tarjeta">
        <div class="fila-campos">
          ${campo('Cancelar sin costo hasta (horas antes)', 'reglas.horasCancelacion', { tipo: 'numero' })}
          ${campo('Tolerancia en barbería y estudio (minutos)', 'reglas.minutosTolerancia', { tipo: 'numero' })}
          ${campo('Tolerancia a domicilio (minutos antes o después)', 'reglas.ventanaDomicilio', { tipo: 'numero' })}
          ${campo('Reservar con al menos (horas de anticipación)', 'reglas.horasMargen', { tipo: 'numero' })}
          ${campo('Días que se pueden reservar', 'reglas.diasVisibles', { tipo: 'numero' })}
          ${campo('Cada cuánto empieza una cita (minutos)', 'reglas.intervaloMinutos', { tipo: 'numero' })}
          ${campo('Formas de pago', 'reglas.pago', { ayuda: 'Se lee «Pagas al terminar, en …»' })}
        </div>
      </div>`;
  }

  // ---------- edición ----------
  document.addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (!n || !t.dataset.ruta) return;
    const v = t.dataset.tipo === 'numero' ? Number(t.value)
      : t.dataset.tipo === 'precio' ? (t.value.trim() === '' ? null : Number(t.value))
      : t.dataset.tipo === 'bool' ? t.checked : t.value;
    ponRuta(n, t.dataset.ruta, v);
    marca(true);
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (!n) return;
    if (t.dataset.tipo === 'bool') {
      ponRuta(n, t.dataset.ruta!, t.checked);
      marca(true);
      if (/^(servicios|lugares|fotos)\./.test(t.dataset.ruta!)) {
        if (t.dataset.ruta!.startsWith('servicios')) pintaServicios();
        if (t.dataset.ruta!.startsWith('lugares')) { pintaLugares(); pintaServicios(); } // los precios van por lugar
        if (t.dataset.ruta!.startsWith('fotos')) pintaFotos();
      }
    }
    if (t.dataset.horario !== undefined) {
      const l = n.lugares[Number(t.dataset.horario)];
      const d = t.dataset.dia!;
      const fila = t.closest('.horario-fila')!;
      const [abre, cierra] = [...fila.querySelectorAll<HTMLInputElement>('input[type="time"]')];
      if (t.dataset.parte === 'activo') { abre.disabled = cierra.disabled = !t.checked; }
      if ((fila.querySelector('[data-parte="activo"]') as HTMLInputElement).checked) l.horario[d] = [deHora(abre.value), deHora(cierra.value)];
      else delete l.horario[d];
      marca(true);
    }
    if (t.dataset.subir) void sube(t);
  });

  async function sube(input: HTMLInputElement) {
    const archivos = [...(input.files ?? [])];
    if (!archivos.length || !n) return;
    $('[data-estado]').textContent = 'Subiendo foto…';
    try {
      for (const a of archivos) {
        const url = await subeFoto(await reduce(a));
        if (input.dataset.subir === 'barbero') {
          if (n.fotos.barbero) porBorrar.push(n.fotos.barbero);
          n.fotos.barbero = url;
        } else {
          n.fotos.clientes.push({ url, pie: '', autorizada: false, fecha: new Date().toISOString().slice(0, 10) });
        }
      }
      pintaFotos();
      marca(true);
    } catch (e) {
      $('[data-estado]').textContent = 'No se pudo subir: ' + (e as Error).message;
    }
  }

  document.addEventListener('click', async (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-accion]');
    if (!b || !n) return;
    const i = Number(b.dataset.i);
    const s = n.servicios;
    switch (b.dataset.accion) {
      case 'agregar-servicio':
        s.push({ id: '', nombre: 'Servicio nuevo', detalle: '', minutos: 30, precios: { barberia: null, estudio: null, domicilio: null }, desde: false, adicional: false });
        pintaServicios(); marca(true);
        $$<HTMLInputElement>('[data-ruta$=".nombre"]').filter((x) => x.dataset.ruta === `servicios.${s.length - 1}.nombre`)[0]?.select();
        return;
      case 'quitar-servicio':
        if (!confirm(`¿Quitar «${s[i].nombre}»? Las citas ya reservadas no cambian.`)) return;
        s.splice(i, 1); pintaServicios(); marca(true); return;
      case 'subir-servicio': [s[i - 1], s[i]] = [s[i], s[i - 1]]; pintaServicios(); marca(true); return;
      case 'bajar-servicio': [s[i + 1], s[i]] = [s[i], s[i + 1]]; pintaServicios(); marca(true); return;
      case 'quitar-barbero':
        porBorrar.push(n.fotos.barbero); n.fotos.barbero = ''; pintaFotos(); marca(true); return;
      case 'quitar-foto':
        porBorrar.push(n.fotos.clientes[i].url); n.fotos.clientes.splice(i, 1); pintaFotos(); marca(true); return;
      case 'copiar-permiso':
        try {
          await navigator.clipboard.writeText(b.closest('.permiso')!.firstChild!.textContent ?? '');
          b.textContent = 'Copiado';
        } catch { b.textContent = 'Cópialo a mano'; }
        return;
      case 'agregar-parrafo': n.historia.parrafos.push(''); pintaHistoria(); marca(true); return;
      case 'quitar-parrafo': n.historia.parrafos.splice(i, 1); pintaHistoria(); marca(true); return;
      case 'publicar-opinion':
      case 'rechazar-opinion':
      case 'borrar-opinion': {
        const accion = b.dataset.accion;
        if (accion === 'borrar-opinion' && !confirm('¿Borrar esta opinión para siempre?')) return;
        b.disabled = true;
        try {
          if (accion === 'borrar-opinion') await borraOpinion(b.dataset.id!);
          else await revisaOpinion(b.dataset.id!, accion === 'publicar-opinion' ? 'publicada' : 'rechazada');
          opiniones = await leeOpiniones();
          pintaOpiniones();
          const web = MODO === 'ensayo' ? 'La web ya lo muestra.' : 'La web se actualiza en un par de minutos.';
          $('[data-estado]').textContent = { 'publicar-opinion': 'Publicada. ', 'rechazar-opinion': 'Quitada de la web. ', 'borrar-opinion': 'Borrada. ' }[accion]! + web;
        } catch (e) { alert((e as Error).message); b.disabled = false; }
        return;
      }
      case 'cancelar-cita':
        if (!confirm(MODO === 'ensayo' ? '¿Borrar esta cita de prueba?' : '¿Cancelar esta cita? Avísale al cliente por WhatsApp.')) return;
        try {
          await cancelaCita(b.dataset.id!);
          citas = await leeCitas();
          pintaCitas();
        } catch (e) { alert((e as Error).message); }
        return;
    }
  });

  // ---------- validar y guardar ----------
  function errores(): string[] {
    const e: string[] = [];
    const ids = new Set<string>();
    n!.servicios.forEach((s, i) => {
      if (!s.nombre.trim()) e.push(`El servicio ${i + 1} no tiene nombre.`);
      if (!(s.minutos > 0)) e.push(`«${s.nombre}»: los minutos deben ser más que 0.`);
      const precios = Object.entries(s.precios ?? {}) as [LugarId, number | null][];
      if (precios.some(([, p]) => p !== null && !(p >= 0))) e.push(`«${s.nombre}»: hay un precio que no es válido.`);
      if (!precios.some(([id, p]) => p !== null && n!.lugares.some((l) => l.id === id && l.activo))) {
        e.push(`«${s.nombre}»: ponle precio en al menos un lugar activo (vacío = no se hace ahí).`);
      }
      if (!s.id) s.id = slug(s.nombre);
      let id = s.id, k = 2;
      while (ids.has(id)) id = `${s.id}-${k++}`;
      s.id = id; ids.add(id);
    });
    if (!n!.servicios.some((s) => !s.adicional)) e.push('Tiene que haber al menos un servicio que no sea adicional.');
    n!.lugares.forEach((l) => {
      for (const [d, r] of Object.entries(l.horario)) if (r[1] <= r[0]) e.push(`${l.nombre}, ${DIAS[Number(d)]}: la hora de cierre debe ser después de la de apertura.`);
    });
    if (!n!.lugares.some((l) => l.activo)) e.push('Tiene que haber al menos un lugar activo.');
    if (!/^57\d{10}$/.test(n!.marca.whatsapp)) e.push('El WhatsApp debe ir con indicativo y sin espacios, como 573001234567.');
    n!.marca.instagram = n!.marca.instagram.trim().replace(/^@/, '');
    if (n!.marca.instagram && !/^[\w.]{1,30}$/.test(n!.marca.instagram)) e.push('El usuario de Instagram solo lleva letras, números, puntos y guiones bajos.');
    return e;
  }

  $('[data-guardar-btn]').addEventListener('click', async () => {
    const lista = errores();
    const caja = $('[data-errores]');
    if (lista.length) {
      caja.innerHTML = lista.map((x) => `<li>${esc(x)}</li>`).join('');
      caja.hidden = false;
      $('[data-estado]').textContent = 'Revisa esto antes de guardar:';
      return;
    }
    const btn = $<HTMLButtonElement>('[data-guardar-btn]');
    btn.disabled = true;
    $('[data-estado]').textContent = 'Guardando…';
    try {
      await guardaNegocio(n!);
      for (const u of porBorrar) await borraFoto(u).catch(() => {});
      porBorrar = [];
      original = copia(n!);
      const aviso = MODO === 'ensayo' ? 'Guardado. La web ya muestra los cambios.' : 'Guardado. La web se actualiza en un par de minutos.';
      try { sessionStorage.setItem(CLAVE_AVISO, aviso); } catch { /* nada */ }
      marca(false);
      $('[data-estado]').textContent = aviso;
    } catch (e) {
      $('[data-estado]').textContent = 'No se pudo guardar: ' + (e as Error).message;
      btn.disabled = false;
    }
  });

  $('[data-descartar]').addEventListener('click', () => {
    if (!original) return;
    n = copia(original);
    porBorrar = [];
    pintaTodo();
    marca(false);
    $('[data-estado]').textContent = 'Cambios descartados';
  });

  window.addEventListener('beforeunload', (ev) => { if (sucio) ev.preventDefault(); });

  void entra();
}
