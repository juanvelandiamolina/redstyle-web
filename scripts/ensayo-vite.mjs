// Modo ensayo: solo existe con `npm run dev`. Hace de "Supabase de mentira" para poder probar
// el panel y las reservas sin infraestructura:
//   GET/PUT  /__ensayo/negocio   -> lee y escribe src/data/negocio.json (la web se recarga sola)
//   POST     /__ensayo/foto      -> guarda una imagen en public/subidas/
//   DELETE   /__ensayo/foto?url= -> la borra
//   GET/POST /__ensayo/citas     -> citas de prueba en .ensayo/citas.json
//   DELETE   /__ensayo/citas?id= -> borra una
//   GET/POST /__ensayo/opiniones -> opiniones de prueba en .ensayo/opiniones.json
//   PATCH    /__ensayo/opiniones?id=&estado= -> publicar / rechazar / pendiente
//   DELETE   /__ensayo/opiniones?id= -> borra una
//   Como negocio_publico() en Supabase, las publicadas (sin correo) se copian a negocio.json → "opiniones".
// En producción no existe: `apply: 'serve'`.
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const RAIZ = process.cwd();
const NEGOCIO = path.join(RAIZ, 'src/data/negocio.json');
const SUBIDAS = path.join(RAIZ, 'public/subidas');
const CITAS = path.join(RAIZ, '.ensayo/citas.json');
const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_FOTO = 8 * 1024 * 1024;

const cuerpo = (req, max = 2 * 1024 * 1024) =>
  new Promise((ok, mal) => {
    const trozos = [];
    let total = 0;
    req.on('data', (t) => {
      total += t.length;
      if (total > max) { mal(new Error('demasiado grande')); req.destroy(); }
      else trozos.push(t);
    });
    req.on('end', () => ok(Buffer.concat(trozos)));
    req.on('error', mal);
  });

const responde = (res, estado, datos) => {
  res.statusCode = estado;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(datos));
};

const leeCitas = async () => (existsSync(CITAS) ? JSON.parse(await readFile(CITAS, 'utf8')) : []);

const OPINIONES = path.join(RAIZ, '.ensayo/opiniones.json');
const leeOpiniones = async () => (existsSync(OPINIONES) ? JSON.parse(await readFile(OPINIONES, 'utf8')) : []);
async function guardaOpiniones(lista) {
  await mkdir(path.dirname(OPINIONES), { recursive: true });
  await writeFile(OPINIONES, JSON.stringify(lista, null, 2), 'utf8');
  const publicadas = lista
    .filter((o) => o.estado === 'publicada')
    .sort((a, b) => (b.revisada ?? b.creada).localeCompare(a.revisada ?? a.creada))
    .slice(0, 20)
    .map((o) => ({ autor: o.nombre, servicio: o.servicio, texto: o.texto }));
  const negocio = JSON.parse(await readFile(NEGOCIO, 'utf8'));
  if (JSON.stringify(negocio.opiniones ?? []) === JSON.stringify(publicadas)) return;
  negocio.opiniones = publicadas;
  await writeFile(NEGOCIO, JSON.stringify(negocio, null, 2) + '\n', 'utf8');
}
const versionLegal = async () =>
  (await readFile(path.join(RAIZ, 'src/lib/legal.ts'), 'utf8')).match(/version:\s*'([^']+)'/)?.[1];

export default function ensayo() {
  return {
    name: 'redstyle-ensayo',
    apply: 'serve',
    configureServer(server) {
      // Vite no ve las fotos nuevas de public/subidas (esa carpeta no se vigila para no recargar
      // la web en cada subida), así que las sirve este mismo plugin.
      server.middlewares.use('/subidas', async (req, res, next) => {
        const nombre = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\//, '');
        if (!/^[\w-]+\.(jpg|png|webp)$/.test(nombre)) return next();
        const archivo = path.join(SUBIDAS, nombre);
        if (!existsSync(archivo)) return next();
        const ext = nombre.split('.').pop();
        res.setHeader('content-type', ext === 'jpg' ? 'image/jpeg' : `image/${ext}`);
        res.setHeader('cache-control', 'no-cache');
        res.end(await readFile(archivo));
      });

      server.middlewares.use('/__ensayo', async (req, res) => {
        try {
          const url = new URL(req.url ?? '/', 'http://local');
          const ruta = url.pathname;

          if (ruta === '/negocio' && req.method === 'GET') {
            return responde(res, 200, JSON.parse(await readFile(NEGOCIO, 'utf8')));
          }
          if (ruta === '/negocio' && req.method === 'PUT') {
            const nuevo = JSON.parse((await cuerpo(req)).toString('utf8'));
            for (const clave of ['marca', 'responsable', 'servicios', 'lugares', 'reglas', 'fotos', 'historia']) {
              if (!(clave in nuevo)) return responde(res, 400, { error: `Falta «${clave}»` });
            }
            // las opiniones publicadas no las cambia el panel: se conservan las del archivo
            nuevo.opiniones = JSON.parse(await readFile(NEGOCIO, 'utf8')).opiniones ?? [];
            await writeFile(NEGOCIO, JSON.stringify(nuevo, null, 2) + '\n', 'utf8');
            return responde(res, 200, { ok: true });
          }

          if (ruta === '/foto' && req.method === 'POST') {
            const tipo = (req.headers['content-type'] ?? '').split(';')[0];
            const ext = TIPOS[tipo];
            if (!ext) return responde(res, 415, { error: 'Solo JPG, PNG o WebP' });
            const datos = await cuerpo(req, MAX_FOTO);
            await mkdir(SUBIDAS, { recursive: true });
            const nombre = `${randomUUID().slice(0, 12)}.${ext}`;
            await writeFile(path.join(SUBIDAS, nombre), datos);
            return responde(res, 201, { url: `/subidas/${nombre}` });
          }
          if (ruta === '/foto' && req.method === 'DELETE') {
            const u = url.searchParams.get('url') ?? '';
            if (!/^\/subidas\/[\w-]+\.(jpg|png|webp)$/.test(u)) return responde(res, 400, { error: 'Ruta no válida' });
            const archivo = path.join(RAIZ, 'public', u);
            if (existsSync(archivo)) await unlink(archivo);
            return responde(res, 200, { ok: true });
          }

          if (ruta === '/citas' && req.method === 'GET') return responde(res, 200, await leeCitas());
          if (ruta === '/citas' && req.method === 'POST') {
            const cita = JSON.parse((await cuerpo(req)).toString('utf8'));
            const citas = await leeCitas();
            const guardada = {
              ...cita,
              id: randomUUID(),
              creada: new Date().toISOString(),
              // en real la IP la pone el servidor, nunca el navegador
              consentimiento: cita.consentimiento ? { ...cita.consentimiento, ip: req.socket.remoteAddress ?? '' } : null,
            };
            citas.push(guardada);
            await mkdir(path.dirname(CITAS), { recursive: true });
            await writeFile(CITAS, JSON.stringify(citas, null, 2), 'utf8');
            // como hará Supabase: la dirección exacta del lugar solo se entrega a quien ya reservó
            const negocio = JSON.parse(await readFile(NEGOCIO, 'utf8'));
            const lugar = negocio.lugares.find((l) => l.id === cita.lugar);
            return responde(res, 201, { ...guardada, direccionLugar: lugar?.direccion ?? '' });
          }
          if (ruta === '/citas' && req.method === 'DELETE') {
            const id = url.searchParams.get('id');
            const citas = (await leeCitas()).filter((c) => c.id !== id);
            await writeFile(CITAS, JSON.stringify(citas, null, 2), 'utf8');
            return responde(res, 200, { ok: true });
          }

          // Mismas reglas que dejar_opinion() en Supabase, en corto.
          if (ruta === '/opiniones' && req.method === 'GET') {
            return responde(res, 200, (await leeOpiniones()).sort((a, b) => b.creada.localeCompare(a.creada)));
          }
          if (ruta === '/opiniones' && req.method === 'POST') {
            const o = JSON.parse((await cuerpo(req)).toString('utf8'));
            if ((o.sitio ?? '').trim()) return responde(res, 201, { ok: true });
            if (o.acepta?.version !== (await versionLegal()) || !o.acepta?.publicar || !o.acepta?.datos) {
              return responde(res, 400, { error: 'Para enviar tu opinión, acepta las dos casillas.' });
            }
            const nombre = (o.nombre ?? '').trim(), correo = (o.correo ?? '').trim().toLowerCase(), texto = (o.texto ?? '').trim();
            if (nombre.length < 2 || nombre.length > 60) return responde(res, 400, { error: 'Escribe tu nombre.' });
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return responde(res, 400, { error: 'Escribe un correo válido.' });
            if (texto.length < 10) return responde(res, 400, { error: 'Cuéntale un poco más (mínimo 10 letras).' });
            if (texto.length > 600) return responde(res, 400, { error: 'La opinión es muy larga (máximo 600 caracteres).' });
            const lista = await leeOpiniones();
            lista.push({
              id: randomUUID(), nombre, correo, servicio: (o.servicio ?? '').trim().slice(0, 80), texto,
              estado: 'pendiente', creada: new Date().toISOString(), revisada: null,
            });
            await guardaOpiniones(lista);
            return responde(res, 201, { ok: true });
          }
          if (ruta === '/opiniones' && req.method === 'PATCH') {
            const id = url.searchParams.get('id'), estado = url.searchParams.get('estado');
            if (!['pendiente', 'publicada', 'rechazada'].includes(estado)) return responde(res, 400, { error: 'Estado no válido.' });
            const lista = await leeOpiniones();
            const o = lista.find((x) => x.id === id);
            if (!o) return responde(res, 404, { error: 'Esa opinión ya no existe.' });
            Object.assign(o, { estado, revisada: new Date().toISOString() });
            await guardaOpiniones(lista);
            return responde(res, 200, { ok: true });
          }
          if (ruta === '/opiniones' && req.method === 'DELETE') {
            const id = url.searchParams.get('id');
            await guardaOpiniones((await leeOpiniones()).filter((x) => x.id !== id));
            return responde(res, 200, { ok: true });
          }

          responde(res, 404, { error: 'No existe' });
        } catch (e) {
          responde(res, 500, { error: String(e?.message ?? e) });
        }
      });
    },
  };
}
