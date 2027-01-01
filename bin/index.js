#!/usr/bin/env node

import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { fileURLToPath } from 'url';

import { AYUDA, leerArgumentos, resolveStack, stackSinBoilerplate, validateProjectName, BLUEPRINT_VERSION } from '../lib/config.js';
import { askWhatToBuild, esFullScaffold, applyAiTools, applyPresets } from '../lib/prompts.js';
import { preflight } from '../lib/preflight.js';
import { printBanner, printSuccess } from '../lib/ui.js';
import { copyTemplates, injectBoilerplate, writeBlueprintJson } from '../lib/scaffolder.js';
import { createAngularProject, formatProject, installDependencies, syncIndices } from '../lib/installer.js';
import { runGenerate } from '../lib/generator.js';

const TEMPLATES_DIR = fileURLToPath(new URL('../templates', import.meta.url));

async function main() {
    // ── Subcomando `generate` — se ejecuta dentro de un proyecto KoA existente.
    // No necesita preflight ni resolveStack (no instala nada, no crea proyectos).
    if (process.argv[2] === 'generate') {
        await runGenerate(process.argv.slice(3));
        return;
    }

    const { pide, nombre, error } = leerArgumentos(process.argv.slice(2));
    if (pide) {
        console.log(pide === 'ayuda' ? AYUDA : BLUEPRINT_VERSION);
        return;
    }
    if (error) {
        console.error(chalk.red(`\n✗ ${error}\n`) + `\n${AYUDA}`);
        process.exit(1);
    }

    const stack = resolveStack();
    await preflight();
    printBanner();

    if (!stack.supabase || !stack.primeng) {
        const disabled = Object.entries({ supabase: stack.supabase, primeng: stack.primeng })
            .filter(([, v]) => !v)
            .map(([k]) => `--no-${k}`)
            .join(' ');
        console.log(chalk.yellow(`ℹ Modo parcial activo: ${disabled}\n`));
    }
    if (stack.gsap) {
        console.log(chalk.cyan('ℹ GSAP animations incluido (--with-gsap)\n'));
    }

    const answers = await askWhatToBuild(nombre);
    applyAiTools(stack, answers.aiTools);
    applyPresets(stack, answers);

    const isFull = esFullScaffold(answers.action);
    let targetDir = process.cwd();
    let tempDir = null;
    let tempParentDir = null;
    let finalDir = null;

    if (isFull) {
        const validation = validateProjectName(answers.projectName);
        if (!validation.ok) {
            console.error(chalk.red(`Nombre de proyecto inválido: ${validation.reason}`));
            process.exit(1);
        }
        answers.projectName = validation.name;

        const sinBoilerplate = stackSinBoilerplate(stack);
        if (sinBoilerplate) {
            console.error(chalk.red(`\n✗ ${sinBoilerplate}\n`));
            process.exit(1);
        }

        finalDir = path.join(process.cwd(), answers.projectName);
        if (fs.existsSync(finalDir)) {
            console.error(chalk.red(`El directorio ya existe: ${finalDir}`));
            process.exit(1);
        }

        // SEC-05: Use cryptographically secure random bytes instead of Math.random()
        // to prevent TOCTOU race conditions on shared/CI systems.
        //
        // El temporal es el directorio PADRE, no el proyecto: `ng new` toma su
        // argumento posicional como nombre del proyecto y rechaza nombres que
        // empiecen con punto. Así el proyecto se llama como corresponde y el
        // scaffold sigue siendo atómico (se renombra recién al final).
        tempParentDir = path.join(process.cwd(), `koa-tmp-${randomBytes(8).toString('hex')}`);
        fs.mkdirSync(tempParentDir, { recursive: true });
        // Con Ctrl+C tampoco queda un proyecto a medias.
        for (const [senal, codigo] of [['SIGINT', 130], ['SIGTERM', 143]]) {
            process.once(senal, () => {
                try { fs.rmSync(tempParentDir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* ignore */ }
                process.exit(codigo);
            });
        }
        tempDir = path.join(tempParentDir, answers.projectName);
        targetDir = tempDir;

        try {
            await createAngularProject(answers.projectName, tempParentDir);
            await installDependencies(tempDir, stack);
        } catch {
            try { fs.rmSync(tempParentDir, { recursive: true, force: true }); } catch { /* ignore */ }
            process.exit(1);
        }
    }

    const projectName = answers.projectName || path.basename(targetDir);
    const spinnerBlueprint = ora({
        text: chalk.yellow(`Inyectando Koa Blueprint v${BLUEPRINT_VERSION}...`),
        color: 'blue',
    }).start();

    try {
        const { scriptsNuevos, suyos } = copyTemplates(TEMPLATES_DIR, targetDir, projectName, stack, { proyectoNuevo: isFull });
        spinnerBlueprint.succeed(chalk.green('Blueprint inyectado'));

        if (isFull) {
            injectBoilerplate(TEMPLATES_DIR, targetDir, stack);
        }

        if (isFull && tempDir && finalDir) {
            fs.renameSync(tempDir, finalDir);
            targetDir = finalDir;
            // El padre temporal queda vacío tras mover el proyecto.
            try { fs.rmSync(tempParentDir, { recursive: true, force: true }); } catch { /* ignore */ }
        }

        writeBlueprintJson(targetDir, isFull, stack, suyos);
        if (isFull) await formatProject(targetDir);
        if (isFull || scriptsNuevos) await syncIndices(targetDir);
        printSuccess(projectName, isFull, scriptsNuevos);
    } catch (err) {
        spinnerBlueprint.fail(chalk.red('Error al inyectar Blueprint'));
        console.error(chalk.gray(err.message));
        try { if (tempParentDir) fs.rmSync(tempParentDir, { recursive: true, force: true }); } catch { /* ignore */ }
        process.exit(1);
    }
}

main().catch((err) => {
    // Cerrar el prompt con Ctrl+C, o correr sin terminal donde contestar, no es una falla del CLI.
    console.error(err?.name === 'ExitPromptError' ? chalk.yellow('\nCancelado: no se creó nada.') : err);
    process.exit(err?.name === 'ExitPromptError' ? 130 : 1);
});
