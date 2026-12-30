# Etapa 3, Clientes: diseño

Fecha: 2026-12-29
Estado: pendiente de aprobación; revisado por un segundo lector

Desarrolla el primer módulo de la etapa 3 de `2026-12-28-refactor-frontend-design.md`. Las reglas de arquitectura, pruebas y producción están en `CLAUDE.md` y no se repiten.

Convención: **[Decidido]** lo decidió el responsable del proyecto. **[Propuesta]** es una decisión de este documento que se puede corregir.

## 1. Intención

Pasar Clientes, con diagnósticos e historial, al patrón de Productos y eliminar su store. Es otro paso hacia una base ordenada y con pruebas para la nueva implementación.

Es el primer módulo paginado y con búsqueda en la API, así que también será el ejemplo de ese caso.

## 2. Alcance

### Objetivos
- Datos de clientes, historial y diagnósticos en TanStack Query. `src/app/stores/customers` desaparece.
- Nueva compra obtiene su cliente a partir de la URL [Decidido].
- El formulario acepta lo mismo que la API y permite editar clientes con datos pendientes [Decidido].
- Se corrigen dos fallos conocidos: el indicador de carga compartido entre lista e historial, y el guardado lento que cierra un diálogo reabierto.

### Fuera de alcance
- El resto de Nueva compra: carrito, `purchaseStore`, formulario y envío. Va en su propio PR.
- `customerManagementStore`, los seguimientos del Dashboard. Va con ese módulo.
- Rediseño visual, rutas, orden de la lista y total de páginas.
- Cambios en el backend.

### Lo que lo haría fracasar
- Una venta registrada a un cliente o una sede equivocados, o un carrito perdido sin motivo.
- Que una edición sobrescriba datos de un cliente con valores viejos.

## 3. Enfoques considerados

- **1. Tomar el cliente de la URL. Elegido** [Decidido]. La URL es la única fuente: no hay cliente seleccionado que sincronizar y el store se elimina. A cambio, toca la pantalla de venta.
- **2. Store temporal con el cliente seleccionado.** Toca menos la venta, pero conserva una sincronización frágil y cambia esa parte dos veces.
- **3. Migrar Clientes y Nueva compra juntos.** Sin estado intermedio, pero es un cambio grande y difícil de revertir.

## 4. Consultas [Propuesta]

| Consulta | Se identifica por | La usan |
|---|---|---|
| Lista | búsqueda, sede, página y tamaño | Clientes |
| Búsqueda | texto | buscador de Nueva compra |
| Cliente | documento | Nueva compra |
| Historial | documento | hoja de Clientes y Nueva compra |
| Diagnósticos | única | diálogo de cliente |

Se conservan rutas y parámetros. También el registro extra para saber si hay otra página y la búsqueda del documento exacto (`findByDocument`).

### Escrituras
- Crear, editar y activar siguen el patrón de `products/api/queries.ts`: un aviso, error propagado, `mutationKey` común y recarga al terminar, aun si falla.
- Las tres respuestas traen el cliente completo. Al editar o activar, esa fila se reemplaza en todas las listas guardadas y en la consulta por documento, si existe: una venta abierta debe usar la sede y el estado confirmados. Al crear, solo se recarga: el orden lo decide la API.
- **Al editar se envían solo los campos que la persona cambió**, comparados con los datos que llenaron el formulario. La API conserva los que no llegan. Así no se reenvían valores viejos ni se reactiva un cliente sin querer. La lista de diagnósticos se envía completa si cambió, porque reemplaza a la anterior. Si no cambió nada, el diálogo se cierra sin llamar a la API ni avisar.
- Las acciones de fila se deshabilitan mientras haya una escritura de clientes en curso.
- El módulo ofrece `refreshCustomers`, como `refreshProducts`. `purchaseStore` la llama al terminar una venta, bien o mal. Refresca listas e historial, **no** el cliente de la venta en pantalla, para no alterar un carrito que debe conservarse.

## 5. Nueva compra

### Cliente de la venta
- Es el de la consulta por el documento de la URL, solo si existe y está activo. `useSaleCustomer` sigue siendo el único punto de acceso para los componentes.
- Al entrar o cambiar de documento se espera una respuesta nueva. No se usa la de una visita anterior: su sede o estado pueden haber cambiado.
- Excepción: al elegir en el buscador, el cliente aparece de inmediato con los datos de esa búsqueda, sin esperar ni volver a consultarlo.
- Mientras carga, la pantalla se comporta como sin cliente: Productos y Resumen deshabilitados.
- Se conservan los avisos actuales, una vez por intento: no encontrado, inactivo y error de conexión.
- El carrito se vacía al cambiar el documento **o la sede** del cliente, al cancelar y al salir. Un cambio en otros datos del mismo cliente no lo vacía. Si se vacía porque cambió la sede, se avisa: "La sede del cliente cambió. Elige de nuevo los productos".
- El saldo y el comentario de entrega se borran al pasar de un cliente a otro, como hoy.

### Historial
- Nunca muestra compras de otro cliente ni presenta como actual lo cargado en otra visita.
- Tras una venta fallida se vuelve a pedir. Si esa recarga falla, se conserva lo visible con el texto actual: "No se pudo actualizar el historial. Recarga la página antes de repetir la venta".
- Si falla la primera carga, se dice en el mismo recuadro, con "Reintentar", en lugar de dejarlo vacío. Reemplaza al aviso emergente.

## 6. Pantalla de Clientes [Propuesta]

- Mismo aspecto y textos. Filtros: búsqueda y sede, los únicos que existen hoy en pantalla.
- Búsqueda, sede, página y tamaño se conservan al ir a otra pantalla y volver, como hoy. Van en un `store.ts` pequeño del módulo, sin datos de la API, y se borran al cerrar sesión.
- Se conserva el comportamiento que ya describen las pruebas: cambiar un filtro vuelve a la página 1; una página vacía vuelve a la anterior; si falla el cambio de página se queda en la actual y permite reintentar; si falla una búsqueda nueva no se muestran filas de la anterior.
- Al entrar, o al cambiar de página o filtro, se ve el esqueleto hasta tener la respuesta: no se edita una fila vieja. Tras guardar, la tabla sigue visible mientras recarga.
- Las filas se identifican por documento.

### Historial (hoja)
- Se abre al instante con su esqueleto, sin esperar la respuesta. Así la carga del historial ya no afecta la tabla.
- Si falla, muestra el motivo y "Reintentar", en lugar de un total de $0.

### Diálogo
- `CustomerDialog` recibe el cliente, si está abierto y cómo cerrarse. Lo montan Clientes y Dashboard, cada uno con su estado local; sale de `MainLayout`.
- Cada apertura empieza limpia (`key` por apertura), y un guardado anterior no puede cerrarla.
- Al salir de la pantalla o cerrar sesión se cierra. Una edición que termina tarde no cambia de pantalla ni vacía el carrito de una venta en curso, salvo que haya cambiado la sede o desactivado a ese cliente.
- Los diagnósticos se piden al abrirlo si aún no están. Si fallan, se avisa dentro del diálogo, con "Reintentar".
- Las opciones incluyen los diagnósticos que el cliente ya tiene, aunque no vengan en la lista general.

## 7. Reglas del formulario

| Campo | Al crear | Al editar |
|---|---|---|
| Teléfono | Obligatorio, exactamente 10 dígitos | Puede quedar vacío si ya lo estaba [Decidido] |
| Correo | Obligatorio, como hoy | Puede quedar vacío si ya lo estaba [Decidido] |
| Dirección | Obligatoria, como hoy | Puede quedar vacía si ya lo estaba [Decidido] |
| Nombre y apellido | De 2 a 100 caracteres | Igual |
| Diagnósticos | Al menos uno, como hoy | Puede no tener si ya no tenía [Propuesta] |
| Documento y tipo | Como hoy | No se editan ni se validan |
| Sede | Obligatoria | Obligatoria |

- Un dato que ya existía no se puede borrar desde el formulario, solo cambiar.
- Al editar, un valor que la persona no cambió siempre se acepta, aunque no cumpla la regla actual [Propuesta]. Un dato antiguo no debe impedir corregir otro.
- Los campos opcionales vacíos no se envían. Los textos se recortan antes de validar y enviar.
- Los tipos reflejan que teléfono, correo y dirección pueden ser nulos.
- Mensajes nuevos: "El teléfono debe tener 10 dígitos", y "El nombre no puede tener más de 100 caracteres" y su equivalente para el apellido. Al vaciar un dato que existía se usa el mensaje "es requerido" del campo.

## 8. Entrega

Tres PR a `develop`, en orden. La app funciona completa después de cada uno.

1. **Consultas y venta.** Consultas de la sección 4 que usa Nueva compra, `index.ts`, sección 5 y `refreshCustomers`. La pantalla de Clientes sigue en el store.
2. **Pantalla de Clientes.** Sección 6, escrituras, eliminación de `src/app/stores/customers`, `customer` en `migratedModules` y actualización de `CLAUDE.md` con el caso paginado. El tipo `Branch` pasa a `src/shared`, que hoy lo importa de Clientes.
3. **Reglas del formulario.** Sección 7.

Después se publica a `main` con aprobación. La primera venta real tras publicar se revisa con quien la registre.

## 9. Pruebas

- Las pruebas de Clientes y Nueva compra siguen pasando. Las que leen o escriben el store se reescriben para comprobar lo mismo desde la pantalla; no se eliminan sin equivalente. Las propias del store se sustituyen por las de las consultas.
- Tres comportamientos cambian a propósito y sus pruebas se actualizan: tras una escritura fallida sí se recarga la lista; los diagnósticos se piden al abrir el diálogo, no al entrar; y su fallo se muestra dentro del diálogo, no como aviso emergente. Los diagnósticos se siguen pidiendo una sola vez por sesión si cargaron bien.
- Pruebas nuevas, como mínimo:
  - Venta: entrar de nuevo usa la sede y el estado actuales; un cliente inactivo no puede comprar; una edición tardía del nombre conserva el carrito y una de la sede lo vacía y avisa.
  - Tras una venta, la lista y el historial de Clientes muestran la compra nueva.
  - Un historial lento no bloquea la tabla, y uno fallido no muestra $0.
  - Un guardado lento no cierra un diálogo reabierto.
  - Editar de nuevo, antes de que llegue la recarga, parte de lo ya guardado.
  - Editar un campo envía solo ese campo.
  - Cada regla de la sección 7, revisando qué recibe la API simulada.
- La API simulada aplica las reglas de la sección 7 para teléfono y nombres, al editar combina lo recibido con lo existente, e incluye un cliente ficticio con datos pendientes.
- Revisión en navegador con `npm run dev:mock`: diálogo, hoja, y una venta completa por cada entrada (fila, buscador, URL y seguimiento).

## 10. Queda a criterio de quien construya

Nombres de archivos y hooks, forma de las claves, tiempos de caché, cómo sembrar el cliente elegido en el buscador y el reparto en commits.
