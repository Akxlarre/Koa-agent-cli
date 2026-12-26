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
 * `oculto` es una prueba de `ocultos/` que el agente nunca ve.
 */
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
            // `layout-blueprints.md` dice lo contrario para una lista: no es mejor ni peor, es a cuál le hizo caso.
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
};
