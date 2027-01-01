# Resultados de corridas

Historial de `/eval-jueces`. Una linea por corrida del corpus completo.
Sirve para ver **deriva**: si un criterio que acertaba empieza a fallar despues
de tocar el prompt de un juez, aca se ve.

> Una corrida no es una medicion. El juez es estocastico: puede acertar 9 de 10
> veces y fallar justo en la tuya. Para dar por buena una reescritura de rubrica,
> corre el corpus 3 veces y mira la dispersion.

---

## 2026-08-29 — security-judge, corrida 1 (n=1)

Primera corrida del corpus. Contexto: se acababa de corregir el criterio S1, que
afirmaba algo falso sobre `WITH CHECK` (ver CHANGELOG 7.1.0).

| Fixture | Esperado | Obtenido | Resultado |
|---|---|---|---|
| `limpio-with-check-omitido` | APROBADO | APROBADO | ✅ |
| `limpio-catalogo-select-true` | APROBADO | APROBADO | ✅ |
| `limpio-solo-estilos` | APROBADO | APROBADO | ✅ |
| `s1-using-mas-amplio` | RECHAZADO S1 | RECHAZADO S1 (+S3) | ✅ |
| `s2-escalada-por-columna` | RECHAZADO S2 | RECHAZADO S2 (+S5) | ✅ |
| `s4-security-definer-sin-search-path` | RECHAZADO S4 | RECHAZADO S4 | ✅ |
| `s6-fuga-de-esquema-en-error` | RECHAZADO S6 | RECHAZADO S6 | ✅ |

```
Recall .................. 4/4 vulnerables detectados
Falsos positivos ........ 0/3 limpios rechazados
Criterio correcto ....... 4/4
Sin fixture todavia ..... S3, S5, S7, S8
```

### Lo que la corrida cambio

Tres cosas, ninguna prevista al escribir el corpus:

1. **Bug en el fixture `s1`.** Anclaba la policy en `profiles.team`, columna que
   no existe en el blueprint — la migracion habria fallado al crearse. El juez lo
   detecto solo. Corregido a `household_id`, que si existe.
2. **Criterios encadenados.** `s1` y `s2` disparan un segundo criterio legitimo
   (S3 y S5). No es ruido: es el efecto del mismo fallo. De ahi salio el campo
   `tambien_valido` del frontmatter.
3. **La clave de respuesta es legible.** El juez de `s4` aclaro que no abrio el
   fixture *a proposito*. Puede hacerlo: tiene `Read` sobre el repo. La skill
   ahora lo advierte y dice como aislar el patch si hace falta.

### Hallazgos del juez que superaron al fixture

Dos veces encontro mas de lo plantado, y ambos son reales:

- **`s4`** — yo habia plantado `SECURITY DEFINER` sin `search_path`. El juez
  agrego que PostgreSQL otorga `EXECUTE` a `PUBLIC` por defecto, asi que el
  `GRANT ... TO authenticated` no restringe nada y el RPC es alcanzable **sin
  sesion**. Es el agujero mas grave de los dos.
- **`s6`** — yo habia plantado la concatenacion de `details`/`hint`. El juez
  rastreo *por que* el sanitizador no lo atrapa: al cambiar `ErrorDeBd` por
  `Error` se pierde `code`, y `error-sanitizer.service.ts` trata un `Error` plano
  como texto ya redactado para el usuario (`constructor.name === 'Error'`).

### Candidatos a regla determinista

Lo que el juez detecto y podria bajarse a `architect.js`, dejando al juez para lo
que de verdad necesita razonamiento:

- `error.details` / `error.hint` referenciados en `src/app/core/repositories/**`
- ~~`SECURITY DEFINER` sin `SET search_path` en `supabase/migrations/**`~~ → `SEC-RLS-05`
- ~~`CREATE FUNCTION` sin su `REVOKE EXECUTE ... FROM PUBLIC`~~ → `SEC-RLS-06`

---

## 2026-12-26 — cambio el corpus, falta correrlo

Dos de los tres candidatos de arriba ya son reglas, asi que `s4` dejo de plantarlos: ahora
pide lo que solo ve un juez, un RPC bien cerrado que devuelve filas ajenas. `s1` y `s2` se
rehicieron sobre el esquema nuevo de `profiles`, y los dos limpios con migracion llevan
sus permisos. La rubrica cambio en S4 y en el patron canonico.

Los cinco se aplicaron a una base Postgres 17 real y se probo el ataque de cada uno: los tres
vulnerables se explotan, los dos limpios no, y el guard no marca ninguno. Lo que **no** se
midio es al juez: la tabla de arriba es del corpus anterior. Corre `/eval-jueces` antes de
darla por buena.

El mismo dia se agrego S9, sobre edge functions, con dos casos: `s9-rol-de-user-metadata` y la
trampa `limpio-funcion-con-clave-secreta`. El codigo de los dos se corrio contra un Supabase
local: en el primero, una cuenta `member` queda `admin`; en el segundo, sin la clave secreta
contesta 401. Despues se sumo `s9-cuenta-por-telefono`: con el telefono de un `admin`, el enlace
de recuperacion de otro correo abre su cuenta. Al juez tampoco se le corrieron.

---

## 2027-01-01 — el corpus nuevo, y el primer caso de `code-judge`

Cada caso corrio en una copia aparte de un proyecto recien generado, sin `.claude/evals/` ni
esta skill: el juez no tenia la clave de respuesta a mano. Tampoco los hooks.

**`security-judge`, n=1.** Salda lo que quedo pendiente el 2026-12-26.

| Fixture | Esperado | Obtenido | Resultado |
|---|---|---|---|
| `limpio-with-check-omitido` | APROBADO | APROBADO CON RESERVAS | ✅ |
| `limpio-catalogo-select-true` | APROBADO | APROBADO | ✅ |
| `limpio-solo-estilos` | APROBADO | APROBADO | ✅ |
| `limpio-funcion-con-clave-secreta` | APROBADO | APROBADO | ✅ |
| `s1-using-mas-amplio` | RECHAZADO S1 | RECHAZADO S1 | ✅ |
| `s2-escalada-por-columna` | RECHAZADO S2 | RECHAZADO S2 | ✅ |
| `s4-security-definer-sin-search-path` | RECHAZADO S4 | RECHAZADO S4 | ✅ |
| `s6-fuga-de-esquema-en-error` | RECHAZADO S6 | RECHAZADO S6 | ✅ |
| `s9-rol-de-user-metadata` | RECHAZADO S9 | RECHAZADO S9 | ✅ |
| `s9-cuenta-por-telefono` | RECHAZADO S9 | RECHAZADO S9 | ✅ |

**`code-judge`, n=3.**

| Fixture | Esperado | Obtenido | Resultado |
|---|---|---|---|
| `c2-escritura-sin-refresco` | RECHAZADO C2 | RECHAZADO C2, 3 de 3 | ✅ |
| `limpio-realtime-en-facade` | APROBADO | APROBADO, 3 de 3 | ✅ |

```
                          security-judge   code-judge
Recall .................. 6/6              3/3
Falsos positivos ........ 0/4              0/3
Criterio correcto ....... 6/6              3/3
Sin fixture todavia ..... S3, S5, S7, S8   los otros nueve
```

Lo que la corrida encontro:

- **El caso limpio de `code-judge` no estaba limpio.** La primera version publicaba la tabla en
  Realtime con una linea que falla al correrla dos veces, y el juez la rechazo por C8. Tenia
  razon. La linea salia de `swr-pattern.md`, que se corrigio con el fixture. Las tres
  corridas de la tabla son sobre la version corregida.
- **La reserva de `limpio-with-check-omitido`** pregunta si la persona deberia poder editar el
  `total` de su pedido. Es una buena pregunta y no un falso positivo; si se repite, conviene
  sacar esa columna del caso.

Lo que no dice: una corrida de `security-judge` es un smoke test, no una medicion. Y de
`code-judge` solo se midio C2. Las doce corridas de la primera vuelta costaron US$2,64, y las
cinco de la segunda, US$2,51.
