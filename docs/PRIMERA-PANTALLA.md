# De cero a tu primera pantalla

Del repositorio de Koa a una pantalla que usa tu base y deja anotado quién hizo cada cosa. El ejemplo es una
lista de clientes: cambia el nombre por lo tuyo.

Necesitas Node 20 o más, Docker (para la base en tu equipo), Chrome y Claude Code.

## 1 · Instalar Koa, una sola vez

Koa no está en npm: se instala desde su repositorio.

```bash
git clone https://github.com/Akxlarre/Koa-agent-cli.git
cd Koa-agent-cli
npm install
npm link
```

Desde ahí, `create-koa-agent` funciona en cualquier carpeta. Para tener lo último: `git pull && npm install` ahí
mismo. Clónalo completo, sin `--depth`: con ese historial Koa sabe qué cambiaste tú al actualizar un proyecto.

No lo corras con `npx` en un equipo donde no hiciste `npm link`: bajaría de npm lo que alguien publique con ese nombre.

## 2 · Crear el proyecto

```bash
create-koa-agent mi-gestor     # elige «Full Scaffold»
cd mi-gestor
git init && git add -A && git commit -m "Proyecto nuevo"
```

Al terminar te dice qué zona horaria quedó. Si no es la del negocio, cámbiala donde indica: de ella sale el «hoy».

## 3 · Encender la base y entrar

```bash
npm run supabase:start         # la primera vez baja varias imágenes
npx supabase status            # muestra la clave que empieza con sb_publishable_
```

1. Copia esa clave en `src/environments/environment.ts`, en `anonKey`.
2. Abre <http://localhost:54323>, entra a **Authentication → Users** y crea tu cuenta.
3. En **SQL Editor**, hazla administradora. Es la base de tu equipo, no la publicada:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'tu@correo.com';
   ```
4. Corre `npx ng serve`, abre <http://localhost:4200> y entra con esa cuenta.

En el menú tienen que estar **Inicio** e **Historial**. Si falta Historial, la cuenta no es administradora.

## 4 · Pedir la pantalla

Abre Claude Code **en la raíz del proyecto**. Desde otra carpeta no corre ningún control de Koa.

```
/plan Una pantalla de clientes: nombre, RUT y teléfono. El RUT no se repite. Cualquiera del equipo
los ve y los agrega; solo un admin los borra.
```

Lo que más cambia el resultado es decir **quién puede hacer qué** y **qué no puede pasar**. Lee el plan antes de
aceptarlo: corregirlo ahí cuesta una frase.

Si todavía no tienes claro qué quieres, empieza con `/grill_me`: te pregunta hasta cerrar las decisiones.

## 5 · Revisarla

| Qué | Cómo |
|---|---|
| Que la base tenga la tabla | `npx supabase migration up` |
| Que los permisos sean los que pediste | `npm run supabase:test` |
| Que cumpla las reglas | `npm run lint:arch` |
| Que se vea bien | `/verify`, con `ng serve` corriendo |

Después úsala tú. Agrega un cliente, cámbialo y bórralo, y abre **Historial**: tienen que estar las tres cosas, con
tu nombre. Si no aparecen, a la tabla le falta su trigger, `private.guardar_historial()`: pídeselo a Claude.

## 6 · Guardarla

Pide `/review` y haz el commit. La siguiente pantalla empieza en el paso 4.

Para llevarla a la base publicada, el cambio lo aplicas tú, no Claude: está bloqueado a propósito.

---

**Sin Claude**, `create-koa-agent generate feature clientes` escribe la lista, el formulario y sus tests. La tabla y
sus permisos, la ruta y la opción del menú quedan a tu cargo: al terminar te da lo que va en cada lugar.
