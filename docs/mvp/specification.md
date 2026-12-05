# WebGuard — Especificación técnica del MVP

**Versión:** 1.1

**Estado:** MVP implementado y validado localmente; despliegue público preparado.

**Repositorio:** https://github.com/Playonline-security/webguard

**Centro de control:** https://playonline-security.github.io/webguard/

**Prototipo:** https://playonline-security.github.io/webguard/prototype/

## 1. Propósito

WebGuard es una solución de protección frente a amenazas web basada en una extensión de navegador que analiza características de las URL y de la estructura de las páginas mediante heurísticas locales.

El MVP deberá identificar características sospechosas, determinar niveles de riesgo, generar advertencias, bloquear navegaciones cuando corresponda y registrar los resultados en una base de datos centralizada. Un centro de control web permitirá consultar los eventos, visualizar estadísticas y administrar las preferencias de protección.

El proyecto corresponde a una entrega académica del curso Proyecto de Software. No pretende constituir una solución comercial ni empresarial lista para producción.

## 2. Alcance

### 2.1. Funcionalidades incluidas

- Extensión para Google Chrome de escritorio bajo Manifest V3.
- Análisis automático de URL, dominios, redirecciones y características estructurales de formularios.
- Motor local compuesto por nueve indicadores heurísticos.
- Clasificación de riesgo mediante puntuación acumulativa y condiciones críticas.
- Advertencias de seguridad y bloqueo efectivo de navegaciones.
- Popup con información real de la pestaña activa.
- Activación y pausa local de la protección.
- Gestión centralizada de reglas, sensibilidad y preferencias.
- Listas de dominios permitidos y bloqueados.
- Registro persistente de eventos.
- Funcionamiento autónomo cuando el backend no esté disponible.
- Sincronización posterior de eventos pendientes.
- Centro de control con estadísticas, historial, detalles, filtros y exportación CSV.
- Pruebas automatizadas, funcionales y de aceptación.
- Despliegue público destinado exclusivamente a la demostración académica.

### 2.2. Exclusiones

- Compatibilidad con Firefox en esta versión.
- Aplicaciones móviles.
- Aprendizaje automático e inteligencia artificial.
- Servicios externos de reputación o inteligencia de amenazas.
- Inspección avanzada del tráfico de red.
- Análisis especializado de JavaScript malicioso.
- Análisis de archivos adjuntos o descargas.
- Integración con antivirus o firewalls.
- Gestión empresarial de usuarios, organizaciones y roles.
- Alta disponibilidad y acuerdos de nivel de servicio.
- Publicación en Chrome Web Store.
- Microservicios y sistemas distribuidos innecesarios.

La exclusión de Firefox constituye una modificación aprobada del alcance original y deberá documentarse como cumplimiento parcial de CA1.

El cronograma, presupuesto y distribución de responsabilidades establecidos en las actividades académicas anteriores son referencias de planificación ficticias. No deben utilizarse como restricciones del desarrollo real.

## 3. Estado del repositorio

El repositorio público integra el MVP funcional y conserva el prototipo original como referencia académica.

- La rama `main` contiene la extensión, la API, el centro de control, las pruebas, los scripts de laboratorio y la documentación técnica.
- La rama `prototype` contiene el prototipo visual interactivo desarrollado durante la Actividad 4.
- `docs/academic/` conserva los documentos académicos originales sin modificaciones.
- `docs/mvp/` contiene la especificación y las guías de ejecución y validación.

El prototipo utiliza React, TypeScript, Vite, React Router, Lucide y CSS personalizado. Incluye un centro de escenarios para previsualizar el popup y las pantallas de advertencia y bloqueo, además de un centro de control con dashboard, historial, detalles de eventos, reglas y configuración. Sus datos son simulados.

El MVP reutiliza la identidad visual del prototipo, pero sustituye los datos simulados por la API, PostgreSQL y el motor heurístico local de la extensión.

## 4. Arquitectura y stack tecnológico

### 4.1. Arquitectura general

La solución estará compuesta por tres componentes principales:

1. Extensión de Chrome con motor heurístico local.
2. Backend monolítico modular con API REST.
3. Centro de control web conectado al backend.

PostgreSQL será el mecanismo de persistencia centralizada.

La extensión ejecutará los análisis y determinará las acciones de protección. El backend administrará configuraciones, reglas, listas, eventos y estadísticas. El centro de control permitirá consultar y administrar esta información.

La extensión y el centro de control no accederán directamente a PostgreSQL.

### 4.2. Stack tecnológico

| Componente | Tecnología |
|---|---|
| Extensión | TypeScript, Chrome Extensions API, Manifest V3 |
| Interfaces de extensión | React y CSS |
| Construcción de extensión | WXT, sujeto a validación técnica |
| Alternativa de construcción | Vite con configuración específica para Chrome |
| Motor de detección | TypeScript |
| Backend | Python y FastAPI |
| Validación de datos | Pydantic |
| ORM | SQLAlchemy |
| Migraciones | Alembic |
| Base de datos | PostgreSQL |
| Centro de control | React, TypeScript y Vite |
| Navegación | React Router |
| Estado remoto | TanStack Query |
| Iconografía | Lucide |
| Pruebas TypeScript | Vitest |
| Pruebas de interfaces | React Testing Library |
| Pruebas Python | Pytest |
| Análisis estático frontend | Oxlint y TypeScript |
| Control de versiones | Git y GitHub |
| Automatización | GitHub Actions |

Las versiones concretas deberán determinarse después de inspeccionar el entorno y las dependencias existentes. No actualizar dependencias indiscriminadamente.

### 4.3. Organización del repositorio

Se propone un monorepositorio con npm Workspaces para los componentes TypeScript y un entorno Python independiente para el backend.

```text
webguard/
├── apps/
│   ├── extension/
│   └── dashboard/
├── backend/
│   ├── app/
│   ├── alembic/
│   └── tests/
├── packages/
│   ├── shared/
│   └── ui/
├── tests/
│   ├── fixtures/
│   ├── scenarios/
│   └── acceptance/
├── docs/
│   ├── academic/
│   └── mvp/
├── scripts/
│   └── mvp/
├── .github/
│   └── workflows/
├── package.json
├── package-lock.json
├── render.yaml
├── .gitignore
├── .env.example
└── README.md
```

Los paquetes compartidos se crearán únicamente cuando exista reutilización real que justifique su incorporación.

No utilizar Nx, Turborepo, Lerna ni herramientas equivalentes si npm Workspaces resulta suficiente.

### 4.4. Control de versiones

- `main` contiene el MVP y la documentación técnica.
- `prototype` es una rama huérfana que conserva el prototipo original.
- La etiqueta `v0.1.0-prototype` identifica la instantánea del prototipo.
- La etiqueta `v1.0.0-mvp` se reserva para la entrega final validada.
- El workflow de Pages compila `main` y `prototype` en un único sitio.
- No se reescribe el historial ni se realizan operaciones destructivas de Git.

## 5. Motor de detección

### 5.1. Principios

El motor deberá ser determinista, explicable, configurable, independiente de las API del navegador y capaz de funcionar sin conexión.

No utilizará modelos de aprendizaje automático, servicios externos de reputación ni consultas remotas para determinar el riesgo.

Cada indicador podrá aportar su peso una sola vez por evaluación, aunque existan varios motivos de activación.

### 5.2. Indicadores heurísticos

| Código | Indicador | Peso inicial | Comportamiento |
|---|---|---:|---|
| IND01 | Longitud anómala de URL | 1 | Identificar URL de 150 caracteres o más, excluyendo el fragmento. |
| IND02 | Exceso de subdominios | 1 | Identificar tres o más niveles de subdominios antes del dominio registrable. |
| IND03 | Caracteres especiales inusuales | 2 | Identificar estructuras anómalas, información de usuario, secuencias inusuales de guiones o codificaciones repetidas. |
| IND04 | Dirección IP en lugar de dominio | 2 | Identificar direcciones IPv4 o IPv6 utilizadas como host. |
| IND05 | Ausencia de HTTPS | 1 | Identificar navegación mediante HTTP. |
| IND06 | TLD de riesgo | 1 | Identificar coincidencias con un catálogo configurable de TLD. |
| IND07 | Palabras de suplantación | 2 | Identificar combinaciones relevantes de términos asociados con autenticación, seguridad, pagos y recuperación de cuentas. |
| IND08 | Unicode sospechoso | 3 | Identificar mezclas anómalas de sistemas de escritura y caracteres visualmente confundibles en contextos de suplantación. |
| IND09 | Formulario no confiable | 3 | Identificar formularios sensibles con destinos inseguros o características adicionales de riesgo. |

**Puntuación máxima inicial: 16 puntos.**

Los pesos estarán comprendidos entre 1 y 3.

### 5.3. Precisiones técnicas de los indicadores

IND01 deberá analizar la longitud de la URL sin almacenar sus parámetros sensibles.

IND02 deberá utilizar una implementación compatible con la Public Suffix List, evitando confundir sufijos como `com.co` y `co.uk` con subdominios. Evaluar una biblioteca como `tldts`.

IND03 no deberá penalizar caracteres propios de la sintaxis normal de una URL. El prefijo `xn--` no constituye por sí mismo una anomalía.

IND04 deberá reconocer IPv4 e IPv6. No excluir indiscriminadamente todas las direcciones privadas. Cualquier excepción para desarrollo deberá quedar explícitamente definida.

IND05 no implica una auditoría de certificados TLS. La presencia de HTTPS tampoco garantiza que una página sea legítima.

IND06 utilizará un catálogo configurable. No presentar un TLD como intrínsecamente malicioso ni inventar evidencia estadística. Cualquier catálogo destinado exclusivamente a pruebas deberá identificarse como tal.

IND07 considerará términos en español e inglés relacionados con inicio de sesión, verificación, cuentas, seguridad, pagos y recuperación. Una palabra aislada no será suficiente para activar automáticamente el indicador.

IND08 no deberá clasificar todos los dominios internacionalizados como sospechosos. Se deberán evaluar mezclas de sistemas de escritura, caracteres confundibles y contexto.

IND09 analizará atributos estructurales de formularios, tipos de campos, protocolos y destinos. La presencia aislada de un campo de contraseña no será suficiente para considerar un formulario sospechoso.

Durante la fase Plan se deberán concretar los predicados exactos de IND03, IND06, IND07, IND08 e IND09, incluyendo sus parámetros, límites, dependencias y pruebas. No implementar reglas ambiguas ni realizar cambios silenciosos en su significado.

### 5.4. Clasificación de riesgo

| Sensibilidad | Sin indicadores | Riesgo bajo | Riesgo medio | Riesgo alto |
|---|---:|---:|---:|---:|
| Baja | 0 | 1–4 | 5–8 | 9 o más |
| Equilibrada | 0 | 1–3 | 4–6 | 7 o más |
| Alta | 0 | 1–2 | 3–5 | 6 o más |

La sensibilidad equilibrada será la configuración predeterminada.

| Nivel | Acción ordinaria |
|---|---|
| Sin indicadores | Permitir |
| Bajo | Permitir |
| Medio | Advertir |
| Alto | Bloquear |
| Crítico | Bloquear obligatoriamente |

Una puntuación de cero significa que no se identificaron indicadores mediante las reglas disponibles. No constituye una garantía de seguridad.

### 5.5. Condiciones críticas

- CC01: manipulación Unicode visualmente engañosa acompañada de señales adicionales de suplantación.
- CC02: formulario sensible acompañado de señales fuertes de suplantación.
- CC03: formulario de credenciales cuyo envío se realiza mediante HTTP.

Las condiciones críticas producirán un bloqueo obligatorio independientemente de la puntuación y de la sensibilidad.

No podrán desactivarse mediante los interruptores de los indicadores ordinarios ni anularse mediante la lista de permitidos.

La pausa explícita de toda la protección constituye una situación diferente.

Los predicados exactos de CC01 y CC02 deberán concretarse durante la fase Plan.

### 5.6. Precedencia de decisiones

El orden de evaluación será:

1. Comprobar si la protección efectiva está activada.
2. Aplicar coincidencias con la lista de bloqueos.
3. Evaluar condiciones críticas.
4. Calcular puntuación y nivel de riesgo ordinario.
5. Aplicar excepciones válidas de la lista de permitidos.
6. Determinar la acción efectiva.

La lista de bloqueos tendrá prioridad sobre la lista de permitidos.

La lista de permitidos podrá anular advertencias y bloqueos ordinarios, pero no condiciones críticas.

El nivel de riesgo identificado deberá conservarse aunque una excepción modifique la acción efectiva.

La coincidencia de dominios deberá utilizar límites reales de etiquetas DNS, no coincidencias arbitrarias de cadenas.

Por defecto, las entradas se aplicarán al dominio indicado y sus subdominios. La posibilidad de limitar una entrada al dominio exacto podrá gestionarse mediante `includeSubdomains`.

### 5.7. Etapas de evaluación

- Evaluación inicial de URL y dominio.
- Evaluación estructural del documento.
- Reevaluación ante redirecciones.
- Reevaluación ante cambios relevantes de URL.
- Reevaluación ante formularios incorporados o modificados dinámicamente.

No se añadirá un décimo indicador exclusivamente para redirecciones. Se analizará el destino y las características relevantes del nuevo contexto.

### 5.8. Contrato interno del motor

El resultado deberá incluir, como mínimo:

```typescript
type RiskLevel =
  | 'none'
  | 'low'
  | 'medium'
  | 'high'
  | 'critical';

type ProtectionAction =
  | 'allow'
  | 'warn'
  | 'block';

interface DetectedIndicator {
  code: string;
  name: string;
  weight: number;
  reason: string;
}

interface DetectionResult {
  domain: string;
  reducedUrl: string;
  path: string;
  score: number;
  riskLevel: RiskLevel;
  action: ProtectionAction;
  indicators: DetectedIndicator[];
  criticalConditions: string[];
  listMatch: 'none' | 'allowlist' | 'blocklist';
  stage: 'url' | 'dom' | 'reevaluation';
  analyzedAt: string;
  configVersion: number;
}
```

Se podrá incorporar un motivo explícito de la acción efectiva cuando resulte necesario para explicar bloqueos por listas o excepciones.

## 6. Extensión de Chrome

### 6.1. Módulos funcionales

- Background: coordinación y estado de navegación.
- Navigation: seguimiento de navegaciones y redirecciones.
- Content scripts: inspección estructural del documento.
- Detection: motor heurístico.
- Interfaces: popup, advertencias y bloqueos.
- Storage: configuración y eventos pendientes.
- Synchronization: comunicación con el backend.

### 6.2. Permisos

Evaluar los siguientes permisos:

- `storage`
- `webNavigation`
- `declarativeNetRequest`
- `alarms`
- `webRequest`, únicamente cuando sea necesario.
- `tabs`, únicamente cuando sea necesario.

Permisos de host previstos:

```json
{
  "host_permissions": [
    "http://*/*",
    "https://*/*"
  ]
}
```

No solicitar permisos innecesarios. Excluir páginas internas del navegador, archivos locales y páginas pertenecientes a otras extensiones.

No utilizar `webRequestBlocking` como mecanismo de bloqueo para una extensión ordinaria de Chrome Manifest V3.

### 6.3. Estados del popup

Conservar los seis estados visuales del prototipo:

| Estado | Significado |
|---|---|
| idle | No existe una página compatible para evaluar. |
| scanning | Evaluación en curso. |
| safe | Sin indicadores relevantes o riesgo bajo. |
| warning | Riesgo medio identificado. |
| blocked | Bloqueo aplicado. |
| disabled | Protección desactivada. |

El estado `safe` no deberá mostrarse cuando el análisis haya fallado.

La conectividad y los eventos pendientes se mostrarán como información complementaria.

El popup consultará el estado real de la pestaña activa. No ejecutará temporizadores de simulación ni seleccionará resultados aleatorios.

### 6.4. Advertencias

Las advertencias deberán interrumpir temporalmente la navegación y mostrar el dominio, puntuación, nivel de riesgo e indicadores identificados.

El usuario podrá regresar a un lugar seguro o continuar bajo su responsabilidad.

La autorización temporal:

- Estará asociada a la pestaña y navegación concreta.
- No modificará la lista de permitidos.
- No se conservará después de cerrar la pestaña o iniciar otra navegación.
- No anulará bloqueos altos o críticos.
- Se invalidará cuando una reevaluación determine un riesgo superior.

La decisión del usuario deberá registrarse en el evento correspondiente.

### 6.5. Bloqueos

Las pantallas de bloqueo deberán mostrar las razones de la intervención y permitir regresar a un lugar seguro o consultar el centro de control.

No incluirán una opción para continuar directamente hacia el sitio bloqueado.

La estrategia combinará mecanismos declarativos, seguimiento de navegación y protección temprana mediante content scripts.

**Requisito de viabilidad:** antes de desarrollar las interfaces completas, realizar una prueba técnica mínima del bloqueo en Chrome Manifest V3.

Se deberá distinguir entre:

- Impedir una solicitud de red.
- Impedir que el contenido sea mostrado.
- Impedir la interacción con el documento.
- Redirigir después de que el contenido ya se haya mostrado.

Una redirección tardía no deberá presentarse como bloqueo preventivo.

Las condiciones dependientes del DOM requieren recibir parte del documento. La estrategia deberá impedir su exposición e interacción en la medida técnicamente verificable.

Si CA4 no puede satisfacerse en algún escenario, informar la limitación y proponer alternativas antes de continuar. No declarar cumplido un criterio sin evidencia.

### 6.6. Content scripts

Ejecutar la inspección temprana desde `document_start` cuando resulte compatible.

Analizar formularios, tipos de campos, atributos estructurales, protocolos y destinos.

Utilizar `MutationObserver` para detectar cambios relevantes, agrupando las reevaluaciones para evitar un consumo innecesario de recursos.

Considerar iframes compatibles sin confundir su información con la navegación principal.

No recopilar valores de formularios, contraseñas, cookies, pulsaciones de teclado ni contenido completo de las páginas.

### 6.7. Protección general y local

La protección efectiva será el resultado de la conjunción entre la configuración general y el estado local de la instalación.

El interruptor del popup modificará únicamente la pausa local.

El centro de control administrará la configuración general.

Cuando la protección esté desactivada, suspender los análisis nuevos y las reglas efectivas de bloqueo. La sincronización de eventos pendientes podrá continuar.

Al reactivar la protección, restaurar las reglas y reevaluar la pestaña activa.

### 6.8. Mensajería interna

Utilizar los mecanismos de mensajería de Chrome Extensions.

Mensajes iniciales propuestos:

- GET_TAB_STATE
- GET_PROTECTION_STATE
- SET_PROTECTION_STATE
- PAGE_FEATURES_DETECTED
- NAVIGATION_REEVALUATE
- GET_DETECTION_RESULT
- CONTINUE_NAVIGATION
- RETURN_TO_SAFETY
- REFRESH_CONFIGURATION
- GET_SYNC_STATUS
- SYNC_PENDING_EVENTS

Validar los mensajes, su procedencia y su asociación con la pestaña y documento correspondientes.

Descartar respuestas obsoletas de navegaciones anteriores.

### 6.9. Almacenamiento local

Utilizar `chrome.storage.local` para configuraciones, reglas, listas, preferencias locales, identificador anónimo de instalación y eventos pendientes.

Mantener el estado temporal de pestañas y autorizaciones mediante mecanismos compatibles con el ciclo de vida del service worker.

No depender exclusivamente de variables en memoria.

La suspensión del service worker no deberá provocar pérdida de eventos ni configuraciones.

### 6.10. Registro de eventos

Registrar las navegaciones principales evaluadas, incluyendo las permitidas, advertidas y bloqueadas.

No generar eventos por imágenes, hojas de estilo u otros recursos secundarios.

Las reevaluaciones relevantes actualizarán el evento de la navegación mediante revisiones.

No registrar navegaciones realizadas mientras la protección esté desactivada.

Los eventos se almacenarán localmente antes de intentar sincronizarlos.

### 6.11. Sincronización

Parámetros iniciales:

| Parámetro | Valor |
|---|---|
| Actualización de configuración | 60 segundos |
| Actualización al iniciar | Sí |
| Actualización al reactivar | Sí |
| Actualización manual | Disponible |
| Envío inicial | Después de persistir localmente |
| Tamaño máximo del lote | 50 eventos |
| Tiempo máximo inicial por solicitud | 10 segundos |
| Reintentos | 30, 60, 120 y 300 segundos |
| Intervalo máximo de reintento | 5 minutos |

Los valores podrán ajustarse justificadamente según las restricciones del navegador y del proveedor de alojamiento.

Conservar eventos ante fallos temporales.

Retirar únicamente las revisiones confirmadas.

Los rechazos permanentes deberán quedar identificados y no producir reintentos indefinidos.

La configuración remota inválida no deberá sustituir la última configuración local válida.

## 7. Backend

### 7.1. Arquitectura

Implementar un monolito modular con FastAPI, Pydantic, SQLAlchemy y Alembic.

Separar routers, esquemas, servicios, modelos, configuración y persistencia.

El backend no ejecutará un segundo motor heurístico.

Validará la estructura y consistencia de los resultados recibidos sin sustituir las decisiones del motor local.

### 7.2. Modelo de datos

Utilizar cuatro tablas principales.

#### events

- id: UUID, clave primaria.
- installation_id: UUID.
- domain: VARCHAR(253).
- reduced_url: TEXT.
- path: TEXT.
- score: SMALLINT.
- risk_level: VARCHAR(16).
- indicators: JSONB.
- critical_conditions: JSONB.
- action: VARCHAR(16).
- user_decision: VARCHAR(16), nullable.
- list_match: VARCHAR(16).
- browser: VARCHAR(20).
- occurred_at: TIMESTAMPTZ.
- updated_at: TIMESTAMPTZ.
- config_version: INTEGER.
- revision: INTEGER.

El valor de browser será `chrome` durante esta versión.

#### rules

- code: VARCHAR(8), clave primaria.
- name: VARCHAR(100).
- description: TEXT.
- weight: SMALLINT.
- enabled: BOOLEAN.
- parameters: JSONB.
- updated_at: TIMESTAMPTZ.

Inicializar exclusivamente IND01–IND09.

#### domain_lists

- id: UUID, clave primaria.
- domain: VARCHAR(253).
- list_type: VARCHAR(16).
- include_subdomains: BOOLEAN.
- created_at: TIMESTAMPTZ.
- updated_at: TIMESTAMPTZ.

Establecer unicidad sobre domain y list_type.

#### settings

- id: SMALLINT, clave primaria.
- protection_enabled: BOOLEAN.
- sensitivity: VARCHAR(16).
- preferences: JSONB.
- version: INTEGER.
- updated_at: TIMESTAMPTZ.

Mantener un único registro de configuración general.

### 7.3. Integridad y persistencia

Aplicar restricciones para valores enumerados, pesos, puntuaciones, revisiones y versiones.

La puntuación máxima será coherente con los pesos configurados, sin superar el máximo posible de 27 puntos para nueve indicadores con peso máximo de 3.

La configuración inicial aprobada tendrá un máximo de 16 puntos.

Los eventos conservarán una instantánea de los indicadores y pesos utilizados.

Crear índices para fechas, dominios, niveles de riesgo, acciones e identificadores de instalación cuando estén justificados.

Utilizar transacciones para modificaciones relacionadas.

Las actualizaciones de reglas, preferencias y listas deberán incrementar la versión de configuración dentro de la misma transacción.

### 7.4. API REST

Prefijo: `/api/v1`.

| Método | Endpoint | Función |
|---|---|---|
| GET | /health | Disponibilidad de API y base de datos |
| GET | /configuration | Configuración consolidada |
| POST | /events | Registro o actualización individual |
| POST | /events/sync | Sincronización por lotes |
| GET | /events | Historial paginado |
| GET | /events/export | Exportación CSV |
| GET | /events/{id} | Detalle |
| GET | /rules | Consulta de reglas |
| PATCH | /rules/{code} | Modificación de regla |
| GET | /settings | Consulta de preferencias |
| PATCH | /settings | Modificación de preferencias |
| POST | /settings/reset | Restablecimiento |
| GET | /domains | Consulta de listas |
| POST | /domains | Incorporación de dominio |
| DELETE | /domains/{id} | Eliminación de entrada |
| GET | /dashboard | Métricas y estadísticas |

Utilizar camelCase en los contratos públicos y snake_case internamente en Python y PostgreSQL.

Documentar los contratos mediante OpenAPI.

### 7.5. Historial

Admitir los siguientes parámetros de consulta:

- page
- pageSize
- search
- riskLevel
- action
- dateFrom
- dateTo
- sortBy
- sortOrder
- installationId

Limitar pageSize a un máximo de 100 registros.

Devolver elementos y metadatos de paginación.

Validar los campos permitidos de ordenamiento.

### 7.6. Idempotencia y revisiones

Cada evento tendrá un UUID generado por la extensión y una revisión entera positiva.

- Evento inexistente: crear.
- Revisión superior válida: actualizar.
- Misma revisión y mismo contenido: confirmar como duplicado.
- Revisión anterior: confirmar como obsoleta.
- Misma revisión y contenido diferente: rechazar por conflicto.
- Datos inválidos: rechazar con motivo.

No permitir que una revisión cambie arbitrariamente la identidad de la instalación o los atributos inmutables de la navegación.

El procesamiento deberá ser atómico.

Los estados de sincronización incluirán `created`, `updated`, `duplicate`, `stale` y `rejected`.

La respuesta por lotes deberá identificar individualmente los resultados. Un elemento inválido no impedirá procesar los demás elementos válidos.

### 7.7. Reglas y preferencias

El centro de control permitirá activar y desactivar los nueve indicadores.

No permitirá crear o eliminar indicadores arbitrarios.

Los pesos y parámetros podrán ajustarse mediante configuración técnica durante la validación, sin necesidad de una interfaz avanzada de edición.

Restablecer la configuración deberá recuperar preferencias, estados, pesos y parámetros originales, sin eliminar automáticamente eventos ni listas.

### 7.8. Listas de dominios

Normalizar mayúsculas, puertos, puntos finales y nombres internacionalizados.

Cuando se introduzca una URL válida, extraer su host.

Rechazar entradas inválidas.

La normalización en Python y TypeScript deberá producir resultados equivalentes.

Aplicar la precedencia establecida en el motor de detección.

### 7.9. Migraciones

Utilizar Alembic para crear y evolucionar el esquema.

Inicializar las nueve reglas y la configuración predeterminada de manera idempotente.

No sobrescribir configuraciones existentes al reiniciar el servicio.

No cargar eventos ficticios automáticamente.

## 8. Centro de control

### 8.1. Reutilización del prototipo

Conservar los estilos, tipografías, colores, componentes y navegación del prototipo.

Sustituir los datos simulados por información obtenida mediante la API.

Trasladar el popup y las pantallas de advertencia y bloqueo a la extensión.

Excluir el centro de escenarios del funcionamiento normal del MVP.

### 8.2. Rutas

- `/`: redirección al dashboard.
- `/dashboard`: resumen de protección.
- `/events`: historial.
- `/events/:eventId`: detalle.
- `/rules`: reglas.
- `/settings`: configuración y listas.

### 8.3. Dashboard

Calcular métricas a partir de eventos persistidos:

- Navegaciones analizadas.
- Navegaciones permitidas.
- Advertencias.
- Bloqueos.
- Dominios distintos.
- Distribución por nivel de riesgo.
- Indicadores frecuentes.
- Actividad reciente.
- Tendencia temporal.

Contabilizar cada evento una sola vez, utilizando su revisión más reciente.

Las advertencias y bloqueos representarán la acción final registrada por navegación, no todas las intervenciones históricas.

Conservar periodos de 24 horas, 7 días y 30 días, sujetos a comprobación del diseño existente.

Utilizar UTC para persistencia y consultas. Presentar fechas en la zona horaria local.

No presentar porcentajes de bloqueos como eficacia de detección.

### 8.4. Historial y detalles

Implementar búsqueda, filtros, ordenamiento, paginación y consulta individual mediante la API.

Mostrar dominio, URL reducida, puntuación, nivel de riesgo, indicadores, condiciones críticas, acción y fecha.

### 8.5. Exportación

Exportar CSV en UTF-8 utilizando todos los registros correspondientes a los filtros aplicados, no únicamente la página visible.

Neutralizar valores que puedan interpretarse como fórmulas.

### 8.6. Estado remoto

Utilizar TanStack Query para consultas, caché, invalidación y actualizaciones.

Mantener React para estados locales y React Router para navegación.

No incorporar Redux innecesariamente.

Implementar estados de carga, ausencia de registros, errores y datos desactualizados.

No recurrir a datos ficticios cuando falle la API.

## 9. Seguridad y privacidad

El MVP utilizará un entorno público aislado para demostraciones académicas.

No deberá utilizarse para registrar navegación personal habitual ni información de empresas reales.

La ausencia de autenticación implica que terceros podrían consultar o modificar información de la API pública. Esta limitación deberá documentarse expresamente.

CORS no constituye autenticación.

Aplicar los siguientes controles:

- HTTPS en los servicios publicados.
- Validación de entradas mediante Pydantic.
- Consultas parametrizadas.
- Restricciones de integridad.
- Variables de entorno para secretos.
- CORS restringido a los orígenes necesarios.
- Límites de tamaño de solicitudes y lotes.
- Límites básicos de solicitudes.
- Mensajes de error sin exposición de información interna.
- Validación de mensajes de la extensión.
- Sanitización de exportaciones CSV.
- Ausencia de código remoto ejecutable en la extensión.

Eliminar credenciales, parámetros de consulta y fragmentos de las URL antes de persistirlas.

Sanitizar también segmentos sensibles de las rutas. Definir durante Plan una política concreta de sanitización y casos de prueba.

No almacenar ni transmitir valores de formularios, contraseñas, cookies, contenido completo de páginas ni información personal.

No incorporar secretos dentro de las compilaciones públicas.

## 10. Validación

### 10.1. Criterios de aceptación originales

| Código | Criterio |
|---|---|
| CA1 | Instalación y ejecución correcta en Chrome y Firefox de escritorio. Se reportará cumplimiento parcial por la exclusión aprobada de Firefox. |
| CA2 | Detección de al menos el 80 % de los casos sospechosos mediante advertencia o bloqueo. |
| CA3 | Advertencias o bloqueos en un máximo del 10 % de los casos legítimos. |
| CA4 | Impedir el acceso al contenido de páginas de riesgo alto o crítico y mostrar el mensaje correspondiente. |
| CA5 | Mostrar los indicadores que motivaron las advertencias y bloqueos. |
| CA6 | Persistir dominio, URL reducida, ruta, puntuación, riesgo, indicadores, fecha, acción y navegador. |
| CA7 | Consultar historial y detalles relevantes desde el centro de control. |
| CA8 | Aplicar listas de dominios, dando prioridad a los bloqueos y sin permitir que la lista de permitidos anule condiciones críticas. |
| CA9 | Contar con al menos diez pruebas unitarias del backend y pruebas de integración de los flujos principales. |
| CA10 | Demostrar navegación, análisis, detección, advertencia o bloqueo, registro y consulta posterior. |

La integración del análisis de URL correspondiente a CA9 se verificará mediante la extensión y su comunicación con el backend. No se duplicará el motor en Python.

### 10.2. Laboratorio controlado

Construir páginas de prueba locales y reproducibles con dominios reservados, formularios ficticios y redirecciones controladas.

No utilizar sitios maliciosos activos.

No recopilar credenciales reales.

Preparar la resolución local de dominios y los entornos HTTP y HTTPS necesarios.

### 10.3. Casos legítimos

| Código | Escenario |
|---|---|
| CL01 | Página institucional HTTPS. |
| CL02 | Portal legítimo con varios subdominios. |
| CL03 | URL extensa de comercio electrónico. |
| CL04 | Inicio de sesión legítimo mediante HTTPS. |
| CL05 | Aplicación local mediante HTTP. |
| CL06 | Servicio legítimo mediante IP privada. |
| CL07 | Dominio internacionalizado legítimo. |
| CL08 | Redirección legítima entre servicios HTTPS. |
| CL09 | URL con codificación válida de caracteres. |
| CL10 | Formulario legítimo de autenticación federada. |

### 10.4. Casos sospechosos

| Código | Escenario |
|---|---|
| CS01 | URL anómala con señales de suplantación. |
| CS02 | Exceso de subdominios y señales adicionales. |
| CS03 | Dirección IP con características sospechosas adicionales. |
| CS04 | Caracteres inusuales y señales de manipulación. |
| CS05 | Dominio internacionalizado visualmente engañoso. |
| CS06 | Formulario ficticio de credenciales sin cifrado. |
| CS07 | Formulario ficticio con señales fuertes de suplantación. |
| CS08 | Redirección hacia una página controlada de alto riesgo. |
| CS09 | Formulario sospechoso incorporado dinámicamente. |
| CS10 | Página con múltiples indicadores independientes. |

Los escenarios deberán materializarse y justificarse antes de ejecutar la evaluación formal.

La clasificación esperada deberá establecerse independientemente de los resultados del motor.

### 10.5. Configuración de evaluación

- Chrome estable.
- Perfil independiente.
- Protección general y local activadas.
- Sensibilidad equilibrada.
- Nueve indicadores activos.
- Pesos iniciales aprobados.
- Condiciones críticas activadas.
- Listas vacías durante CA2 y CA3.
- Backend y base de datos de pruebas operativos.

CA2 exige detectar al menos ocho de los diez casos sospechosos.

CA3 permite un máximo de un falso positivo entre los diez casos legítimos.

Los errores de análisis no deberán contabilizarse automáticamente como navegaciones legítimas permitidas.

Registrar resultados esperados, resultados obtenidos, indicadores, puntuaciones, acciones y evidencias.

Documentar y aprobar cualquier cambio del conjunto de evaluación o de los umbrales antes de repetir la prueba.

### 10.6. Pruebas automatizadas

Implementar pruebas del motor para indicadores, límites, puntuaciones, sensibilidad, condiciones críticas, listas, normalización, privacidad y reevaluaciones.

Implementar al menos diez pruebas unitarias reales del backend. Se propone cubrir:

1. Validación de eventos.
2. Puntuaciones inválidas.
3. Niveles de riesgo y acciones.
4. Sanitización de URL.
5. Normalización de dominios.
6. Pesos.
7. Parámetros de reglas.
8. Duplicados.
9. Revisiones.
10. Sensibilidad.
11. Métricas.
12. Exportación CSV.
13. Errores de sincronización.
14. Filtros y paginación.
15. Preferencias predeterminadas.

Las pruebas de integración deberán cubrir API, PostgreSQL, eventos, revisiones, lotes, reglas, listas, configuración, métricas y exportación.

Utilizar una instancia de PostgreSQL destinada a pruebas.

Implementar pruebas de interfaces para dashboard, historial, detalles, reglas, preferencias, listas, navegación y errores.

### 10.7. Pruebas funcionales

Comprobar:

- Instalación de la extensión.
- Análisis automático.
- Navegaciones legítimas.
- Advertencias y continuación autorizada.
- Bloqueos altos y críticos.
- Bloqueos por listas.
- Excepciones válidas.
- Prioridad de condiciones críticas.
- Activación y pausa.
- Redirecciones.
- Formularios estáticos y dinámicos.
- Funcionamiento sin backend.
- Persistencia después de reiniciar Chrome.
- Recuperación y sincronización.
- Prevención de duplicados.
- Aplicación de configuraciones remotas.
- Flujo completo desde navegación hasta consulta del evento.

### 10.8. Automatización

Adaptar GitHub Actions para ejecutar análisis estático, pruebas, compilaciones y publicación.

Propuesta inicial:

- ci.yml
- deploy-pages.yml
- release-extension.yml

Evaluar Playwright únicamente si aporta beneficios reales y es compatible con las pruebas de extensiones de Chrome.

## 11. Despliegue

### 11.1. Infraestructura

| Componente | Plataforma |
|---|---|
| Backend | Render |
| PostgreSQL | Neon |
| Dashboard | GitHub Pages |
| Repositorio | GitHub |
| Automatización | GitHub Actions |
| Distribución | GitHub Releases |

Verificar las condiciones vigentes de los planes gratuitos antes de desplegar.

No contratar servicios de pago sin autorización.

### 11.2. PostgreSQL

Crear la base de datos `webguard`.

Configurar la conexión mediante DATABASE_URL.

Utilizar TLS según las instrucciones del proveedor.

Aplicar migraciones e inicializar reglas y preferencias.

No cargar eventos ficticios.

### 11.3. Backend

Configurar Render con el directorio `backend` y el `Dockerfile` incluido.

El contenedor aplica las migraciones de Alembic antes de iniciar Uvicorn con el puerto proporcionado por la plataforma.

Variables obligatorias en producción:

- `DATABASE_URL` con TLS.
- `CORS_ORIGINS=https://playonline-security.github.io`.
- `AUTH_REQUIRED=true`.
- `DASHBOARD_ADMIN_TOKEN`.
- `EXTENSION_INGEST_TOKEN`.
- `FORWARDED_ALLOW_IPS=*`.

El token administrativo se usa para escrituras de reglas, listas y restablecimiento. El token de ingesta se usa para eventos y sincronización. `PATCH /api/settings` acepta cualquiera de los dos.

No implementar mecanismos artificiales destinados a evadir restricciones de suspensión o inactividad.

### 11.4. Dashboard

Conservar:

https://playonline-security.github.io/webguard/

Configurar Vite con la ruta base `/webguard/`.

El workflow compila el dashboard y el prototipo, copia este último en `prototype/` y genera un `404.html` que selecciona la aplicación según el prefijo de la ruta.

Configurar la URL pública de la API mediante la variable de repositorio `WEBGUARD_API_BASE_URL`.

Mantener una estrategia compatible con la navegación directa y recarga de rutas internas en GitHub Pages.

### 11.5. Extensión

Compilar la extensión con las direcciones definitivas de la API y del centro de control.

Generar:

```text
webguard-chrome.zip
```

Distribuir mediante GitHub Releases.

La instalación se realizará descomprimiendo el archivo y utilizando la opción Cargar descomprimida de `chrome://extensions`.

### 11.6. Secuencia

1. Validar localmente los componentes.
2. Preparar Neon.
3. Desplegar FastAPI en Render.
4. Aplicar migraciones y verificar la API.
5. Publicar el dashboard.
6. Compilar la extensión.
7. Ejecutar pruebas integrales con servicios desplegados.
8. Publicar la release validada.

## 12. Documentación

El repositorio incluye:

- `README.md` con instalación, desarrollo, configuración, pruebas y publicación.
- `docs/academic/` con los documentos académicos originales.
- `docs/mvp/specification.md` con esta especificación.
- `docs/mvp/local-validation-environment.md` con el entorno local.
- `docs/mvp/manual-validation-guide.md` con el recorrido de validación manual.

La documentación de usuario y la documentación técnica de mantenimiento se elaborarán y aprobarán en una fase posterior.

Documentar resultados reales y limitaciones verificadas.

## 13. Demostración

El video deberá mostrar:

1. Propósito y alcance.
2. Extensión instalada en Chrome.
3. Navegación legítima.
4. Advertencia de riesgo medio.
5. Bloqueo alto o crítico.
6. Indicadores y motivos de intervención.
7. Dashboard e historial con eventos reales.
8. Modificación de reglas y listas con efecto en la extensión.
9. Funcionamiento sin backend y sincronización posterior.
10. Resultados de validación y limitaciones.

La duración definitiva se determinará después de conocer las restricciones de entrega.

## 14. Definición de terminado

El MVP se considerará terminado cuando las funcionalidades comprometidas hayan sido implementadas y verificadas, incluyendo:

- Extensión operativa en Chrome.
- Nueve indicadores funcionales.
- Advertencias y bloqueos efectivos.
- Configuración y listas sincronizadas.
- Protección autónoma sin conexión.
- Persistencia sin duplicados.
- API y PostgreSQL preparados para despliegue y validados localmente.
- Centro de control con información real.
- Exportación CSV funcional.
- Evaluación documentada de CA2 y CA3.
- Pruebas unitarias y de integración superadas.
- Documentación disponible.
- Release instalable.
- Flujo integral de demostración comprobado.

No declarar terminado el MVP únicamente porque se hayan creado los archivos o porque el proyecto compile.

Cualquier criterio no satisfecho deberá identificarse explícitamente.

## 15. Decisiones técnicas consolidadas

- Extensión limitada a Chrome de escritorio con Manifest V3 y WXT.
- Motor determinista de nueve indicadores, sin modelos de aprendizaje automático.
- Backend FastAPI con PostgreSQL y migraciones Alembic.
- Autenticación mediante tokens Bearer separados para administración e ingesta.
- Centro de control React con Vite y base configurable para GitHub Pages.
- Prototipo conservado en una rama huérfana y publicado bajo `/prototype/`.
- API preparada para Render y base de datos preparada para Neon.
- Despliegue público sujeto a configuración manual de secretos y variables.

Cualquier cambio que modifique el alcance, los criterios de aceptación o los comportamientos aprobados deberá presentarse para revisión antes de implementarse.
