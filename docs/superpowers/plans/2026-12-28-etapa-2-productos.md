# Etapa 2 (Módulo modelo: Productos) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar Productos a TanStack Query como módulo modelo y corregir los siete errores encontrados en él.

**Architecture:** La lista de productos vive en una sola consulta de TanStack Query, que leen Productos y Nueva venta. Filtros, orden, página y diálogos pasan a estado local de la pantalla. `productStore` se elimina y los demás módulos importan solo desde `@/features/products`.

**Tech Stack:** React 19, `@tanstack/react-query` 5 (única dependencia nueva), TanStack Table 8, React Hook Form, Zod 3, Zustand 5, Vitest 3, Testing Library, MSW 2.

**Spec:** `docs/superpowers/specs/2026-12-28-refactor-frontend-design.md` (secciones 5 y 6, etapa 2)

## Global Constraints

- **Producción en uso:** nunca se hacen peticiones a una API real. Todo se prueba con la API simulada (`npm test`, `npm run dev:mock`).
- El backend es de otro equipo: no se modifica. No cambian las rutas ni los parámetros. Única excepción: al editar, `stock` lleva solo las sedes modificadas (Tarea 4).
- Este repositorio es público: ni el código, ni los commits, ni los PR describen fallos o detalles internos del backend.
- Solo datos ficticios. Solo npm, Node 22.
- No cambian las URL, el diseño visual ni los textos que este plan no indica.
- Primero la prueba, y debe fallar por el error descrito, no por un selector equivocado.
- Textos de los avisos: `Producto creado correctamente`, `Producto actualizado correctamente`, `Producto activado correctamente`, `Producto desactivado correctamente`. Los de error muestran `error.message`.
- Commits: `tipo(app): descripción`. Sin push, PR ni merge sin permiso.
- No borrar ni modificar `.claude/worktrees/etapa-1-errores`: contiene la bitácora de pendientes.

**Verificación completa** (antes de cada commit; las tres pueden ejecutarse a la vez): `npm run lint`, `npm run typecheck`, `npm test`. Expected: 0 errores de lint, sin más de 55 avisos, y todas las pruebas en verde.

## Errores que se corrigen

Los seis primeros se reprodujeron sobre `fcc06d0` con la API simulada. El 27 se vio en el código durante la etapa 1.

| # | Problema | Comportamiento esperado | Tarea |
|---|---|---|---|
| 21 | Editar un producto reenvía el stock de todas las sedes tal como estaba al cargar la lista. Corregir un nombre puede deshacer el descuento de una venta reciente | Solo se envían las sedes cuyo stock cambió la persona | 4 y 5 |
| 22 | Vaciar un campo de stock guarda 0 | Se rechaza con "La cantidad es requerida" | 4 y 5 |
| 23 | Si falla crear, editar o activar, el motivo queda detrás del diálogo; el éxito no se confirma | Un aviso por operación. El diálogo sigue abierto con los datos si falla | 4 y 5 |
| 24 | "Limpiar filtros" puede dejar texto en el buscador | El buscador queda vacío | 5 |
| 25 | Desactivar el último producto de la última página con el filtro "Activos" deja una página vacía | Se muestra la última página con datos | 3 y 5 |
| 26 | La opción "IVA" del selector de columnas no hace nada | Muestra la columna IVA, oculta por defecto | 5 |
| 27 | Si falla la carga de productos, Nueva venta dice "No hay productos disponibles" | Muestra el motivo y un botón "Reintentar" | 2 |
| 28 | Vaciar el IVA o el descuento guarda 0 | Se rechaza con un mensaje | 5 |

## Review Focus

- Sin conexión: la operación falla y se avisa. No queda en espera para enviarse sola al volver la red. → Tarea 2
- La lista se recarga mientras se edita: lo escrito no se pierde. → Tarea 5
- Un "crear" lento termina con otro diálogo ya abierto: el nuevo no se cierra. → Tarea 5
- Doble clic en "Guardar cambios": se crea un solo producto. → Tarea 5
- Se cierra la sesión: los datos no quedan en memoria para la siguiente persona. → Tarea 2

## Cambios visibles que conviene conocer

- Al salir de Productos y volver, filtros, orden y página empiezan de cero. Hoy se conservan (regla 3 del diseño: estado local).
- "Cargando productos..." se ve al entrar en la pantalla, hasta la primera respuesta. En las recargas posteriores a guardar, la tabla sigue visible; hoy también se reemplaza por ese texto.
- La búsqueda filtra al escribir, sin la espera de 300 ms: es local.

Riesgo que sigue abierto: si alguien cambia el stock de una sede mientras se vende en ella, gana el último valor guardado. Queda fuera de esta etapa.

## Orden y PR

| PR | Tareas | Contenido |
|---|---|---|
| 1. Consulta de productos | 1 y 2 | Pruebas de la pantalla, TanStack Query, Nueva venta |
| 2. Pantalla de Productos | 3 a 5 | Lista, operaciones, pantalla y eliminación del store |
| 3. Módulo modelo | 6 | Límites entre módulos y documentación |

El PR 1 sale de `develop` en un worktree nuevo. Cada PR siguiente sale de `develop` con el anterior ya integrado.

## Estructura final

```
src/app/queryClient.ts                 cliente único y sus opciones
src/features/products/
  index.ts                             ProductsPage, useProducts, Product
  ProductsPage.tsx                     pantalla: une consulta, lista y diálogo (absorbe productTable.tsx)
  ProductsPage.test.tsx
  api/productApi.ts                    llamadas HTTP
  api/queries.ts                       hooks de consulta y de operaciones, con sus avisos
  components/                          columns, pagination, productActions, productDialog, productFilters,
                                       productTableToolbar, stockDropdown, columnVisibilityDropdown/Modal
  hooks/useProductList.ts              filtros, orden y página
  hooks/useColumnVisibility.ts         movido desde src/hooks
  schema/productSchema.ts
  types/productTypes.ts
  utils/productList.ts                 filtrar, ordenar y paginar
  utils/productPayload.ts              formulario → petición
  utils/suppliers.ts                   nombres y opciones de proveedor
```

Los archivos con erratas se renombran con `git mv`: `productsShema`, `stockDropdwon`, `productDialogTable`, `columnVisibilitymodal`.

---

### Task 1: Fijar el comportamiento actual

**Files:**
- Create: `src/features/products/ProductsPage.test.tsx`
- Modify: `src/test/handlers.ts`, el diseño (sección 6, etapa 2)
- Test: `src/test/handlers.test.ts`

**Interfaces:**
- Produces, en `ProductsPage.test.tsx`: `row(name)`, `openMenu(user, name, item)`, `fill(user, label, value)`, `save(user)`, `seedProducts(count)`, que usa la Tarea 5.

- [ ] **Step 1: Escribir las pruebas de la pantalla.** Deben pasar con el código actual y al final de la etapa.

```tsx
const row = (name: string) => screen.findByRole("row", { name: new RegExp(name) });
const openMenu = async (user: UserEvent, name: string, item: string) => {
  await user.click(within(await row(name)).getByRole("button", { name: "Abrir menú" }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};
const fill = async (user: UserEvent, label: string, value: string) => {
  await user.clear(screen.getByLabelText(label));
  if (value) await user.type(screen.getByLabelText(label), value);
};
const save = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Guardar cambios" }));
/** "Producto 01", "Producto 02"... */
const seedProducts = (count: number) => {
  db.products = Array.from({ length: count }, (_, i) => ({
    ...db.products[0], id_product: `p-${i}`, product_name: `Producto ${String(i + 1).padStart(2, "0")}`,
  }));
};
```

| Prueba | Acción | Aserción |
|---|---|---|
| `ordena por precio de venta` | clic en "Precio Venta" | `getAllByRole("row")[1]` contiene "Jabón Demo" (8000) |
| `busca por nombre` | escribir "crema" | la fila "Jabón Demo" desaparece |
| `pagina de 5 en 5` | `seedProducts(6)`; "Página siguiente" | "Mostrando 1 a 5 de 6 producto(s)"; luego aparece "Producto 06" |
| `crea un producto` | Nombre "Gel Demo", Descripción "Gel de ejemplo", Precio Compra 4000, Precio Venta 9000, Sede Bogota 7 | `db.products[2]` contiene `{ product_name: "Gel Demo", sale_price: 9000, vat: 19, product_state: true }`, el diálogo se cierra y la fila aparece |
| `edita un producto` | Nombre "Crema Nueva" | `db.products[0].product_name` y la fila cambian |
| `desactiva un producto` | menú, "Desactivar" | `db.products[0].product_state` es `false` y se ve "Inactivo" |

- [ ] **Step 2: Ejecutarlas.** Run: `npm test -- ProductsPage`. Expected: 6 en verde sin tocar el código de la app.

- [ ] **Step 3: Escribir las pruebas de la API simulada** en `handlers.test.ts`, con el estilo de las existentes:
  - `PUT update-product` con `stock: [{ id_branch: IDS.bogota, quantity: 9 }]` deja Bogotá en 9 y las otras sedes en 3.
  - Sin la clave `stock`, ninguna sede cambia.
  - Con `stock: []` responde 400 y no guarda nada.

- [ ] **Step 4: Ejecutarlas.** Run: `npm test -- handlers`. Expected: FAIL la primera y la tercera; hoy el handler reemplaza la lista completa.

- [ ] **Step 5: Ajustar el handler `update-product`:** combina `stock` por `id_branch` y rechaza la lista vacía con `fail(400, "La lista de stock no puede estar vacía.")`.

- [ ] **Step 6: Agregar al diseño**, en la etapa 2, la tabla "Errores que se corrigen" de este plan (columnas #, Problema y Comportamiento esperado).

- [ ] **Step 7: Verificación completa y commit:** `test(app): describir la pantalla de productos`

---

### Task 2: TanStack Query y la lectura de productos en Nueva venta (27)

**Files:**
- Create: `src/app/queryClient.ts`, `src/features/products/api/productApi.ts`, `src/features/products/api/queries.ts`, `src/features/products/index.ts`
- Modify: `package.json`, `src/app/App.tsx`, `src/app/layout/MainLayout.tsx`, `src/test/setup.ts`, `src/features/products/services/productService.ts`, `src/app/stores/productStore.ts`
- Modify: `purchaseProductSelector.tsx`, `purchaseSumary.tsx`, `selectedProductsCards.tsx` y `utils/sale.ts` de `src/features/newPurchase`
- Test: `src/features/newPurchase/PurchasePage.test.tsx`, `src/app/queryClient.test.tsx`

**Interfaces:**
- Produces:
  - `queryClient: QueryClient` en `@/app/queryClient`.
  - `productApi`: `list(): Promise<Product[]>`, `create(product: Omit<Product, "id_product">): Promise<Product>`, `setActive(id: string, active: boolean): Promise<void>`. `update` llega en la Tarea 4.
  - `productKeys = { all: ["products"] as const }` y `useProducts(): UseQueryResult<Product[], Error>` en `api/queries.ts`.
  - `index.ts` exporta `useProducts` y `type Product`.

- [ ] **Step 1: Instalar.** Run: `npm install @tanstack/react-query@^5`. Expected: en `package.json` solo se agrega esa línea.

- [ ] **Step 2: Pruebas de Nueva venta que fallan** (`openProducts` ya existe en ese archivo):

```tsx
test("si no se pueden cargar los productos, dice el motivo y permite reintentar", async () => {
  server.use(http.get("*/v1/product/products", () => HttpResponse.error(), { once: true }));
  const { user } = renderApp("/nueva-compra");
  await openProducts(user);
  expect(await screen.findByText("No se pudo conectar con el servidor")).toBeInTheDocument();
  expect(screen.queryByText("No hay productos disponibles")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByRole("heading", { name: "Crema Demo" })).toBeInTheDocument();
  expect(screen.queryByText("No se pudo conectar con el servidor")).not.toBeInTheDocument();
});
```

Otra, `volver a la pestaña Productos trae el stock actual`: con la pestaña ya vista, cambiar en `db` el stock de Bogotá de 5 a 2, ir a "Detalle" y volver a "Productos". Expected: la fila muestra 2.

- [ ] **Step 3: Pruebas de `queryClient`** en `queryClient.test.tsx`:
  - `sin conexión, una operación falla y no queda en espera`: con `onlineManager.setOnline(false)` (restaurar a `true` en `afterEach`), una mutación cuya función rechaza termina en `isError`, no en `isPaused`.
  - `al cerrar la sesión se borran los datos`: `renderApp("/productos")`, `queryClient.setQueryData(["products"], [])`, y dentro de `act` `useAuthStore.setState({ isAuthenticated: false, token: null })`. Expected: `queryClient.getQueryData(["products"])` es `undefined`.

- [ ] **Step 4: Ejecutarlas.** Run: `npm test -- PurchasePage queryClient`. Expected: FAIL la del motivo y las de `queryClient` (no existe el módulo). La de volver a la pestaña ya pasa: protege el cambio.

- [ ] **Step 5: Crear `queryClient`** con estas opciones y un comentario que explique `networkMode`:

```ts
defaultOptions: {
  // "always": sin red, la petición falla y se avisa. Con el valor por defecto, una
  // operación quedaría en espera y se enviaría sola al volver la conexión
  queries: { retry: false, refetchOnWindowFocus: false, networkMode: "always" },
  mutations: { retry: false, networkMode: "always" },
}
```

`staleTime` queda en 0: cada pantalla consulta el stock al abrirse.

- [ ] **Step 6: Conectar.** `App` envuelve todo en `QueryClientProvider`. La limpieza que ya tiene `MainLayout` al desmontarse llama a `queryClient.clear()`, y `setup.ts` lo llama en `afterEach`.

- [ ] **Step 7: Crear `productApi` y `useProducts`.** `productApi` recibe las llamadas de `ProductService` sin cambiar rutas. `ProductService` conserva `updateProduct` y las utilidades de proveedor, y se elimina en la Tarea 5. `productStore` pasa a usar `productApi` para lo que se movió. `getProduct` no se usa: se elimina.

- [ ] **Step 8: Cambiar Nueva venta.** Los tres componentes usan `useProducts()` con `data ?? []`, y se quita el `useEffect` de carga. "Cargando..." depende de `isPending`. Con `isError`, un `Alert variant="destructive"` sobre la tabla muestra `error.message` y el botón "Reintentar" (`type="button"`, `refetch()`); si hay productos anteriores, la tabla sigue visible, y si no hay, no se muestra "No hay productos disponibles". `sale.ts` importa `Product` desde `@/features/products`.

- [ ] **Step 9: Verificación completa y commit:** `feat(app): leer los productos con TanStack Query en la venta`

---

### Task 3: Filtrar, ordenar y paginar sin store (25)

**Files:**
- Create: `src/features/products/utils/suppliers.ts`, `utils/productList.ts`, `hooks/useProductList.ts`
- Modify: `src/features/products/types/productTypes.ts`; quitar `discount` también de `src/app/stores/productStore.ts` y `components/productFilters.tsx`, que siguen en uso hasta la Tarea 5
- Test: `src/features/products/utils/productList.test.ts`

**Interfaces:**
- Produces:

```ts
// utils/suppliers.ts
getSupplierName(id: string): string            // si no existe, devuelve el id
supplierOptions: { id: string; supplier_name: string }[]

// types: se quita `discount`, que ninguna pantalla usa
interface ProductTableFilters { id_supplier: string | null; minStock: number | null; product_state: boolean | null }

// utils/productList.ts
getTotalStock(product: Product): number
filterProducts(products: Product[], filters: ProductTableFilters, search: string): Product[]
sortProducts(products: Product[], sort: SortOption | undefined): Product[]
paginate<T>(items: T[], pageIndex: number, pageSize: number): { rows: T[]; pageIndex: number; pageCount: number; total: number }

// hooks/useProductList.ts
useProductList(products: Product[]): {
  rows: Product[]; total: number; pageCount: number; pageIndex: number; pageSize: number;
  filters: ProductTableFilters; search: string; sort: SortOption | undefined;
  setFilters(change: Partial<ProductTableFilters>): void; setSearch(value: string): void; clearFilters(): void;
  toggleSort(field: string): void; setPageIndex(index: number): void; setPageSize(size: number): void;
}
```

- [ ] **Step 1: Escribir las pruebas** con `db.products` como base:
  - `filterProducts`: por proveedor; por estado `false`; por `minStock` (Crema suma 11 y Jabón 6, así que 7 deja solo Crema); la búsqueda ignora mayúsculas y encuentra por nombre, descripción, id y nombre de proveedor ("bioralfa" devuelve los dos).
  - `sortProducts`: `stock`, `id_supplier` (por nombre, no por id), `sale_price`, `product_name` y `product_state`, en `asc` y `desc`; con `undefined` conserva el orden; no modifica el array recibido.
  - `paginate`:

```ts
expect(paginate([1, 2, 3, 4, 5, 6], 1, 5)).toEqual({ rows: [6], pageIndex: 1, pageCount: 2, total: 6 });
// La página pedida ya no existe: se muestra la última
expect(paginate([1, 2, 3, 4, 5], 1, 5)).toEqual({ rows: [1, 2, 3, 4, 5], pageIndex: 0, pageCount: 1, total: 5 });
expect(paginate([], 3, 5)).toEqual({ rows: [], pageIndex: 0, pageCount: 0, total: 0 });
```

- [ ] **Step 2: Ejecutarlas.** Run: `npm test -- productList`. Expected: FAIL, el módulo no existe.

- [ ] **Step 3: Implementar.** La lógica sale de `applyFilters` y `applySorting` de `productStore`. En el hook, `rows` se deriva con `useMemo`; no se guarda en estado. Filtros, búsqueda, orden y tamaño de página vuelven a la página 0. `toggleSort` recorre asc, desc y sin orden. `clearFilters` también quita búsqueda y orden. Tamaño inicial: 5.

- [ ] **Step 4: Verificación completa y commit:** `refactor(app): separar los filtros y el orden de productos`

---

### Task 4: Operaciones y datos que se envían (21, 22 y 23)

**Files:**
- Create: `src/features/products/utils/productPayload.ts`
- Modify: `api/productApi.ts`, `api/queries.ts`; renombrar `schema/productsShema.ts` a `schema/productSchema.ts` (todo en `src/features/products`)
- Test: `utils/productPayload.test.ts`, `schema/productSchema.test.ts`

**Interfaces:**
- Consumes: `productApi`, `productKeys` (Tarea 2).
- Produces:

```ts
// types/productTypes.ts
type ProductUpdate = Omit<Product, "id_product" | "stock"> & { stock?: StockInfo[] }

// utils/productPayload.ts
toCreatePayload(values: ProductFormValues): Omit<Product, "id_product">
toUpdatePayload(values: ProductFormValues, original: Product): ProductUpdate

// api/productApi.ts
update(id: string, product: ProductUpdate): Promise<Product>

// api/queries.ts
useCreateProduct(): UseMutationResult<Product, Error, Omit<Product, "id_product">>
useUpdateProduct(): UseMutationResult<Product, Error, { id: string; product: ProductUpdate }>
useSetProductActive(): UseMutationResult<void, Error, { id: string; active: boolean }>
```

- [ ] **Step 1: Pruebas de `toUpdatePayload`.** `original` es la Crema de `db` (5 en Bogotá, 3 en las otras) y `values` es su formulario:
  - Sin cambios de stock: `expect(payload).not.toHaveProperty("stock")`.
  - Bogotá pasa a 9: `stock` es `[{ id_branch: IDS.bogota, quantity: 9 }]`.
  - Una sede sin registro en `original` cuenta como 0: si sigue en 0, no se envía.
  - `sale_price`, `purchase_price`, `product_discount` y `vat` salen como números.

  Y de `toCreatePayload`: envía las tres sedes, también las que están en 0.

- [ ] **Step 2: Pruebas del esquema:** la cantidad `""` se rechaza con "La cantidad es requerida"; `-1`, con "La cantidad no puede ser negativa"; `1.5`, con "La cantidad debe ser un número entero"; `"0"`, `0` y `"12"` se aceptan y resultan en número.

- [ ] **Step 3: Ejecutarlas.** Run: `npm test -- productPayload productSchema`. Expected: FAIL.

- [ ] **Step 4: Implementar los datos y el esquema.** Hoy `z.coerce.number()` convierte `""` en 0: el vacío se valida antes de convertir.

- [ ] **Step 5: Implementar los hooks.** Los avisos van en las opciones de `useMutation`, no en los componentes: `onSuccess` muestra el texto de Global Constraints y `onError`, `toast.error(error.message)`. `onSettled` invalida `productKeys.all` también si falla, porque sin respuesta no se sabe si quedó guardado. La invalidación no se devuelve ni se espera: el diálogo no debe quedar abierto por la recarga.

- [ ] **Step 6: Verificación completa y commit:** `feat(app): operaciones de productos con un solo aviso`

---

### Task 5: Migrar la pantalla y eliminar el store (21 a 26)

**Files:**
- Modify: `ProductsPage.tsx` y todo `components/` (renombres de "Estructura final"); mover `src/hooks/useColumnVisibility.ts` a `hooks/`
- Modify: `src/test/setup.ts`, `src/app/routes/routes.tsx`, `src/features/products/index.ts`, `src/lib/pdfExportProducts.ts` (solo la ruta del tipo)
- Delete: `src/app/stores/productStore.ts`, `src/features/products/services/productService.ts`, `productTable.tsx`, `components/deleteAlert.tsx`
- Test: `src/features/products/ProductsPage.test.tsx`

**Interfaces:**
- Consumes: `useProducts`, `useCreateProduct`, `useUpdateProduct`, `useSetProductActive`, `useProductList`, `toCreatePayload`, `toUpdatePayload`.
- Produces:
  - `getColumns(options: { sort?: SortOption; onSort(field: string): void; onEdit(product: Product): void; onToggle(product: Product): void; isLoading: boolean }): ColumnDef<Product>[]`
  - `ProductDialog` con props `{ product: Product | null; open: boolean; onClose(): void }`; `null` significa crear.
  - `index.ts` exporta también `ProductsPage`.

- [ ] **Step 1: Escribir las pruebas que fallan**

| Prueba | Preparación y acción | Aserción |
|---|---|---|
| `editar el nombre no toca el stock` | abrir Editar en Crema; poner en 1 el stock de todas las sedes en `db`; cambiar el nombre y guardar | las tres sedes siguen en 1 |
| `editar una sede solo cambia esa sede` | igual, con Sede Bogota en 9 | Bogotá 9, las otras 1 |
| `un stock vacío no se guarda` | vaciar Sede Bogota y guardar | "La cantidad es requerida"; `db` sigue en 5 |
| `crear confirma con un solo aviso` | crear "Gel Demo" | `expectToasts("Producto creado correctamente")` |
| `si falla crear, conserva los datos y dice el motivo` | `create-product` responde 400 con `detail: "Otro motivo"` | `expectToasts("El servidor rechazó la operación: Otro motivo")`; el diálogo sigue abierto y Nombre vale "Gel Demo" |
| `si falla desactivar, dice el motivo` | `toggle-product` responde 500 | `expectToasts("El servidor tuvo un problema. Inténtalo de nuevo más tarde")`; la fila sigue "Activo" |
| `limpiar filtros vacía el buscador` | escribir "crema" y pulsar "Limpiar filtros" enseguida | tras 500 ms, buscador vacío y las dos filas visibles |
| `desactivar el último de la página no deja la tabla vacía` | `seedProducts(6)`, filtro "Activos", página 2, desactivar "Producto 06" | aparece "Producto 01" y "Página 1 de 1" |
| `se puede mostrar la columna IVA` | selector de columnas, "IVA" | hay un encabezado "IVA" y la fila muestra "19.00%" |

- [ ] **Step 2: Escribir las pruebas que protegen el cambio** (Review Focus):

| Prueba | Preparación y acción | Aserción |
|---|---|---|
| `una recarga no borra lo que se está escribiendo` | abrir Editar, escribir "Crema Nueva", y dentro de `act` `queryClient.invalidateQueries()` | Nombre sigue en "Crema Nueva" |
| `un guardado lento no cierra otro diálogo` | dejar `create-product` sin respuesta, cerrar con Escape, abrir "Nuevo Producto", escribir "Otro" y responder | el diálogo sigue abierto con "Otro" |
| `un doble clic crea un solo producto` | `user.dblClick` en "Guardar cambios" | `db.products` tiene 3 |
| `la página responde después de cerrar el diálogo de edición` | abrir desde el menú de fila y cerrar con Escape | `document.body.style.pointerEvents` no es `"none"` |

- [ ] **Step 3: Ejecutarlas.** Run: `npm test -- ProductsPage`. Expected: FAIL las del Step 1 por el error descrito, salvo que alguna se cumpla ya; anotarlo si ocurre. Las seis de la Tarea 1 siguen en verde.

- [ ] **Step 4: Migrar la pantalla.** `ProductsPage` usa `useProducts` y `useProductList`, y pasa datos y funciones por props; ningún componente hijo consulta la API salvo `ProductDialog`, que usa sus dos mutaciones. "Cargando productos..." depende de `isPending`. El error de carga sigue en el `Alert` de la página.

- [ ] **Step 5: Estabilizar las columnas.** `getColumns` va en `useMemo` con funciones estables. El menú de `productActions` lleva `modal={false}`, como en `customerActions.tsx`: sin él, la página queda sin responder al cerrar el diálogo. Agregar la columna `vat`, con encabezado de texto "IVA" y `formatPercent`, después de `profit_margin`.

- [ ] **Step 6: Migrar el diálogo.** La página guarda `{ id: number; product: Product | null; open: boolean }`, incrementa `id` en cada apertura y usa `key={id}`: cada apertura es una instancia nueva y un guardado anterior no puede cerrar la siguiente. `product` es una copia tomada al abrir, no se relee de la consulta, y los valores iniciales van en `defaultValues`, sin `useEffect`. El cierre va en el `onSuccess` de la llamada a `mutate`. Un `useRef` evita el segundo envío.

- [ ] **Step 7: Eliminar lo anterior.** Run: `git grep -nE "productStore|ProductService|DeleteAlert|productsShema|stockDropdwon" -- src`. Expected: sin resultados.

- [ ] **Step 8: Verificación completa.** Además, `npm run build`. Expected: sin errores.

- [ ] **Step 9: Revisar en el navegador** con `npm run dev:mock`: crear, editar y cerrar con Escape, con la X y al guardar; la página responde en los tres casos. Es necesario porque jsdom no reproduce el bloqueo de clics de Radix.

- [ ] **Step 10: Commit:** `refactor(app): migrar la pantalla de productos y eliminar su store`

---

### Task 6: Dejar Productos como modelo

**Files:**
- Modify: `eslint.config.js`, `CLAUDE.md`

**Interfaces:**
- Consumes: `src/features/products/index.ts`, con `ProductsPage`, `useProducts` y `type Product`.

- [ ] **Step 1: Impedir importaciones internas.** Agregar a `eslint.config.js` un bloque para `src/**/*.{ts,tsx}`, con `ignores: ["src/features/products/**"]`, que ponga `no-restricted-imports` en `error` para el patrón `@/features/products/*` con el mensaje "Importa desde @/features/products". Un comentario indica que cada módulo migrado se agrega ahí.

- [ ] **Step 2: Comprobar la regla.** Agregar temporalmente a `src/lib/utils.ts` una importación de `@/features/products/types/productTypes` y ejecutar `npm run lint`. Expected: 1 error con ese mensaje. Quitarla y repetir. Expected: 0 errores; si aparece otro archivo, se corrige su importación.

- [ ] **Step 3: Actualizar `CLAUDE.md`.**
  - "Actual": Productos está migrado y es el modelo; los demás módulos siguen en `src/app/stores`.
  - Quitar "TanStack Query se instala en la etapa 2; antes, sigue el patrón actual". Los módulos sin migrar conservan su patrón hasta su PR.
  - Sección nueva "Módulo modelo", de 25 líneas como máximo: qué va en cada archivo; avisos en `useMutation`; invalidar en `onSettled`; un diálogo por apertura con `key`; menús que abren diálogos con `modal={false}`; `networkMode: "always"` y su motivo; enviar solo lo que la persona cambió.

- [ ] **Step 4: Verificación completa y commit:** `docs(app): documentar Productos como módulo modelo`

---

## Fuera de esta etapa

Se conservan en la bitácora de la etapa 1 y se atienden al migrar cada módulo: `isLoading` compartido y "crear cliente" lento en Clientes; filtros, rango de fechas y tarjetas de Ingresos; orden de recargas y detalle tardío en Seguimientos.
