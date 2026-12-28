# Andhara: frontend

Aplicación web interna para gestionar clientes, productos, ventas, seguimientos e ingresos por sede.

## Requisitos

- Node 22 o superior, con npm.

## Empezar

```sh
git clone https://github.com/LUBUSI-TECH-SOLUTIONS/andhara.frontend.git
cd andhara.frontend
npm ci
npm run dev:mock
```

Abre `http://localhost:5173` y entra con `admin@demo.com` y `demo1234`.

Este modo usa una API simulada con datos ficticios: puedes crear clientes y ventas sin riesgo, y al recargar vuelven los datos iniciales. Se reconoce por la etiqueta "API simulada".

## Usar la API real

> **Cuidado:** trata cualquier API real como si fuera producción. Úsala solo para consultar.

```sh
cp .env.example .env   # y completa VITE_API_URL_PROD
npm run dev
```

| Variable | Obligatoria | Uso |
|---|---|---|
| `VITE_API_URL_PROD` | Sí, salvo en `dev:mock` | URL base de la API |

Todo lo que empiece por `VITE_` queda visible en el código publicado, incluso sin usarlo: nunca pongas ahí claves ni secretos.

## Scripts

| Comando | Uso |
|---|---|
| `npm run dev:mock` | Desarrollo con API simulada |
| `npm run dev` | Desarrollo con la API configurada |
| `npm test` / `npm run test:watch` | Pruebas, una vez o de forma continua |
| `npm run lint` | Revisión de estilo y errores comunes |
| `npm run typecheck` | Tipos |
| `npm run build` / `npm run preview` | Build de producción y vista previa |

## Ramas y despliegue

1. Crea una rama por tarea y abre un PR a `develop`. GitHub Actions ejecuta lint, tipos, pruebas y build.
2. `develop` pasa a `main` con otro PR.
3. Netlify construye con `npm ci && npm run build` y publica `dist`. `VITE_API_URL_PROD` se configura en Netlify.

En el deploy preview solo se consulta.

## Documentación

- [`CLAUDE.md`](CLAUDE.md): arquitectura, reglas y forma de trabajo.
- [`docs/superpowers/specs`](docs/superpowers/specs) y [`docs/superpowers/plans`](docs/superpowers/plans): diseño y planes del refactor.
