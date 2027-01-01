/**
 * lib/ui.js — Visual output (banner + success message)
 *
 * Responsabilidad única: salida chalk al terminal.
 * Sin operaciones de filesystem ni spawn.
 */

import chalk from 'chalk';
import { BLUEPRINT_VERSION, zonaDelEquipo } from './config.js';

export function printBanner() {
    const border = chalk.blue('║');
    const topBottom = chalk.blue;
    console.log('');
    console.log(topBottom('╔══════════════════════════════════════════════╗'));
    console.log(`${border}                                              ${border}`);
    console.log(`${border}   ${chalk.white.bold(`🧠  Koa Agent CLI  ·  Blueprint v${BLUEPRINT_VERSION}`)}   ${border}`);
    console.log(`${border}   ${chalk.blue('Angular · Tails · Supabase · AI-Native')}  ${border}`);
    console.log(`${border}                                              ${border}`);
    console.log(topBottom('╚══════════════════════════════════════════════╝'));
    console.log('');
}

/** `linterNuevo`: a un proyecto que ya existía le acaba de llegar, y va a marcar código de antes. */
export function printSuccess(projectName, isFull, linterNuevo = false) {
    const line = chalk.blue('──────────────────────────────────────────────');
    console.log('');
    console.log(line);
    console.log(`  ${chalk.green('✅')}  ${chalk.white.bold(projectName)} ${chalk.blue('·')} ${chalk.white(`Koa Blueprint v${BLUEPRINT_VERSION} inyectado`)}`);
    console.log(line);
    console.log('');
    console.log(chalk.white.bold('  Próximos pasos:'));
    console.log('');

    let step = 1;

    if (isFull) {
        console.log(`  ${chalk.blue.bold(step)}  ${chalk.cyan(`cd ${projectName}`)}`);
        console.log('');
        step++;
    }

    console.log(`  ${chalk.blue.bold(step)}  ${chalk.white('Configura Supabase MCP')}  ${chalk.gray('(opcional pero recomendado)')}`);
    console.log(`     ${chalk.gray('→')} Obtén tu token en: ${chalk.cyan('supabase.com/dashboard/account/tokens')}`);
    console.log(`     ${chalk.gray('→')} Expórtalo en tu shell: ${chalk.cyan('export SUPABASE_ACCESS_TOKEN=sbp_xxx')}`);
    console.log(`     ${chalk.gray('→')} En ${chalk.cyan('.mcp.json')} reemplaza ${chalk.yellow('YOUR_SUPABASE_PROJECT_REF')} por el ref de tu proyecto`);
    console.log(`     ${chalk.gray('→')} ${chalk.gray('El MCP viene en')} ${chalk.green('--read-only')} ${chalk.gray('y acotado a un solo proyecto — mínimo privilegio')}`);
    console.log('');
    step++;

    if (isFull) {
        console.log(`  ${chalk.blue.bold(step)}  ${chalk.white('Configura tus credenciales Supabase')}`);
        console.log(`     ${chalk.gray('→')} Edita ${chalk.cyan('src/environments/environment.ts')} con la URL y la clave pública de tu Supabase`);
        console.log(`     ${chalk.gray('→')} Obtén las claves en: ${chalk.cyan('supabase.com/dashboard/project/_/settings/api')}`);
        console.log(`     ${chalk.gray('→')} Levanta Supabase local: ${chalk.cyan('npm run supabase:start')}`);
        console.log(`     ${chalk.gray('→')} Para publicar: ${chalk.cyan('node scripts/set-env.js && npm run build')}, con SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en el entorno`);
        console.log('');
        step++;

        console.log(`  ${chalk.blue.bold(step)}  ${chalk.white(`La zona horaria del negocio quedó en ${zonaDelEquipo()}, la de este equipo`)}`);
        console.log(`     ${chalk.gray('→')} Si es otra, cámbiala en ${chalk.cyan('src/app/core/utils/app-time.utils.ts')}: de ella sale el «hoy» de la app`);
        console.log('');
        step++;

        console.log(`  ${chalk.blue.bold(step)}  ${chalk.white('Inicia el servidor')}`);
        console.log(`     ${chalk.gray('→')} ${chalk.cyan('ng serve')}`);
        console.log('');
        step++;
    }

    if (linterNuevo) {
        console.log(`  ${chalk.blue.bold(step)}  ${chalk.white('Mira qué marca el linter en el código que ya tenías')}`);
        console.log(`     ${chalk.gray('→')} ${chalk.cyan('npm run lint:arch')}`);
        console.log(`     ${chalk.gray('→')} ${chalk.gray('No frena nada, y cada aviso dice cómo se arregla')}`);
        console.log(`     ${chalk.gray('→')} ${chalk.gray('Revisa los componentes que estén en')} ${chalk.cyan('core/ features/ shared/ layout/')} ${chalk.gray('de src/app')}`);
        console.log('');
        step++;
    }

    console.log(`  ${chalk.blue.bold(step)}  ${chalk.white('Abre Claude Code en la raíz del proyecto y escribe:')}`);
    console.log(`     ${chalk.cyan.italic('"Aplica las convenciones de CLAUDE.md y prepara el entorno."')}`);
    console.log(`     ${chalk.gray('→')} ${chalk.gray('Desde otra carpeta, como src/, no corre ningún control de Koa')}`);
    console.log('');

    if (isFull) {
        console.log(`  ${chalk.white('Shortcuts disponibles:')}`);
        console.log(`     ${chalk.cyan('npm run claude:review')}   ${chalk.gray('Auditoría de arquitectura')}`);
        console.log(`     ${chalk.cyan('npm run claude:sync')}     ${chalk.gray('Sincroniza índices del proyecto')}`);
        console.log(`     ${chalk.cyan('npm run claude:fix')}      ${chalk.gray('Corrige errores de lint automáticamente')}`);
        console.log('');
    }

    console.log(line);
    console.log('');
}
