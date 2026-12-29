# Refactorización del frontend de Andhara: diseño

Fecha: 2026-12-28
Estado: aprobado el 2026-12-28

Convención: **[Decidido]** lo decidió el responsable del proyecto. **[Propuesta]** es una decisión de este documento que se puede corregir.

## 1. Intención

El proyecto estuvo detenido y el cliente aprobó reactivarlo. Se construyó sin prácticas de desarrollo con IA. Se quiere dejarlo ordenado, con pruebas y listo para trabajar con IA, porque **después del refactor vendrá una nueva implementación** [Decidido].

El resultado es bueno si, al terminar, se puede agregar un módulo nuevo copiando un módulo modelo y las pruebas avisan cuando algo se rompe.

## 2. Alcance

### Objetivos
- Corregir los errores conocidos (sección 6), cada uno con una prueba que lo reproduzca.
- Tener pruebas automatizadas y CI en cada PR.
- Separar los datos de la API del estado de pantalla, con un solo patrón en todos los módulos.
- Documentar el proyecto para personas y para IA.

### Fuera de alcance
- La nueva implementación [Decidido]. Se diseña aparte, al terminar.
- Cambios en el backend [Decidido]: lo desarrolla otro equipo. Lo que dependa de él se anota en un documento privado (sección 10).
- Rediseño visual, cambio de textos (salvo los que se corrigen aquí) y cambio de rutas.
- Terminar funciones incompletas: notificaciones, marketing, renovación del token, eliminación de usuarios y exportación a PDF.

### Lo que lo haría fracasar
- Que una venta se registre mal o que la app deje de funcionar entre etapas.
- PR enormes que nadie pueda revisar.
- Quedar a medias con dos patrones y sin documentar cuál es el vigente.

## 3. Estado actual

- React 19, TypeScript, Vite, Tailwind 4 con shadcn, Zustand, React Hook Form con Zod, TanStack Table y Axios.
- Organizado por módulos en `src/features`, con los stores en `src/app/stores`. Esta base se conserva.
- `tsc` pasa sin errores. ESLint no arranca: la regla `no-explicit-any` no tiene severidad en `eslint.config.js`.
- No hay pruebas ni CI.
- Hay dos lockfiles (`bun.lockb` y `package-lock.json`). Netlify construye con Bun.
- `VITE_API_URL_PROD` es obligatoria y no está documentada.
- `npm run dev` se cae en local: el plugin `@netlify/vite-plugin` intenta iniciar Edge Functions con Deno y falla.

Reglas del negocio que el backend ya aplica en una venta: cliente activo, producto activo, stock suficiente en la sede y cantidad mayor que cero. Calcula el total sumando el IVA a `sale_price` e ignora `product_discount`.

## 4. Enfoques considerados

- **A. Módulo por módulo, con una base primero. Elegido** [Decidido]. La app funciona siempre y se puede pausar entre etapas. A cambio, conviven dos patrones durante la migración.
- **B. Capa por capa en toda la app.** Evita mezclar patrones en una capa, pero exige PR que tocan todos los módulos a la vez.
- **C. Reescribir desde cero.** Queda limpio, pero no hay avances visibles hasta el final y se pueden perder reglas del negocio que solo están en el código.

## 5. Arquitectura objetivo [Propuesta]

```
src/
  app/            arranque, rutas, layout, proveedores, apiClient
  components/ui/  shadcn, sin cambios
  features/<modulo>/
    api/          llamadas HTTP y hooks de TanStack Query
    components/   pantallas y piezas del módulo
    schema/       Zod
    types/
    store.ts      solo si hay estado de pantalla compartido
    index.ts      lo único que otros módulos pueden importar
  lib/            utilidades puras
  shared/         constantes comunes
  test/           configuración de pruebas y simulación de la API
```

Reglas:
1. **Datos de la API:** TanStack Query. No se copian a Zustand.
2. **Zustand:** solo sesión, carrito y estado de pantalla compartido entre componentes.
3. **Estado local** (diálogos, filtros de una pantalla): `useState`, salvo que lo use más de un componente lejano.
4. **Avisos:** un solo lugar por operación. El éxito se muestra únicamente cuando la API confirma.
5. **Errores:** las mutaciones siempre los propagan. Ninguna los oculta.
6. **Entre módulos:** solo se importa desde `index.ts`.
7. `apiClient.ts` se conserva. Los servicios actuales se mueven sin cambiar sus rutas ni parámetros, salvo lo indicado en la sección 6.

## 6. Etapas

Cada etapa se entrega en uno o más PR pequeños. Ninguna empieza sin que la anterior esté integrada y con CI en verde.

### Etapa 0. Base
- Quitar `@netlify/vite-plugin`: el proyecto no usa funciones de Netlify y el plugin tumba el servidor local.
- Arreglar ESLint. Los avisos existentes que no se corrijan quedan como `warn`; los errores bloquean.
- Vitest, Testing Library y MSW (simula la API). Playwright se agrega en la etapa 4.
- GitHub Actions en cada PR: lint, tipos, pruebas y build.
- Un solo gestor de paquetes: npm, que es el que funciona en el equipo actual. Se quita `bun.lockb`. La dependencia `bun` y los cambios de `package-lock.json` están sin commit; se descartan solo con permiso del responsable. Además, `netlify.toml` pasa a `npm ci && npm run build`. Se valida en un deploy preview antes de integrar.
- `npm run dev:mock`: la app en el navegador con la API simulada (MSW). Es el modo normal para desarrollar y probar escrituras.
- `.env.example`, README real y `CLAUDE.md` con comandos, arquitectura, reglas de la sección 5 y reglas del negocio.
- Pruebas que describen el comportamiento actual correcto de login, venta y clientes.

### Etapa 1. Errores
Se corrigen sobre el código actual, sin cambiar todavía la arquitectura. Si aparece otro error, los que afecten ventas, dinero o pérdida de datos se agregan a esta etapa; el resto se anota y se corrige al migrar su módulo.

| # | Problema | Comportamiento esperado |
|---|---|---|
| 1 | El carrito conserva productos tras vender o cancelar | Se vacía, junto con la pestaña activa, al crear la venta, al cancelar, al cambiar de cliente (el stock depende de su sede) y al salir de la pantalla. Si la venta falla, se conserva |
| 2 | Tras un login fallido, el siguiente correcto no redirige | Redirige siempre que el login sea correcto |
| 3 | Registrar usuario y cambiar estado de cliente muestran éxito aunque fallen | Un solo aviso, según el resultado real |
| 4 | Clientes solo muestra la primera página | Botones Anterior y Siguiente. Como la API no da el total, se pide un registro extra para saber si hay más y se muestra "Página N" sin total. La búsqueda de cliente en Nueva compra no debe heredar la página de Clientes |
| 5 | "Limpiar filtros" en clientes no consulta la API | Vuelve a la primera página y consulta |
| 6 | Ordenar columnas en clientes no hace nada | Se quitan los controles y también el orden por última compra, que hoy solo ordena la página visible. El orden real requiere backend, porque ordenar una sola página confunde |
| 7 | Se venden más unidades que el stock, y productos inactivos | El botón de sumar se detiene en el stock de la sede. Los inactivos no aparecen |
| 8 | Recargar `/nueva-compra/:documento` pierde el cliente | Se carga el cliente a partir de la URL |
| 9 | El filtro de año llega a 2025 | Se genera desde 2022 hasta el año actual |
| 10 | Limpiar el rango de fechas en ingresos no quita el filtro | Lo quita y consulta |
| 11 | El correo debe terminar en `.com` | Se acepta cualquier correo válido |
| 12 | El diálogo de cliente se monta dos veces | Una sola vez, y los diagnósticos se piden con sesión iniciada |
| 13 | El resumen de venta muestra el total sin IVA, pero el backend registra el total con IVA | Mostrar subtotal, IVA, envío y total. El descuento sigue sin afectar la venta [Decidido] |
| 14 | Los errores del backend no se leen: responde `detail` y el frontend busca `message` | Se muestra el motivo real, por ejemplo falta de stock |
| 15 | Saldo, envío y duración aceptan números negativos | Se rechazan. La duración es un entero mayor que cero. **Se corrige primero** |
| 16 | Cada venta muestra dos avisos | Uno solo |
| 17 | Si falla guardar un seguimiento, se cierra el diálogo y se pierde el comentario | El diálogo sigue abierto con el comentario |
| 18 | "Agregar venta" permite elegir un cliente inactivo, que el backend rechaza | Se deshabilita, igual que en la búsqueda. Desde la URL se muestra un aviso |
| 19 | Si Nueva venta se abre por URL directa o se recarga, al registrar la venta la página se recarga y se pierde el aviso de éxito (encontrado en la etapa 0). Se podría registrar dos veces | Siempre se confirma la venta. Al terminar se va a una ruta fija de la app, sin depender del historial del navegador |
| 20 | La pestaña Resumen permite crear una venta sin productos (encontrado al planear la etapa 1) | El botón se deshabilita hasta agregar uno |

### Etapa 2. Módulo modelo: Productos
- Instalar TanStack Query y configurar su proveedor.
- Migrar Productos a la arquitectura de la sección 5. Se elige por ser completo (lista, filtros, crear, editar, activar) y tener pocas dependencias.
- Nueva compra también usa productos: su lectura se cambia al hook nuevo en esta misma etapa, para no mantener dos fuentes.
- Documentar el patrón en `CLAUDE.md` con Productos como ejemplo.

#### Errores que se corrigen

| # | Problema | Comportamiento esperado |
|---|---|---|
| 21 | Editar un producto reenvía el stock de todas las sedes tal como estaba al cargar la lista. Corregir un nombre puede deshacer el descuento de una venta reciente | Solo se envían las sedes cuyo stock cambió la persona |
| 22 | Vaciar un campo de stock guarda 0 | Se rechaza con "La cantidad es requerida" |
| 23 | Si falla crear, editar o activar, el motivo queda detrás del diálogo; el éxito no se confirma | Un aviso por operación. El diálogo sigue abierto con los datos si falla |
| 24 | "Limpiar filtros" puede dejar texto en el buscador | El buscador queda vacío |
| 25 | Desactivar el último producto de la última página con el filtro "Activos" deja una página vacía | Se muestra la última página con datos |
| 26 | La opción "IVA" del selector de columnas no hace nada | Muestra la columna IVA, oculta por defecto |
| 27 | Si falla la carga de productos, Nueva venta dice "No hay productos disponibles" | Muestra el motivo y un botón "Reintentar" |
| 28 | Vaciar el IVA o el descuento guarda 0 | Se rechaza con un mensaje |

### Etapa 3. Migración
Un módulo por PR, en este orden:
1. **Clientes**, incluidos diagnósticos e historial.
2. **Nueva compra.** El carrito sigue en Zustand.
3. **Dashboard** (seguimientos).
4. **Ingresos**, con consulta infinita.
5. **Usuarios y autenticación.**

Un módulo está migrado cuando cumple las reglas de la sección 5, su store anterior se eliminó y sus pruebas pasan.

### Etapa 4. Cierre
- **Permisos por rol:** `/usuarios` y su enlace solo para `admin`. El rol se debe conservar al recargar: se guarda la respuesta del login.
- Eliminar el código sin uso que quede. `DeleteAlert` y `deleteUser.tsx` se eliminan antes, al migrar Productos y Usuarios, porque dependen de sus stores. El resto: marketing, notificaciones de ejemplo, `dashboardStore`, y exportación a PDF. Queda en el historial de git.
- Playwright con el recorrido completo de una venta: login, cliente, productos, resumen y venta creada, contra la API simulada.
- Actualizar los pendientes del backend con lo que siga abierto.

## 7. Pruebas

- **Unidad:** utilidades, carrito y esquemas de Zod.
- **Integración:** cada pantalla con la API simulada. Son la mayoría.
- **Punta a punta:** solo el recorrido de venta.
- Todo error se corrige escribiendo primero la prueba que falla.
- No se fija un porcentaje de cobertura. Lo obligatorio es cubrir login, venta, clientes y los errores de la etapa 1.
- Las pruebas nunca usan la API real ni datos reales de clientes.

## 8. Forma de trabajo con IA [Propuesta]

- `CLAUDE.md` es la fuente de reglas y se actualiza en el mismo PR que cambie una.
- Cada etapa tiene su plan en `docs/superpowers/plans/`, con tareas pequeñas y verificables.
- Ciclo por tarea: prueba que falla, cambio, prueba en verde, revisión, PR.
- La IA no integra ni despliega. Una persona aprueba cada PR.
- No se pegan datos reales de clientes ni credenciales en las conversaciones.

## 9. Ramas

Se mantiene el flujo existente: rama por tarea, PR a `develop` y luego `develop` a `main`. Antes de empezar se iguala `develop` con `main`.

## 10. Pendientes del backend

Están en un documento privado que se entrega al equipo de backend. No se guardan aquí, porque este repositorio es público.

## 11. Producción en uso [Decidido]

- La app está en uso. **Nunca** se crean, editan ni activan registros contra una API real al desarrollar o probar.
- Las escrituras se prueban solo con la API simulada.
- Se publica a `main` al cerrar cada etapa, con aprobación de una persona, revisión en deploy preview y el commit anterior identificado para poder volver atrás.
- En el deploy preview solo se consulta.

## 12. Queda a criterio de quien construya

Nombres de archivos y hooks, tamaño exacto de cada PR, tiempos de caché, y diseño de los datos simulados.
