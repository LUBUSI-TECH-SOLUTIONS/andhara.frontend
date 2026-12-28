# Andhara: frontend

Aplicación interna para registrar clientes, productos, ventas y seguimientos por sede.
React 19, TypeScript, Vite, Tailwind 4 con shadcn, Zustand, React Hook Form con Zod, TanStack Table y Axios.

## Producción: leer antes de ejecutar nada

- La app está en uso. Trata **cualquier API real como si fuera producción**, también la de tu equipo.
- **Nunca** crees, edites ni actives registros contra una API real al desarrollar o probar. Las escrituras se prueban solo con la API simulada.
- En el deploy preview solo se consulta.
- No uses datos reales de clientes ni credenciales en código, pruebas o conversaciones.
- **Este repositorio es público.** No describas aquí fallos ni detalles internos del backend: van en los pendientes del backend, un documento privado.
- El backend es de otro equipo: no se modifica.

## Comandos

| Comando | Uso |
|---|---|
| `npm run dev:mock` | Modo normal de desarrollo: API simulada con datos ficticios |
| `npm run dev` | Usa la API de `VITE_API_URL_PROD`. Solo para consultar |
| `npm test` | Todas las pruebas. Un archivo: `npm test -- customerPage` |
| `npm run lint` | ESLint. Los errores bloquean; los avisos existentes, no |
| `npm run typecheck` | Tipos |
| `npm run build` | Tipos y build |

Solo npm. No agregues otro gestor de paquetes ni otro lockfile.

## Arquitectura

### Actual
Ningún módulo está migrado todavía.
- `src/features/<modulo>`: pantallas, componentes, esquemas, tipos y servicio de cada módulo.
- `src/app/stores`: un store de Zustand por módulo, con los datos de la API y el estado de pantalla mezclados.
- `src/app/apiClient.ts`: cliente HTTP con el token y el manejo de errores.
- `src/app/routes/routes.tsx`: rutas.
- `src/shared/static.ts`: sedes, proveedores y tipos de pago y entrega. Los ids son los reales.

### Objetivo
Se llega por etapas. El detalle está en `docs/superpowers/specs/2026-12-28-refactor-frontend-design.md`.

```
features/<modulo>/
  api/          llamadas HTTP y hooks de TanStack Query
  components/
  schema/       Zod
  types/
  store.ts      solo si hay estado de pantalla compartido
  index.ts      lo único que otros módulos pueden importar
```

Reglas para el código nuevo o migrado (TanStack Query se instala en la etapa 2; antes, sigue el patrón actual):
1. Datos de la API: TanStack Query. No se copian a Zustand.
2. Zustand: solo sesión, carrito y estado de pantalla compartido entre componentes.
3. Estado local (diálogos, filtros de una pantalla): `useState`, salvo que lo use más de un componente lejano.
4. Avisos: un solo lugar por operación. El éxito se muestra únicamente cuando la API confirma.
5. Errores: las mutaciones siempre los propagan. Ninguna los oculta.
6. Entre módulos: solo se importa desde `index.ts`.
7. `apiClient.ts` se conserva, y los servicios se mueven sin cambiar rutas ni parámetros.

## Reglas del negocio

El backend las aplica al registrar una venta:
- Cliente activo, producto activo, stock suficiente en la sede del cliente y cantidad mayor que cero.
- Total = `sale_price` × cantidad × (1 + IVA / 100). `product_discount` **no** afecta la venta.
- Los errores llegan en `detail`, no en `message`. No son textos para mostrar tal cual: en ventas son un 400 como `"400: Product with id <uuid> does not have enough stock"`, y en los 422 de validación `detail` es una **lista de objetos**.
- Tras un error al registrar una venta, revisa el historial del cliente antes de repetirla.

## Pruebas

- Todo error se corrige escribiendo primero la prueba que falla.
- La mayoría son de integración: montan la app completa en una ruta con la API simulada.

```tsx
const { user } = renderApp("/clientes");              // sesión válida; { token: null } para ninguna
expect(await screen.findByText("900000001")).toBeInTheDocument();
expect(db.purchases).toHaveLength(1);                 // qué recibió la API simulada
server.use(http.post("*/v1/purchase/create", ...));   // simular un fallo en una sola prueba
```

- `src/test/db.ts`: datos ficticios. Se reinician después de cada prueba.
- `src/test/handlers.ts`: API simulada, compartida con `dev:mock`. Si agregas una llamada a la API, simúlala aquí; las rutas sin simular responden 501.
- En `/clientes`, clientes y diagnósticos comparten `isLoading`: espera a que terminen ambos antes de usar una fila (ver `waitForCustomers`).

## Forma de trabajo

- Rama por tarea, PR a `develop` y luego `develop` a `main`. Commits: `tipo(app): descripción`.
- Cada etapa tiene su plan en `docs/superpowers/plans/`. PR pequeños.
- La IA no integra ni despliega: una persona aprueba cada PR.
- Si cambias una regla de este archivo, hazlo en el mismo PR que cambia el código.
