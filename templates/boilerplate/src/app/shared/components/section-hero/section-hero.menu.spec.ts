import { heroMenuModel } from './section-hero.menu';

describe('heroMenuModel', () => {
  it('sin encabezados, deja los ítems sueltos y cada uno avisa cuál se eligió', () => {
    const elegidos: string[] = [];
    const model = heroMenuModel(
      [
        { id: 'csv', label: 'CSV' },
        { id: 'pdf', label: 'PDF' },
      ],
      (id) => elegidos.push(id),
    );

    expect(model.map((item) => item.label)).toEqual(['CSV', 'PDF']);
    model[1].command?.({});
    expect(elegidos).toEqual(['pdf']);
  });

  it('con encabezados, agrupa los ítems bajo el suyo', () => {
    const model = heroMenuModel(
      [
        { id: 'h1', label: 'Descargar', header: true },
        { id: 'csv', label: 'CSV' },
        { id: 'pdf', label: 'PDF' },
        { id: 'h2', label: 'Enviar', header: true },
        { id: 'mail', label: 'Por correo' },
      ],
      () => {},
    );

    expect(model.map((group) => [group.label, group.items?.map((item) => item.label)])).toEqual([
      ['Descargar', ['CSV', 'PDF']],
      ['Enviar', ['Por correo']],
    ]);
  });

  it('lo que va antes del primer encabezado queda en un grupo sin título y se puede elegir', () => {
    const model = heroMenuModel(
      [
        { id: 'todo', label: 'Todo' },
        { id: 'h1', label: 'Por formato', header: true },
        { id: 'csv', label: 'CSV' },
      ],
      () => {},
    );

    expect(model[0]).toMatchObject({ separator: true, visible: false });
    expect(model[0].items?.[0]).toMatchObject({ actionId: 'todo', visible: true });
  });

  it('el motivo de un ítem deshabilitado también se anuncia', () => {
    const [item] = heroMenuModel(
      [{ id: 'pdf', label: 'PDF', disabled: true, hint: 'Todavía no hay datos' }],
      () => {},
    );

    expect(item).toMatchObject({
      label: 'PDF. Todavía no hay datos',
      text: 'PDF',
      disabled: true,
    });
  });
});
