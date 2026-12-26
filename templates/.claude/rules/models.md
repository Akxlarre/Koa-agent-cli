---
enforcement: social
paths:
  - "src/app/core/models/**/*.ts"
  - "src/app/core/facades/**/*.ts"
---

# Reglas del Sistema de Modelos (`core/models/`)

Este documento define la ley arquitectónica para la gestión de interfaces y tipos en el proyecto.

## 1. División Obligatoria (El origen de los datos)

Nunca debe haber modelos sueltos en la raíz de `core/models/`. Todo debe pertenecer a una de dos categorías estrictas:

- **`dto/`** *(Data Transfer Objects)*: Para interfaces que **mapean exactamente** una tabla o vista de tu base de datos Supabase (Ej: `alumno.model.ts`, `clase.model.ts`, `user.model.ts`). Las columnas de la tabla deben estar reflejadas de manera idéntica en la interfaz. **Son estructuras de datos puros, sin comportamiento.**
- **`ui/`**: Para interfaces que definen estructuras de datos puramente **visuales** o de presentación, que no existen como tabla en la BD (Ej: `dashboard.model.ts` para las KpiCards, `table-config.model.ts` para tablas dinámicas, `notification.model.ts` para componentes de alertas/toasts del sistema).

## 2. Nomenclatura Estricta

- **Nombres de Archivos:** Siempre en *kebab-case* y terminados en `.model.ts` (Ej: `payment-method.model.ts`).
- **Nombres de Interfaces:** Siempre en *PascalCase* y en singular, sin prefijos y sin la 'I' característica de C# (Ej: `export interface Instructor { ... }`, **NO** `IInstructor` ni `Instructores`).

## 3. Extensión y Composición (Prohibido Duplicar)

- Si la UI necesita un objeto DTO pero con campos adicionales (ej: un `Alumno` que además tiene un `badgeColor` para pintarse en una tabla), **NUNCA clones** la interfaz entera en otro archivo.
- **Regla:** Extiende de la interfaz base DTO (usando `extends`) o utiliza utilidades de TypeScript como `Omit` o `Pick`.

```typescript
// En core/models/ui/alumno-table.model.ts
import { Alumno } from '../dto/alumno.model';

export interface AlumnoTableRow extends Alumno {
   badgeColor: 'success' | 'warning' | 'error';
   accionesHabilitadas: boolean;
}
```

## 4. El Rol del Facade: Mapeador Obligatorio

El Facade es el **único lugar** autorizado a importar un DTO crudo, transformarlo y entregarlo como modelo de `ui/` si la vista lo requiere.

### Tabla de referencia rápida

| Capa | Importa de `dto/` | Importa de `ui/` |
|---|---|---|
| `*.repository.ts` | SI | NO |
| `*.facade.ts` | SI (lo devuelve el Repository) | SI (para exponer al estado) |
| `*.component.ts` (Smart) | **Nunca** | SI |
| `*.component.ts` (Dumb) | **Nunca** | SI |

### Ejemplo concreto de mapeo

```typescript
import type { AlumnoDto } from '@core/models/dto/alumno.model';  // snake_case, como la tabla
import type { Alumno } from '@core/models/ui/alumno.model';      // camelCase, para la vista
import { getInitialsFromDisplayName } from '@core/models/user.model';

export class ClientesFacade extends BaseFacade<Cliente[]> {
  private repo = inject(ClientesRepository);

  protected override async fetchData(): Promise<Alumno[]> {
    const filas = await this.repo.findAll();  // el Repository devuelve el DTO crudo
    return filas.map(fila => this.toAlumno(fila));
  }

  /** DTO -> UI: esta es la responsabilidad del Facade. La UI solo ve `Alumno`. */
  private toAlumno(fila: AlumnoDto): Alumno {
    const nombre = `${fila.first_names} ${fila.paternal_last_name}`;
    return { id: fila.id, nombre, iniciales: getInitialsFromDisplayName(nombre) };
  }
}
```

### Cuando NO hace falta crear un modelo de UI

**No siempre es necesario un modelo de UI.** Si el DTO ya sirve directamente para lo que la vista necesita (mismos campos, mismos nombres), el Facade puede exponerlo tal cual. **No crees modelos de UI por burocracia.**

Crea un modelo de UI cuando al menos una de estas condiciones aplique:
- La vista necesita **campos combinados** (ej: `nombre completo` desde `first_names` + `paternal_last_name`)
- La vista necesita **campos derivados** que no existen en la BD (ej: `initials`, `badgeColor`, `isExpired`)
- Los **nombres de los campos de BD son confusos** para la UI (ej: `snk_case` -> `camelCase`)
- La vista necesita un **subconjunto** de campos (usa `Pick<Dto, 'id' | 'name'>` en ese caso)
