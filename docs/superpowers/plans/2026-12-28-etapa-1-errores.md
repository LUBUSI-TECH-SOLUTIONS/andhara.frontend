# Etapa 1 (Errores) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corregir los 19 errores de la sección 6 del diseño, más uno encontrado al planear, cada uno con una prueba que lo reproduzca.

**Architecture:** Se corrige sobre los stores de Zustand actuales; TanStack Query llega en la etapa 2. Cada operación muestra su aviso en un solo lugar, el store, que además propaga el error. El cliente de una venta queda definido por la URL y el carrito vive solo mientras se está en esa pantalla con ese cliente.

**Tech Stack:** React 19, Zustand 5, React Hook Form, Zod 3, React Router 7, Vitest 3, Testing Library, MSW 2. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-28-refactor-frontend-design.md` (sección 6, etapa 1)

## Global Constraints

- **Producción en uso:** nunca se hacen peticiones a una API real. Todo se prueba con la API simulada (`npm test`, `npm run dev:mock`).
- El backend es de otro equipo: no se modifica. No cambian las rutas ni los parámetros de la API.
- Este repositorio es público: ni el código, ni los commits, ni los PR describen fallos o detalles internos del backend.
- Solo datos ficticios. Solo npm, Node 22, sin dependencias nuevas.
- No cambian las URL de la app, el diseño visual ni los textos que esta etapa no corrige.
- Primero la prueba, y debe fallar por el error descrito, no por un selector equivocado.
- `product_discount` no afecta la venta.
- Commits: `tipo(app): descripción`. Sin push, PR ni merge sin permiso.

**Verificación completa** (antes de cada commit): `npm run lint && npm run typecheck && npm test`. Expected: 0 errores de lint, sin más de 59 avisos, y todas las pruebas en verde.

## Review Focus

- Doble clic en "Crear Venta": se registra una sola venta. → Tarea 3
- Se cae la conexión al registrar la venta: no se sabe si quedó guardada. Se conserva el carrito y se pide revisar el historial antes de repetir. → Tarea 3
- Se abre la venta de un cliente, se elige otro y se recarga: debe seguir el segundo. → Tarea 5
- Las respuestas de búsqueda llegan en otro orden: se muestra la de la última búsqueda. → Tareas 5 y 6
- Se cambia un filtro de ingresos mientras carga: se aplica el último, no se ignora. → Tarea 9

## Orden y PR

| PR | Tareas | Errores del diseño |
|---|---|---|
| 1. Validación de la venta | 1 | 15, 20 |
| 2. Registro de ventas | 2 a 5 | 1, 7, 8, 13, 14, 16, 18, 19 y parte del 4 |
| 3. Lista de clientes | 6 | 4, 5, 6 |
| 4. Avisos, acceso y diálogo | 7 y 8 | 2, 3, 11, 12, 17 |
| 5. Ingresos | 9 | 9, 10 |

El PR 1 sale de `refactor/etapa-1-errores`. Cada PR siguiente sale de `develop` con el anterior ya integrado.

## Archivos nuevos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/apiErrorMessage.ts` | Convertir la respuesta de error en un texto en español |
| `src/features/newPurchase/utils/sale.ts` | Stock por sede y totales de la venta |
| `src/features/newPurchase/hooks/useCustomerSearch.ts` | Búsqueda de clientes propia de Nueva venta |
| `src/features/dashboardDetail/utils/years.ts` | Años del filtro de ingresos |

---

### Task 1: Validar la venta antes de enviarla (15 y 20)

**Files:**
- Modify: `src/features/dashboard/schema/purchaseSchema.ts`, `src/features/newPurchase/components/purchaseFormDetails.tsx`, `src/features/newPurchase/PurchasePage.tsx`
- Modify: el diseño, sección 6
- Test: `src/features/dashboard/schema/purchaseSchema.test.ts` (nuevo), `src/features/newPurchase/PurchasePage.test.tsx`

**Interfaces:**
- Produces: `purchaseSchema` y `PurchaseFormValue` conservan nombre y campos; todos siguen siendo `string`.

- [ ] **Step 1: Pruebas del esquema**

```ts
const valid = {
  purchase_duration: "30", payment_type: "Efectivo", payment_status: "Pago Completado",
  remaining_balance: "0", delivery_type: "Rappi", delivery_comment: "", delivery_cost: "0",
};
const isValid = (change: object) => purchaseSchema.safeParse({ ...valid, ...change }).success;

test.each(["-1", "0", "1.5", "", "1e2"])("rechaza la duración %j", (v) =>
  expect(isValid({ purchase_duration: v })).toBe(false));
test.each(["-1", "-0.5", "abc"])("rechaza %j en saldo y envío", (v) => {
  expect(isValid({ remaining_balance: v })).toBe(false);
  expect(isValid({ delivery_cost: v })).toBe(false);
});
// Los dos campos son opcionales: vacío equivale a 0
test.each(["", "0", "1500", "1500.5"])("acepta %j en saldo y envío", (v) =>
  expect(isValid({ remaining_balance: v, delivery_cost: v })).toBe(true));
```

- [ ] **Step 2: Pruebas de la pantalla**

```tsx
test("un saldo negativo no deja avanzar", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await fillDetails(user);
  await user.clear(screen.getByLabelText("Saldo Restante"));
  await user.type(screen.getByLabelText("Saldo Restante"), "-5000");
  expect(await screen.findByText("El saldo no puede ser negativo")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
});

test("sin productos no se puede crear la venta", async () => {
  const { user } = renderApp("/nueva-compra");
  await selectCustomer(user);
  await fillDetails(user);
  await user.click(screen.getByRole("tab", { name: "Resumen" }));
  expect(screen.getByRole("button", { name: "Crear Venta" })).toBeDisabled();
});
```

- [ ] **Step 3: Verificar que fallan**

Run: `npm test -- purchaseSchema PurchasePage`
Expected: fallan los rechazos y las dos pruebas de pantalla; pasan los valores aceptados.

- [ ] **Step 4: Implementar**

Mensajes exactos: `"La duración debe ser un número entero mayor que cero"`, `"El saldo no puede ser negativo"`, `"El costo de entrega no puede ser negativo"`. La duración solo admite dígitos. En los tres campos se quita `onKeyDown`, que no hace nada, y la duración pasa a `min={1}`. "Crear Venta" también se deshabilita con `selectedProducts.length === 0` o sin cliente.

- [ ] **Step 5: Anotar el error 20 en el diseño**

Fila nueva en la tabla de la etapa 1: `| 20 | La pestaña Resumen permite crear una venta sin productos (encontrado al planear la etapa 1) | El botón se deshabilita hasta agregar uno |`

- [ ] **Step 6: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): validar cantidades y productos de la venta"
```

---

### Task 2: Mostrar el motivo real de los errores (14)

**Files:**
- Create: `src/lib/apiErrorMessage.ts`
- Modify: `src/app/apiClient.ts` (`normalizeError`)
- Test: `src/lib/apiErrorMessage.test.ts`

**Interfaces:**
- Produces: `getApiErrorMessage(status: number | undefined, data: unknown): string`. `ApiError.message` ya trae ese texto, así que los stores usan `error.message`. `ApiError.status` queda `undefined` si no hubo respuesta.

- [ ] **Step 1: Prueba que falla**

```ts
test.each([
  [400, "400: Product with id 1111 does not have enough stock", "No hay stock suficiente de uno de los productos"],
  [400, "400: Product is inactive 1111", "Uno de los productos está inactivo"],
  [400, "400: Customer inactive. Document 900000003", "El cliente está inactivo"],
  [401, "Loing failed - Invalid login credentials", "Correo o contraseña incorrectos"],
  [409, "El correo ya está registrado", "El servidor rechazó la operación: El correo ya está registrado"],
  [400, "400: Otro motivo", "El servidor rechazó la operación: Otro motivo"],
  [422, [{ loc: ["body", "email"], msg: "x" }], "Hay datos no válidos. Revisa el formulario"],
  [500, "Traceback", "El servidor tuvo un problema. Inténtalo de nuevo más tarde"],
])("%s %j", (status, detail, expected) =>
  expect(getApiErrorMessage(status, { detail })).toBe(expected));

test("sin respuesta del servidor", () =>
  expect(getApiErrorMessage(undefined, undefined)).toBe("No se pudo conectar con el servidor"));
test.each([undefined, "", "<html>", {}, { detail: null }])("respuesta sin motivo: %j", (data) =>
  expect(getApiErrorMessage(400, data)).toBe("El servidor rechazó la operación"));
```

- [ ] **Step 2: Verificar que falla**

Run: `npm test -- apiErrorMessage`
Expected: FAIL, el módulo no existe.

- [ ] **Step 3: Implementar**

Orden de evaluación: sin `status`; `status >= 500`; `detail` como lista; `detail` como texto, sin el prefijo `/^\d{3}: /`, buscado en una lista de `[RegExp, string]`; `message` como texto; genérico. `normalizeError` la usa solo para errores de Axios y conserva `status`, `code`, `data` y las cancelaciones.

- [ ] **Step 4: Prueba de pantalla**

En `AuthPage.test.tsx`, la prueba de contraseña incorrecta espera además `await screen.findByText("Correo o contraseña incorrectos")`. Para que pase, `AuthForm` lee el error con `useAuthStore.getState().error`, no del render anterior.

- [ ] **Step 5: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): mostrar el motivo de los errores de la API"
```

---

### Task 3: Ciclo de vida de la venta (1, 16 y 19)

**Files:**
- Modify: `src/app/stores/purchaseStore.ts`, `src/features/newPurchase/PurchasePage.tsx`, `purchaseFormDetails.tsx` y `purchaseProductSelector.tsx` (en `src/features/newPurchase/components/`), `src/app/stores/customers/slices/customerActionsSlice.ts` (`fetchCustomerPurchases`), `src/test/renderApp.tsx`
- Test: `src/app/stores/purchaseStore.test.ts`, `src/features/newPurchase/PurchasePage.test.tsx`

**Interfaces:**
- Consumes: `ApiError.message` de la Tarea 2.
- Produces: `usePurchaseStore`: `resetSale(): void` deja `selectedProducts: []` y `activeTab: "details"`; `createPurchase(data: PurchaseRequest): Promise<void>` muestra el único aviso y relanza el error. Se eliminan `isOpen`, `setIsOpenModal` y `closeModal`.
- Produces: `renderApp(path, { token?, history? })` devuelve `{ user, router }`. `history: string[]` son las páginas anteriores; por defecto `["/dashboard"]`.

- [ ] **Step 1: Pruebas que fallan**

`expectToasts` comprueba el número exacto de avisos:

```tsx
const expectToasts = async (text: string) => {
  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(1);
};

test("al abrir por URL directa, la venta se confirma con un solo aviso y va al dashboard", async () => {
  const { user, router } = renderApp("/nueva-compra", { history: [] });
  await fillSale(user);
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
  await expectToasts("Venta creada correctamente");
  expect(usePurchaseStore.getState()).toMatchObject({ selectedProducts: [], activeTab: "details" });
});

test("un doble clic registra una sola venta", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  await user.dblClick(screen.getByRole("button", { name: "Crear Venta" }));
  await screen.findByText("Aquí puedes gestionar tus ventas y clientes.");
  expect(db.purchases).toHaveLength(1);
});

test("si se cae la conexión, conserva el carrito y pide revisar el historial", async () => {
  const { user } = renderApp("/nueva-compra");
  await fillSale(user);
  server.use(http.post("*/v1/purchase/create", () => HttpResponse.error()));
  await user.click(screen.getByRole("button", { name: "Crear Venta" }));
  await expectToasts("No se pudo conectar con el servidor");
  expect(screen.getByText("Revisa el historial del cliente antes de repetir la venta")).toBeInTheDocument();
  expect(usePurchaseStore.getState().selectedProducts).toEqual([{ id_product: IDS.crema, unit_quantity: 2 }]);
});
```

Tres pruebas más, con el carrito lleno (`selectedProducts` de largo 1) antes de la acción y `{ selectedProducts: [], activeTab: "details" }` después:
- `"cancelar vacía el carrito"`: clic en "Cancelar" desde Productos.
- `"cambiar de cliente vacía el carrito"`: volver a la pestaña Detalle, buscar "Luis" y elegir "Luis Ejemplo".
- `"salir de la pantalla vacía el carrito"`: `router.navigate("/clientes")` dentro de `act`.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- PurchasePage purchaseStore`
Expected: fallan las nuevas. La de doble clic puede pasar ya: se conserva como protección.

- [ ] **Step 3: Implementar**

- `PurchasePage`: la limpieza de un `useEffect` que depende de `selectedCustomer?.customer_document` llama a `resetSale()`. Cubre el cambio de cliente y la salida. "Cancelar" también la llama.
- `createPurchase`: si `isLoading` ya es `true`, no envía nada. Al confirmar, ejecuta `resetSale()` y un `toast.success("Venta creada correctamente")`. Si falla, un `toast.error(error.message, { description: "Revisa el historial del cliente antes de repetir la venta" })` y relanza. Deja de consultar los seguimientos: el dashboard ya lo hace al abrirse, y si fallaba mostraba un segundo aviso.
- `onSubmit`: sin avisos propios. Termina con `navigate("/dashboard")`. Si falla, vuelve a pedir el historial. `clearFilters()` se conserva hasta la Tarea 5.
- `fetchCustomerPurchases`: empieza con `setCustomerPurchase(null)`, para no mostrar el historial de otro cliente, y pierde su aviso de éxito, porque es una consulta.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): vaciar el carrito y confirmar la venta una sola vez"
```

---

### Task 4: Stock y totales (7 y 13)

**Files:**
- Create: `src/features/newPurchase/utils/sale.ts`
- Modify: `src/app/stores/purchaseStore.ts`, `purchaseProductSelector.tsx`, `selectedProductsCards.tsx`, `purchaseSumary.tsx`
- Test: `src/features/newPurchase/utils/sale.test.ts`, `src/app/stores/purchaseStore.test.ts`, `src/features/newPurchase/PurchasePage.test.tsx`

**Interfaces:**
- Produces:
  - `getBranchStock(product: Product, branchId: string | undefined): number`, 0 si la sede no aparece.
  - `getSaleTotals(products: Product[], selected: ProductSelected[], deliveryCost: number): SaleTotals`, con `interface SaleTotals { subtotal: number; vat: number; delivery: number; total: number }`.
  - `addOrUpdateProduct(productId: string, maxStock: number): void` no pasa de `maxStock`.

- [ ] **Step 1: Pruebas que fallan**

```ts
test("suma el IVA de cada producto y el envío, sin aplicar el descuento", () => {
  const products = [
    { ...db.products[0], sale_price: 10000, vat: 19, product_discount: 50 },
    { ...db.products[1], sale_price: 8000, vat: 0 },
  ];
  const selected = [{ id_product: IDS.crema, unit_quantity: 2 }, { id_product: IDS.jabon, unit_quantity: 1 }];
  expect(getSaleTotals(products, selected, 5000))
    .toEqual({ subtotal: 28000, vat: 3800, delivery: 5000, total: 36800 });
});
```

En `PurchasePage.test.tsx`:
- `"no permite más unidades que el stock de la sede"`: con Crema Demo (5 en Bogotá), 5 clics en "Aumentar". Los dos botones "Aumentar", el de la tabla y el de la tarjeta, quedan deshabilitados y `unit_quantity` es 5.
- `"no muestra productos inactivos"`: `db.products[1].product_state = false` antes de montar; "Crema Demo" aparece y "Jabón Demo" no.
- `"el resumen muestra subtotal, IVA, envío y total"`: envío de 5000 y 2 cremas. En Resumen, junto a cada etiqueta: `Subtotal:` `$ 20.000,00`, `IVA:` `$ 3.800,00`, `Costo de envio:` `$ 5.000,00`, `Total:` `$ 28.800,00`.

Las pruebas existentes de `addOrUpdateProduct` pasan `maxStock: 5`, y se agrega una que lo supera.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- sale purchaseStore PurchasePage`

- [ ] **Step 3: Implementar**

La tarjeta de seleccionados y el resumen usan `getSaleTotals` y muestran las mismas cuatro líneas; el envío solo si es mayor que cero, como hoy. `vat` ausente cuenta como 0. El botón "Disminuir" de la tabla deja de depender del stock, para poder quitar un producto que se agotó.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): respetar el stock y mostrar el total con IVA"
```

---

### Task 5: Cliente de la venta según la URL (8, 18 y parte del 4)

**Files:**
- Create: `src/features/newPurchase/hooks/useCustomerSearch.ts`
- Modify: `src/features/customer/services/customerService.ts`, `src/app/routes/routes.tsx`, `PurchasePage.tsx`, `searchCustomer.tsx`, `src/features/customer/components/customerActions.tsx`, `src/features/dashboard/components/serviceTable/serviceDetails.tsx`, `customerActionsSlice.ts`, `customerFIltersSlice.ts`
- Test: `PurchasePage.test.tsx`, `customerPage.test.tsx`

**Interfaces:**
- Consumes: `renderApp` con `history` y `router` (Tarea 3).
- Produces:
  - `CustomerService.findByDocument(document: string): Promise<Customer | null>`, coincidencia exacta.
  - `useCustomerSearch(term: string): { customers: Customer[]; isLoading: boolean }`, con espera de 500 ms.
- Se eliminan del store: `fetchCustomerByDocument` y `setSearchWithDebounce`.

- [ ] **Step 1: Pruebas que fallan**

```tsx
test("carga el cliente a partir de la URL", async () => {
  renderApp("/nueva-compra/900000001", { history: [] });
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
});

test("elegir otro cliente actualiza la URL y conserva el formulario", async () => {
  const { user, router } = renderApp("/nueva-compra/900000002");
  await screen.findByText(/Nueva Venta Luis Ejemplo/);
  await fillDetails(user);
  await selectCustomer(user);
  expect(await screen.findByText(/Nueva Venta Ana Prueba/)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/nueva-compra/900000001");
  expect(screen.getByLabelText("Duración de Compra (días)")).toHaveValue(30);
});

test.each([
  ["900000003", "El cliente está inactivo y no se le puede registrar una venta"],
  ["999999999", "No se encontró un cliente con el documento 999999999"],
])("la URL con el cliente %s muestra un aviso", async (document, message) => {
  renderApp(`/nueva-compra/${document}`);
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Productos" })).toBeDisabled();
});
```

- `"encuentra al cliente aunque otro documento lo contenga"`: insertar al inicio de `db.customers` un cliente con documento `9000000010`; la URL `900000001` carga a Ana.
- `"muestra los resultados de la última búsqueda"`: con `server.use`, la respuesta a `search=Ana` tarda 1500 ms y la de `Luis` es inmediata. Escribir "Ana", esperar a que salga esa petición, borrar y escribir "Luis". Pasados 2000 ms solo aparece "Luis Ejemplo".
- `"buscar en Nueva venta no hereda la página ni la sede de Clientes"`: `useCustomerStore.setState({ pageIndex: 3 })` y filtro en Sede Valledupar; buscar "Ana" la encuentra, y después `useCustomerStore.getState().search` sigue en `""`.
- En `customerPage.test.tsx`, `"no permite vender a un cliente inactivo"`: en el menú de Eva, "Agregar venta" tiene `aria-disabled="true"`; en el de Ana, no.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- PurchasePage customerPage`

- [ ] **Step 3: Implementar**

- Una sola ruta, `/nueva-compra/:customer_document?`, en lugar de las dos actuales. Las URL no cambian y la pantalla no se vuelve a montar al elegir cliente.
- `PurchasePage`: si la URL trae un documento distinto al seleccionado, usa `findByDocument` y descarta la respuesta si el documento cambió o se salió de la pantalla. Solo selecciona clientes activos. Si la consulta falla, muestra `error.message`.
- `searchCustomer`: al elegir, `setSelectedCustomer` y luego `navigate(\`/nueva-compra/${encodeURIComponent(documento)}\`, { replace: true })`.
- `customerActions` y `serviceDetails` solo navegan; la pantalla carga el cliente.
- `findByDocument` consulta con `search: document, skip: 0, limit: 100`. `useCustomerSearch` usa `skip: 0, limit: 20`, sin sede, e ignora respuestas anteriores.
- `PurchasePage` deja de llamar a `clearFilters()`.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): cargar el cliente de la venta desde la URL"
```

---

### Task 6: Lista de clientes (4, 5 y 6)

**Files:**
- Modify: los slices de `src/app/stores/customers/slices/`, `src/features/customer/components/{pagination,customerTable,columns,custumerFilters}.tsx`, `src/lib/utils.ts`
- Delete: `src/app/stores/customers/utils/customerFilters.ts`
- Test: `src/features/customer/customerPage.test.tsx`

**Interfaces:**
- Produces, en `useCustomerStore`: `displayedCustomers: Customer[]`, `hasNextPage: boolean`, `goToPage(pageIndex: number): Promise<void>`, `setPageSize(size: number): Promise<void>`, `clearFilters(): Promise<void>` y `fetchCustomers(): Promise<void>` sin parámetros.
- Se eliminan: `allCustomers`, `filteredCustomers`, `total`, `pageCount`, `sort`, `setSort`, `applyFilters`, `applyPagination`, `setPageIndex`, `sortCustomersByLastPurchase` y `filterByBranch`.

- [ ] **Step 1: Pruebas que fallan**

`addCustomers(9)` agrega a `db.customers` copias de Luis con documentos `910000001` a `910000009`. Quedan 12 clientes en páginas de 5.

```tsx
test("recorre las páginas", async () => {
  addCustomers(9);
  const { user } = renderApp("/clientes");
  await waitForCustomers();
  expect(screen.getByText("Página 1")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(await screen.findByText("910000003")).toBeInTheDocument();
  expect(screen.queryByText("900000001")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(await screen.findByText("910000009")).toBeInTheDocument();
  expect(screen.getByText("Página 3")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled();
});
```

- `"con una página exacta no ofrece otra"`: `addCustomers(2)`, 5 clientes; "Siguiente" deshabilitado.
- `"buscar, filtrar por sede y cambiar las filas vuelven a la página 1"`: `test.each` con las tres acciones desde la página 2.
- `"limpiar filtros vuelve a consultar"`: buscar "Luis", esperar `waitForOnlyLuis`, clic en "Limpiar filtros"; reaparece `900000001` y dice "Página 1".
- `"los encabezados no ofrecen ordenar"`: ningún `columnheader` contiene un botón.
- `"conserva el orden de la API"`: con `last_purchase` solo en Eva (`db.customers[2]`), la primera fila sigue siendo Ana.
- `"muestra los resultados de la última búsqueda"`: igual que en la Tarea 5, con el campo "Buscar clientes...".

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- customerPage`

- [ ] **Step 3: Implementar**

`fetchCustomers` pide `limit: pageSize + 1` y `skip: pageIndex * pageSize`, muestra los primeros `pageSize` y calcula `hasNextPage` con el sobrante. Un contador de peticiones descarta las respuestas anteriores, también para `isLoading`. Si llega vacía y `pageIndex > 0`, retrocede una página. Se quita "Mostrando X a Y de Z", porque el total que muestra es falso.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): paginar clientes y quitar el orden que no funciona"
```

---

### Task 7: Un aviso según el resultado real (3 y 17)

**Files:**
- Modify: `src/app/stores/registerStore.ts`, `src/app/stores/customerManagementStore.ts`, `customerActionsSlice.ts`, `src/features/auth/components/RegisterForm.tsx`, `customerActions.tsx`, `src/features/dashboard/components/managmeService/managmeDialog.tsx`, `serviceDetails.tsx`
- Test: `src/features/auth/RegisterForm.test.tsx` y `src/features/dashboard/DashboardPage.test.tsx` (nuevos), `customerPage.test.tsx`

**Interfaces:**
- Consumes: `ApiError.message` (Tarea 2) y `expectToasts`, que se mueve a `src/test/expectToasts.ts`.
- Produces: `register`, `toggleCustomerStatus`, `createCustomer`, `updateCustomer` y `customerManagement` devuelven `Promise<void>`, muestran un solo aviso y relanzan el error. Los componentes lo capturan sin mostrar nada.

- [ ] **Step 1: Pruebas que fallan**

Cada operación se prueba con éxito y con un fallo 400 `{ detail: "400: Otro motivo" }`; el aviso de fallo es "El servidor rechazó la operación: Otro motivo".

| Operación | Aviso de éxito | Además, si falla |
|---|---|---|
| Registrar usuario | `El usuario nuevo@demo.com se registro correctamente` | El correo escrito sigue en el campo |
| Desactivar a Ana | `Cliente desactivado correctamente` | Ana sigue "Activo" |
| Guardar seguimiento | `Gestión de cliente actualizada correctamente` | El diálogo sigue abierto, con el comentario |

Para llegar al seguimiento: en `/dashboard`, "Open menu" en la fila de Ana, "Ver", y el botón del mensaje. Ese botón no tiene nombre: se le agrega `aria-label="Gestionar seguimiento"`.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- RegisterForm DashboardPage customerPage`

- [ ] **Step 3: Implementar**

`register` hace la petición dentro del `try`. El formulario de registro y el diálogo de seguimiento se limpian o cierran solo con éxito, y su botón se deshabilita con `form.formState.isSubmitting`. Clientes solo vuelve a consultar la lista si la operación tuvo éxito.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): mostrar un solo aviso según el resultado"
```

---

### Task 8: Acceso, correos y diálogo de cliente (2, 11 y 12)

**Files:**
- Modify: `AuthForm.tsx`, `authSchema.ts`, `registerSchema.ts`, `customerSchema.ts`, `src/app/App.tsx`, `src/app/layout/MainLayout.tsx`, `src/features/dashboard/DashboardPage.tsx`, `customerActionsSlice.ts` (`fetchDiagnoses`), `CLAUDE.md`
- Test: `AuthPage.test.tsx`, `DashboardPage.test.tsx`, `src/features/auth/schema/email.test.ts` (nuevo)

- [ ] **Step 1: Pruebas que fallan**

```tsx
test("tras un intento fallido, el siguiente correcto entra al dashboard", async () => {
  const { user } = renderApp("/login", { token: null });
  await submitLogin(user, "incorrecta");
  await screen.findByText("Correo o contraseña incorrectos");
  await user.clear(screen.getByPlaceholderText("Contraseña"));
  await user.type(screen.getByPlaceholderText("Contraseña"), CREDENTIALS.password);
  await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  expect(await screen.findByText("Aquí puedes gestionar tus ventas y clientes.")).toBeInTheDocument();
});
```

- `email.test.ts`: el campo `email` de los tres esquemas (`formSchema`, `customerEschema.shape.email` y `registerSchema.innerType().shape.email`) acepta `ana@demo.co`, `ana@demo.com.co` y `ana@demo.com`, y rechaza `ana@demo` y `ana`.
- `"los diagnósticos se piden una vez y con sesión"`: contar las peticiones a `*/v2/diagnoses/list-all`. En `/login` son 0; al entrar, 1.
- `"Nuevo cliente abre un solo diálogo"`: en `/dashboard`, `document.querySelectorAll('[role="dialog"]')` tiene largo 1.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- AuthPage email DashboardPage`

- [ ] **Step 3: Implementar**

Navegar solo según lo que devuelve `login`. Quitar la regla `.com`. `CustomerDialog` se monta únicamente en `MainLayout`, que ya exige sesión. `fetchDiagnoses` deja de usar el `isLoading` de clientes: se actualizan la nota de `CLAUDE.md` sobre `waitForCustomers` y esa función.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): corregir el acceso, los correos y el diálogo de cliente"
```

---

### Task 9: Filtros de ingresos (9 y 10)

**Files:**
- Create: `src/features/dashboardDetail/utils/years.ts`
- Modify: `src/features/dashboardDetail/components/salesFIlters.tsx`, `incomeActionsSlice.ts` y `incomeReportSlice.ts` (en `src/app/stores/dashboard_detail/slice/`)
- Test: `src/features/dashboardDetail/utils/years.test.ts`, `src/features/dashboardDetail/dashboardDetailPage.test.tsx`

**Interfaces:**
- Produces: `getYearOptions(currentYear?: number): number[]`, de `currentYear` (por defecto, el actual) hasta 2022, en orden descendente.

- [ ] **Step 1: Pruebas que fallan**

```ts
test("va del año actual a 2022", () => {
  expect(getYearOptions(2026)).toEqual([2026, 2025, 2024, 2023, 2022]);
  expect(getYearOptions()[0]).toBe(new Date().getFullYear());
});
```

En la pantalla, un manejador de `*/v2/incomes/incomes-table` guarda los parámetros de cada petición:
- `"limpiar el rango quita el filtro y consulta"`: en "Seleccionar rango", elegir los días 10 y 15 del primer mes; la última petición lleva `start_date` y `end_date`. Abrir de nuevo y pulsar "Limpiar": hay una petición más y no lleva ninguno.
- `"cambiar un filtro mientras carga aplica el último"`: la primera respuesta tarda 500 ms y trae solo ingresos de Bogotá. Elegir "Sede Valledupar" antes de que llegue: se envía otra petición con ese `id_branch`, y pasados 1000 ms no hay filas de "Sede Bogota".

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- years dashboardDetailPage`

- [ ] **Step 3: Implementar**

Con el rango en `null`, `setFilters({ start_date: undefined, end_date: undefined })`. `fetchIncomes` solo se omite por `isLoading` cuando no es `reset`. `fetchIncomes` y `fetchReports` guardan la referencia de `filters` al empezar y descartan el resultado, incluido `isLoading`, si cambió.

- [ ] **Step 4: Verificación completa y commit**

```bash
git add -A && git commit -m "fix(app): corregir los filtros de ingresos"
```

---

## Entrega

Requiere permiso antes de cada paso:
1. Un PR a `develop` por cada fila de "Orden y PR", con CI en verde y revisado por una persona.
2. Recorrido manual con `npm run dev:mock`: venta completa, venta rechazada, recarga en Nueva venta, páginas de clientes y seguimiento.
3. Deploy preview, **solo consultando**: login, clientes, productos e ingresos.
4. PR de `develop` a `main`, con el commit anterior anotado para poder volver atrás.

Al terminar se escribe el plan de la etapa 2.
