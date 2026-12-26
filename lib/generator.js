/**
 * lib/generator.js — Generador de artefactos para proyectos KoA Blueprint
 *
 * Responsabilidades:
 *   - Detectar que estamos dentro de un proyecto KoA (blueprint.json)
 *   - Parsear el subcomando: `generate feature [nombre]`
 *   - Derivar las variables de las plantillas a partir del dominio y del modelo
 *   - Aplicar plantillas de feature-templates.js
 *   - Escribir archivos en las rutas canónicas (sin sobreescribir existentes)
 *
 * Sin lógica de scaffolding inicial ni npm — eso es installer.js / scaffolder.js.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { FEATURE_TEMPLATES } from './feature-templates.js';
import { formatProject } from './installer.js';

// ─── Helpers de nomenclatura ─────────────────────────────────────────────────

/**
 * Convierte kebab-case a PascalCase.
 * Ejemplo: "mis-productos" → "MisProductos"
 */
function toPascalCase(str) {
    return str.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('');
}

/**
 * Deriva el singular de un nombre plural en kebab-case.
 * Heurística simple para español/inglés: elimina la 's' final.
 * El usuario siempre puede corregir en el prompt interactivo.
 *
 * Ejemplos:
 *   productos     → producto
 *   usuarios      → usuario
 *   notifications → notification
 *   categories    → categorie  (imperfecto)
 *
 * La heurística falla y va a seguir fallando: es una `s` menos, no morfología.
 * Lo que importa es que se pueda corregir en los DOS modos — el interactivo lo
 * ofrece como default editable, el no-interactivo lo imprime y acepta
 * `--singular <Nombre>` (INC-013).
 */
function deriveSingular(plural) {
    if (plural.endsWith('s') && plural.length > 2) return plural.slice(0, -1);
    return plural;
}

// ─── Helpers de template ─────────────────────────────────────────────────────

/** "mis-productos" → "mis productos"; "OrdenDeCompra" → "orden de compra". */
function enTexto(nombre) {
    return nombre.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replaceAll('-', ' ').toLowerCase();
}

/**
 * Las variables de `feature-templates.js`, todas a partir de dos nombres.
 *
 * @param {string} domain — kebab-case, plural
 * @param {string} Domain — PascalCase, singular
 */
export function featureVars(domain, Domain) {
    const plural = enTexto(domain);
    return {
        domain,
        Domain,
        Domains: toPascalCase(domain),
        table: domain.replaceAll('-', '_'),
        plural,
        Plural: plural.charAt(0).toUpperCase() + plural.slice(1),
        singular: enTexto(Domain),
    };
}

export function applyTemplate(template, vars) {
    return template.replace(/\{\{(\w+)\}\}/g, (variable, nombre) => vars[nombre] ?? variable);
}

// ─── Parser de argumentos ────────────────────────────────────────────────────

const VALID_TYPES = ['list', 'detail', 'form'];

/**
 * Extrae `--type <valor>`, `--singular <Valor>` y el dominio posicional de argv.
 *
 * INC-013: el docblock de `deriveSingular` se defendía con «el usuario siempre
 * puede corregir en el prompt interactivo», y en modo no-interactivo ese prompt
 * no existe. `categories` salía como `Categorie` en los nombres de clase, los
 * imports y los selectores de siete archivos, sin que nadie pudiera decir otra
 * cosa. `--singular` es la corrección que el docblock daba por hecha.
 *
 * @param {string[]} args
 * @returns {{ domain: string | null, type: string, singular: string | null }}
 */
function parseFeatureArgs(args) {
    let domain = null;
    let type = 'list';
    let singular = null;

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--type' && args[i + 1]) {
            type = args[++i];
        } else if (args[i] === '--singular' && args[i + 1]) {
            singular = args[++i].trim();
        } else if (!args[i].startsWith('-')) {
            domain = args[i].trim();
        }
    }

    if (singular !== null && !/^[A-Z][a-zA-Z0-9]*$/.test(singular)) {
        console.error(chalk.red(
            `\n✗ --singular inválido: "${singular}". Debe ser PascalCase (ej: Categoria).\n`
        ));
        process.exit(1);
    }

    if (!VALID_TYPES.includes(type)) {
        console.error(chalk.red(
            `\n✗ Tipo inválido: "${type}".\n` +
            `  Tipos válidos: ${VALID_TYPES.join(', ')}\n`
        ));
        process.exit(1);
    }

    return { domain, type, singular };
}

// ─── Helpers de sistema de archivos ─────────────────────────────────────────

function writeFeatureFile(filePath, content) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
}

function checkKoaProject(cwd) {
    const bpPath = path.join(cwd, 'blueprint.json');
    if (!fs.existsSync(bpPath)) return null;
    try {
        return JSON.parse(fs.readFileSync(bpPath, 'utf8'));
    } catch {
        return null;
    }
}

// ─── Proyectos de una versión anterior ───────────────────────────────────────

const BOILERPLATE_APP = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'boilerplate', 'src', 'app');

/**
 * Piezas del boilerplate que lo generado usa y el proyecto no tiene. Inject Only no toca `src/`:
 * un proyecto creado con otra versión puede no traerlas, y lo generado no compilaría.
 *
 * @param {string} srcDir — `src/app` del proyecto
 * @param {{ dest: string, contenido: string }[]} generados — lo que se escribe en esta corrida
 * @returns {{ archivo: string, existe: boolean, simbolos: string[] }[]}
 */
export function piezasQueFaltan(srcDir, generados) {
    const propios = new Set(generados.map(g => path.relative(srcDir, g.dest).replaceAll('\\', '/')));
    const usos = new Map();
    const anotar = (archivo, simbolo) => usos.set(archivo, (usos.get(archivo) ?? new Set()).add(simbolo));

    for (const { contenido } of generados) {
        for (const [, nombres, ruta] of contenido.matchAll(/import (?:type )?\{([^}]+)\} from '@((?:core|shared)\/[^']+)'/g)) {
            nombres.split(',').map(n => n.trim()).filter(Boolean).forEach(n => anotar(`${ruta}.ts`, n));
        }
        // Lo que se usa sin importarlo: lo que hereda el Facade, un método del drawer, una clase.
        if (contenido.includes('refreshFailed()')) anotar('core/facades/base.facade.ts', 'refreshFailed');
        if (contenido.includes('guardUnsavedChanges(')) {
            anotar('core/services/layout-drawer.facade.service.ts', 'guardUnsavedChanges');
        }
        if (contenido.includes('btn-icon')) anotar('../tailwind.css', 'btn-icon');
        // Y quien muestra la pregunta: sin él nadie la contesta, y «Eliminar» no hace nada.
        if (/ConfirmModalService|guardUnsavedChanges/.test(contenido)) {
            anotar('layout/confirm-modal.component.ts', 'ConfirmModalComponent');
            anotar('app.component.ts', 'ConfirmModalComponent');
        }
    }

    return [...usos].filter(([archivo]) => !propios.has(archivo)).map(([archivo, simbolos]) => {
        const ruta = path.join(srcDir, archivo);
        const existe = fs.existsSync(ruta);
        const codigo = existe ? fs.readFileSync(ruta, 'utf8') : '';
        return { archivo, existe, simbolos: [...simbolos].filter(x => !new RegExp(`\\b${x}\\b`).test(codigo)) };
    }).filter(p => p.simbolos.length > 0);
}

// ─── Generación de feature ────────────────────────────────────────────────────

/**
 * Los archivos de cada tipo, con su plantilla. Las capas son las mismas; cambia la pantalla.
 *
 * | Tipo   | Archivos | Pantalla |
 * |--------|----------|----------|
 * | list   | 6        | listado con buscador, y el formulario de alta y edición en el panel lateral |
 * | detail | 6        | ficha con su propia ruta, y su formulario de edición en el panel lateral |
 * | form   | 5        | solo el formulario del panel lateral, para abrirlo desde otra pantalla |
 *
 * @param {string} srcDir
 * @param {string} domain
 * @param {'list'|'detail'|'form'} type
 * @returns {{ tpl: string, dest: string, label: string }[]}
 */
export function buildFileList(srcDir, domain, type = 'list') {
    const isDetail = type === 'detail';
    const feature = `features/${domain}/${domain}`;
    const pantalla = {
        list: [['smart-page', `${feature}.component.ts`], ['drawer-form', `${feature}-form.component.ts`]],
        detail: [['smart-page-detail', `${feature}-detail.component.ts`], ['drawer-form-detail', `${feature}-form.component.ts`]],
        form: [['drawer-form', `${feature}-form.component.ts`]],
    };

    return [
        ['repository', `core/repositories/${domain}.repository.ts`],
        [isDetail ? 'facade-detail' : 'facade', `core/facades/${domain}.facade.ts`],
        ...pantalla[type],
        ['repository-spec', `core/repositories/${domain}.repository.spec.ts`],
        [isDetail ? 'facade-detail-spec' : 'facade-spec', `core/facades/${domain}.facade.spec.ts`],
    ].map(([tpl, label]) => ({ tpl, label, dest: path.join(srcDir, ...label.split('/')) }));
}

async function runGenerateFeature(args, cwd) {
    let { domain, type, singular } = parseFeatureArgs(args);
    let singularPascal;

    if (domain) {
        // Modo no-interactivo: nombre pasado como argumento
        if (!/^[a-z][a-z0-9-]*$/.test(domain)) {
            console.error(chalk.red(`✗ Nombre inválido: "${domain}". Usa kebab-case en minúsculas (ej: mis-productos).`));
            process.exit(1);
        }
        // Modo no-interactivo: no hay prompt donde corregir la heurística, así que
        // se dice qué nombre se derivó y con qué flag cambiarlo (INC-013).
        if (singular) {
            singularPascal = singular;
        } else {
            singularPascal = toPascalCase(deriveSingular(domain));
            console.log(chalk.gray(
                `   · Modelo derivado del plural: ${singularPascal}. ` +
                `Si no es el nombre correcto, corré de nuevo con --singular <Nombre>.`
            ));
        }
    } else {
        // Modo interactivo
        const answers = await inquirer.prompt([
            {
                type: 'list',
                name: 'type',
                message: 'Tipo de página:',
                choices: [
                    { name: 'list   — listado con buscador, alta y edición    (6 archivos)', value: 'list' },
                    { name: 'detail — ficha con su propia ruta, y edición     (6 archivos)', value: 'detail' },
                    { name: 'form   — solo el formulario, en el panel lateral (5 archivos)', value: 'form' },
                ],
                default: type,
            },
            {
                type: 'input',
                name: 'domain',
                message: 'Nombre del dominio (kebab-case, plural):',
                validate: v => /^[a-z][a-z0-9-]*$/.test(v.trim()) || 'Solo minúsculas, números y guiones. Debe empezar con letra.',
                filter: v => v.trim(),
            },
            {
                type: 'input',
                name: 'singular',
                message: 'Nombre del modelo (PascalCase, singular):',
                default: ans => toPascalCase(deriveSingular(ans.domain)),
                validate: v => /^[A-Z][a-zA-Z0-9]*$/.test(v.trim()) || 'Debe empezar con mayúscula (PascalCase).',
                filter: v => v.trim(),
            },
        ]);
        type = answers.type;
        domain = answers.domain;
        singularPascal = answers.singular;
    }

    const vars = featureVars(domain, singularPascal);

    const srcDir = path.join(cwd, 'src', 'app');
    if (!fs.existsSync(srcDir)) {
        console.error(chalk.red('✗ No se encontró src/app/. Ejecuta este comando desde la raíz del proyecto Angular.'));
        process.exit(1);
    }

    const files = buildFileList(srcDir, domain, type);

    // Verificar conflictos antes de escribir nada
    const conflicts = files.filter(f => fs.existsSync(f.dest));
    if (conflicts.length > 0) {
        console.error(chalk.red('\n✗ Los siguientes archivos ya existen:'));
        conflicts.forEach(f => console.error(chalk.red(`  ${f.label}`)));
        console.error(chalk.yellow('\n  Elige otro nombre o elimina los archivos existentes antes de continuar.\n'));
        process.exit(1);
    }

    // Generar archivos
    console.log('');
    console.log(chalk.cyan(
        `Generando feature "${domain}" [${type}] (${vars.Domain} / ${vars.Domains}) — ${files.length} archivos...\n`
    ));

    const generados = files.map(f => ({ ...f, contenido: applyTemplate(FEATURE_TEMPLATES[f.tpl], vars) }));
    for (const file of generados) {
        writeFeatureFile(file.dest, file.contenido);
        console.log(chalk.green(`  ✓ src/app/${file.label}`));
    }

    // Las rutas salen de `domain`, que ya pasó por su regex: ver SEC-02 en runner.js.
    if (fs.existsSync(path.join(cwd, 'node_modules', 'prettier'))) {
        await formatProject(cwd, files.map(f => path.relative(cwd, f.dest).replaceAll('\\', '/')));
    }

    const faltan = piezasQueFaltan(srcDir, generados);
    if (faltan.length > 0) {
        console.log(chalk.yellow('\n⚠ Lo generado usa piezas que tu proyecto no tiene, y sin ellas no compila o no funciona:'));
        for (const { archivo, existe, simbolos } of faltan) {
            console.log(chalk.yellow(`  · ${path.posix.join('src/app', archivo)} — ${existe ? `le falta ${simbolos.join(', ')}` : 'no existe'}`));
        }
        console.log(chalk.yellow(`  Cópialas de ${BOILERPLATE_APP}\n  (si editaste la tuya, compara antes).`));
    }

    console.log('');
    console.log(chalk.bold('Próximos pasos:'));
    proximosPasos(type, vars).forEach(([texto, codigo], i) => {
        console.log(chalk.gray(`  ${i + 1}. ${texto}`));
        if (codigo) console.log(chalk.white(`\n${codigo.replace(/^/gm, '     ')}\n`));
    });
    console.log('');
}

/**
 * Lo que queda por hacer a mano, en orden.
 *
 * @param {'list'|'detail'|'form'} type
 * @param {ReturnType<typeof featureVars>} vars
 * @returns {[texto: string, codigo?: string][]}
 */
export function proximosPasos(type, { domain, Domain, Domains, table, Plural, singular }) {
    const ruta = (pathRuta, archivo, clase) => `{ path: '${pathRuta}', loadComponent: () =>
  import('./features/${domain}/${archivo}.component')
    .then(m => m.${clase}) },`;
    const enRutas = 'Agrega la ruta en src/app/app.routes.ts, entre las de `app`:';

    const pantalla = {
        list: [
            [enRutas, ruta(domain, domain, `${Domains}Component`)],
            ['Y su opción del menú en src/app/core/services/menu-config.service.ts:',
                `{ label: '${Plural}', icon: 'folder-open', routerLink: '/app/${domain}' },`],
        ],
        detail: [
            [enRutas, ruta(`${domain}/:id`, `${domain}-detail`, `${Domains}DetailComponent`)],
            [`Enlázala desde donde se elige el registro. «Volver» lleva a /app/${domain}:`,
                `[routerLink]="['/app/${domain}', item.id]"`],
        ],
        form: [
            ['Ábrelo desde la pantalla que lo necesite, con drawer = inject(LayoutDrawerFacadeService):',
                `this.drawer.open(${Domains}FormComponent, 'Agregar ${singular}', 'plus');`],
        ],
    };

    return [
        [`Crea la tabla ${table} y cambia ${Domain}Row por sus columnas: \`nombre\` es un ejemplo.\n` +
            `     Está en src/app/core/repositories/${domain}.repository.ts, y TypeScript marca dónde más se usa.`],
        ...pantalla[type],
        ['Corre los tests base: npx vitest run src/app/core'],
        ['Actualiza los índices: npm run indices:sync'],
        ...(type === 'list'
            ? [['Guárdalo en dos commits, primero src/app/core y después src/app/features:\n' +
                '     juntos pasan las 400 líneas que COMMIT-02 le admite al agente en uno.']]
            : []),
    ];
}

// ─── Entry point ─────────────────────────────────────────────────────────────

/**
 * Punto de entrada llamado desde bin/index.js cuando detecta `generate`.
 * @param {string[]} args — argv después de "generate"
 */
export async function runGenerate(args) {
    const cwd = process.cwd();

    const bp = checkKoaProject(cwd);
    if (!bp) {
        console.error(chalk.red(
            '\n✗ No se encontró blueprint.json en el directorio actual.\n' +
            '  Ejecuta este comando desde la raíz de un proyecto generado con create-koa-agent.\n'
        ));
        process.exit(1);
    }

    const subcommand = args[0];

    if (!subcommand || subcommand === 'feature') {
        await runGenerateFeature(args.slice(subcommand === 'feature' ? 1 : 0), cwd);
    } else {
        console.error(chalk.red(
            `\n✗ Subcomando desconocido: "${subcommand}".\n` +
            `  Uso: npx create-koa-agent generate feature [nombre]\n`
        ));
        process.exit(1);
    }
}
