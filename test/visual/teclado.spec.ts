import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrir } from './abrir';

/**
 * Lo mismo que haría alguien sin mouse. Busca por rol y por nombre, nunca por clase: tiene que pasar
 * igual con la librería que haya adentro de cada pieza.
 */
const enFoco = (l: Locator) => expect(l).toBeFocused();
const avanzar = (page: Page) => page.clock.runFor(600);
async function tecla(page: Page, ...teclas: string[]): Promise<void> {
  for (const t of teclas) {
    await page.keyboard.press(t);
    await avanzar(page);
  }
}

test('drawer: el foco entra, no se escapa, y vuelve al cerrar', async ({ page }) => {
  await abrir(page, '/app/galeria');
  const boton = page.getByRole('button', { name: 'Abrir drawer' });
  await boton.focus();
  await tecla(page, 'Enter');
  const panel = page.getByRole('dialog', { name: 'Detalle' });
  await enFoco(panel.getByRole('button', { name: 'Cerrar panel' }));
  for (const t of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await tecla(page, t);
    await expect(panel.locator(':focus'), `salió del panel con ${t}`).toHaveCount(1);
  }
  await tecla(page, 'Escape');
  await expect(panel).toHaveCount(0);
  await enFoco(boton);
});

test('pregunta: empieza en Cancelar, Escape es «no» y Enter en el otro botón es «sí»', async ({ page }) => {
  await abrir(page, '/app/galeria');
  const boton = page.getByRole('button', { name: 'Preguntar' });
  const respuesta = page.locator('output');
  await boton.focus();
  await tecla(page, 'Enter');
  const pregunta = page.getByRole('alertdialog', { name: '¿Eliminar a Ana?' });
  await enFoco(pregunta.getByRole('button', { name: 'Cancelar' }));
  await tecla(page, 'Escape');
  await expect(respuesta).toHaveText('no');
  await enFoco(boton);
  await tecla(page, 'Enter', 'Tab', 'Enter');
  await expect(respuesta).toHaveText('sí');
});

test('menú de usuario: flechas, Enter y Escape', async ({ page }) => {
  await abrir(page, '/app/galeria');
  const boton = page.getByRole('button', { name: /menú de ana/i });
  await boton.focus();
  await tecla(page, 'Enter');
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menuitem', { name: 'Mi perfil' })).toBeVisible();
  await tecla(page, 'Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await enFoco(boton);
  await tecla(page, 'Enter', 'ArrowDown', 'ArrowDown', 'Enter');
  const panel = page.getByRole('dialog', { name: 'Mi cuenta' });
  await expect(panel).toBeVisible();
  await expect(panel.locator(':focus').or(page.locator('[aria-label="Mi cuenta"]:focus'))).toHaveCount(1);
  await tecla(page, 'Escape');
  await expect(panel).toBeHidden();
  await enFoco(boton);
});

test('notificaciones: el foco entra, y Escape lo devuelve a la campana', async ({ page }) => {
  await abrir(page, '/app/galeria');
  const campana = page.getByRole('button', { name: /^notificaciones/i });
  await campana.focus();
  await tecla(page, 'Enter');
  const panel = page.getByRole('dialog', { name: 'Notificaciones' });
  await expect(panel.locator(':focus')).toHaveCount(1);
  await tecla(page, 'Escape');
  await expect(panel).toHaveCount(0);
  await enFoco(campana);
});

test('avisos: un lector de pantalla los anuncia', async ({ page }) => {
  await abrir(page, '/app/galeria');
  await page.getByRole('button', { name: 'Mostrar avisos' }).click();
  await avanzar(page);
  const avisos = page.getByRole('alert').or(page.getByRole('status'));
  await expect(avisos.filter({ hasText: 'No se pudo guardar' })).toBeVisible();
});

test('lista para ordenar: se abre, se elige y se cierra sin mouse', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const lista = page.locator('[data-pieza="sort-control"]').getByRole('combobox').first();
  await lista.focus();
  await tecla(page, 'ArrowDown');
  await expect(lista).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('option')).toHaveText(['Nombre', 'Fecha']);
  await tecla(page, 'Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await enFoco(lista);
});

test('lista de un formulario: saltea la deshabilitada, y escribir lleva a la que empieza así', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const lista = page.getByRole('combobox', { name: 'Estado' });
  await lista.focus();
  await tecla(page, 'Enter', 'ArrowDown', 'ArrowDown', 'Enter');
  await expect(lista).toHaveText('Vencida');
  await expect(page.getByRole('option')).toHaveCount(0);
  await tecla(page, 'p', 'Enter');
  await expect(lista).toHaveText('Pagada');
  await enFoco(lista);
});

test('lista con buscador: encuentra sin acentos o por el dato de al lado, y se puede vaciar', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const pieza = page.locator('[data-pieza="select"]');
  const lista = pieza.getByRole('combobox', { name: 'Cliente' });
  await lista.focus();
  await tecla(page, 'Enter');
  const buscador = page.getByRole('combobox', { name: 'Buscar' });
  await enFoco(buscador);
  await buscador.pressSequentially('nunez');
  await expect(page.getByRole('option')).toHaveCount(1);
  await tecla(page, 'Enter');
  await expect(lista).toHaveText('José Núñez');
  await enFoco(lista);
  await tecla(page, 'Tab', 'Enter');
  await expect(lista).toHaveText('Elige un cliente');
  await enFoco(lista);
  await tecla(page, '1', '2', '.');
  await expect(page.getByRole('option')).toHaveText(/Ana Pérez/);
  await tecla(page, 'Tab');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(lista).toHaveText('Elige un cliente');
});

test('selector de opciones: las flechas eligen y saltean la deshabilitada', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const grupo = page.getByRole('radiogroup', { name: 'Período' });
  await grupo.getByRole('radio', { name: 'Mes' }).focus();
  await tecla(page, 'ArrowRight');
  await expect(grupo.getByRole('radio', { name: 'Semana' })).toBeChecked();
});

test('modal: el foco entra, no se escapa, y vuelve al cerrar', async ({ page }) => {
  await abrir(page, '/app/galeria');
  const boton = page.getByRole('button', { name: 'Ver comprobante' });
  await boton.focus();
  await tecla(page, 'Enter');
  const cuadro = page.getByRole('dialog', { name: 'Comprobante 1042' });
  await enFoco(cuadro.getByRole('button', { name: 'Cerrar' }));
  for (const t of ['Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    await tecla(page, t);
    await expect(cuadro.locator(':focus'), `salió del cuadro con ${t}`).toHaveCount(1);
  }
  await tecla(page, 'Escape');
  await expect(cuadro).toHaveCount(0);
  await enFoco(boton);
  await boton.click();
  await avanzar(page);
  await page.mouse.click(20, 20);
  await avanzar(page);
  await expect(cuadro).toHaveCount(0);
});

test('pestañas: las flechas saltean la deshabilitada y dan la vuelta', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const fila = page.getByRole('tablist', { name: 'Pestañas segmented' });
  await fila.getByRole('tab', { name: /Todo/ }).focus();
  for (const nombre of [/Pagos/, /Equipo/, /Todo/]) {
    await tecla(page, 'ArrowRight');
    await enFoco(fila.getByRole('tab', { name: nombre }));
  }
});

test('fecha: se escribe, y se elige en el calendario', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const campo = page.getByLabel('Fecha', { exact: true });
  await campo.fill('');
  await campo.pressSequentially('15042026');
  await expect(campo).toHaveValue('15/04/2026');
  await tecla(page, 'Escape');

  await page.locator('[data-pieza="date-input"]').getByRole('button').first().click();
  await avanzar(page);
  const calendario = page.getByRole('dialog');
  await calendario.getByText('20', { exact: true }).click();
  await avanzar(page);
  await expect(campo).toHaveValue('20/04/2026');
});

test('calendario: se abre, se recorre y se elige sin mouse', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const campo = page.getByLabel('Fecha', { exact: true });
  const calendario = page.getByRole('dialog', { name: 'Calendario' });
  await campo.focus();
  await tecla(page, 'ArrowDown');
  await enFoco(calendario.getByRole('button', { name: 'martes 10 de marzo de 2026' }));
  await tecla(page, 'ArrowDown', 'ArrowRight', 'PageDown');
  await enFoco(calendario.getByRole('button', { name: 'sábado 18 de abril de 2026' }));
  await tecla(page, 'Enter');
  await expect(calendario).toHaveCount(0);
  await expect(campo).toHaveValue('18/04/2026');
  await enFoco(page.locator('[data-pieza="date-input"]').getByRole('button', { name: 'Elegir fecha' }).first());

  await tecla(page, 'Enter');
  await calendario.getByRole('button', { name: /^2026/ }).focus();
  await tecla(page, 'Enter', 'ArrowLeft', 'Enter', 'ArrowDown', 'Enter', 'Enter');
  await expect(campo).toHaveValue('18/07/2025');
  await tecla(page, 'Enter', 'Escape');
  await expect(calendario).toHaveCount(0);
});

test('fecha: una que no existe se avisa al salir, y no se borra', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const campo = page.getByLabel('Fecha', { exact: true });
  await campo.fill('');
  await campo.pressSequentially('31022026');
  await expect(campo).toHaveValue('31/02/2026');
  const aviso = page.locator('[data-pieza="date-input"]').getByRole('alert');
  await expect(aviso).toHaveCount(0);
  await tecla(page, 'Tab', 'Tab');
  await expect(aviso).toContainText('no existe');
  await expect(campo).toHaveValue('31/02/2026');
});

test('tabla: se ordena y se pasa de página sin mouse', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const pieza = page.locator('[data-pieza="tabla"]');
  const primera = pieza.locator('tbody tr').first();
  await expect(primera).toContainText('Cliente 1');
  await pieza.getByRole('button', { name: 'Ordenar por Cliente' }).focus();
  await tecla(page, 'Enter');
  await expect(pieza.getByRole('columnheader', { name: /Cliente/ })).toHaveAttribute('aria-sort', 'descending');
  await expect(primera).toContainText('Cliente 45');
  await pieza.getByRole('button', { name: 'Página siguiente' }).focus();
  await tecla(page, 'Enter', 'Enter');
  await expect(pieza.getByRole('status')).toHaveText('9–12 de 45');
  await expect(primera).toContainText('Cliente 37');
});

test('calendario: no deja elegir fuera de los límites', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const pieza = page.locator('[data-pieza="date-input-calendario"]');
  const elegida = pieza.locator('output');
  for (const [dia, queda] of [['5', '2026-03-05'], ['4', '2026-03-05'], ['25', '2026-03-25'], ['26', '2026-03-25']]) {
    await pieza.getByText(dia, { exact: true })[Number(dia) > 20 ? 'last' : 'first']().click({ force: true });
    await avanzar(page);
    await expect(elegida, `al tocar el ${dia}`).toHaveText(queda);
  }
});

test('campos: tocar el nombre lleva al campo', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  for (const pieza of ['date-input', 'email-input', 'phone-input']) {
    const caja = page.locator(`[data-pieza="${pieza}"]`);
    await caja.locator('label').first().click();
    await avanzar(page);
    await enFoco(caja.getByRole('combobox').or(caja.getByRole('textbox')).first());
  }
});

test('menú de acciones: la opción deshabilitada no se puede elegir', async ({ page }) => {
  await abrir(page, '/galeria/piezas');
  const boton = page.locator('[data-pieza="section-hero-slim"]').getByRole('button', { name: 'Más' });
  await boton.focus();
  await tecla(page, 'Enter');
  await expect(page.getByRole('menuitem', { name: /PDF/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Excel/ })).toBeDisabled();
  await tecla(page, 'Escape');
  await enFoco(boton);
});
