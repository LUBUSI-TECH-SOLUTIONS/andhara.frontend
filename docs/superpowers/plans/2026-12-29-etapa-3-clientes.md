# Etapa 3 (Clientes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar Clientes a TanStack Query, tomar de la URL el cliente de una venta y eliminar `src/app/stores/customers`.

**Architecture:** Todas las lecturas pasan por `useFreshQuery`, que solo entrega datos recibidos desde que se entró a verlos. La venta obtiene su cliente por el documento de la URL y lo reparte por contexto. Las escrituras reemplazan al cliente en todas las consultas guardadas; al editar se envía solo lo que cambió.

**Tech Stack:** React 19, `@tanstack/react-query` 5, TanStack Table 8, React Hook Form, Zod 3, Zustand 5, Vitest 3, Testing Library, MSW 2. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-29-etapa-3-clientes-design.md`

## Global Constraints

- **Producción en uso:** ninguna petición a una API real. Solo `npm test` y `npm run dev:mock`.
- Repositorio público: ni código, ni commits, ni PR describen fallos o detalles internos del backend. Solo datos ficticios.
- El backend no se modifica. No cambian rutas ni parámetros. Única excepción: el PATCH de edición lleva solo los campos cambiados.
- No cambian las URL, el diseño visual ni los textos que este plan no indica (tampoco erratas como "No se encontrarón resultados.").
- Primero la prueba, y debe fallar por el motivo descrito. Una prueba que lee o escribe el store se reescribe para comprobar lo mismo desde la pantalla o las peticiones; no se elimina sin equivalente.
- Avisos de éxito: `Cliente creado correctamente`, `Cliente actualizado correctamente`, `Cliente activado correctamente`, `Cliente desactivado correctamente`. Los de error muestran `error.message`.
- Solo npm, Node 22. Commits `tipo(app): descripción`. Sin push, PR ni merge sin permiso.
- No borrar los worktrees `etapa-1-errores` ni `etapa-2-productos`: contienen bitácoras.

**Verificación completa** (antes de cada commit): `npm run lint`, `npm run typecheck`, `npm test`. Expected: 0 errores de lint, sin más de 52 avisos, y todo en verde.

## Review Focus

- Sin red, pulsar "Siguiente" varias veces: siguen las filas de la página actual, no una tabla vacía. → Tarea 4
- Doble clic en "Guardar cambios": una sola petición. → Tarea 5
- En una venta, pasar de Ana a Luis y volver a Ana con respuestas fuera de orden: el cliente y el historial son los de la URL. → Tarea 2
- Cliente con teléfono, correo o dirección nulos: la tabla y el diálogo abren sin error. → Tarea 5
- Documento con caracteres especiales (`AB#12`): editar y activar llegan a ese cliente. → Tarea 3

## Decisiones de este plan

- Si falla la **recarga posterior a guardar**, el motivo se muestra en un `Alert` sobre la tabla, como en Productos. Un aviso emergente se sumaría al de la operación. Los fallos al entrar, paginar o filtrar conservan el aviso emergente.
- El cliente ficticio con datos pendientes es Eva (`900000003`): agregar uno nuevo movería las pruebas de paginación.

## Orden y PR

| PR | Tareas | Contenido |
|---|---|---|
| 1. Consultas y venta | 1 y 2 | Lecturas, Nueva compra con el cliente de la URL. Incluye diseño y plan |
| 2. Pantalla de Clientes | 3 a 6 | Escrituras, lista, diálogos, eliminación del store, documentación |
| 3. Reglas del formulario | 7 | Validación |

Se trabaja en `refactor/etapa-3-clientes`; las ramas de cada PR se cortan al final, con permiso para subirlas.

## Estructura final

```
src/features/customer/
  index.ts                     lo público
  CustomersPage.tsx            une lista, diálogo y hoja (de customerPage.tsx y customerTable.tsx)
  CustomersPage.test.tsx
  store.ts                     búsqueda, sede, página y tamaño
  api/customerApi.ts           HTTP (de services/customerService.ts)
  api/useFreshQuery.ts         lectura que no entrega datos de una visita anterior
  api/queries.ts               claves, lecturas, escrituras y refreshCustomers
  hooks/useCustomerList.ts     lista paginada y sus fallos
  components/                  columns, customerActions, customerDiagnosis, customerDialog, customerFilters,
                               customerSheet, customerTableToolbar, pagination, purchaseSkeleton
  schema/customerSchema.ts
  types/customerTypes.ts
  utils/customerPayload.ts     formulario → petición
src/features/newPurchase/hooks/useSaleCustomer.ts   cliente de la venta y su contexto
```

---

### Task 1: Lecturas de clientes

**Files:**
- Create: `src/features/customer/index.ts`, `api/useFreshQuery.ts`, `api/queries.ts`
- Move: `services/customerService.ts` → `api/customerApi.ts` (`git mv`; actualizar sus importaciones, también en pruebas)
- Test: `src/features/customer/api/queries.test.tsx`

**Interfaces — Produces:**

```ts
// api/customerApi.ts. Devuelven los datos, no ApiResponse
customerApi.list({ search, skip, limit, id_branch }): Promise<Customer[]>
customerApi.findByDocument(document: string): Promise<Customer | null>
customerApi.purchases(document: string): Promise<CustomerPurchase>
customerApi.create(customer: CustomerRequest): Promise<Customer>
customerApi.update(document: string, changes: CustomerUpdate): Promise<Customer>
customerApi.setActive(document: string, active: boolean): Promise<Customer>
customerApi.diagnoses(): Promise<DiagnosisTypes[]>

// types/customerTypes.ts
type CustomerUpdate = Partial<Omit<CustomerRequest, "customer_document" | "document_type">>

// api/useFreshQuery.ts
interface Visit { id: string; since: number }              // id = hashKey(queryKey)
useFreshQuery<T>(options: { queryKey; queryFn; enabled?: boolean }, earlier?: Visit | null):
  { data: T | undefined; error: Error | null; isFetching: boolean; errorUpdatedAt: number; visit: Visit; refetch }

// api/queries.ts
customerKeys = {
  all: ["customers"], lists: ["customers", "list"], list: (params: ListParams) => [...lists, params],
  search: (term) => ["customers", "search", term], byDocument: (document) => ["customers", "document", document],
  history: (document) => ["customer-history", document],   // raíz aparte: las escrituras no lo tocan
}
type ListParams = { search: string; id_branch: string | null; pageIndex: number; pageSize: number }
type CustomerListPage = { customers: Customer[]; hasNextPage: boolean }
useCustomerByDocument(document: string | undefined, earlier?: Visit | null)   // resultado de useFreshQuery<Customer | null>
seedCustomer(customer: Customer): Visit                    // `since` se toma antes de escribir en la caché
useCustomerHistory(document: string | undefined):
  { history: CustomerPurchase | undefined; error: Error | null; isLoading: boolean; isOutdated: boolean; retry: () => void }
useCustomerSearch(term: string): { customers: Customer[]; isLoading: boolean }  // 500 ms, 20 resultados, aviso si falla
refreshCustomers(document: string): void                   // listas e historial de ese cliente
```

`index.ts` exporta estos hooks y funciones (menos `customerKeys` y `customerApi`) y los tipos `Customer`, `CustomerRequest`, `CustomerPurchase`, `DiagnosisTypes`. Aún no exporta la pantalla: crearía un ciclo con `purchaseStore`.

- [ ] **Step 1: Preparar.** `npm ci`, y verificación completa en verde antes de cambiar nada.
- [ ] **Step 2: Mover la API** a `customerApi` con los nombres de arriba. El store actual la usa sin cambiar su comportamiento. Pruebas en verde.
- [ ] **Step 3: Escribir las pruebas de las consultas** (`renderHook` con `queryClient`, estilo de `products/api/queries.test.tsx`; las peticiones se cuentan con un handler de MSW):

| Prueba | Aserción |
|---|---|
| `no entrega datos de una visita anterior` | se carga a Ana y se desmonta; se cambia su sede en `db`; al montar de nuevo `data` es `undefined` hasta la respuesta y luego trae la sede nueva |
| `si falla al volver a entrar, no usa lo anterior` | segunda visita con error de red: `data` es `undefined`, `error.message` es "No se pudo conectar con el servidor" |
| `cambiar de documento y volver pide otra vez` | A → B → A: tres peticiones |
| `el cliente elegido se usa sin consultar` | `useCustomerByDocument(doc, seedCustomer(ana))`: `data` es Ana en el primer render y hay 0 peticiones |
| `encuentra el documento exacto` | con `9000000010` antes que `900000001`, devuelve Ana; si no existe, `data` es `null` |
| `si falla la recarga del historial, conserva lo cargado` | `history` sigue definido, `isOutdated` es `true` |
| `si falla la primera carga del historial, se puede reintentar` | `history` `undefined`, `error` definido, `isOutdated` `false`; tras `retry()` llega |
| `una respuesta atrasada no reemplaza el historial de otro cliente` | reemplaza la del store: A lento, se pasa a B |
| `refreshCustomers solo recarga el historial de ese cliente` | con el historial de Luis montado, `refreshCustomers("900000001")` no lo pide |
| `refreshCustomers descarta una lectura en curso` | la petición iniciada antes se ignora y se hace otra |

- [ ] **Step 4: Ejecutarlas.** Run: `npm test -- customer/api/queries`. Expected: FAIL, los hooks no existen.
- [ ] **Step 5: Implementar `useFreshQuery`.** El algoritmo no se deduce de la firma:

```ts
const id = hashKey(options.queryKey)
const start = (): Visit => (earlier?.id === id ? earlier : { id, since: Date.now() })
const [stored, setStored] = useState(start)
let visit = stored
if (stored.id !== id) {
  visit = start()
  setStored(visit) // durante el render: nunca se pinta la visita anterior
}
const { since } = visit
const query = useQuery({
  ...options,
  // Lo recibido en esta visita no se vuelve a pedir, salvo que se invalide
  staleTime: ({ state }) => (state.dataUpdatedAt >= since ? Infinity : 0),
})
// data: query.data solo si query.dataUpdatedAt >= since
// error: query.error solo si !query.isFetching
```

  No usar `isFetchedAfterMount`: también es verdadero tras un fallo, y mostraría datos viejos.

- [ ] **Step 6: Implementar `queries.ts` e `index.ts`.** `isOutdated` = hay `history` y hay `error`. `isLoading` = no hay `history` y se está pidiendo. `refreshCustomers` cancela y después invalida, como `refreshProducts`.
- [ ] **Step 7: Verificación completa.** Expected: en verde.
- [ ] **Step 8: Commit.** `feat(app): leer clientes, historial y búsqueda con TanStack Query`

---

### Task 2: Nueva compra toma el cliente de la URL

**Files:**
- Modify: `src/features/newPurchase/PurchasePage.tsx`, `hooks/useSaleCustomer.ts`, `components/searchCustomer.tsx`, `components/purchaseFormDetails.tsx`, `src/app/stores/purchaseStore.ts`
- Delete: `src/features/newPurchase/hooks/useCustomerSearch.ts`
- Test: `PurchasePage.test.tsx`, `src/features/customer/customerPage.test.tsx`

**Interfaces:**
- Consumes: de `@/features/customer`: `useCustomerByDocument`, `seedCustomer`, `useCustomerHistory`, `useCustomerSearch`, `refreshCustomers`, `Customer`.
- Produces, en `useSaleCustomer.ts`:

```ts
SaleCustomerContext: React.Context<Customer | null>
useSaleCustomer(): Customer | null                          // lee el contexto; lo usan los componentes
useUrlCustomer(): { saleCustomer: Customer | null; chooseCustomer: (customer: Customer) => void }  // solo PurchasePage
```

Una sola consulta en la página y contexto para el resto: si cada pestaña consultara, al montarse empezaría su propia visita y vería la venta sin cliente.

- [ ] **Step 1: Adaptar las pruebas que usan el store o el servicio.** Sin `useCustomerStore` ni `spyOn` del servicio en `PurchasePage.test.tsx`: contar peticiones con MSW. Las que cambian de contenido:

| Prueba actual | Ahora |
|---|---|
| `no muestra el historial de otro cliente` | el motivo se ve en el recuadro con el botón "Reintentar", sin avisos emergentes; tras pulsarlo carga |
| `una venta que falla tras cambiar de cliente no trae el historial anterior` | ninguna petición de historial con `document=900000001` tras el fallo |
| `ignora al cliente de la URL si responde tras ir a…` | hacia Luis: sigue "Nueva Venta Luis Ejemplo"; hacia Clientes: sigue la tabla y no hay avisos |
| `con otro cliente seleccionado no se puede registrar la venta` | con la venta de Ana lista, navegar a `/nueva-compra/900000002` con la respuesta de Luis retenida y enviar el formulario: 0 ventas, pestañas deshabilitadas, carrito vacío, sin "Compra del" |
| `un cliente inactivo ya seleccionado tampoco puede comprar` | entrar a la venta de Ana, salir, `customer_state = false` en `db`, volver: aviso de inactivo y pestañas deshabilitadas |
| `una edición que termina tarde no toca la venta en curso` (Clientes) | sigue "Nueva Venta Ana…", mismo carrito y misma URL |

  En las demás se sustituye la aserción sobre `selectedCustomer` por el título "Nueva Venta <nombre>".

- [ ] **Step 2: Escribir las pruebas nuevas:**

```tsx
test("volver a entrar usa la sede actual del cliente", …)
// entrar a /nueva-compra/900000001, ir a /clientes, db.customers[0].branch = findBranch(IDS.valledupar),
// volver y vender una Crema: db.purchases[0].id_branch === IDS.valledupar
test("mientras se consulta al cliente no se puede avanzar", …)
// respuesta retenida: pestañas "Productos" y "Resumen" deshabilitadas, sin avisos
test("con Ana, Luis y Ana, y respuestas en desorden, manda la URL", …)
// título "Nueva Venta Ana Prueba" e historial de Ana al soltar todas
test("si cambia la sede durante la venta, vacía el carrito y avisa", …)
// con producto en el carrito: act(() => seedCustomer({ ...ana, branch: valledupar }));
// aviso "La sede del cliente cambió. Elige de nuevo los productos"; carrito vacío
test("si cambia otro dato del cliente, conserva el carrito", …)
// igual con customer_first_name: "Anita"; carrito intacto, título "Nueva Venta Anita Prueba", sin avisos
test("cambiar de pestaña no vuelve a consultar al cliente", …)   // 1 petición con search=900000001
```

- [ ] **Step 3: Ejecutarlas.** Run: `npm test -- PurchasePage`. Expected: FAIL las nuevas y las adaptadas de historial.
- [ ] **Step 4: Implementar `useUrlCustomer`.** `chooseCustomer` guarda `seedCustomer(customer)` en estado, lo pasa como `earlier` y navega con `replace`. Ese `earlier` solo vale para la navegación siguiente: se descarta cuando la URL cambia. `saleCustomer` es el de la consulta si `customer_state` es `true`. Avisos actuales, uno por respuesta o fallo; un fallo con cliente ya cargado no avisa.
- [ ] **Step 5: Conectar `PurchasePage`.** Desaparecen `useCustomerStore`, `pendingChoice` y la recarga del historial en `catch`. La limpieza del carrito depende de documento **y sede**. El aviso de sede sale solo si el documento es el mismo y el carrito tenía productos. El historial usa `useCustomerHistory`: `isOutdated` muestra el texto actual; sin historial y con error, `error.message` y "Reintentar" (`type="button"`).
- [ ] **Step 6: `purchaseStore.createPurchase`** llama a `refreshCustomers(data.customer_document)` junto a `refreshProducts()`.
- [ ] **Step 7: Comprobar.** `grep -rn "useCustomerStore" src/features/newPurchase` sin resultados. Verificación completa en verde.
- [ ] **Step 8: Navegador** (`npm run dev:mock`): una venta por cada entrada: buscador, fila de Clientes, URL y seguimiento.
- [ ] **Step 9: Commit.** `refactor(app): tomar de la URL el cliente de la venta`

---

### Task 3: Escrituras

**Files:**
- Create: `src/features/customer/utils/customerPayload.ts`
- Modify: `api/queries.ts`, `api/customerApi.ts`, `types/customerTypes.ts`, `src/test/handlers.ts`
- Test: `utils/customerPayload.test.ts`, `api/queries.test.tsx`, `src/test/handlers.test.ts`

**Interfaces — Produces:**

```ts
// types: phone_number, email y home_address de Customer pasan a string | null
toCreatePayload(values: CustomerFormValue): CustomerRequest
toUpdatePayload(values: CustomerFormValue, original: Customer): CustomerUpdate   // {} si nada cambió
useCreateCustomer()      // mutate(customer: CustomerRequest)
useUpdateCustomer()      // mutate({ document: string, changes: CustomerUpdate })
useSetCustomerActive()   // mutate({ document: string, active: boolean })
useIsSavingCustomers(): boolean
useDiagnoses(enabled: boolean)   // una vez por sesión si cargó: staleTime y gcTime Infinity
```

- [ ] **Step 1: Pruebas de `customerPayload`:**

```ts
expect(toUpdatePayload(formOf(ana), ana)).toEqual({})
expect(toUpdatePayload({ ...formOf(ana), customer_first_name: " Anita " }, ana)).toEqual({ customer_first_name: "Anita" })
expect(toUpdatePayload({ ...formOf(ana), id_branch: IDS.valledupar }, ana)).toEqual({ id_branch: IDS.valledupar })
// Diagnósticos: otro orden no es un cambio; si cambia, va la lista completa
expect(toUpdatePayload({ ...formOf(ana), customer_diagnosis: ["b", "a"] }, conDiagnosticos("a", "b"))).toEqual({})
expect(toUpdatePayload({ ...formOf(ana), customer_diagnosis: ["a", "c"] }, conDiagnosticos("a", "b"))).toEqual({ customer_diagnosis: ["a", "c"] })
// Vacío que ya era nulo: no se envía
expect(toUpdatePayload({ ...formOf(ana), email: "" }, { ...ana, email: null })).toEqual({})
```

  Los textos se comparan recortados en ambos lados. `toCreatePayload` recorta los textos y envía todos los campos.

- [ ] **Step 2: Pruebas de la API simulada:** el PATCH con `{ customer_first_name: "Anita" }` conserva sede, estado, teléfono y diagnósticos; con `customer_diagnosis`, reemplaza la lista.
- [ ] **Step 3: Pruebas de las escrituras:**

| Prueba | Aserción |
|---|---|
| `editar reemplaza al cliente en todas las listas guardadas` | dos páginas o filtros en caché con Ana; con la recarga retenida, ambas tienen "Anita" |
| `editar actualiza al cliente de una venta abierta` | `useCustomerByDocument` montado recibe la sede confirmada |
| `una lectura anterior a la edición no la deshace` | la respuesta vieja que llega después se ignora, también si la consulta aún no tenía datos |
| `si falla, avisa una vez, propaga el error y recarga` | para crear, editar y activar |
| `crear no agrega la fila, recarga la lista` | |
| `guardar un documento con caracteres especiales` | con `AB#12`, `db` cambia ese cliente al editar y al desactivar |
| `sin conexión, falla y no se envía al volver la red` | |

- [ ] **Step 4: Ejecutarlas.** Run: `npm test -- customerPayload queries handlers`. Expected: FAIL.
- [ ] **Step 5: Implementar.** Patrón de `products/api/queries.ts`, `mutationKey: customerKeys.all`. En `onSuccess`: aviso, cancelar `customerKeys.all` y reemplazar por `customer_document` en las tres formas guardadas (`CustomerListPage`, `Customer[]`, `Customer | null`). En `onSettled`: invalidar `customerKeys.all` sin devolver la promesa. El documento va con `encodeURIComponent` en la ruta de los PATCH. En el handler, el PATCH combina lo recibido con lo existente.
- [ ] **Step 6: Verificación completa** en verde. **Commit.** `feat(app): operaciones de clientes que envían solo lo que cambió`

---

### Task 4: Lista paginada

**Files:**
- Create: `src/features/customer/store.ts`, `hooks/useCustomerList.ts`
- Modify: `src/test/setup.ts` (reiniciar el store nuevo)
- Test: `hooks/useCustomerList.test.tsx`

**Interfaces — Produces:**

```ts
// store.ts
useCustomerView: { search: string; branch: Branch | null; pageIndex: number; pageSize: number /* 5 */;
  setSearch(v); setBranch(v); setPageSize(v); clearFilters();   // las cuatro vuelven a la página 0
  setPageIndex(v) }
resetCustomerView(): void

// hooks/useCustomerList.ts
useCustomerList(): { customers: Customer[]; hasNextPage: boolean; isLoading: boolean; reloadError: Error | null } & CustomerView
```

- [ ] **Step 1: Escribir las pruebas** con `renderHook`:

| Prueba | Aserción |
|---|---|
| `pide un registro de más` | `limit` es `pageSize + 1`, `skip` es `pageIndex * pageSize`, `customers` tiene como máximo `pageSize` |
| `cambiar de página no muestra filas hasta la respuesta` | `isLoading` `true` y `customers` vacío, también al volver a una página ya vista |
| `sin red, avanzar varias veces conserva la página y sus filas` | dos `setPageIndex(1)` fallidos: página 0, mismas filas, un aviso por intento, `isLoading` `false`, y ninguna petición extra de la página 0 |
| `si falla una búsqueda, no quedan filas y volver a la anterior sin red deja la página 1` | equivalente a la prueba del store |
| `una página vacía vuelve a la anterior` | sin pintar "sin resultados" entre medias: `isLoading` sigue `true` |
| `si falla la recarga tras guardar, conserva las filas` | `reloadError` definido, sin aviso emergente |
| `una búsqueda atrasada no corta la carga de la más reciente` | |
| `cerrar sesión borra la búsqueda y la página` | `resetCustomerView()` deja los valores iniciales |

- [ ] **Step 2: Ejecutarlas.** Run: `npm test -- useCustomerList`. Expected: FAIL.
- [ ] **Step 3: Implementar** sobre `useFreshQuery` con `customerKeys.list(params)`. Se recuerda la última página mostrada (`params` y su `visit`). Si falla una página sin datos: aviso y, si búsqueda, sede y tamaño coinciden con la recordada, se vuelve a ella pasando su `visit` como `earlier`, para no pedirla otra vez; si no coinciden, se olvida.
- [ ] **Step 4: Verificación completa** en verde. **Commit.** `feat(app): lista paginada de clientes`

---

### Task 5: Pantalla, diálogo y hoja

**Files:**
- Move: `customerPage.tsx` y `customerPage.test.tsx` → `CustomersPage.*`; `components/custumerFilters.tsx` → `customerFilters.tsx`; `skeleton/productSkeleton.tsx` → `components/purchaseSkeleton.tsx`
- Modify: el resto de `components/`, `index.ts`, `src/app/routes/routes.tsx`, `src/app/layout/MainLayout.tsx`, `src/features/dashboard/DashboardPage.tsx`, `src/test/setup.ts`
- Delete: `components/customerTable.tsx`, `src/app/stores/customers/`
- Test: `CustomersPage.test.tsx`, `DashboardPage.test.tsx`, `PurchasePage.test.tsx`

**Interfaces:**
- Consumes: Tareas 1, 3 y 4.
- Produces, desde `index.ts`: `CustomersPage`, `resetCustomerView` y

```ts
CustomerDialog({ customer, open, onClose }: { customer: Customer | null; open: boolean; onClose: () => void })
```

  Interno: `CustomerSheet({ customer, open, onClose })`. Diálogo y hoja reciben una `key` nueva por apertura, como en `ProductsPage`.

- [ ] **Step 1: Adaptar las pruebas existentes** (sin store). Tres cambian a propósito: tras una escritura fallida sí se recarga la lista; los diagnósticos se piden al abrir el diálogo (0 peticiones al entrar al Dashboard, 1 tras abrirlo dos veces); si fallan, el motivo y "Reintentar" están dentro del diálogo, sin aviso emergente. `un cliente nuevo abierto durante una venta empieza vacío` pasa a Clientes: cerrar la edición de Ana y abrir "Nuevo cliente" muestra los campos vacíos.
- [ ] **Step 2: Escribir las pruebas nuevas:**

| Prueba | Aserción |
|---|---|
| `la hoja se abre al instante y no bloquea la tabla` | historial retenido: hoja visible; al cerrarla, "Nuevo cliente" y "Siguiente" responden |
| `si falla el historial, dice el motivo y permite reintentar` | no aparece ningún "$ 0" en la hoja; tras "Reintentar" se ve "Crema Demo" |
| `un guardado lento no cierra un diálogo reabierto` | crear retenido, Escape, "Nuevo cliente", soltar: el segundo sigue abierto y vacío |
| `editar de nuevo antes de la recarga parte de lo guardado` | recarga retenida: el campo Nombre dice "Anita" |
| `mientras se guarda, las acciones de fila están deshabilitadas` | "Editar" y "Desactivar" |
| `un doble clic guarda una sola vez` | 1 petición |
| `editar envía solo lo que cambió` | cuerpo del PATCH `{ customer_first_name: "Anita" }` |
| `sin cambios, guardar cierra sin llamar a la API` | 0 PATCH, sin avisos |
| `abre un cliente con datos pendientes` | `phone_number`, `email`, `home_address` y `customer_diagnosis` nulos: tabla visible y campos vacíos en el diálogo |
| `ofrece el diagnóstico del cliente aunque no esté en la lista` | "Diagnostico 1" muestra su nombre |
| `al volver a Clientes conserva búsqueda, sede y página` | tras ir al Dashboard; tras cerrar sesión empieza de cero |
| `al terminar tarde una venta, la lista muestra la compra` | venta retenida, ir a Clientes, soltar: cambia la fecha de "Última compra" |
| `una edición tardía de la sede vacía el carrito de esa venta y avisa` | y otra que desactiva al cliente deshabilita las pestañas |

- [ ] **Step 3: Ejecutarlas.** Run: `npm test -- CustomersPage DashboardPage`. Expected: FAIL las nuevas.
- [ ] **Step 4: Implementar la pantalla.** `CustomersPage` monta tabla (`getRowId`: documento), filtros, paginación, `Alert` con `reloadError`, diálogo y hoja. `ProductTableToolbar` de clientes se llama `CustomerTableToolbar`. Las columnas reciben `onEdit`, `onToggle` y `onHistory`; `useIsSavingCustomers` se lee dentro de `customerActions`. El menú conserva `modal={false}`. Se quitan los filtros que no existen en pantalla (`CustomerTableFilters`). La búsqueda conserva su espera de 300 ms.
- [ ] **Step 5: Implementar diálogo y hoja.** Valores iniciales con `?? ""`; envío único con `submitted`, como `productDialog.tsx`. Opciones de diagnóstico: la lista general más las del cliente, sin repetir id. Quitar un diagnóstico crea un arreglo nuevo.
- [ ] **Step 6: Desmontar lo anterior.** Dashboard monta su `CustomerDialog`. `MainLayout` ya no lo monta y al salir llama a `resetCustomerView()`. Se elimina `src/app/stores/customers`.
- [ ] **Step 7: Comprobar.** `grep -rn "useCustomerStore\|stores/customers" src` sin resultados. Verificación completa y `npm run build` en verde.
- [ ] **Step 8: Navegador** (`npm run dev:mock`): crear, editar, activar, hoja, y cerrar el diálogo con Escape, X y guardar; la página sigue respondiendo.
- [ ] **Step 9: Commit.** `refactor(app): migrar la pantalla de clientes y eliminar su store`

---

### Task 6: Límites y documentación

**Files:**
- Modify: `eslint.config.js`, `src/shared/static.ts`, `types/customerTypes.ts`, `src/test/db.ts`, `src/test/handlers.ts`, `src/features/auth/schema/email.test.ts`, `CLAUDE.md`
- Create: `src/features/customer/schema/customerSchema.test.ts`

- [ ] **Step 1:** Agregar `'customer'` a `migratedModules`. Run: `npm run lint`. Expected: FAIL en cada importación interna que quede fuera del módulo.
- [ ] **Step 2: Corregirlas.** `Branch` se declara en `src/shared/static.ts` y `customerTypes.ts` la importa de ahí. Los casos de correo de clientes pasan de `email.test.ts` a `customerSchema.test.ts`. El resto importa de `@/features/customer`.
- [ ] **Step 3: `CLAUDE.md`.** "Actual": Productos y Clientes están migrados. En "Módulo modelo", una sección corta "Con páginas o búsqueda en la API: copia `src/features/customer`" con: `useFreshQuery` y por qué no `isFetchedAfterMount`; una clave por consulta y reemplazo en todas; enviar solo lo cambiado; `store.ts` solo para lo que se conserva entre pantallas, y su borrado al cerrar sesión; una consulta por pantalla repartida por contexto (`useSaleCustomer`). Se corrige la línea que hoy anticipa `setQueriesData` para Clientes.
- [ ] **Step 4: Verificación completa** en verde. **Commit.** `docs(app): documentar Clientes como modelo de módulo paginado`

---

### Task 7: Reglas del formulario

**Files:**
- Modify: `schema/customerSchema.ts`, `components/customerDialog.tsx`, `src/test/handlers.ts`, `src/test/db.ts`
- Test: `schema/customerSchema.test.ts`, `CustomersPage.test.tsx`, `src/test/handlers.test.ts`

**Interfaces — Produces:** `customerSchema(original: Customer | null)`, que reemplaza a `customerEschema`. `null` para crear. `CustomerFormValue` no cambia.

- [ ] **Step 1: Pruebas del esquema:**

| Caso | Resultado |
|---|---|
| Crear, teléfono `300000000`, `30000000001` o `300000000a` | "El teléfono debe tener 10 dígitos" |
| Crear, teléfono ` 3000000009 ` | válido, recortado |
| Crear, teléfono, correo o dirección vacíos | "El teléfono es requerido", "El correo es requerido", "La dirección es requerida" |
| Nombre y apellido de 100 caracteres | válidos |
| De 101 | "El nombre no puede tener más de 100 caracteres", "El apellido no puede tener más de 100 caracteres" |
| Crear sin diagnósticos | "Al menos un diagnóstico es requerido" |
| Editar, teléfono, correo, dirección y diagnósticos vacíos que ya lo estaban | válido |
| Editar, vaciar cada uno cuando tenía valor | su mensaje "requerido" |
| Editar, dirección antigua "Cl 1" sin tocar | válido; cambiarla a "Cl 2" da el mensaje actual de 6 caracteres |
| Editar un cliente con documento de 5 caracteres | válido |
| Editar, fila de diagnóstico sin elegir | "Debe seleccionar un diagnóstico" |

- [ ] **Step 2: Pruebas de pantalla.** Eva queda con `phone_number`, `email` y `home_address` en `null` y sin diagnósticos en `db.ts`:
  - `corrige el nombre de un cliente con datos pendientes`: el PATCH es `{ customer_first_name: "Evita" }` y sus datos siguen nulos.
  - `completa un dato pendiente`: agregar el teléfono envía solo `phone_number`.
  - `no deja borrar un dato que existía`: vaciar el correo de Ana muestra "El correo es requerido" y "Guardar cambios" queda deshabilitado.
- [ ] **Step 3: Prueba de la API simulada:** crear o editar con un teléfono que no tenga 10 caracteres, o un nombre de más de 100, responde 422 y no guarda.
- [ ] **Step 4: Ejecutarlas.** Run: `npm test -- customerSchema CustomersPage handlers`. Expected: FAIL.
- [ ] **Step 5: Implementar.** Cada campo de texto recorta y aplica su regla solo si difiere del valor original recortado (`superRefine` que delega en la regla y copia sus errores). Las reglas no indicadas en el diseño quedan como están. Al editar no se validan documento ni tipo.
- [ ] **Step 6: Verificación completa y `npm run build`** en verde. **Commit.** `fix(app): validar clientes como la API y permitir datos pendientes`

---

## Cierre

- [ ] Verificación completa y build con Node 22 y `TZ=UTC`.
- [ ] Revisión de toda la rama contra el diseño.
- [ ] Navegador: una venta completa por cada entrada y la sección 6 del diseño.
- [ ] Pedir permiso para subir las ramas y abrir los tres PR a `develop`. La persona responsable los integra en orden.
- [ ] Publicar a `main` con aprobación. Para volver atrás: `0d55884`. La primera venta real se revisa con quien la registre.
