// Formulario de /opiniones: se abre en una ventana, valida en corto y manda la opinión con datos.ts.
// En real va a Supabase (dejar_opinion) y queda pendiente hasta que Santiago la publique desde el panel.
import { enviaOpinion } from './datos';

export function iniciaOpinion() {
  const dialogo = document.querySelector<HTMLDialogElement>('[data-opinar]');
  if (!dialogo || dialogo.dataset.listo) return;
  dialogo.dataset.listo = '1';
  const form = dialogo.querySelector<HTMLFormElement>('[data-form-opinion]')!;
  const gracias = dialogo.querySelector<HTMLElement>('[data-gracias]')!;
  const error = dialogo.querySelector<HTMLElement>('[data-error]')!;
  const enviar = dialogo.querySelector<HTMLButtonElement>('[data-enviar]')!;
  const campo = <T extends HTMLElement = HTMLInputElement>(n: string) => form.querySelector<T>(`[name="${n}"]`)!;
  const texto = campo<HTMLTextAreaElement>('texto');
  const cuenta = dialogo.querySelector<HTMLElement>('[data-cuenta]')!;

  document.querySelectorAll<HTMLButtonElement>('[data-abrir-opinion]').forEach((b) =>
    b.addEventListener('click', () => {
      form.hidden = false;
      gracias.hidden = true;
      error.textContent = '';
      dialogo.showModal();
      campo('nombre').focus();
    }),
  );
  dialogo.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => dialogo.close()));
  // tocar fuera de la ventana también la cierra
  dialogo.addEventListener('click', (ev) => { if (ev.target === dialogo) dialogo.close(); });
  texto.addEventListener('input', () => { cuenta.textContent = `${texto.value.length}/600`; });

  function valida(): string | null {
    const marca = (el: HTMLElement, msg: string) => { el.setAttribute('aria-invalid', 'true'); el.focus(); return msg; };
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    const nombre = campo('nombre'), correo = campo('correo');
    if (nombre.value.trim().length < 2) return marca(nombre, 'Escribe tu nombre.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo.value.trim())) return marca(correo, 'Escribe un correo válido.');
    if (texto.value.trim().length < 10) return marca(texto, 'Cuéntale un poco más (mínimo 10 letras).');
    const falta = [...form.querySelectorAll<HTMLInputElement>('[data-obligatoria]')].filter((c) => !c.checked);
    if (falta.length) { falta[0].focus(); return 'Para enviarla, acepta las dos casillas (o toca «Aceptar todo»).'; }
    return null;
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fallo = valida();
    if (fallo) { error.textContent = fallo; return; }
    error.textContent = '';
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
    const nombre = campo('nombre').value.trim();
    try {
      await enviaOpinion({
        nombre,
        correo: campo('correo').value.trim(),
        servicio: campo<HTMLSelectElement>('servicio').value,
        texto: texto.value.trim(),
        sitio: campo('sitio').value,
        acepta: { version: dialogo.dataset.version!, publicar: true, datos: true },
      });
      form.reset();
      cuenta.textContent = '0/600';
      dialogo.querySelector('[data-gracias-texto]')!.textContent =
        `${nombre.split(/\s+/)[0]}, tu opinión le llegó a Santiago. Si todo está bien, la publica aquí en unos días.`;
      form.hidden = true;
      gracias.hidden = false;
      gracias.focus();
    } catch (e) {
      error.textContent = 'No se pudo enviar: ' + (e as Error).message;
    } finally {
      enviar.disabled = false;
      enviar.textContent = 'Enviar opinión';
    }
  });
}
