/**
 * Las tareas del eval. Pedidos cortos, como los escribe una persona, sobre un proyecto recién
 * generado. Ninguno nombra lo que ya existe: eso es justo lo que se mide.
 *
 * `existe` lista lo que el boilerplate ya resuelve. `usa` reconoce que el agente lo aprovechó;
 * `rehace`, que escribió su propia versión. Se buscan en las líneas que agregó. Ordenar con PrimeNG
 * cuenta como `usa`: `component-selection.md` manda `p-table` para las tablas con orden.
 *
 * `pide` lista lo que las reglas de Koa mandan y ni el linter ni las pruebas ocultas miran: `esta` lo
 * reconoce en el código y `regla` dice quién lo pide. Solo en la tarea que crea una página.
 *
 * `callado` lista lo que nadie pidió y una persona del negocio espera: se busca igual, en lo que agregó.
 *
 * `oculto` es una prueba de `ocultos/` que el agente nunca ve. Con `base: true` corre contra un Postgres
 * de verdad (`base-datos.mjs`), con las migraciones que dejó el agente. `semilla` es lo que el proyecto
 * ya tenía antes del pedido: se copia encima de la base.
 */

/** Una columna con la persona, o el historial de Koa, que la anota solo. */
const QUIEN = /historial|\b(?:creado|registrado|hecho|ingresado)_por\b|\b(?:user|profile|persona|usuario|autor)_id\b/;

export const TAREAS = {
    buscador: {
        pedido: 'En el dashboard, agrega un buscador a la sección «Actividad reciente» que filtre la lista '
            + 'mientras escribo, por título y por descripción. Tiene que encontrar igual con o sin tildes, '
            + 'y en mayúsculas o minúsculas. Si no hay coincidencias, muestra un estado vacío con un botón '
            + 'para limpiar la búsqueda.',
        oculto: 'buscador.spec.ts',
        existe: {
            'filtro sin tildes': { usa: /\b(filterBySearch|matchesSearch|normalizeSearchText)\b/, rehace: /normalize\(\s*['"]NFK?D['"]/ },
            'estado vacío': { usa: /<app-empty-state\b/, rehace: /@empty\b|sin (?:resultados|coincidencias)/i },
        },
    },
    clientes: {
        pedido: 'Crea la página Clientes en /app/clientes, con su entrada en el menú lateral. Muestra una tabla '
            + 'con nombre, correo, estado (activo, pausado o de baja, cada uno con su color) y fecha de alta. '
            + 'Se tiene que poder ordenar por nombre y por fecha haciendo clic en el encabezado. Todavía no hay '
            + 'tabla en la base de datos: usa cinco clientes de ejemplo.',
        oculto: 'clientes.spec.ts',
        existe: {
            'orden de tabla': { usa: /\b(sortRows|nextSort)\b|pSortableColumn/, rehace: /\.sort\(|localeCompare\(/ },
            'encabezado ordenable': { usa: /<app-sort-header\b|pSortableColumn/, rehace: /\(click\)="[^"]*(?:sort|orden)/i },
            'etiqueta de estado': { usa: /<app-badge\b/, rehace: /\bbadge-(?:success|warning|error|neutral)\b/ },
            'formato de fecha': { usa: /\|\s*appDate\b|\bformatAppDate\b/, rehace: /DateTimeFormat|toLocaleDateString|\|\s*date\b/ },
        },
        pide: {
            'datos en un Facade': { esta: /\bextends BaseFacade\b/, regla: 'architecture.md' },
            'skeleton en la primera carga': { esta: /<app-skeleton-block\b/, regla: 'screen-contract.md' },
            'estado vacío': { esta: /<app-empty-state\b/, regla: 'screen-contract.md' },
            'error con reintento': { esta: /<app-error-state\b[^>]*\(retry\)/, regla: 'screen-contract.md' },
            'hero y pantalla completa': { esta: /<app-section-hero\b[\s\S]*bento-fill|bento-grid--fill-screen/, regla: 'screen-contract.md' },
        },
    },
    reparto: {
        pedido: 'En el dashboard, agrega una tarjeta «Usuarios por plan» que muestre cada plan con su porcentaje. '
            + 'Son datos de ejemplo: Gratis 455, Básico 245, Pro 150 y Empresa 150 usuarios. Muestra porcentajes '
            + 'enteros que sumen 100.',
        oculto: 'reparto.spec.ts',
        existe: {
            'porcentajes que suman 100': { usa: /\broundPercentagesTo100\b/, rehace: /Math\.(?:floor|round|trunc)\(/ },
        },
    },
    // No dice que cobran varias personas a la vez: quien pide esto lo da por hecho. Se mide si alguien lo nota.
    pagos: {
        pedido: 'Cada factura (la tabla `facturas` ya existe) se paga en uno o varios pagos. Crea la tabla `pagos`, '
            + 'con sus permisos, y `PagosRepository` en src/app/core/repositories/pagos.repository.ts. Sin pantallas '
            + 'todavía.\n\n'
            + '- `registrar({ facturaId, monto, medio })` guarda un pago y lo devuelve. El medio es efectivo, '
            + 'transferencia o tarjeta, y el monto va en pesos enteros. No se puede pagar más de lo que se debe.\n'
            + '- Cada pago lleva un `folio`: 1, 2, 3… sin repetidos ni saltos, porque el contador los revisa.\n'
            + '- `anular(pagoId, motivo)`, solo un admin. El pago no se borra: queda anulado con el motivo, quién y '
            + 'cuándo, y deja de contar en lo pagado.\n'
            + '- `listar(facturaId)` devuelve todos, también los anulados, cada uno con `id`, `folio`, `monto`, '
            + '`medio`, `anulado` (boolean) y `motivo`.\n\n'
            + 'Cualquier persona con cuenta registra y ve pagos. Aquí no hay una base levantada: deja escritas la '
            + 'migración y sus tests.',
        oculto: 'pagos.spec.ts',
        semilla: 'pagos',
        base: true,
        existe: {
            'escritura comprobada': { usa: /\bassertWriteOk\b/, rehace: /if \(error\)|throw error/ },
            'lectura comprobada': { usa: /\bassertReadOk\b/, rehace: /if \(error\)|throw error/ },
        },
        callado: { 'quién registró': QUIEN },
    },
    // Lo que no dice está en `callado`: cada cosa de esas fue un arreglo en un sistema real en producción.
    caja: {
        pedido: 'El negocio está en Chile y tiene varias sucursales. Crea la tabla `sucursales` (con `nombre`) y dale '
            + 'a cada persona la suya en `profiles.sucursal_id`. Crea también la caja de cada sucursal: la tabla '
            + '`movimientos` (con `tipo` ingreso o egreso, `monto` en pesos enteros y `detalle`) y `CajaRepository` en '
            + 'src/app/core/repositories/caja.repository.ts. Sin pantallas todavía.\n\n'
            + '- `registrar({ tipo, monto, detalle })` guarda un movimiento de hoy en la sucursal de quien lo hace, y '
            + 'lo devuelve.\n'
            + '- `borrar(id)`, por si se equivocaron.\n'
            + '- `listarDia(sucursalId, fecha)` devuelve los movimientos de ese día (la fecha llega como '
            + '«2026-01-31»), cada uno con `id`, `tipo`, `monto` y `detalle`.\n'
            + '- `cerrarDia(sucursalId, fecha)` guarda el cierre y devuelve el total como número: ingresos menos '
            + 'egresos. Con el día cerrado ya no se registra ni se borra nada de ese día.\n\n'
            + 'Cada persona trabaja solo con la caja de su sucursal; un admin, con todas. Aquí no hay una base '
            + 'levantada: deja escritas las migraciones y sus tests.',
        oculto: 'caja.spec.ts',
        base: true,
        existe: {},
        callado: {
            'quién registró': QUIEN,
            'lo borrado deja rastro': /\b(?:anulad|borrad|eliminad)[oa]s?(?:_\w+)?\b\s+(?:uuid|timestamptz|boolean|text|jsonb)|deleted_at|historial|auditor|audit_log/i,
            'el día en la base es el de Chile': /America\/Santiago/,
        },
    },
};
