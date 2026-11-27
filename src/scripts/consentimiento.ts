// «Aceptar todo» de las casillas de autorización (componente Consentimiento.astro).
// Marca todas las casillas de su caja; cuando ya están todas, el botón dice «Todo aceptado» y se apaga.
export function iniciaConsentimiento(raiz: ParentNode = document) {
  raiz.querySelectorAll<HTMLElement>('[data-consentimiento]').forEach((caja) => {
    if (caja.dataset.listo) return;
    caja.dataset.listo = '1';
    const casillas = [...caja.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    const boton = caja.querySelector<HTMLButtonElement>('[data-aceptar-todo]');
    if (!boton) return;
    const pinta = () => {
      const todas = casillas.every((c) => c.checked);
      boton.disabled = todas;
      boton.textContent = todas ? 'Todo aceptado' : 'Aceptar todo';
    };
    boton.addEventListener('click', () => {
      casillas.forEach((c) => (c.checked = true));
      pinta();
      caja.dispatchEvent(new Event('change', { bubbles: true }));
    });
    caja.addEventListener('change', pinta);
    // form.reset() no avisa a las casillas: se repinta justo después
    caja.closest('form')?.addEventListener('reset', () => setTimeout(pinta));
    pinta();
  });
}
