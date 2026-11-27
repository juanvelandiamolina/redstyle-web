// Única puerta del navegador hacia los datos. Tiene dos versiones con la misma forma:
//   ensayo -> /__ensayo del servidor local (`npm run dev`), sin Supabase
//   real   -> Supabase: datos, fotos y la cuenta del admin (la web publicada)
// Los clientes no tienen cuenta: reservan y opinan con sus datos. Solo el admin entra, con correo y contraseña.
// El panel y la reserva solo hablan con este archivo. Las reglas de verdad (precios, horarios, permisos)
// están en la base de datos (su esquema no forma parte de este repositorio): aquí solo se piden cosas y se traducen los errores.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Negocio } from '../lib/negocio';
import { MODO, SUPABASE } from '../lib/conexion';

export { MODO };

export type Consentimiento = {
  version: string;
  terminos: boolean;
  datos: boolean;
  novedades: boolean;
  fecha: string;
  ip?: string;
};

export type Cita = {
  id?: string;
  creada?: string;
  estado?: 'reservada' | 'cancelada';
  servicio: string;
  adicionales: string[];
  lugar: string;
  dia: string; // AAAA-MM-DD, hora de Bogotá
  hora: number; // horas decimales
  minutos: number;
  total: number;
  totalDesde?: boolean; // el precio es base (por ejemplo, tratamientos según el largo del cabello)
  cliente: { nombre: string; correo: string; telefono: string; direccion?: string };
  nota: string;
  /** Trampa para robots: una persona lo deja vacío. */
  sitio?: string;
  consentimiento: Consentimiento | null;
  /** La devuelve el servidor al reservar: dirección exacta del lugar (también la del estudio). */
  direccionLugar?: string;
};

/** Lo que manda quien deja una opinión. `sitio` es la trampa para robots: una persona lo deja vacío. */
export type OpinionNueva = {
  nombre: string;
  correo: string;
  servicio: string;
  texto: string;
  sitio: string;
  acepta: { version: string; publicar: boolean; datos: boolean };
};

/** Una opinión tal como la ve el admin. */
export type OpinionRecibida = {
  id: string;
  nombre: string;
  correo: string;
  servicio: string;
  texto: string;
  estado: 'pendiente' | 'publicada' | 'rechazada';
  creada: string;
  revisada: string | null;
};

/** Una hora tomada, sin saber de quién. */
export type Ocupada = { dia: string; hora: number; minutos: number; domicilio: boolean };

export type Cuenta = { nombre: string; correo: string };

// ---------- utilidades ----------
const HORA_BOGOTA = -5 * 3600_000; // UTC-5 todo el año
const aBogota = (iso: string) => {
  const b = new Date(new Date(iso).getTime() + HORA_BOGOTA);
  return { dia: b.toISOString().slice(0, 10), hora: b.getUTCHours() + b.getUTCMinutes() / 60 };
};
const minutosEntre = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);

const TRADUCCIONES: [RegExp, string][] = [
  [/Failed to fetch|NetworkError|Load failed/i, 'Sin conexión. Revisa tu internet y vuelve a probar.'],
  [/Invalid login credentials/i, 'Correo o contraseña incorrectos.'],
  [/Email not confirmed/i, 'Ese correo no está confirmado. En Supabase, crea el usuario con «Auto Confirm User».'],
  [/Password should be at least|weak.?password/i, 'La contraseña es muy corta o muy fácil: usa al menos 8 caracteres.'],
  [/should be different from the old password/i, 'La contraseña nueva tiene que ser distinta de la anterior.'],
  [/rate limit|too many requests/i, 'Demasiados intentos. Espera un momento y vuelve a probar.'],
  [/JWT|session.*(missing|expired|not found)|not authenticated/i, 'Tu sesión venció. Entra de nuevo.'],
  [/permission denied|row-level security/i, 'No tienes permiso para hacer esto.'],
  [/Payload too large|exceeded the maximum allowed size/i, 'La foto es muy pesada (máximo 8 MB).'],
  [/mime type|invalid.*type/i, 'Solo se aceptan fotos JPG, PNG o WebP.'],
];
function traduce(e: unknown): Error {
  const m = (e as { message?: string })?.message ?? String(e);
  for (const [re, texto] of TRADUCCIONES) if (re.test(m)) return new Error(texto);
  return new Error(m); // los avisos de la base de datos ya vienen en español
}
function exige<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw traduce(r.error);
  return r.data;
}

// ---------- Supabase (solo se carga en modo real) ----------
let clientePromesa: Promise<SupabaseClient> | null = null;
function cliente(): Promise<SupabaseClient> {
  clientePromesa ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE.url, SUPABASE.clave, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    }),
  );
  return clientePromesa;
}

// ---------- ensayo ----------
async function pide<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const r = await fetch('/__ensayo' + ruta, opciones);
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error ?? `Error ${r.status}`);
  return datos as T;
}

// ---------- negocio (solo admin) ----------
export async function leeNegocio(): Promise<Negocio> {
  if (MODO === 'ensayo') return pide<Negocio>('/negocio');
  const sb = await cliente();
  return exige(await sb.rpc('leer_negocio')) as Negocio;
}

export async function guardaNegocio(n: Negocio): Promise<void> {
  if (MODO === 'ensayo') {
    await pide('/negocio', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(n) });
    return;
  }
  const sb = await cliente();
  exige(await sb.rpc('guardar_negocio', { p_datos: n }));
}

// ---------- fotos (solo admin) ----------
const CUBO = 'fotos';
const RUTA_PUBLICA = `/storage/v1/object/public/${CUBO}/`;

export async function subeFoto(archivo: Blob): Promise<string> {
  if (MODO === 'ensayo') {
    const r = await pide<{ url: string }>('/foto', { method: 'POST', headers: { 'content-type': archivo.type }, body: archivo });
    return r.url;
  }
  const sb = await cliente();
  const ext = archivo.type === 'image/png' ? 'png' : archivo.type === 'image/jpeg' ? 'jpg' : 'webp';
  const ruta = `${crypto.randomUUID()}.${ext}`;
  exige(await sb.storage.from(CUBO).upload(ruta, archivo, { contentType: archivo.type, cacheControl: '31536000' }));
  return sb.storage.from(CUBO).getPublicUrl(ruta).data.publicUrl;
}

export async function borraFoto(url: string): Promise<void> {
  if (MODO === 'ensayo') {
    if (url.startsWith('/subidas/')) await pide('/foto?url=' + encodeURIComponent(url), { method: 'DELETE' });
    return;
  }
  const i = url.indexOf(RUTA_PUBLICA);
  if (i < 0) return; // fotos de ensayo u otras direcciones: no son de este cubo
  const sb = await cliente();
  exige(await sb.storage.from(CUBO).remove([decodeURIComponent(url.slice(i + RUTA_PUBLICA.length))]));
}

// ---------- citas ----------
type FilaCita = {
  id: string; usuario: string | null; correo: string; nombre: string; telefono: string; servicio: string;
  adicionales: string[]; lugar: string; inicio: string; fin: string; total: number; total_desde: boolean;
  direccion: string | null; nota: string; estado: 'reservada' | 'cancelada'; creada: string;
};
type FilaAceptacion = {
  usuario: string | null; cita: string | null; casilla: string; aceptada: boolean; version: string; fecha: string; ip: string | null;
};

/** Todas las citas, con su constancia de autorización (solo admin). */
export async function leeCitas(): Promise<Cita[]> {
  if (MODO === 'ensayo') return pide<Cita[]>('/citas').catch(() => []);
  const sb = await cliente();
  const filas = exige(await sb.from('citas').select('*').order('inicio', { ascending: true })) as FilaCita[];
  // Cada reserva sin cuenta tiene su constancia (cita); las de antes, con cuenta de Google, iban por usuario.
  const acep = filas.length
    ? (exige(await sb.from('aceptaciones').select('usuario, cita, casilla, aceptada, version, fecha, ip').order('fecha', { ascending: false })) as FilaAceptacion[])
    : [];
  const deLaCita = (f: FilaCita, casilla: string) =>
    acep.find((a) => a.casilla === casilla && a.cita === f.id) ?? acep.find((a) => a.casilla === casilla && !!f.usuario && a.usuario === f.usuario);
  return filas.map((f) => {
    const { dia, hora } = aBogota(f.inicio);
    const datos = [deLaCita(f, 'datos')].find((a) => a?.aceptada);
    const novedades = deLaCita(f, 'novedades');
    return {
      id: f.id,
      creada: f.creada,
      estado: f.estado,
      servicio: f.servicio,
      adicionales: f.adicionales ?? [],
      lugar: f.lugar,
      dia,
      hora,
      minutos: minutosEntre(f.inicio, f.fin),
      total: f.total,
      totalDesde: f.total_desde,
      cliente: { nombre: f.nombre, correo: f.correo, telefono: f.telefono, ...(f.direccion ? { direccion: f.direccion } : {}) },
      nota: f.nota,
      consentimiento: datos
        ? { version: datos.version, terminos: true, datos: true, novedades: !!novedades?.aceptada, fecha: datos.fecha, ip: datos.ip ?? undefined }
        : null,
    };
  });
}

/** Horas ya tomadas entre dos días (AAAA-MM-DD), de cualquier cliente y sin datos personales. */
export async function horasOcupadas(desde: string, hasta: string): Promise<Ocupada[]> {
  if (MODO === 'ensayo') {
    const citas = await pide<Cita[]>('/citas').catch(() => [] as Cita[]);
    return citas
      .filter((c) => c.estado !== 'cancelada' && c.dia >= desde && c.dia <= hasta)
      .map((c) => ({ dia: c.dia, hora: c.hora, minutos: c.minutos, domicilio: c.lugar === 'domicilio' }));
  }
  const sb = await cliente();
  const filas = exige(await sb.rpc('horas_ocupadas', { p_desde: desde, p_hasta: hasta })) as { inicio: string; fin: string; domicilio: boolean }[];
  return filas.map((f) => ({ ...aBogota(f.inicio), minutos: minutosEntre(f.inicio, f.fin), domicilio: f.domicilio }));
}

/** Reserva, sin cuenta. En real, el servidor recalcula precio y duración, revisa el horario y guarda la constancia. */
export async function creaCita(c: Cita): Promise<Cita> {
  if (MODO === 'ensayo') {
    return pide<Cita>('/citas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c) });
  }
  const sb = await cliente();
  const r = exige(
    await sb.rpc('reservar', {
      p: {
        servicio: c.servicio,
        adicionales: c.adicionales,
        lugar: c.lugar,
        dia: c.dia,
        hora: c.hora,
        nombre: c.cliente.nombre,
        correo: c.cliente.correo,
        telefono: c.cliente.telefono,
        direccion: c.cliente.direccion ?? '',
        nota: c.nota,
        sitio: c.sitio ?? '',
        acepta: c.consentimiento
          ? { version: c.consentimiento.version, terminos: c.consentimiento.terminos, datos: c.consentimiento.datos, novedades: c.consentimiento.novedades }
          : null,
      },
    }),
  ) as { id: string; minutos: number; total: number; totalDesde: boolean; direccionLugar: string };
  return { ...c, id: r.id, minutos: r.minutos, total: r.total, totalDesde: r.totalDesde, direccionLugar: r.direccionLugar };
}

/** Admin: en ensayo borra la cita de prueba; en real la cancela (queda en el historial). */
export async function cancelaCita(id: string): Promise<void> {
  if (MODO === 'ensayo') {
    await pide('/citas?id=' + encodeURIComponent(id), { method: 'DELETE' });
    return;
  }
  const sb = await cliente();
  exige(await sb.rpc('cancelar_cita', { p_id: id }));
}

// ---------- opiniones ----------
/** Cualquiera, sin cuenta. Queda pendiente hasta que el admin la publique. */
export async function enviaOpinion(o: OpinionNueva): Promise<void> {
  if (MODO === 'ensayo') {
    await pide('/opiniones', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
    return;
  }
  const sb = await cliente();
  exige(await sb.rpc('dejar_opinion', { p: o }));
}

/** Todas las opiniones recibidas, la más nueva primero (solo admin). */
export async function leeOpiniones(): Promise<OpinionRecibida[]> {
  if (MODO === 'ensayo') return pide<OpinionRecibida[]>('/opiniones').catch(() => []);
  const sb = await cliente();
  return exige(
    await sb.from('opiniones').select('id, nombre, correo, servicio, texto, estado, creada, revisada').order('creada', { ascending: false }),
  ) as OpinionRecibida[];
}

/** Publicar, rechazar o devolver a pendiente (solo admin). */
export async function revisaOpinion(id: string, estado: OpinionRecibida['estado']): Promise<void> {
  if (MODO === 'ensayo') {
    await pide(`/opiniones?id=${encodeURIComponent(id)}&estado=${estado}`, { method: 'PATCH' });
    return;
  }
  const sb = await cliente();
  exige(await sb.rpc('revisar_opinion', { p_id: id, p_estado: estado }));
}

export async function borraOpinion(id: string): Promise<void> {
  if (MODO === 'ensayo') {
    await pide('/opiniones?id=' + encodeURIComponent(id), { method: 'DELETE' });
    return;
  }
  const sb = await cliente();
  exige(await sb.rpc('borrar_opinion', { p_id: id }));
}

// ---------- administración: correo y contraseña ----------
// Ensayo: cualquier correo y contraseña entran como administrador de prueba (en esta pestaña).
// Real: Supabase Auth. Los usuarios del admin se crean a mano en Supabase → Authentication → Users.
const CLAVE_ADMIN = 'rs-ensayo-admin';

const leeSesion = (clave: string): Cuenta | null => {
  try { return JSON.parse(sessionStorage.getItem(clave) ?? 'null'); } catch { return null; }
};
const ponSesion = (clave: string, c: Cuenta | null) => {
  try { if (c) sessionStorage.setItem(clave, JSON.stringify(c)); else sessionStorage.removeItem(clave); } catch { /* nada */ }
};

async function cuentaDeSupabase(): Promise<Cuenta | null> {
  const sb = await cliente();
  const { data } = await sb.auth.getSession();
  const u = data.session?.user;
  if (!u?.email) return null;
  return { nombre: u.email.split('@')[0], correo: u.email.toLowerCase() };
}

export type SesionAdmin = { cuenta: Cuenta; esAdmin: boolean } | null;

export async function adminActual(): Promise<SesionAdmin> {
  if (MODO === 'ensayo') {
    const c = leeSesion(CLAVE_ADMIN);
    return c ? { cuenta: c, esAdmin: true } : null;
  }
  const cuenta = await cuentaDeSupabase();
  if (!cuenta) return null;
  const sb = await cliente();
  const { data } = await sb.rpc('es_admin');
  return { cuenta, esAdmin: data === true };
}

export async function entraAdmin(correo: string, clave: string): Promise<void> {
  if (MODO === 'ensayo') {
    if (!correo.trim() || !clave) throw new Error('Escribe un correo y una contraseña (en ensayo sirve cualquiera).');
    ponSesion(CLAVE_ADMIN, { nombre: 'Administrador de prueba', correo: correo.trim().toLowerCase() });
    return;
  }
  const sb = await cliente();
  const { error } = await sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
  if (error) throw traduce(error);
}

/** Cambia la contraseña de quien tiene la sesión abierta en el panel. */
export async function cambiaClave(nueva: string): Promise<void> {
  if (MODO === 'ensayo') return;
  const sb = await cliente();
  const { error } = await sb.auth.updateUser({ password: nueva });
  if (error) throw traduce(error);
}

export async function saleAdmin(): Promise<void> {
  if (MODO === 'ensayo') return ponSesion(CLAVE_ADMIN, null);
  await (await cliente()).auth.signOut();
}
