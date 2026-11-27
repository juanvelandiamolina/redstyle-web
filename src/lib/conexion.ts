// Dónde están los datos.
// La dirección del proyecto y la clave publicable de Supabase son públicas por diseño: la seguridad está en las
// reglas y funciones de la base de datos, no en esconder estos dos valores. Aun así, este repositorio público no
// trae las de producción: se leen de PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_CLAVE (archivo .env, ver .env.example).
const env = import.meta.env;

export const SUPABASE = {
  url: (env.PUBLIC_SUPABASE_URL as string | undefined) ?? '',
  clave: (env.PUBLIC_SUPABASE_CLAVE as string | undefined) ?? '',
};

/**
 * ensayo: `npm run dev`, o cualquier compilación sin Supabase configurado. Todo en este computador
 *         (src/data/negocio.json y /__ensayo, que solo existe con `npm run dev`).
 * real:   compilación con Supabase configurado. Datos, cuentas y fotos en Supabase.
 */
export const MODO: 'ensayo' | 'real' =
  import.meta.env.MODE === 'development' || !SUPABASE.url || !SUPABASE.clave ? 'ensayo' : 'real';
