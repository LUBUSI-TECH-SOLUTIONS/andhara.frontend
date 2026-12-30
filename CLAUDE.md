# Andhara: frontend

Aplicación interna para registrar clientes, productos, ventas y seguimientos por sede.
React 19, TypeScript, Vite, Tailwind 4 con shadcn, Zustand, TanStack Query, React Hook Form con Zod, TanStack Table y Axios.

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
| `npm test` | Todas las pruebas. Un archivo: `npm test -- CustomersPage` |
| `npm run lint` | ESLint. Los errores bloquean; los avisos existentes, no |
| `npm run typecheck` | Tipos |
| `npm run build` | Tipos y build |

Solo npm. No agregues otro gestor de paquetes ni otro lockfile.

## Arquitectura

### Actual
Productos y Clientes están migrados y son el modelo. Los demás módulos siguen en `src/app/stores`.
- `src/features/<modulo>`: pantallas, componentes, esquemas, tipos y llamadas HTTP de cada módulo.
- `src/app/stores`: los stores de Zustand de los módulos sin migrar, con los datos de la API y el estado de pantalla mezclados.
- `src/app/queryClient.ts`: configuración de TanStack Query.
- `src/app/apiClient.ts`: cliente HTTP con el token y el manejo de errores.
- `src/app/routes/routes.tsx`: rutas.
- `src/shared/static.ts`: sedes, proveedores y tipos de pago y entrega. Los ids son los reales.

### Objetivo
Se llega por etapas. El detalle está en `docs/superpowers/specs/2026-12-28-refactor-frontend-design.md`.

```
features/<modulo>/
  api/          llamadas HTTP y hooks de TanStack Query
  components/
  hooks/        estado de pantalla del módulo
  schema/       Zod
  types/
  utils/        funciones puras
  store.ts      solo si hay estado de pantalla compartido
  index.ts      lo único que otros módulos pueden importar
```

Reglas para el código nuevo o migrado. Un módulo sin migrar conserva su patrón hasta su PR:
1. Datos de la API: TanStack Query. No se copian a Zustand.
2. Zustand: solo sesión, carrito y estado de pantalla compartido entre componentes.
3. Estado local (diálogos, filtros de una pantalla): `useState`, salvo que lo use más de un componente lejano.
4. Avisos: un solo lugar por operación. El éxito se muestra únicamente cuando la API confirma.
5. Errores: las mutaciones siempre los propagan. Ninguna los oculta.
6. Entre módulos: solo se importa desde `index.ts`. ESLint lo exige en los módulos migrados; al migrar uno, agrega el nombre de su carpeta a `migratedModules` en `eslint.config.js`.
7. `apiClient.ts` se conserva, y los servicios se mueven sin cambiar rutas ni parámetros.

## Módulo modelo

Copia `src/features/products`:
- `api/productApi.ts`: llamadas HTTP. `api/queries.ts`: claves y hooks de lectura y escritura.
- `ProductsPage.tsx` y `components/`: la pantalla. `hooks/useProductList.ts`: filtros, orden y página.
- `schema/`, `types/` y `utils/` (`productPayload.ts` arma lo que se envía). `index.ts`: lo público.

Al escribir (`api/queries.ts`):
- Los avisos van en `onSuccess` y `onError` de `useMutation`, no en los componentes.
- En `onSuccess`, escribe en la caché lo que confirmó la API, cancelando antes la lectura en curso. Una fila vieja reenviaría valores anteriores al editarla.
- Invalida en `onSettled`, también si falla, sin devolver la promesa.
- Comparten `mutationKey`; con `useIsMutating`, las acciones de fila se deshabilitan mientras se guarda (`components/productActions.tsx`).
- El stock cambia con las ventas: al editar, envía solo las sedes que la persona cambió (`toUpdatePayload` en `utils/productPayload.ts`).
- `setQueryData` con una sola clave sirve porque Productos tiene una lista sin filtros en el servidor. Si la API pagina o busca, mira abajo.
- Si otro módulo cambia estos datos, como una venta cambia el stock, debe refrescarlos (`refreshProducts`).

En la pantalla:
- No dejes editar hasta la primera carga tras entrar (`isFetchedAfterMount` en `ProductsPage.tsx`): una fila vieja reenviaría valores anteriores.
- Un diálogo nuevo por apertura, con `key`: así no hereda datos ni lo cierra un guardado anterior (`ProductsPage.tsx`).
- Los menús que abren diálogos usan `modal={false}`; si no, la página queda sin responder al cerrarlos.
- `networkMode: "always"` (`src/app/queryClient.ts`): sin red, falla y avisa, en vez de enviarse solo al volver la conexión.
- `gcTime: Infinity` en `useProducts` es porque el carrito necesita los precios: no lo copies sin un motivo así.

### Con páginas o búsqueda en la API: copia `src/features/customer`

- Para mostrar datos que se pueden editar o vender, lee con `useFreshQuery` (`api/useFreshQuery.ts`): solo entrega lo recibido desde que se entró o se cambió de clave. No uses `isFetchedAfterMount`: también es verdadero tras un fallo y mostraría datos viejos.
- Cada consulta tiene su clave. Lo confirmado al editar o cambiar el estado se reemplaza en todas las que lo guardan (listas, búsquedas y por documento): `saveConfirmed` en `api/queries.ts`. Las listas y búsquedas conservan su fecha; la consulta por documento cuenta como recién recibida.
- Al editar, envía solo lo que cambió la persona (`toUpdatePayload` en `utils/customerPayload.ts`).
- `store.ts` es solo para lo que se conserva entre pantallas (búsqueda, sede y página), y se borra al cerrar sesión (`resetCustomerView` en `src/app/layout/MainLayout.tsx`).
- Una consulta por pantalla, repartida por contexto: en la venta, `PurchasePage` consulta al cliente y las pestañas lo leen con `useSaleCustomer` (`src/features/newPurchase/hooks/useSaleCustomer.ts`).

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

## Forma de trabajo

- Rama por tarea, PR a `develop` y luego `develop` a `main`. Commits: `tipo(app): descripción`.
- Cada etapa tiene su plan en `docs/superpowers/plans/`. PR pequeños.
- La IA no integra ni despliega: una persona aprueba cada PR.
- Si cambias una regla de este archivo, hazlo en el mismo PR que cambia el código.
