// Fuente única de lo legal: las cuatro páginas, el aviso de cookies, la reserva y el panel leen de aquí,
// así un plazo o un proveedor nunca dice una cosa en un sitio y otra en otro.
// Al cambiar algo de fondo: subir LEGAL.version y la fecha. Al reservar se pedirá aceptar de nuevo.
// PENDIENTE: que un abogado revise estos textos antes de abrir la web al público.
import { RESPONSABLE, MARCA, REGLAS } from './negocio';

export const LEGAL = {
  version: '1.0',
  /** Fecha de entrada en vigencia (AAAA-MM-DD). Actualizar el día que la web se abra al público. */
  vigenteDesde: '2026-11-18',
  edadMinima: 18,
  /** Meses que se guarda el historial de una cita. */
  mesesHistorial: 24,
  /** Días tras la cita en que se borra la dirección de un domicilio. */
  diasDireccion: 30,
  /** Días máximos para borrar los datos de un cliente cuando lo pide (y vida de las copias de seguridad). */
  diasBorrado: 30,
  /** Años que se guarda la constancia de autorización desde que se dio. */
  aniosConstancia: 3,
  /** Días hábiles para retirar una foto cuando el cliente lo pide. */
  diasRetiroFoto: 10,
  /** Días de anticipación para avisar cambios importantes. */
  diasAviso: 15,
  /** Días tras los que se borra una opinión rechazada (aplicar_plazos). */
  diasOpinionRechazada: 30,
  /** Meses tras los que se borra una opinión que nadie revisó (aplicar_plazos). */
  mesesOpinionPendiente: 6,
} as const;

export const fechaLarga = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(
    new Date(`${iso}T12:00:00-05:00`),
  );

export const RESPONSABLE_TEXTO =
  `${RESPONSABLE.nombre}, persona natural identificada con ${RESPONSABLE.tipoDocumento} ${RESPONSABLE.documento}` +
  (RESPONSABLE.nit ? ` y NIT ${RESPONSABLE.nit}` : '') +
  `, que presta sus servicios de barbería con la marca ${MARCA.nombre}`;

export interface FilaDatos {
  quien: string;
  datos: string;
  para: string;
  cuanto: string;
}

/** Qué datos se tratan, para qué y cuánto tiempo se conservan. */
export const DATOS: FilaDatos[] = [
  {
    quien: 'Clientes',
    datos: 'Lo que escribes al reservar (nombre, correo, celular y la nota) y los datos de la cita: servicio, lugar, día, hora y precio.',
    para: 'Agendar y atender la cita, confirmártela y avisarte por WhatsApp si algo cambia, y recordar cómo te gusta el corte.',
    cuanto: `${LEGAL.mesesHistorial} meses desde la cita, o menos si pides que los borremos (en un máximo de ${LEGAL.diasBorrado} días). Después solo quedan cifras sin nombre (cuántas citas hubo, de qué servicio).`,
  },
  {
    quien: 'Clientes a domicilio',
    datos: 'La dirección donde se presta el servicio.',
    para: 'Llegar a tu casa.',
    cuanto: `${LEGAL.diasDireccion} días después de la cita.`,
  },
  {
    quien: 'Clientes',
    datos: 'Constancia de aceptación de cada reserva: fecha y hora, versión de los documentos aceptados, tu correo y la dirección IP desde la que reservaste.',
    para: 'Demostrar que diste tu autorización, como exige la ley.',
    cuanto: `${LEGAL.aniosConstancia} años desde que la diste.`,
  },
  {
    quien: 'Clientes',
    datos: 'Permiso para recibir promociones (solo si lo diste).',
    para: 'Enviarte por WhatsApp y correo promociones, horarios nuevos y novedades de Red Style.',
    cuanto: 'Hasta que lo retires. Desde ese momento no se usa más.',
  },
  {
    quien: 'Clientes fotografiados',
    datos: 'Fotos del corte, que pueden mostrar el rostro.',
    para: 'Mostrar el trabajo en la web y en el Instagram de Red Style, solo si el cliente lo autorizó de forma expresa.',
    cuanto: `Hasta que el cliente pida retirarlas. Se quitan en un máximo de ${LEGAL.diasRetiroFoto} días hábiles.`,
  },
  {
    quien: 'Quien deja una opinión',
    datos: 'El nombre con el que firma, su correo (nunca se publica), el servicio, el texto, y la constancia de su autorización: fecha, versión e IP.',
    para: 'Revisar la opinión, publicarla con el nombre y el servicio si Santiago la aprueba, y escribirle si hace falta.',
    cuanto: `Publicada: hasta que pida retirarla (se quita en un máximo de ${LEGAL.diasRetiroFoto} días hábiles). Rechazada: ${LEGAL.diasOpinionRechazada} días. Sin revisar: ${LEGAL.mesesOpinionPendiente} meses.`,
  },
  {
    quien: 'Quien escribe a Red Style',
    datos: 'Nombre, celular o correo y el contenido del mensaje.',
    para: 'Responder.',
    cuanto: '2 años desde el último mensaje, o más si hace falta para atender un reclamo en curso.',
  },
  {
    quien: 'Quien ejerce sus derechos',
    datos: 'Consultas, reclamos y la respuesta que se les dio.',
    para: 'Atenderlos y poder demostrar que se atendieron.',
    cuanto: '3 años desde la respuesta.',
  },
  {
    quien: 'Visitantes',
    datos: 'Dirección IP y datos técnicos del navegador que reciben los proveedores al entregar la página.',
    para: 'Mostrar la web y protegerla de ataques.',
    cuanto: 'Los plazos cortos que define cada proveedor. Red Style no los usa para identificar a nadie.',
  },
  {
    quien: 'Visitantes que permiten la medición',
    datos: 'Páginas vistas, país, tipo de dispositivo y navegador, sin cookies.',
    para: 'Saber qué se visita más.',
    cuanto: 'Solo se conservan cifras agregadas, que no permiten identificar a nadie.',
  },
];

export interface Encargado {
  nombre: string;
  pais: string;
  funcion: string;
  privacidad: string;
}

/** Proveedores que tratan datos por cuenta de Red Style (encargados). Todos están fuera de Colombia. */
export const ENCARGADOS: Encargado[] = [
  {
    nombre: 'Cloudflare, Inc.',
    pais: 'Estados Unidos (red mundial de servidores)',
    funcion: 'Alojamiento de la web, fotos, protección contra ataques y estadísticas de visitas.',
    privacidad: 'https://www.cloudflare.com/privacypolicy/',
  },
  {
    nombre: 'Supabase, Inc.',
    pais: 'Estados Unidos',
    funcion: 'Base de datos de citas y opiniones, e inicio de sesión del panel de administración.',
    privacidad: 'https://supabase.com/privacy',
  },
  {
    nombre: 'Google LLC',
    pais: 'Estados Unidos',
    funcion: 'Correo de contacto.',
    privacidad: 'https://policies.google.com/privacy',
  },
  {
    nombre: 'WhatsApp LLC (Meta)',
    pais: 'Estados Unidos',
    funcion: 'Mensajes con Santiago para confirmar, cambiar o recordar citas.',
    privacidad: 'https://www.whatsapp.com/legal/privacy-policy',
  },
  {
    nombre: 'GitHub, Inc.',
    pais: 'Estados Unidos',
    funcion: `Código de la web y copias de seguridad de la base de datos, que se borran solas a los ${LEGAL.diasBorrado} días.`,
    privacidad: 'https://docs.github.com/es/site-policy/privacy-policies/github-general-privacy-statement',
  },
];

export interface Almacenamiento {
  nombre: string;
  tipo: string;
  de: string;
  categoria: 'Esencial' | 'Medición';
  para: string;
  duracion: string;
}

/** Todo lo que la web guarda o lee en el dispositivo del visitante. */
export const ALMACENAMIENTO: Almacenamiento[] = [
  {
    nombre: 'rs-consentimiento',
    tipo: 'Almacenamiento local',
    de: 'Red Style',
    categoria: 'Esencial',
    para: 'Recordar tu elección sobre la medición para no preguntarte en cada página.',
    duracion: '12 meses',
  },
  {
    nombre: 'rs-reserva',
    tipo: 'Almacenamiento de sesión',
    de: 'Red Style',
    categoria: 'Esencial',
    para: 'No perder lo que elegiste en la reserva si recargas la página.',
    duracion: 'Hasta cerrar la pestaña',
  },
  {
    nombre: 'sb-…-auth-token',
    tipo: 'Almacenamiento local',
    de: 'Supabase',
    categoria: 'Esencial',
    para: 'Mantener abierta la sesión del panel de administración. Solo existe en el equipo de quien administra la web.',
    duracion: 'Hasta cerrar sesión',
  },
  {
    nombre: '__cf_bm y cf_clearance',
    tipo: 'Cookies',
    de: 'Cloudflare',
    categoria: 'Esencial',
    para: 'Distinguir personas de robots. Solo aparecen si Cloudflare detecta tráfico sospechoso.',
    duracion: 'Unos 30 minutos',
  },
  {
    nombre: 'Cloudflare Web Analytics',
    tipo: 'Sin cookies: no guarda nada en tu dispositivo',
    de: 'Cloudflare',
    categoria: 'Medición',
    para: 'Contar visitas de forma anónima. Solo se activa si lo permites.',
    duracion: 'No aplica',
  },
];

/** Clave y vigencia de la elección del aviso. Subir `version` obliga a preguntar de nuevo. */
export const CONSENTIMIENTO = { clave: 'rs-consentimiento', version: 1, diasValidez: 365 } as const;

export interface Aceptacion {
  id: string;
  obligatoria: boolean;
  /** Lo que se ve al lado de la casilla: un título y una línea. */
  titulo: string;
  resumen: string;
  /** Documento donde está el detalle (se abre en otra pestaña). */
  enlace: { texto: string; href: string };
  /** El texto completo de la autorización: queda plegado debajo y en los Términos. */
  texto: string;
}

/**
 * Lo que marca un cliente la primera vez que reserva (y otra vez si cambia la versión).
 * Las obligatorias impiden confirmar si faltan; "novedades" es opcional y va desmarcada, aunque «Aceptar todo»
 * la marca también. Cada aceptación se guarda con fecha, versión, correo e IP.
 */
export const ACEPTACIONES: Aceptacion[] = [
  {
    id: 'terminos',
    obligatoria: true,
    titulo: 'Términos de las citas',
    resumen: `Soy mayor de ${LEGAL.edadMinima} años (o reservo por un menor a mi cargo) y sé cómo se cancela.`,
    enlace: { texto: 'Términos', href: '/terminos' },
    texto: `Soy mayor de ${LEGAL.edadMinima} años y acepto los Términos y condiciones de las citas. Si reservo para un menor, soy su madre, padre o acudiente.`,
  },
  {
    id: 'datos',
    obligatoria: true,
    titulo: 'Uso de mis datos',
    resumen: 'Para agendar mis citas y escribirme por WhatsApp sobre ellas.',
    enlace: { texto: 'Política de datos', href: '/tratamiento-de-datos' },
    texto: `Autorizo a ${RESPONSABLE.nombre} (Red Style) a tratar mis datos para agendar y atender mis citas, escribirme por WhatsApp sobre ellas y llevar mi historial, según la Política de tratamiento de datos. Esto incluye guardarlos con proveedores fuera de Colombia.`,
  },
  {
    id: 'novedades',
    obligatoria: false,
    titulo: 'Promociones',
    resumen: 'Novedades por WhatsApp y correo. Las puedo dejar cuando quiera.',
    enlace: { texto: 'Política de datos', href: '/tratamiento-de-datos#promociones' },
    texto: 'Quiero recibir promociones y novedades de Red Style por WhatsApp y correo. Puedo retirar este permiso cuando quiera.',
  },
];

/** Lo que marca quien deja una opinión en /opiniones. Las dos son obligatorias. */
export const ACEPTACIONES_OPINION: Aceptacion[] = [
  {
    id: 'publicar',
    obligatoria: true,
    titulo: 'Publicar mi opinión',
    resumen: 'Con el nombre que escribí y el servicio. Mi correo nunca se publica.',
    enlace: { texto: 'Política de datos', href: '/tratamiento-de-datos#sensibles' },
    texto: `Autorizo a ${RESPONSABLE.nombre} (Red Style) a publicar en su web mi opinión, el nombre con el que la firmo y el servicio. No hay pago de por medio. Puedo pedir que la quiten cuando quiera y se quita en un máximo de ${LEGAL.diasRetiroFoto} días hábiles.`,
  },
  {
    id: 'datos',
    obligatoria: true,
    titulo: 'Uso de mis datos',
    resumen: 'Mi correo solo sirve para escribirme sobre esta opinión.',
    enlace: { texto: 'Política de datos', href: '/tratamiento-de-datos' },
    texto: `Autorizo a ${RESPONSABLE.nombre} (Red Style) a tratar mi nombre, mi correo y mi opinión para revisarla, publicarla y contestarme si hace falta, según la Política de tratamiento de datos. Esto incluye guardarlos con proveedores fuera de Colombia.`,
  },
];

/** Aviso de privacidad corto que se muestra, plegado, junto a las casillas. */
export const AVISO_PRIVACIDAD = `${RESPONSABLE.nombre} (Red Style), en ${MARCA.ciudad}, tratará tus datos para agendar y atender tus citas y, si lo autorizas, enviarte promociones. Puedes conocer, actualizar, rectificar y borrar tus datos, y retirar tu autorización, escribiendo a ${RESPONSABLE.correo} o por WhatsApp.`;

/** El mismo aviso, para quien deja una opinión. */
export const AVISO_PRIVACIDAD_OPINION = `${RESPONSABLE.nombre} (Red Style), en ${MARCA.ciudad}, usará tu nombre, tu correo y tu opinión para revisarla y, si la aprueba, publicarla con tu nombre. Las que no se publican se borran a los ${LEGAL.diasOpinionRechazada} días. Puedes conocer, actualizar, rectificar y borrar tus datos, y retirar tu autorización, escribiendo a ${RESPONSABLE.correo} o por WhatsApp.`;

/** Texto que el admin le manda al cliente para pedirle permiso antes de publicar una foto suya. */
export const PERMISO_FOTO = `Hola, soy ${MARCA.barbero} de Red Style. ¿Me autorizas a publicar fotos de tu corte, en las que se puede ver tu cara, en la web de Red Style y en mi Instagram? No hay pago de por medio y puedes pedirme que las quite cuando quieras. Si estás de acuerdo, respóndeme «Sí, autorizo».`;

/** Reglas de las citas que se citan en los términos. */
export const REGLAS_TEXTO = {
  cancelacion: `${REGLAS.horasCancelacion} ${REGLAS.horasCancelacion === 1 ? 'hora' : 'horas'}`,
  tolerancia: `${REGLAS.minutosTolerancia} minutos`,
  ventana: `${REGLAS.ventanaDomicilio} minutos`,
};
