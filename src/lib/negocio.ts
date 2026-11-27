// Datos del negocio: servicios, precios, lugares, horarios, fotos y contacto.
//   ensayo -> src/data/negocio.json, que edita el panel local.
//   real   -> Supabase (negocio_publico, sin las direcciones privadas), leído al compilar. Si Supabase no
//             responde, la web se compila con el JSON local para no quedarse sin publicar.
// SOLO PARA EL SERVIDOR: usa await de nivel superior. El navegador recibe lo que necesita por islas de datos.
import local from '../data/negocio.json';
import { MODO, SUPABASE } from './conexion';

async function cargar(): Promise<unknown> {
  if (MODO !== 'real') return local;
  try {
    const r = await fetch(`${SUPABASE.url}/rest/v1/rpc/negocio_publico`, { headers: { apikey: SUPABASE.clave } });
    if (!r.ok) throw new Error(`Supabase respondió ${r.status}`);
    const d = await r.json();
    if (!d || !Array.isArray(d.servicios) || !Array.isArray(d.lugares)) throw new Error('el negocio está vacío');
    return d;
  } catch (e) {
    console.warn(`[negocio] Uso src/data/negocio.json porque no pude leer Supabase: ${(e as Error).message}`);
    return local;
  }
}
// Antes de los precios por lugar cada servicio tenía un solo `precio`. Si llega así (Supabase sin la migración
// de precios, o un JSON viejo), ese precio vale para todos los lugares.
function normaliza(d: any) {
  for (const s of d?.servicios ?? []) {
    if (!s.precios) {
      const p = typeof s.precio === 'number' ? s.precio : null;
      s.precios = { barberia: p, estudio: p, domicilio: p };
    }
    delete s.precio;
  }
  return d;
}
const datos = normaliza(structuredClone(await cargar()));

export type LugarId = 'barberia' | 'estudio' | 'domicilio';

/** Precio en pesos colombianos en cada lugar. null = ese servicio no se hace en ese lugar. */
export type Precios = Record<LugarId, number | null>;

export type Servicio = {
  id: string;
  nombre: string;
  detalle: string;
  minutos: number;
  precios: Precios; // el recargo del domicilio va aparte, en el lugar
  desde: boolean; // precio base: el final depende (por ejemplo, del largo del cabello)
  adicional: boolean; // se suma a otro servicio, no se reserva solo
};

export type Lugar = {
  id: LugarId;
  activo: boolean;
  nombre: string;
  corto: string;
  donde: string; // lo que se ve en la web
  direccion: string; // dirección exacta: va en la confirmación (y en la web si mostrarDireccion)
  mostrarDireccion: boolean;
  nota: string;
  recargo: number;
  zonas: string;
  // horario por día de la semana ("0" = domingo): [abre, cierra] en horas decimales
  horario: Record<string, [number, number]>;
};

export type FotoCliente = { url: string; pie: string; autorizada: boolean; fecha: string };
/**
 * Opinión publicada. Los clientes la dejan en /opiniones y el admin la publica desde el panel. En real la entrega
 * negocio_publico() desde la tabla de opiniones, sin el correo; en ensayo la escribe el servidor local en el JSON.
 */
export type Opinion = { texto: string; autor: string; servicio: string };

export type Negocio = {
  marca: { nombre: string; barbero: string; ciudad: string; whatsapp: string; instagram: string; correo: string };
  responsable: { nombre: string; tipoDocumento: string; documento: string; nit: string; direccion: string; correo: string; telefono: string };
  servicios: Servicio[];
  lugares: Lugar[];
  reglas: {
    horasCancelacion: number;
    minutosTolerancia: number; // barbería y estudio
    ventanaDomicilio: number; // a domicilio: minutos antes o después de la hora reservada
    horasMargen: number;
    diasVisibles: number;
    intervaloMinutos: number;
    pago: string;
  };
  fotos: { barbero: string; clientes: FotoCliente[] };
  historia: { parrafos: string[]; puntos: { titulo: string; texto: string }[] };
  opiniones?: Opinion[]; // solo lectura: las publicadas
};

export const NEGOCIO = datos as unknown as Negocio;
export const MARCA = NEGOCIO.marca;
export const RESPONSABLE = NEGOCIO.responsable;
export const SERVICIOS = NEGOCIO.servicios;
export const LUGARES = NEGOCIO.lugares.filter((l) => l.activo);
export const REGLAS = NEGOCIO.reglas;
export const FOTOS = NEGOCIO.fotos;
export const HISTORIA = NEGOCIO.historia;
/** Solo las fotos de clientes con autorización expresa se pueden publicar. */
export const FOTOS_PUBLICAS = NEGOCIO.fotos.clientes.filter((f) => f.autorizada && f.url);
/** Opiniones publicadas, la más reciente primero. */
export const OPINIONES = (NEGOCIO.opiniones ?? []).filter((o) => o.texto?.trim());

export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0];

export const hora12 = (h: number, conCeros = false) => {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  const min = mm || conCeros ? ':' + String(mm).padStart(2, '0') : '';
  return `${((hh + 11) % 12) + 1}${min} ${hh < 12 ? 'a. m.' : 'p. m.'}`;
};

// Agrupa días seguidos con el mismo horario: "martes a jueves" / "9 a. m. a 7 p. m."
export function horarioAgrupado(l: Lugar) {
  const grupos: { desde: number; hasta: number; rango: [number, number] }[] = [];
  for (const d of ORDEN_SEMANA) {
    const r = l.horario[String(d)];
    if (!r) continue;
    const ult = grupos[grupos.length - 1];
    const seguido = ult && ORDEN_SEMANA.indexOf(d) === ORDEN_SEMANA.indexOf(ult.hasta) + 1;
    if (seguido && ult.rango[0] === r[0] && ult.rango[1] === r[1]) ult.hasta = d;
    else grupos.push({ desde: d, hasta: d, rango: r });
  }
  return grupos.map((g) => ({
    dias: g.desde === g.hasta ? DIAS[g.desde] : `${DIAS[g.desde]} a ${DIAS[g.hasta]}`,
    horas: `${hora12(g.rango[0])} a ${hora12(g.rango[1])}`,
  }));
}

/** Lo que se muestra de un lugar: su dirección exacta solo si el admin lo permite. */
export const dondeVisible = (l: Lugar) => (l.mostrarDireccion && l.direccion ? l.direccion : l.donde);

export const pesos = (n: number) => '$' + n.toLocaleString('es-CO', { maximumFractionDigits: 0 });
/** Precio de un servicio en un lugar, o null si ahí no se hace. */
export const precioEn = (s: Pick<Servicio, 'precios'>, lugar: LugarId): number | null => s.precios?.[lugar] ?? null;
export const precioTexto = (s: Pick<Servicio, 'precios' | 'desde'>, lugar: LugarId) => {
  const p = precioEn(s, lugar);
  return p === null ? '' : (s.desde ? 'Desde ' : '') + pesos(p);
};
/** «en la barbería», «en el estudio», «a domicilio». */
export const enLugar = (id: LugarId) => ({ barberia: 'en la barbería', estudio: 'en el estudio', domicilio: 'a domicilio' })[id];

/**
 * Lo que necesita el navegador para reservar, sin nada privado: la dirección exacta de un lugar solo va si el
 * admin decidió mostrarla. La de los demás la devuelve el servidor al confirmar la cita.
 */
export const datosReserva = () => ({
  servicios: SERVICIOS,
  lugares: LUGARES.map(({ direccion, ...l }) => ({ ...l, direccion: l.mostrarDireccion ? direccion : '' })),
  reglas: REGLAS,
  marca: { barbero: MARCA.barbero, whatsapp: MARCA.whatsapp },
});
export type DatosReserva = ReturnType<typeof datosReserva>;

export const enlaceWhatsapp = (texto = '') =>
  `https://wa.me/${MARCA.whatsapp}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;

/** Enlace para escribir un correo desde Gmail en una pestaña nueva (como en MusicMafia). */
export const gmail = (para: string, asunto = '') =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(para)}${asunto ? '&su=' + encodeURIComponent(asunto) : ''}`;

export const SECCIONES = [
  { href: '/servicios', texto: 'Servicios', icono: 'servicios' },
  { href: '/historia', texto: 'Historia', icono: 'historia' },
  { href: '/reservar', texto: 'Reservar', icono: 'reservar' },
  { href: '/opiniones', texto: 'Opiniones', icono: 'opiniones' },
  { href: '/contacto', texto: 'Contacto', icono: 'contacto' },
] as const;
