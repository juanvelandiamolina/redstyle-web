# Red Style

**Web de reservas para Red Style, la marca del barbero Santiago Camargo en Bogotá.** Atiende en tres sitios (una barbería, su estudio y a domicilio) y cada uno tiene sus propios horarios y precios. La web le muestra al cliente solo lo que se puede reservar y le guarda la cita sin pedirle que cree una cuenta.

**Web publicada:** [redstyle.pages.dev](https://redstyle.pages.dev)

> Este repositorio es la versión pública de un proyecto para un cliente. Trae todo el frontend y un modo de ensayo con **datos de ejemplo**: el contacto, el documento y las direcciones del negocio son ficticios, y las citas de las capturas son de prueba. El backend (esquema de base de datos, permisos y funciones) y los datos reales viven en un repositorio privado. Más abajo se explica [qué se dejó fuera y por qué](#qué-no-está-en-este-repositorio).

*In English: a booking website for a Bogotá barber who works in three places with different schedules and prices. Built with Astro as a static site on Cloudflare Pages, with Supabase for bookings, reviews and the admin panel. This public repo contains the full frontend plus a local mock backend; the production backend lives in a private repo.*

---

## Capturas

| Inicio | Servicios y precios por lugar |
|---|---|
| ![Inicio de Red Style](docs/capturas/01-inicio.png) | ![Servicios con selector de lugar](docs/capturas/02-servicios.png) |
| **Reserva: día y hora** | **Reserva confirmada** |
| ![Paso de día y hora con el resumen del turno](docs/capturas/03-reservar.png) | ![Confirmación de la cita](docs/capturas/03b-reserva-hecha.png) |
| **Panel: citas** | **Panel: servicios y precios** |
| ![Agenda de citas en el panel](docs/capturas/07-admin-citas.png) | ![Edición de servicios y precios](docs/capturas/08-admin-servicios.png) |
| **Historia** | **Móvil** |
| ![Página de historia](docs/capturas/04-historia.png) | <img src="docs/capturas/09-movil-inicio.png" alt="Inicio en el móvil" width="48%"> <img src="docs/capturas/10-movil-reservar.png" alt="Reserva en el móvil" width="48%"> |

Más capturas en [`docs/capturas/`](docs/capturas/), entre ellas la de [opiniones](docs/capturas/05-opiniones.png) y la de [marca](docs/capturas/06-marca.png).

## Qué hace

**Para el cliente**
- **Reserva en cuatro pasos:** lugar, servicio, día y hora, y datos de contacto. Un "ticket" lateral va sumando el turno y el total.
- **Precios por lugar:** el mismo servicio cuesta distinto en la barbería, en el estudio o a domicilio, y algunos solo se hacen en un sitio. El domicilio suma un recargo aparte.
- **Solo horas que existen:** cada lugar tiene su horario y la web descuenta las citas ya tomadas en cualquier sitio, porque el barbero no se divide. A domicilio la hora es una franja, por el desplazamiento.
- **Sin cuenta:** el cliente reserva con nombre, celular y correo y acepta las condiciones en cada reserva. Al terminar puede añadir la cita a su calendario o escribirle al barbero por WhatsApp.
- **Dirección privada:** la dirección exacta del estudio no está en la web; llega en la confirmación de la cita.
- **Opiniones:** cualquiera puede dejar una. Solo se publica si el barbero la aprueba, y nunca con el correo de quien la escribió.

**Para el barbero** (`/admin`, con correo y contraseña)
- Agenda de citas, con la autorización de datos que dio cada cliente (versión, fecha e IP).
- Servicios y precios, lugares y horarios, fotos de su trabajo (solo con autorización del cliente), su historia, opiniones por revisar, datos de contacto y reglas de las citas (plazo para cancelar, tolerancia, días visibles).
- Lo que guarda en el panel llega solo a la web publicada en unos minutos.

**Marca**
- El logo se genera por código ([`scripts/genera-logo.mjs`](scripts/genera-logo.mjs)): la "Y" de STYLE es una navaja barbera clásica abierta. `/marca` muestra todas las versiones.
- Cada sección es una "sala" de color (cuero, talco o rojo) y se pasa de una a otra con transiciones de vista.

**Legal (Colombia)**
- Política de privacidad, política de tratamiento de datos (Ley 1581 de 2012), términos del servicio y política de cookies, con aviso de cookies.
- Todo sale de un solo archivo, [`src/lib/legal.ts`](src/lib/legal.ts): plazos de conservación, proveedores y casillas de aceptación. Cada reserva guarda qué versión aceptó el cliente.

## Cómo está hecho

| Parte | Tecnología |
|---|---|
| Web | [Astro 7](https://astro.build) con View Transitions, TypeScript, CSS propio sin frameworks |
| Tipografías | Unbounded y Newsreader (Fontsource, servidas desde la propia web) |
| Datos, citas y cuentas | Supabase: Postgres, Auth, Storage y seguridad a nivel de fila (RLS) |
| Hosting | Cloudflare Pages |
| Tareas programadas | pg_cron en Supabase y GitHub Actions |

```mermaid
flowchart LR
  C["Cliente"] -->|"HTML estático"| CF["Cloudflare Pages"]
  C -->|"reserva, opinión"| SB[("Supabase<br/>funciones + RLS")]
  B["Barbero"] -->|"panel /admin"| SB
  SB -->|"cambió algo público"| HK["Gancho de despliegue"] --> CF
  CF -->|"al compilar, lee los datos públicos"| SB
```

Algunas decisiones que vale la pena mirar:

- **Las reglas viven en la base de datos.** El navegador nunca escribe directamente en una tabla: todo pasa por funciones de Postgres que vuelven a validar el precio, el horario, que la cita no se cruce con otra y los límites contra abusos. Así nadie puede reservar a un precio inventado aunque modifique la página.
- **Lo público y lo privado separados desde el origen.** La web se compila con una función que entrega solo los datos públicos, sin direcciones privadas, sin fotos no autorizadas y sin opiniones sin revisar. El script de la reserva tampoco importa el archivo del negocio: recibe una "isla" de datos ya filtrada.
- **Una sola puerta a los datos, con dos versiones.** El navegador solo habla con [`src/scripts/datos.ts`](src/scripts/datos.ts). En producción va a Supabase; con `npm run dev` va a un backend de mentira ([`scripts/ensayo-vite.mjs`](scripts/ensayo-vite.mjs)) que guarda citas y opiniones en archivos locales. Por eso esta copia funciona completa sin infraestructura.
- **Plazos legales automáticos.** Una tarea nocturna borra lo que la política dice que hay que borrar, por ejemplo la dirección de un domicilio días después de la cita.
- **Costo 0.** Web estática en Cloudflare Pages y Supabase en su plan gratuito.

## Probar en local

Requiere Node 22.23 o superior (el proyecto usa Node 24, ver `.node-version`).

```bash
npm install
npm run dev
```

Abre http://localhost:4321.

- La web usa los datos de [`src/data/negocio.json`](src/data/negocio.json).
- Las reservas y opiniones de prueba se guardan en `.ensayo/`, y las fotos que subas en `public/subidas/`. Las dos carpetas están en `.gitignore`.
- El panel está en `/admin`. En modo de ensayo **cualquier correo y contraseña** entran como administrador. Lo que guardes en el panel se escribe en `src/data/negocio.json`.
- `npm run logo` vuelve a generar el logo y sus versiones en `public/marca/`.
- `npm run check` revisa los tipos de TypeScript y Astro.

## Estructura

```
src/
  pages/            inicio, servicios, reservar, historia, opiniones, contacto, marca, admin y páginas legales
  components/       cabecera, logo, consentimiento, aviso de cookies, tabla legal…
  layouts/          base pública (salas y transiciones), legal y panel
  scripts/          datos.ts (puerta a los datos), reserva, opinión, panel, consentimiento y cookies
  lib/              negocio (tipos y carga de datos), conexión y textos legales
  data/             negocio.json: servicios, precios, lugares, horarios y reglas (de ejemplo)
  marca/            geometría del logo generada
  styles/           salas de color y tipografía
public/marca/       logo en sus versiones (SVG)
scripts/            generador del logo y backend de ensayo para `npm run dev`
```

## Qué no está en este repositorio

Esta copia se armó para enseñar el trabajo sin poner en riesgo la web que está en producción ni los datos del cliente o de sus clientes. Se dejó fuera:

| Qué | Por qué |
|---|---|
| Esquema de la base de datos, políticas RLS y funciones de Postgres (reservar, cancelar, opiniones, plazos) | Publicar el detalle de los permisos y de los límites contra abusos le facilita el trabajo a quien busque un hueco en la web real. |
| Datos reales del negocio | Documento, celular, correo y direcciones se cambiaron por datos de ejemplo en `negocio.json`. Los reales están en la web publicada, como exige la ley. |
| Instalador y semilla de la base de datos | Llevan los datos reales y la cuenta del administrador. |
| Tareas de GitHub Actions | Trabajan contra el proyecto real. |
| Dirección del proyecto de Supabase | Se lee de variables de entorno (ver [`.env.example`](.env.example)); sin ellas la web funciona en ensayo. |
| Pruebas automáticas del backend (reservas, permisos y plazos sobre un Postgres en memoria) | Dependen del esquema. |

El historial de commits tampoco se publica: este repositorio empieza en limpio.

## Créditos y licencia

Diseño y desarrollo: [Juan Pablo Velandia Molina](https://github.com/juanvelandiamolina) ("Web hecha por JV").

© 2026 Juan Pablo Velandia Molina. **Todos los derechos reservados.** El código se publica solo para que se pueda ver y evaluar; no se permite copiarlo, reutilizarlo ni redistribuirlo. El nombre y el logo de Red Style pertenecen al cliente. Detalles en [LICENSE](LICENSE).
