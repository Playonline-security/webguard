# WebGuard

WebGuard es una solución académica de protección frente a amenazas de navegación web. El proyecto combina una extensión de Chrome con un motor heurístico local, una API REST y un centro de control web para consultar eventos y administrar reglas, dominios y preferencias.

> **Alcance académico.** No es un producto comercial ni sustituye soluciones profesionales de seguridad. La detección se basa en heurísticas sobre URL, estructura de página, formularios y listas de dominios.

## Acceso a WebGuard

| Recurso | Descripción |
| --- | --- |
| [Centro de control](https://playonline-security.github.io/webguard/) | Consulta de métricas, historial, reglas y configuración |
| [Extensión para Chrome](https://github.com/Playonline-security/webguard/releases/download/v1.0.0-mvp/WebGuard-MVP-1.0.0-chrome.zip) | Paquete distribuible de la versión 1.0.0, disponible para descarga |
| [Prototipo interactivo](https://playonline-security.github.io/webguard/prototype/) | Diseño original de la experiencia de usuario |
| [Manual de usuario](docs/manuals/manual-usuario.md) | Instalación y funcionamiento |
| [Validación final](docs/validation/final-validation.md) | Resultados y limitaciones de las pruebas |

El centro de control público permite consultar datos de laboratorio sin credenciales. Las operaciones de escritura requieren autorización. La API utiliza el plan gratuito de Render y puede tardar en responder después de un periodo de inactividad.

## Funcionalidades

- Evaluación local de URL y estructura de formularios mediante nueve indicadores heurísticos y condiciones críticas.
- Clasificación del riesgo, advertencias y bloqueo del contenido según el resultado.
- Autorización temporal de navegaciones advertidas y gestión de listas de dominios.
- Protección local con configuración almacenada para periodos sin conexión.
- Registro y sincronización de eventos de escenarios autorizados.
- Centro de control con métricas, historial, detalle de eventos y administración de reglas.

## Instalación de la extensión

1. Descarga el ZIP desde [GitHub Releases](https://github.com/Playonline-security/webguard/releases) y descomprímelo.
2. Abre `chrome://extensions` en Chrome de escritorio (120 o superior).
3. Activa **Modo de desarrollador** y selecciona **Cargar descomprimida**.
4. Selecciona la carpeta que contiene `manifest.json` y fija la extensión en la barra de herramientas.

La compilación distribuible incluye las direcciones de producción. La protección local no requiere token; la sincronización de eventos autorizados con la instancia protegida sí lo requiere. Consulta el [manual de usuario](docs/manuals/manual-usuario.md) para conocer las opciones de conexión.

## Resultados de validación

| Indicador | Resultado en laboratorio |
| --- | ---: |
| Escenarios correctos | 20/20 |
| Detección de casos sospechosos | 10/10 |
| Falsos positivos | 0/10 |
| Bloqueos de riesgo alto o crítico | 9/9 |
| Criterios de aceptación | 9 cumplidos, 1 parcial |

Los resultados corresponden a las pruebas controladas reportadas en el [informe de validación](docs/validation/final-validation.md), no a una medición de eficacia en Internet. La cobertura de Firefox queda pendiente.

## Componentes

| Componente | Tecnología | Función |
| --- | --- | --- |
| Extensión | TypeScript, WXT, Manifest V3 | Analiza navegaciones, advierte, bloquea y sincroniza eventos |
| API | Python, FastAPI, SQLAlchemy | Expone configuración, reglas, dominios, eventos y métricas |
| Base de datos | PostgreSQL | Persiste configuración, reglas, listas y eventos |
| Centro de control | React, TypeScript, Vite | Consulta eventos, métricas, reglas y configuración |
| Prototipo | React, TypeScript, Vite | Recorrido visual original de la interfaz |

## Estructura

```text
webguard/
├── apps/
│   ├── dashboard/       Centro de control
│   └── extension/       Extensión Chrome MV3
├── backend/             API FastAPI y migraciones
├── packages/
│   ├── shared/          Tipos y utilidades compartidas
│   └── ui/              Componentes compartidos
├── scripts/mvp/         Instalación, ejecución, reset y laboratorio
├── tests/               Pruebas de aceptación, fixtures y escenarios
├── docs/
│   ├── academic/        Documentos académicos originales
│   └── mvp/             Especificación y guías técnicas
└── render.yaml          Preparación de despliegue de la API
```

El prototipo interactivo vive en la rama `prototype`. No forma parte del árbol de `main`.

## Requisitos

- Node.js 22 o superior.
- npm 11 o superior.
- Python 3.12.
- uv 0.13.12 o compatible.
- PostgreSQL para el backend.
- Chrome de escritorio para la extensión.

## Instalación del entorno de desarrollo

```bash
npm ci
cd backend && uv sync && cd ..
```

## Desarrollo

```bash
npm run dev
```

El centro de control se sirve por defecto en `http://localhost:5173`.

La API se inicia desde `backend/`:

```bash
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

La extensión se compila con:

```bash
npm run build -w @webguard/extension
```

El resultado queda en `apps/extension/.output/chrome-mv3` y se carga desde `chrome://extensions` con el modo de desarrollador activado.

La compilación anterior utiliza los valores de producción. Para ejecutar el laboratorio local, configura explícitamente la API en `http://localhost:8000` y el centro de control en `http://localhost:5173`, sin tokens de producción. La URL de la API, la URL del centro de control y el token de ingesta se configuran desde la página de opciones de la extensión. El token se guarda solo en el almacenamiento local del navegador.

## Configuración

Copia `.env.example` a `.env.local` para el dashboard y `backend/.env.example` a `backend/.env` para la API. No incluyas secretos reales en el repositorio.

Variables principales:

| Variable | Uso |
| --- | --- |
| `VITE_API_BASE_URL` | URL pública de la API |
| `VITE_BASE_PATH` | Base de publicación del dashboard |
| `DATABASE_URL` | Conexión PostgreSQL |
| `CORS_ORIGINS` | Orígenes permitidos |
| `AUTH_REQUIRED` | Exige tokens en producción |
| `DASHBOARD_ADMIN_TOKEN` | Token de escritura administrativa |
| `EXTENSION_INGEST_TOKEN` | Token de ingesta de la extensión |

En producción, `AUTH_REQUIRED=true` exige ambos tokens. El token administrativo no se compila en el dashboard: se introduce en la sesión del operador. El token de extensión se configura localmente y no se versiona.

## Pruebas

```bash
npm run lint
npm run test -w @webguard/extension
npm run test -w @webguard/dashboard
cd backend && uv run pytest -q && cd ..
```

Las pruebas de aceptación y el laboratorio de escenarios están en `tests/`. Consulta la [guía del entorno local](docs/mvp/local-validation-environment.md) y la [guía de validación manual](docs/mvp/manual-validation-guide.md).

## Publicación

- [API REST](https://webguard-api-hw8o.onrender.com)
- [Swagger UI](https://webguard-api-hw8o.onrender.com/docs)
- [Estado de la API](https://webguard-api-hw8o.onrender.com/api/health)

GitHub Pages publica dos aplicaciones:

- Centro de control: `https://playonline-security.github.io/webguard/`
- Prototipo: `https://playonline-security.github.io/webguard/prototype/`

El workflow `.github/workflows/deploy-pages.yml` construye ambas aplicaciones y genera un fallback común para rutas internas. La variable de repositorio `WEBGUARD_API_BASE_URL` contiene la URL pública de la API.

La API está desplegada en Render con PostgreSQL en Neon mediante `render.yaml` y `backend/Dockerfile`. Las migraciones Alembic se ejecutan al iniciar el contenedor. Los secretos de producción se configuran únicamente en Render.

## Documentación

- [Documentación académica](docs/academic/)
- [Manual de usuario](docs/manuals/manual-usuario.md)
- [Manual técnico](docs/manuals/manual-tecnico.md)
- [Validación final del MVP](docs/validation/final-validation.md)
- [Notas de la versión v1.0.0-mvp](docs/validation/release-notes-v1.0.0-mvp.md)
- [Especificación del MVP](docs/mvp/specification.md)
- [Entorno local de validación](docs/mvp/local-validation-environment.md)
- [Guía de validación manual](docs/mvp/manual-validation-guide.md)
- [Documentación general](docs/README.md)

## Alcance y límites

- La extensión está dirigida a Chrome de escritorio. Firefox queda fuera de esta versión.
- La detección es heurística y puede producir falsos positivos o falsos negativos.
- El bloqueo evita la visualización e interacción, pero no garantiza que no exista una solicitud de red previa.
- No se usan servicios externos de reputación, inteligencia artificial ni análisis avanzado de tráfico.
- No se leen valores de formularios ni cookies. La navegación ordinaria se analiza localmente; solo los escenarios autorizados se registran y sincronizan. La reducción de URL no garantiza anonimización absoluta.
- El proyecto no incluye autenticación empresarial, alta disponibilidad ni soporte comercial.
- La autorización usa tokens estáticos compartidos: no hay cuentas, roles, rotación automática ni revocación individual. El token administrativo se guarda en `sessionStorage` y el de ingesta en el almacenamiento local de la extensión; ambos se distribuyen por canal privado.

## Versiones

La entrega consolidada se identifica como `v1.0.0-mvp`; la versión interna de la extensión es `1.0.0`. La rama `prototype` conserva el prototipo visual original. Consulta las [notas de la versión](docs/validation/release-notes-v1.0.0-mvp.md) y el [historial de publicaciones](https://github.com/Playonline-security/webguard/releases).

## Equipo del proyecto

Jonathan Uzcátegui González · Yeimy Nohemí Lozano Amaya · Jhonatan Alexander Becerra Duitama · Euclides Segundo Pérez Fernández

Ingeniería de Software — Corporación Universitaria Iberoamericana, 2026.
