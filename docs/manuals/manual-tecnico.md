# Manual técnico — WebGuard MVP

**Versión del documento:** 1.0.0-mvp  
**Versión del producto:** extensión `0.2.0`, paquete `v1.0.0-mvp`  
**Fecha:** 5 de diciembre de 2026  
**Audiencia:** desarrollo, mantenimiento, operación académica y revisión técnica

Este manual describe la arquitectura, los componentes, los flujos, la configuración, el despliegue y las limitaciones de WebGuard. La fuente funcional completa sigue siendo la [especificación del MVP](../mvp/specification.md).

## Contenido

1. [Resumen del sistema](#1-resumen-del-sistema)
2. [Arquitectura](#2-arquitectura)
3. [Estructura del repositorio](#3-estructura-del-repositorio)
4. [Extensión de Chrome](#4-extensión-de-chrome)
5. [Motor de detección](#5-motor-de-detección)
6. [API](#6-api)
7. [Modelo de datos](#7-modelo-de-datos)
8. [Centro de control](#8-centro-de-control)
9. [Flujos principales](#9-flujos-principales)
10. [Configuración y despliegue](#10-configuración-y-despliegue)
11. [Compilación y empaquetado](#11-compilación-y-empaquetado)
12. [Pruebas y evidencia de validación](#12-pruebas-y-evidencia-de-validación)
13. [Operación y diagnóstico](#13-operación-y-diagnóstico)
14. [Seguridad y limitaciones](#14-seguridad-y-limitaciones)
15. [Referencias](#15-referencias)

## 1. Resumen del sistema

WebGuard es un MVP académico compuesto por cuatro bloques:

| Bloque | Tecnología | Responsabilidad |
| --- | --- | --- |
| Extensión | TypeScript, WXT, Manifest V3 | Analizar navegaciones, advertir, bloquear y sincronizar eventos |
| API | Python 3.12, FastAPI, SQLAlchemy, Alembic | Exponer configuración, reglas, dominios, eventos y métricas |
| Base de datos | PostgreSQL | Persistir configuración, reglas, listas y eventos |
| Centro de control | React, TypeScript, Vite | Consultar métricas e historial y administrar configuración |

El flujo general es:

1. La extensión evalúa la URL y, cuando está disponible, los formularios de la página.
2. El motor local calcula una puntuación, un nivel de riesgo y una acción.
3. La extensión aplica `allow`, `warn` o `block`.
4. Si la navegación pertenece a un escenario autorizado, el evento se incorpora a la cola local y se sincroniza con la API. Las demás navegaciones se evalúan localmente.
5. El centro de control consulta los eventos y la configuración desde la API.

La autenticación se basa en tokens estáticos compartidos. Las lecturas del centro de control son públicas; las escrituras administrativas y la ingesta de eventos requieren token cuando `AUTH_REQUIRED=true`.

## 2. Arquitectura

```mermaid
flowchart LR
  U[Usuario] --> CH[Chrome de escritorio]
  CH --> EX[Extensión WebGuard MV3]
  EX -->|GET /api/configuration| API[API FastAPI]
  EX -->|POST /api/events/sync - eventos autorizados| API
  EX -->|warning.html y blocked.html| UI[Páginas internas]
  EX -->|declarativeNetRequest| DNR[Reglas de red]
  DC[Centro de control React] -->|GET y escrituras autenticadas| API
  API --> PG[(PostgreSQL)]
  API -->|métricas, eventos y CSV| DC
```

La extensión no depende del centro de control para decidir. El motor local puede evaluar aunque la API esté caída. La configuración remota aporta reglas, pesos, sensibilidad, listas y catálogo de TLD; si no está disponible, se usa la caché local o la configuración por defecto.

### 2.1 Componentes desplegados

| Componente | Ubicación |
| --- | --- |
| Centro de control | GitHub Pages, ruta `/webguard/` |
| Prototipo visual | GitHub Pages, ruta `/webguard/prototype/` |
| API | Render, servicio Docker `webguard-api` |
| Base de datos | PostgreSQL administrado en Neon |

### 2.2 Límites de confianza

- La extensión se ejecuta en el navegador del usuario y puede ser inspeccionada o modificada.
- La API valida estructura y coherencia de los eventos, pero no puede demostrar que provienen de una extensión no alterada.
- El centro de control es una aplicación estática: el token administrativo se solicita en tiempo de escritura y se guarda en `sessionStorage`.
- La base de datos y los secretos de producción se configuran fuera del repositorio.

## 3. Estructura del repositorio

```text
webguard/
├── apps/
│   ├── dashboard/            Centro de control React
│   └── extension/            Extensión Chrome MV3
├── backend/                  API FastAPI, modelos y migraciones
├── packages/
│   ├── shared/               Tipos y orígenes compartidos
│   └── ui/                   Componentes compartidos
├── scripts/mvp/              Inicio, parada, laboratorio y reset
├── tests/                    Aceptación, fixtures y escenarios
├── docs/
│   ├── academic/             Documentos académicos originales
│   ├── manuals/              Este manual y el manual de usuario
│   ├── mvp/                  Especificación y guías
│   └── validation/           Validación final del MVP
├── .github/workflows/        Publicación de GitHub Pages
├── render.yaml               Definición del servicio de API
└── package.json              Workspaces npm
```

### 3.1 Workspaces y versiones

| Paquete | Versión |
| --- | --- |
| Raíz `webguard` | `0.2.0-mvp-dev` |
| `@webguard/extension` | `0.2.0-mvp-dev` |
| Manifest de la extensión | `0.2.0` |
| Documentación de cierre | `1.0.0-mvp` |
| API (`FastAPI`) | `0.2.0-mvp-dev` |

El manifest de Chrome usa `0.2.0`, una versión numérica válida para extensiones. La etiqueta `v1.0.0-mvp` identifica la entrega consolidada del proyecto, sin cambiar el manifest ni las versiones internas de sus componentes.

## 4. Extensión de Chrome

### 4.1 Manifest y permisos

| Elemento | Valor |
| --- | --- |
| Nombre | `WebGuard MVP` |
| Versión | `0.2.0` |
| Manifest | 3 |
| Chrome mínimo | 120 |
| Permisos | `webNavigation`, `storage`, `tabs`, `declarativeNetRequest`, `alarms` |
| Host permissions | `<all_urls>` |
| Service worker | `background.js` |
| Content script | `content-scripts/content.js`, todos los frames, `document_start` |
| Páginas accesibles | `warning.html`, `blocked.html`, CSS, JS y fuentes |

Los permisos se justifican por necesidad funcional:

- `webNavigation`: observar navegaciones y cambios de URL.
- `storage`: guardar configuración, caché y cola local.
- `tabs`: abrir el centro de control y gestionar la pestaña intervenida.
- `declarativeNetRequest`: aplicar bloqueos de red para hosts configurados.
- `alarms`: reintentar la sincronización de la cola cada minuto.
- `<all_urls>`: analizar navegaciones HTTP y HTTPS.

### 4.2 Estructura interna

| Ruta | Función |
| --- | --- |
| `entrypoints/background.ts` | Ciclo de vida, navegación, DNR, cola, mensajes y autorizaciones |
| `entrypoints/content.ts` | Recolección de formularios, overlays y bloqueo DOM |
| `entrypoints/popup/` | Estado de la pestaña y controles rápidos |
| `entrypoints/options/` | URL de API, URL del dashboard y token de ingesta |
| `src/engine/` | Motor heurístico y tipos |
| `src/runtime/config.ts` | Configuración local, caché remota y conversión |
| `src/runtime/queue.ts` | Cola de eventos y reintentos |
| `src/runtime/events.ts` | Construcción y normalización de eventos |
| `public/warning.html` y `public/warning.js` | Página de advertencia |
| `public/blocked.html` y `public/blocked.js` | Página de bloqueo e informe |

### 4.3 Configuración local

`DEFAULT_LOCAL_CONFIG` define los valores iniciales:

```text
apiBaseUrl       https://webguard-api-hw8o.onrender.com (producción)
dashboardUrl     https://playonline-security.github.io/webguard/ (producción)
ingestToken      cadena vacía
warnExpiryMs     60000
```

`DEFAULT_SERVICE_URLS` selecciona esas URL cuando `import.meta.env.PROD` es verdadero y conserva las URL locales en desarrollo. La página de opciones permite reemplazar `apiBaseUrl`, `dashboardUrl` e `ingestToken` en `browser.storage.local`. El token no se compila dentro del paquete.

La configuración efectiva combina:

- La configuración remota de `/api/configuration` (reglas, pesos, sensibilidad, listas, catálogo TLD, versión).
- La configuración local (protección, API, dashboard, token y hosts de laboratorio).
- La caché de la última configuración remota válida.

### 4.4 Service worker y ciclo de vida

Al iniciar, el service worker:

1. Lee la configuración local.
2. Solicita la configuración remota.
3. Sincroniza las reglas `declarativeNetRequest`.
4. Vuelve a evaluar las pestañas activas cuando cambia la configuración.
5. Vacía la cola de eventos pendientes.
6. Crea la alarma `wg-sync` con periodo de un minuto.

El service worker puede suspenderse por el navegador; el estado temporal se guarda en almacenamiento y se reconstruye cuando es necesario. Las navegaciones se identifican con un `navigationId` y las reevaluaciones con un número de revisión.

### 4.5 Capas de bloqueo

| Capa | Cuándo se usa | Efecto |
| --- | --- | --- |
| Red (`declarativeNetRequest`) | Hosts configurados para bloqueo de red | La solicitud no se completa |
| Navegación | Resultado `block` en la etapa de URL | Se redirige a `blocked.html` |
| DOM | Resultado `block` al reevaluar formularios | Se oculta o interviene la página y se muestra un overlay |

La capa DNR se usa para hosts de laboratorio y para reglas de red configuradas. No sustituye al motor heurístico. En bloqueos DOM el documento puede haberse recibido; la visualización y la interacción quedan intervenidas, pero no se declara un bloqueo preventivo de red.

### 4.6 Advertencia y autorización temporal

Cuando el resultado es `warn`, la extensión abre `warning.html` con un `navigationId`. La página consulta el contexto con `GET_NAV` y muestra dominio, URL saneada, puntuación, indicadores y condiciones críticas. Si el usuario pulsa **Continuar bajo mi responsabilidad**, se envía `CONTINUE_NAV`; el service worker registra una autorización temporal por 60 segundos y actualiza el evento con la decisión `warned`.

La autorización se invalida si cambia la revisión de protección o el contexto de la navegación. Las condiciones críticas producen bloqueo y no ofrecen una autorización que las anule.

### 4.7 Cola y sincronización

La extensión verifica el origen autorizado antes de incorporar un evento a `wgEventQueue` en `browser.storage.local`. La cola admite hasta 500 entradas; al superar ese límite se descartan las más antiguas. El envío se realiza mediante `POST /api/events/sync`, en lotes de hasta 50 eventos. La alarma `wg-sync` ejecuta `flushQueue()` cada minuto y también se intenta sincronizar al encolar un evento.

Las solicitudes tienen un timeout de 5 segundos. Ante fallos de conexión o respuestas no satisfactorias, se incrementa el número de intentos y se aplica una espera exponencial de hasta 300 segundos. Los lotes rechazados con HTTP 413 o 422 se retiran y se registra un diagnóstico. Una respuesta satisfactoria retira el lote enviado y registra los rechazos individuales que informe la API.

La API aplica idempotencia por `id` y `revision`:

- Si el evento no existe, se crea.
- Si llega una revisión mayor, se actualiza el mismo evento.
- Si llega la misma revisión con contenido idéntico, se considera duplicado; si difiere, se rechaza por conflicto.
- Si llega una revisión inferior, se rechaza por obsoleta.
- La instalación, la fecha original y el navegador son campos inmutables. Las actualizaciones concurrentes se serializan mediante bloqueo de fila en PostgreSQL.

Esto permite que una misma navegación pase de `warn` a `block` sin crear un evento duplicado.

## 5. Motor de detección

### 5.1 Indicadores

| Código | Indicador | Peso inicial | Señal principal |
| --- | --- | ---: | --- |
| IND01 | Longitud anómala de URL | 1 | URL sin fragmento de 150 caracteres o más |
| IND02 | Exceso de subdominios | 1 | Tres o más etiquetas antes del dominio registrable |
| IND03 | Caracteres especiales inusuales | 2 | Credenciales en URL, codificación, traversal, delimitadores anómalos |
| IND04 | Dirección IP en lugar de dominio | 2 | Host IPv4 o IPv6 |
| IND05 | Ausencia de HTTPS | 1 | Esquema `http:` |
| IND06 | TLD de riesgo | 1 | Sufijo público en el catálogo configurable |
| IND07 | Palabras de suplantación | 2 | Marca más término de intención, o intención con señal contextual |
| IND08 | Unicode sospechoso | 3 | Mezcla de escrituras, confusables o imitación visual de marca |
| IND09 | Formulario no confiable | 3 | Formulario sensible con destino estructuralmente riesgoso |

El catálogo TLD de la configuración remota es el que usa el motor en producción. El valor por defecto del código (`tk`, `ml`, `ga`, `cf`, `gq`, `xyz`, `top`, `click`, `work`, `support`) y el valor sembrado por el backend (`tk`, `ml`, `ga`, `cf`, `gq`, `zip`, `mov`, `top`, `xyz`, `click`) no son idénticos. La extensión recibe el catálogo del backend mediante los parámetros de IND06; si no hay configuración remota, usa el valor por defecto del código. Esta diferencia debe tenerse en cuenta al revisar configuraciones locales.

### 5.2 Condiciones críticas

| Código | Condición | Efecto |
| --- | --- | --- |
| CC01 | Unicode sospechoso más suplantación o marca tipográficamente similar | Riesgo crítico y bloqueo |
| CC02 | Formulario riesgoso más suplantación, Unicode o estructura anómala con HTTP/TLD riesgoso | Riesgo crítico y bloqueo |
| CC03 | Formulario con credenciales cuyo destino usa HTTP | Riesgo crítico y bloqueo |

Las condiciones críticas se evalúan después de los indicadores y antes de aplicar listas. Su presencia fuerza `riskLevel = critical` y `action = block`.

### 5.3 Puntuación y umbrales

La puntuación es la suma de los pesos de los indicadores activos. El máximo posible es la suma de los pesos de las reglas activas. Con la configuración inicial de nueve reglas, el máximo es 16.

| Sensibilidad | Riesgo bajo | Riesgo medio | Riesgo alto |
| --- | --- | --- | --- |
| Baja | 1 a 4 | 5 a 8 | 9 o más |
| Equilibrada | 1 a 3 | 4 a 6 | 7 o más |
| Alta | 1 a 2 | 3 a 5 | 6 o más |

La acción se deriva del nivel:

- `none` o `low`: `allow`.
- `medium`: `warn`.
- `high` o `critical`: `block`.

Las listas tienen prioridad sobre los umbrales:

1. Coincidencia con blocklist: `block`.
2. Condición crítica: `block`.
3. Coincidencia con allowlist: `allow`.
4. Umbral de riesgo: acción correspondiente.

### 5.4 Etapas de evaluación

```mermaid
flowchart TD
  A[Navegación] --> B[Evaluación de URL]
  B --> C{Resultado}
  C -->|allow| D[Permitir]
  C -->|warn| E[Advertencia]
  C -->|block| F[Bloquear]
  D --> G[Content script recolecta formularios]
  E --> K{Usuario autoriza}
  K -->|Sí| G
  K -->|No| L[Volver atrás]
  G --> H[Reevaluación con IND09]
  H --> I{Resultado final}
  I -->|warn| E
  I -->|block| J[Bloqueo DOM]
  I -->|allow| D
```

La etapa `url` evalúa IND01 a IND08. La etapa `dom` añade IND09 y puede elevar el riesgo. La etapa `reevaluation` se usa cuando cambia el contexto de la página o la configuración.

## 6. API

### 6.1 Endpoints

| Método | Ruta | Autenticación | Función |
| --- | --- | --- | --- |
| GET | `/api/health` | Pública | Estado de la API y de la base de datos |
| POST | `/api/events` | Token de ingesta | Crear o actualizar un evento |
| POST | `/api/events/sync` | Token de ingesta | Sincronizar un lote de eventos |
| GET | `/api/events` | Pública | Listar eventos con filtros y paginación |
| GET | `/api/events/{id}` | Pública | Consultar un evento |
| GET | `/api/events/export` | Pública | Exportar eventos a CSV |
| GET | `/api/rules` | Pública | Listar reglas |
| PATCH | `/api/rules/{code}` | Token administrativo | Actualizar estado, peso o parámetros |
| GET | `/api/settings` | Pública | Consultar configuración |
| PATCH | `/api/settings` | Token administrativo o de ingesta | Actualizar protección, sensibilidad o preferencias |
| POST | `/api/settings/reset` | Token administrativo | Restablecer configuración inicial |
| GET | `/api/domains` | Pública | Listar dominios |
| POST | `/api/domains` | Token administrativo | Crear dominio |
| DELETE | `/api/domains/{id}` | Token administrativo | Eliminar dominio |
| GET | `/api/configuration` | Pública | Configuración efectiva para la extensión |
| GET | `/api/dashboard` | Pública | Métricas agregadas por periodo |

Los parámetros de `/api/dashboard` aceptan `period=24h|7d|30d`. Los de `/api/events` aceptan `page`, `pageSize`, `search`, `riskLevel`, `action`, `installationId`, `dateFrom`, `dateTo`, `sortBy` y `sortOrder`.

La API dispone de documentación interactiva en [Swagger UI](https://webguard-api-hw8o.onrender.com/docs), [ReDoc](https://webguard-api-hw8o.onrender.com/redoc) y el [esquema OpenAPI](https://webguard-api-hw8o.onrender.com/openapi.json).

### 6.2 Autenticación

`backend/app/auth.py` implementa tres dependencias:

- `require_dashboard_admin`: exige el token administrativo para escrituras de configuración, reglas y dominios.
- `require_extension_ingest`: exige el token de ingesta para crear o sincronizar eventos.
- `require_write_token`: acepta el token administrativo o el de ingesta para actualizar la configuración.

Si `AUTH_REQUIRED=false`, las dependencias no bloquean. En producción, `render.yaml` establece `AUTH_REQUIRED=true` y exige que ambos tokens estén configurados. La comparación usa `secrets.compare_digest`.

### 6.3 Validación de eventos

`EventIn` valida, entre otros aspectos:

- Dominio normalizado.
- URL reducida saneada y con origen autorizado.
- Fecha con zona horaria.
- Indicadores únicos y condiciones críticas únicas.
- Puntuación igual a la suma de pesos.
- `score <= maxPossibleScore`.
- Condiciones críticas con riesgo `critical` y acción `block`.
- Puntuación cero con riesgo `none`.
- Blocklist con acción `block`.
- Navegador `chrome`.

La lista de orígenes autorizados para eventos se controla con `AUTHORIZED_ORIGINS` y `packages/shared/src/authorized-origins.ts`. En producción se configura con los orígenes de la demo y del laboratorio.

### 6.4 Límites operativos

| Límite | Valor |
| --- | --- |
| Cuerpo máximo de escritura | 1 MiB |
| Lote de sincronización de la extensión | 50 eventos |
| Límite configurable de la API por lote | 50 por defecto, máximo configurable de 100 |
| Filas máximas de exportación | 50 000 |
| Lecturas por minuto | 120 por cliente |
| Escrituras de eventos | 120 por minuto |
| Sincronizaciones | 60 por minuto |
| Exportaciones | 5 por minuto |

El limitador es una ventana deslizante en memoria, por proceso. No es un límite distribuido ni persistente.

## 7. Modelo de datos

```mermaid
erDiagram
  EVENTS {
    uuid id PK
    string installation_id
    string domain
    string reduced_url
    string path
    int score
    int max_possible_score
    string sensitivity
    string risk_level
    jsonb indicators
    jsonb critical_conditions
    string action
    string user_decision
    string list_match
    string browser
    datetime occurred_at
    int config_version
    int revision
    datetime created_at
    datetime updated_at
  }
  RULES {
    string code PK
    string name
    string description
    bool enabled
    int weight
    jsonb parameters
    datetime created_at
    datetime updated_at
  }
  SETTINGS {
    int id PK
    bool protection_enabled
    string sensitivity
    jsonb preferences
    int version
    datetime updated_at
  }
  DOMAIN_LISTS {
    uuid id PK
    string domain
    string list_type
    bool include_subdomains
    datetime created_at
  }
```

Las cuatro tablas no tienen claves foráneas entre sí. Cada evento conserva los indicadores, pesos y versión de configuración correspondientes a su evaluación, de modo que los cambios posteriores de reglas no alteran el resultado histórico.

### 7.1 Restricciones relevantes

- `events.score` y `events.max_possible_score` están entre 0 y 27.
- `events.score <= events.max_possible_score`.
- `risk_level` solo admite `none`, `low`, `medium`, `high` o `critical`.
- `action` solo admite `allow`, `warn` o `block`.
- `browser` solo admite `chrome`.
- La combinación `domain` y `list_type` es única en `domain_lists`.
- Los pesos de las reglas están entre 1 y 3.

### 7.2 Migraciones

La migración inicial está en `backend/alembic/versions/0001_initial.py`. El contenedor ejecuta `alembic upgrade head` antes de iniciar Uvicorn. La siembra de reglas y configuración se ejecuta en el arranque mediante `seed_defaults()` y usa inserciones idempotentes.

## 8. Centro de control

### 8.1 Rutas

| Ruta | Pantalla |
| --- | --- |
| `/dashboard` | Resumen de protección |
| `/events` | Historial |
| `/events/:eventId` | Historial con detalle abierto |
| `/rules` | Reglas |
| `/settings` | Configuración y listas |

La aplicación usa `BrowserRouter` con `basename` derivado de `VITE_BASE_PATH`. El workflow de Pages genera un `404.html` que redirige rutas internas y aplicaciones legacy al bundle correcto.

### 8.2 Datos y autenticación

El cliente `apps/dashboard/src/api/client.ts` usa `VITE_API_BASE_URL`. Las lecturas se hacen sin token. Las escrituras leen el token administrativo de `sessionStorage`; si la API responde `401`, el cliente solicita el token y reintenta una vez.

El dashboard no compila secretos. El token administrativo se introduce en tiempo de ejecución y no se guarda en el repositorio.

### 8.3 Configuración y preferencias

La pantalla de configuración guarda protección, sensibilidad y preferencias en `/api/settings`. La extensión consume protección y sensibilidad, además de reglas y listas desde `/api/configuration`. Las preferencias de alertas, notificaciones, análisis de pestañas, estado en la barra y estadísticas locales se persisten, pero la versión `0.2.0` de la extensión no las utiliza para alterar su comportamiento. Esta es una limitación funcional de la versión actual. La pantalla de reglas permite activar o desactivar indicadores, pero no editar sus pesos; la API admite cambios de peso y parámetros.

## 9. Flujos principales

### 9.1 Evaluación y registro

```mermaid
sequenceDiagram
  participant U as Usuario
  participant C as Chrome
  participant E as Extensión
  participant A as API
  participant D as PostgreSQL
  U->>C: Abre una URL
  C->>E: Evento de navegación
  E->>E: Evalúa URL con configuración efectiva
  E->>A: GET /api/configuration
  A-->>E: Reglas, pesos, listas y catálogo
  E->>E: Calcula score, riesgo y acción
  alt Acción allow
    E->>C: Permite la página
  else Acción warn
    E->>C: Abre warning.html
  else Acción block
    E->>C: Abre blocked.html o aplica DNR/DOM
  end
  alt Origen autorizado
    E->>E: Persiste evento en cola local
    E->>A: POST /api/events/sync
    A->>D: Inserta o actualiza el evento
    A-->>E: Resultado por evento
  else Navegación ordinaria
    E->>E: Conserva evaluación local sin registro central
  end
```

### 9.2 Advertencia y continuación

```mermaid
sequenceDiagram
  participant U as Usuario
  participant W as warning.html
  participant E as Extensión
  U->>W: Abre la advertencia
  W->>E: GET_NAV(navigationId)
  E-->>W: Resultado y contexto
  U->>W: Continuar bajo mi responsabilidad
  W->>E: CONTINUE_NAV(navigationId)
  E->>E: Registra autorización temporal de 60 s
  E->>E: Actualiza revisión y decisión warned
  E->>E: Encola el evento actualizado
  W-->>U: Confirmación de autorización
```

### 9.3 Recuperación sin API

```mermaid
sequenceDiagram
  participant E as Extensión
  participant Q as Cola local
  participant A as API
  E->>Q: Guarda evento autorizado
  E->>A: POST /api/events/sync
  A--xE: Error de red o timeout
  E->>Q: Actualiza intentos y próximo reintento
  Note over E,Q: Alarma cada minuto
  E->>Q: flushQueue()
  Q->>A: Reintenta el envío
  A-->>E: created, updated o duplicate
  E->>Q: Retira lote procesado
```

El reintento es idempotente por `id` y `revision`. La cola no sustituye el análisis local; solo difiere la sincronización.

## 10. Configuración y despliegue

### 10.1 Variables del backend

| Variable | Uso | Valor de producción |
| --- | --- | --- |
| `ENV` | Entorno | `production` |
| `DATABASE_URL` | Conexión PostgreSQL | Configurado en Render |
| `CORS_ORIGINS` | Orígenes permitidos | `https://playonline-security.github.io` |
| `AUTH_REQUIRED` | Exigir tokens | `true` |
| `DASHBOARD_ADMIN_TOKEN` | Token administrativo | Secreto de Render |
| `EXTENSION_INGEST_TOKEN` | Token de ingesta | Secreto de Render |
| `RATE_LIMIT_ENABLED` | Activar límites | `true` |
| `FORWARDED_ALLOW_IPS` | IPs de proxy | `*` |
| `AUTHORIZED_ORIGINS` | Orígenes válidos para eventos | Lista de la demo y laboratorio |

### 10.2 Variables del dashboard

| Variable | Uso |
| --- | --- |
| `VITE_API_BASE_URL` | URL pública de la API |
| `VITE_BASE_PATH` | Ruta base de publicación |

En GitHub Pages, `VITE_BASE_PATH` se construye a partir del nombre del repositorio. El workflow valida que `WEBGUARD_API_BASE_URL` exista antes de compilar.

### 10.3 Despliegue de la API

`render.yaml` define un servicio Docker con `autoDeploy: false`. El `Dockerfile`:

1. Usa Python 3.12 slim.
2. Instala dependencias con `uv sync --frozen --no-dev`.
3. Copia la aplicación y las migraciones.
4. Ejecuta `alembic upgrade head` y Uvicorn al iniciar.

El health check es `/api/health`. La API usa el plan gratuito de Render y puede experimentar arranques en frío.

### 10.4 Publicación del centro de control

`.github/workflows/deploy-pages.yml` se ejecuta en `main` o de forma manual. Compila el dashboard y el prototipo desde la rama `prototype`, ensambla ambos en `dist/` y genera un `404.html` común. La publicación usa GitHub Pages.

### 10.5 Configuración de la extensión

La compilación de producción incluye por defecto `apiBaseUrl` y `dashboardUrl` publicados. Después de instalar:

1. Abrir opciones y verificar las URL, o ajustarlas si usas otra instancia.
2. Configurar `ingestToken` si la API lo exige.
3. Guardar y comprobar el estado en el popup.

Esta configuración se guarda en `browser.storage.local` y no se versiona.

## 11. Compilación y empaquetado

### 11.1 Requisitos

- Node.js 22 o superior.
- npm 11 o superior.
- Python 3.12 para el backend.
- `uv` 0.13.12 o compatible.
- Chrome 120 o superior.

### 11.2 Comandos

```bash
npm ci
cd backend && uv sync && cd ..

npm run lint
npm run test -w @webguard/extension
npm run test -w @webguard/dashboard
cd backend && uv run pytest -q && cd ..

npm run build -w @webguard/extension
npm run build
```

El build de la extensión deja el resultado en `apps/extension/.output/chrome-mv3`.

### 11.3 Paquete distribuible

El paquete de la extensión se genera comprimiendo el contenido de `apps/extension/.output/chrome-mv3` de forma que `manifest.json` quede en la raíz del ZIP. El paquete se distribuye mediante [GitHub Releases](https://github.com/Playonline-security/webguard/releases/tag/v1.0.0-mvp), no mediante Chrome Web Store.

El tamaño del directorio compilado es de 526 435 bytes y contiene 18 archivos. El paquete `dist/WebGuard-MVP-0.2.0-chrome.zip` ocupa 246 801 bytes. Su SHA-256 es:

```text
7363d6f072eb5867d130a052270040119f133751b59a52da0cb3d6992d8c94cf
```

El manifest final conserva `version: 0.2.0`, `minimum_chrome_version: 120` y los permisos documentados.

## 12. Pruebas y evidencia de validación

### 12.1 Suites

| Suite | Resultado |
| --- | ---: |
| Backend PostgreSQL | 22/22 |
| Motor de detección | 46/46 |
| Dashboard Vitest/RTL | 15/15 |
| Lint | Correcto |
| Build de extensión y dashboard | Correcto |

### 12.2 Aceptación P7

La matriz de aceptación de 20 casos se ejecutó en Chromium headless:

| Criterio | Resultado |
| --- | --- |
| CA2 | 10/10 sospechosos con `warn` o `block` |
| CA3 | 0/10 falsos positivos |
| CA4 | 9/9 bloqueos de alto o crítico |
| CA5 | 10/10 con indicadores visibles |
| CA6 | 20/20 eventos persistidos |
| CA7 | Dashboard, historial y detalle correctos |
| CA8 | 3/3 subpruebas de listas correctas |
| CA9 | 22 + 46 + 15 pruebas |
| CA10 | Flujo completo correcto |

Los resultados corresponden a las ejecuciones de aceptación previas a la preparación del paquete distribuible. No constituyen una nueva ejecución de la matriz sobre el paquete de producción.

CA1 se mantiene como parcial porque el criterio académico original incluía Chrome y Firefox, y Firefox quedó fuera del alcance. Chrome cumple dentro del alcance actualizado.

### 12.3 Evidencia visual técnica

![Resumen del dashboard con datos de aceptación](assets/tecnico/01-dashboard-p7.png)

*Figura 1. Dashboard con datos de aceptación P7.*

![Advertencia P7](assets/tecnico/02-advertencia-p7.png)

*Figura 2. Página de advertencia del caso CS01.*

![Bloqueo de navegación P7](assets/tecnico/03-bloqueo-navegacion-p7.png)

*Figura 3. Bloqueo de navegación del caso CS02.*

![Bloqueo DOM P7](assets/tecnico/04-bloqueo-dom-p7.png)

*Figura 4. Bloqueo DOM del caso CS03.*

![Overlay de advertencia](assets/tecnico/05-overlay-advertencia.png)

*Figura 5. Overlay de advertencia en el laboratorio.*

![Overlay de bloqueo del fixture](assets/tecnico/06-overlay-bloqueo-fixture.png)

*Figura 6. Overlay del fixture `dom-block.test`. Usa un resultado sintético de laboratorio y no representa la clasificación del flujo real.*

![Popup crítico](assets/tecnico/07-popup-critico.png)

*Figura 7. Popup con un resultado crítico de laboratorio.*

Las capturas de interfaz provienen de la revisión PC2/P7 en Chromium. Las capturas P8 se usan como evidencia de datos y gráficos en la validación final.

## 13. Operación y diagnóstico

### 13.1 Estado rápido

```bash
scripts/mvp/status.sh
curl -fsS http://127.0.0.1:8000/api/health
```

### 13.2 Inicio y parada del laboratorio

```bash
scripts/mvp/start.sh
scripts/mvp/stop.sh
```

El script de inicio compila la extensión, inicia el laboratorio HTTP/HTTPS, el backend con PostgreSQL local y el dashboard de Vite. El script de parada detiene los procesos registrados y el PostgreSQL local.

Para reproducir el entorno desde una copia nueva, instala las dependencias del apartado 11 y sigue la [guía del entorno local](../mvp/local-validation-environment.md). En Windows con WSL2, utiliza `scripts/mvp/chrome-windows.ps1` desde PowerShell con la ruta absoluta del repositorio. Carga la extensión en el perfil dedicado.

**Importante:** `start.sh` ejecuta el build de producción. Antes de navegar por los escenarios, abre las opciones de la extensión y establece la API en `http://localhost:8000` y el centro de control en `http://localhost:5173`. Borra cualquier token de producción y guarda. Comprueba que `/api/health` identifica la base local `webguard_manual`. No utilices la instancia remota para las pruebas locales.

Los escenarios y resultados esperados están en la [guía de validación manual](../mvp/manual-validation-guide.md). Detén el entorno manual antes de ejecutar las pruebas de aceptación automatizadas, que utilizan una base independiente.

### 13.3 Sincronización

Si los eventos de un escenario autorizado no aparecen en el dashboard:

1. Comprobar `/api/health`.
2. Revisar la URL y el token en las opciones de la extensión.
3. Abrir el popup y comprobar el tamaño de la cola.
4. Pulsar sincronizar.
5. Revisar los logs del backend.

### 13.4 Logs

| Componente | Ubicación |
| --- | --- |
| Laboratorio | `.run/lab.log` |
| Backend | `.run/backend.log` |
| Dashboard | `.run/dashboard.log` |
| P7 | `tests/acceptance/p7/results/` |

### 13.5 Reset

- `scripts/mvp/reset-demo.sh` reinicia los datos de demostración.
- `scripts/mvp/reset-manual-profile.sh --yes` respalda y retira la configuración/cola de WebGuard del perfil de Chrome del laboratorio.

No ejecutes un reset sobre datos de producción sin autorización.

## 14. Seguridad y limitaciones

- La detección es heurística. Puede producir falsos positivos y falsos negativos.
- El bloqueo DOM no impide que el documento se reciba; solo interviene la visualización y la interacción.
- La autorización temporal no anula condiciones críticas.
- Los tokens son estáticos y compartidos. No hay cuentas, roles, rotación ni revocación individual.
- Las lecturas de eventos y configuración son públicas en la API desplegada. La protección se apoya en tokens para escrituras, no en confidencialidad de lectura.
- El rate limit es en memoria y por proceso; con varias instancias no es global.
- La compilación de producción apunta por defecto a los servicios publicados; el modo de desarrollo conserva `localhost`. Las URL siguen siendo configurables.
- Las preferencias de alertas y notificaciones se guardan pero no se consumen en la versión `0.2.0`.
- El catálogo TLD por defecto del código y el catálogo sembrado por el backend no coinciden; en producción prevalece el catálogo remoto.
- En la observación CS09 de P8, el DOM actualizó el resultado a bloqueo crítico y el backend persistió la revisión final, pero el contexto de la pestaña conservó `authorized: true` después de una continuación previa. Es una limitación observada de coherencia temporal; no se corrigió durante el cierre documental.
- El proyecto no incluye alta disponibilidad, soporte comercial ni análisis avanzado de tráfico.
- La sincronización se restringe a orígenes de laboratorio autorizados; no constituye un historial general de navegación. La sanitización de URL reduce la exposición de datos sensibles, sin garantizar anonimización absoluta.
- Los rechazos de sincronización y el desbordamiento de la cola pueden ocasionar pérdida de registros pendientes.

## 15. Referencias

- [Especificación del MVP](../mvp/specification.md)
- [Entorno local de validación](../mvp/local-validation-environment.md)
- [Guía de validación manual](../mvp/manual-validation-guide.md)
- [Validación final del MVP](../validation/final-validation.md)
- [Manual de usuario](manual-usuario.md)
- [README principal](../../README.md)
- [API](../../backend/)
- [Extensión](../../apps/extension/)
- [Centro de control](../../apps/dashboard/)
