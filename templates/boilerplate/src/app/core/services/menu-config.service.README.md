# MenuConfigService

## Propósito

Las opciones del menú lateral. Es la lista que se edita al agregar una pantalla.

## API pública

| Miembro | Tipo | Descripción |
|---------|------|-------------|
| `menuItems` | `Signal<NavItem[]>` | Las opciones, en el orden en que se ven |

### NavItem

| Campo | Descripción |
|-------|-------------|
| `label` | El texto. También es el que muestra el breadcrumb |
| `icon` | Ícono Lucide en kebab-case, registrado en `app.config.ts` (ICON-01) |
| `routerLink` | Una ruta que existe en `app.routes.ts` (NAV-01) |
| `section` | Opcional. El título bajo el que se agrupa: las opciones con la misma `section` van juntas |

## Agregar una pantalla

Primero su ruta, después su opción:

```typescript
{ label: 'Clientes', icon: 'users', routerLink: '/app/clientes', section: 'Ventas' },
```

Con cinco opciones o menos no hace falta `section`. «Inicio» va siempre primero y sin sección.

## Quién lo usa

- `SidebarComponent`, para dibujar el menú
- `BreadcrumbService`, para saber dónde está la persona
