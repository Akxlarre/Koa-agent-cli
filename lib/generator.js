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

/** Kebab-case: los guiones van entre letras o números, nunca sueltos al final ni dobles. */
const DOMINIO = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const USO = `  Uso: create-koa-agent generate feature [nombre] [--type ${VALID_TYPES.join('|')}] [--singular Nombre]\n`;

function salirConUso(mensaje) {
    console.error(chalk.red(`\n✗ ${mensaje}\n`) + USO);
    process.exit(1);
}

/**
 * Extrae `--type <valor>`, `--singular <Valor>` y el dominio posicional de argv.
 *
 * INC-013: el docblock de `deriveSingular` se defendía con «el usuario siempre
 * puede corregir en el prompt interactivo», y en modo no-interactivo ese prompt
 * no existe. `categories` salía como `Categorie` en los nombres de clase, los
 * imports y los selectores de siete archivos, sin que nadie pudiera decir otra
 * cosa. `--singular` es la corrección que el docblock daba por hecha.
 *
 * Lo que no entiende para el comando. Antes lo salteaba: con dos nombres generaba solo el último,
 * y `--typo detail` creaba una feature llamada «detail».
 *
 * @param {string[]} args
 * @returns {{ domain: string | null, type: string, singular: string | null }}
 */
function parseFeatureArgs(args) {
    let domain = null;
    let type = 'list';
    let singular = null;

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--type' || args[i] === '--singular') {
            const valor = args[i + 1];
            if (!valor || valor.startsWith('-')) salirConUso(`A ${args[i]} le falta el valor.`);
            if (args[i] === '--type') type = valor;
            else singular = valor.trim();
            i++;
        } else if (args[i].startsWith('-')) {
            salirConUso(`No conozco la opción ${args[i]}.`);
        } else if (domain !== null) {
            salirConUso(`Recibí dos nombres, "${domain}" y "${args[i]}". Genera una feature por vez.`);
        } else {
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
 * La ficha lleva su propio Facade y su formulario, así la lista y la ficha de un mismo dominio
 * conviven. El Repository es uno: si ya está, se usa ese (`faltaEnRepositorio`).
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
        detail: [['smart-page-detail', `${feature}-detail.component.ts`], ['drawer-form-detail', `${feature}-detail-form.component.ts`]],
        form: [['drawer-form', `${feature}-form.component.ts`]],
    };

    const facade = `core/facades/${domain}${isDetail ? '-detail' : ''}.facade`;

    return [
        ['repository', `core/repositories/${domain}.repository.ts`],
        [isDetail ? 'facade-detail' : 'facade', `${facade}.ts`],
        ...pantalla[type],
        ['repository-spec', `core/repositories/${domain}.repository.spec.ts`],
        [isDetail ? 'facade-detail-spec' : 'facade-spec', `${facade}.spec.ts`],
    ].map(([tpl, label]) => ({ tpl, label, dest: path.join(srcDir, ...label.split('/')) }));
}

/** Con `extensions.moddatetime`, que trae Supabase: no hace falta escribir una función. */
const triggerDeVersion = (table) => `updated_at timestamptz NOT NULL DEFAULT now(),   -- en el CREATE TABLE

CREATE EXTENSION IF NOT EXISTS moddatetime WITH SCHEMA extensions;
DROP TRIGGER IF EXISTS ${table}_updated_at ON public.${table};
CREATE TRIGGER ${table}_updated_at BEFORE UPDATE ON public.${table}
  FOR EACH ROW EXECUTE FUNCTION extensions.moddatetime(updated_at);`;

const triggerDeHistorial = (table) => `DROP TRIGGER IF EXISTS ${table}_historial ON public.${table};
CREATE TRIGGER ${table}_historial AFTER INSERT OR UPDATE OR DELETE ON public.${table}
  FOR EACH ROW EXECUTE FUNCTION private.guardar_historial();`;

/** Lo que la pantalla de cada tipo le pide al Repository. */
const METODOS = { list: ['findAll', 'create', 'update', 'remove'], detail: ['findById', 'update'] };
METODOS.form = METODOS.list; // usa el mismo Facade que la lista

/**
 * Qué le falta a un Repository que ya existe para que la pantalla nueva lo use. Vacío: sirve.
 *
 * @param {string} codigo
 * @param {'list'|'detail'|'form'} type
 * @param {{ Domain: string, Domains: string }} vars
 * @returns {string[]}
 */
export function faltaEnRepositorio(codigo, type, { Domain, Domains }) {
    return [`${Domains}Repository`, `${Domain}Row`, `${Domain}Input`]
        .filter(n => !new RegExp(`export (?:class|interface|type) ${n}\\b`).test(codigo))
        .concat(METODOS[type].filter(m => !new RegExp(`\\b${m}\\s*\\(`).test(codigo)).map(m => `${m}()`));
}

async function runGenerateFeature(args, cwd) {
    let { domain, type, singular } = parseFeatureArgs(args);
    let singularPascal;

    if (domain) {
        // Modo no-interactivo: nombre pasado como argumento
        if (!DOMINIO.test(domain)) {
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
                validate: v => DOMINIO.test(v.trim()) || 'Minúsculas, números y guiones entre palabras. Debe empezar con letra.',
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

    let files = buildFileList(srcDir, domain, type);

    // La otra pantalla del mismo dominio ya trajo el Repository: se usa ese, con su spec.
    const repositorio = files.find(f => f.tpl === 'repository');
    const reusa = fs.existsSync(repositorio.dest);
    if (reusa) {
        const falta = faltaEnRepositorio(fs.readFileSync(repositorio.dest, 'utf8'), type, vars);
        if (falta.length > 0) {
            salirConUso(`${repositorio.label} ya existe y no tiene ${falta.join(', ')}.\n` +
                '  Agrégaselo, o usa --singular si el modelo se llama distinto.');
        }
        files = files.filter(f => !f.tpl.startsWith('repository'));
    }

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

    if (reusa) console.log(chalk.gray(`  · src/app/${repositorio.label} ya existe: lo usa también esta pantalla\n`));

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
    proximosPasos(type, vars, { reusa }).forEach(([texto, codigo], i) => {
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
 * @param {{ reusa?: boolean }} [opciones] `reusa`: el Repository ya estaba, así que la tabla también
 * @returns {[texto: string, codigo?: string][]}
 */
export function proximosPasos(type, { domain, Domain, Domains, table, Plural, singular }, { reusa = false } = {}) {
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
        reusa
            ? [`Si ${Domain}Row no tiene \`nombre\`, que es un ejemplo, TypeScript marca dónde cambiarlo.`]
            : [`Crea la tabla ${table} y cambia ${Domain}Row por sus columnas: \`nombre\` es un ejemplo.\n` +
                `     Está en src/app/core/repositories/${domain}.repository.ts, y TypeScript marca dónde más se usa.`],
        ...(reusa ? [] : [['En la tabla, `updated_at` lo cambia un trigger. Sin él, quien guarda último pisa a los demás:', triggerDeVersion(table)],
            ['Y este otro anota quién crea, cambia o borra cada fila. Se ve en /app/historial:', triggerDeHistorial(table)]]),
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
    if (args.includes('--help') || args.includes('-h')) {
        console.log(USO);
        return;
    }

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
            USO
        ));
        process.exit(1);
    }
}
