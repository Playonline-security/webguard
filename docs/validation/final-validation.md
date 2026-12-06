# Validación final del MVP — WebGuard

**Versión del documento:** 1.0.0-mvp  
**Fecha:** 5 de diciembre de 2026  
**Repositorio público:** `https://github.com/Playonline-security/webguard`  
**Referencia del centro de control evaluado:** `cbc2e40eb14a330c23271cc8770775176b14a6cc`  
**Referencia funcional del paquete:** `20d2df1b9c70c3e1696ae5bf2376b715f65cd5b0` (misma lógica; renumerado a `1.0.0`)

Este informe reúne los resultados de las pruebas funcionales del MVP, las comprobaciones del entorno desplegado y la preparación del paquete distribuible. La matriz de aceptación corresponde a P7; P8 aporta evidencia complementaria de presentación del centro de control. Las comprobaciones de empaquetado no equivalen a una nueva ejecución de las pruebas de aceptación.

## 1. Resumen ejecutivo

| Aspecto | Resultado |
| --- | --- |
| Extensión, API, base de datos y centro de control | Funcionales en el alcance del MVP |
| Matriz de aceptación P7 | 20/20 escenarios correctos |
| Detección de sospechosos (CA2) | 10/10 |
| Falsos positivos (CA3) | 0/10 |
| Bloqueos de alto o crítico (CA4) | 9/9 |
| Indicadores visibles (CA5) | 10/10 |
| Persistencia (CA6) | 20/20 |
| Flujo completo (CA10) | Correcto |
| CA1 | Parcial: Chrome cumple dentro del alcance; Firefox excluido |
| Suites | 22 backend, 46 motor, 15 dashboard |
| Build de extensión | Correcto; 18 archivos, 526 435 bytes |
| API desplegada | Operativa; 183 registros consultables |
| Documentación de usuario y técnica | Completada en esta fase |

**Conclusión:** el MVP es funcional y la documentación de cierre está completa. La evidencia respalda una entrega académica y una revisión técnica, no una certificación de seguridad ni una garantía de producción.

## 2. Alcance y método

### 2.1 Alcance validado

- Extensión de Chrome 120 o superior con Manifest V3.
- Motor heurístico sobre URL y formularios.
- Advertencia, bloqueo de navegación, bloqueo DOM y reglas DNR.
- Persistencia de eventos y actualización por revisión.
- Centro de control con resumen, historial, detalle, reglas y configuración.
- Listas de dominios y prioridad de bloqueo.
- Sincronización con cola local y recuperación tras fallos de red.
- Build y empaquetado de la extensión para revisión.

### 2.2 Fuera de alcance

- Firefox.
- Chrome Web Store y firma de extensión.
- Cuentas, roles, rotación de tokens o revocación individual.
- Alta disponibilidad, escalado horizontal o soporte comercial.
- Servicios externos de reputación o inteligencia artificial.
- Pruebas de penetración o auditoría formal de seguridad.
- Evaluación de eficacia en condiciones reales de navegación.

### 2.3 Regla de uso de la evidencia

La evidencia P8 se utiliza para demostrar que el centro de control puede presentar un volumen y una variedad de datos. No se utiliza para calcular eficacia, tasas de detección ni actividad real de usuarios. Los eventos P8 son datos de presentación con fechas ajustadas; los identificadores de instalación y la distribución no representan una operación real de tres días.

## 3. Matriz de aceptación

La matriz conserva los diez criterios definidos en la formulación académica y recoge los resultados reportados de P7. La revisión inicial PC2 presentó observaciones que motivaron correcciones posteriores; su estado inicial no debe confundirse con el cierre posterior de esa revisión. Los resultados corresponden al entorno controlado y a las versiones evaluadas, no a una nueva ejecución sobre el paquete distribuible. La matriz se ejecutó sobre la versión funcional `0.2.0`; la versión `1.0.0` unifica el versionado sin cambios de lógica.

| Criterio | Exigencia | Resultado | Estado |
| --- | --- | --- | --- |
| CA1 | Instalación y ejecución en las últimas versiones de escritorio de Chrome y Firefox, sin errores críticos | Chrome cumple dentro del alcance actualizado; Firefox excluido | **Parcial** |
| CA2 | Detectar al menos el 80 % de los casos sospechosos mediante alerta o bloqueo | 10/10 | **Cumple** |
| CA3 | Alertar o bloquear como máximo el 10 % de los casos legítimos | 0/10 falsos positivos | **Cumple** |
| CA4 | Bloquear alto o crítico y mostrar mensaje | 9/9 | **Cumple** |
| CA5 | Mostrar indicadores en aviso o bloqueo | 10/10 | **Cumple** |
| CA6 | Persistir dominio, URL, ruta, score, riesgo, indicadores, fecha, acción y navegador | 20/20 | **Cumple** |
| CA7 | Consultar historial y detalle desde el centro de control | Correcto | **Cumple** |
| CA8 | Listas con prioridad; allowlist no anula crítico | 3/3 subpruebas | **Cumple** |
| CA9 | Al menos 10 pruebas unitarias backend e integración | 22 backend, 46 motor, 15 dashboard | **Cumple** |
| CA10 | Navegación, análisis, detección, registro y consulta | Flujo completo correcto | **Cumple** |

### 3.1 Detalle de CA1

- La matriz de 20 casos se ejecutó en Chromium headless.
- La instalación manual y la ejecución en Chrome estable en Windows se verificaron previamente con CL01, CS01 y CS02.
- Las comprobaciones manuales previas no se presentan como validación manual del paquete distribuible final.
- Firefox fue excluido por decisión de alcance.
- El intento automatizado con Chrome estable por CDP no activó el service worker ni el content script; no se usa como evidencia de CA1.

## 4. Resultados P7

### 4.1 Casos legítimos

| ID | Esperado | Acción inicial | Acción final | Resultado |
| --- | --- | --- | --- | --- |
| CL01 | allow | allow | allow | Correcto |
| CL02 | allow | allow | allow | Correcto |
| CL03 | allow | allow | allow | Correcto |
| CL04 | allow | allow | allow | Correcto |
| CL05 | allow | allow | allow | Correcto |
| CL06 | allow | allow | allow | Correcto |
| CL07 | allow | allow | allow | Correcto |
| CL08 | allow | allow | allow | Correcto |
| CL09 | allow | allow | allow | Correcto |
| CL10 | allow | allow | allow | Correcto |

### 4.2 Casos sospechosos

| ID | Esperado | Acción inicial | Acción final | Capa | Resultado |
| --- | --- | --- | --- | --- | --- |
| CS01 | warn | warn | warn | Aviso | Correcto |
| CS02 | block | block | block | Navegación | Correcto |
| CS03 | block | warn | block | DOM tras continuar | Correcto |
| CS04 | block | block | block | Navegación | Correcto |
| CS05 | block | block | block | DOM | Correcto |
| CS06 | block | block | block | DOM | Correcto |
| CS07 | block | block | block | DOM | Correcto |
| CS08 | block | block | block | Navegación | Correcto |
| CS09 | block | warn | block | DOM tras continuar | Correcto |
| CS10 | block | block | block | Navegación | Correcto |

### 4.3 Comprobaciones complementarias

| Comprobación | Resultado |
| --- | --- |
| Extensión cargada | Correcto |
| API en línea | Correcto |
| Modo offline con cola | `queueSize: 3` |
| Idempotencia | 26 eventos antes y 26 después, sin duplicados |
| Reinicio de extensión | Evento recuperado |
| Allowlist frente a condición crítica | Bloqueo conservado |
| Blocklist | Bloqueo aplicado |

### 4.4 Suites

| Suite | Resultado |
| --- | ---: |
| Backend PostgreSQL | 22/22 |
| Motor de detección | 46/46 |
| Dashboard Vitest/RTL | 15/15 |
| Lint | Correcto |
| Build de extensión y dashboard | Correcto |

## 5. Evidencia de presentación P8

### 5.1 Volumen y cobertura

La instancia desplegada contiene **183 registros** de eventos:

- 100 registros de la primera tanda P8.
- 83 registros adicionales de la segunda tanda.
- 20 dominios distintos.
- Fechas de presentación ajustadas entre el 3 y el 5 de diciembre de 2026.

Los datos proceden de ejecuciones controladas de laboratorio y se prepararon para comprobar la representación de métricas y gráficos. Su alcance se establece en el apartado 2.3.

### 5.2 Distribución consultada

| Métrica | Valor |
| --- | ---: |
| Total analizado | 183 |
| Permitidos | 114 |
| Advertidos | 21 |
| Bloqueados | 48 |
| Dominios únicos | 20 |
| Riesgo `none` | 62 |
| Riesgo `low` | 52 |
| Riesgo `medium` | 21 |
| Riesgo `high` | 29 |
| Riesgo `critical` | 19 |

Indicadores más frecuentes:

| Indicador | Conteo |
| --- | ---: |
| IND05 | 74 |
| IND07 | 69 |
| IND06 | 49 |
| IND01 | 38 |
| IND03 | 29 |

### 5.3 Gráficos de actividad

![Actividad de las últimas 24 horas](assets/actividad-24h.png)

*Figura 1. Actividad de presentación en la ventana de 24 horas.*

![Actividad de los últimos 7 días](assets/actividad-7d.png)

*Figura 2. Actividad de presentación en la ventana de 7 días.*

![Actividad de los últimos 30 días](assets/actividad-30d.png)

*Figura 3. Actividad de presentación en la ventana de 30 días.*

Los gráficos se generaron a partir de los datos P8 para verificar la representación del centro de control. No son una serie temporal de producción.

### 5.4 Observaciones de P8

- Una repetición de CS08 en la segunda tanda no generó un evento nuevo (`eventDelta: 0`). No afectó la carga de presentación.
- En CS09, la evaluación final quedó en `block`, `critical`, `stage: dom`, con `effectiveBlock: dom` y `authorized: true`. El backend persistió la revisión final como bloqueo crítico. La combinación de bloqueo final con autorización previa es una limitación observada de coherencia temporal; no se corrigió en el cierre documental.

## 6. Comprobación de la instancia desplegada

La comprobación se realizó en modo lectura el 5 de diciembre de 2026.

### 6.1 Salud de la API

`GET https://webguard-api-hw8o.onrender.com/api/health`

| Campo | Valor |
| --- | --- |
| Estado | Correcto |
| Base de datos | `neondb` |
| Versión observada en la validación funcional | `0.2.0-mvp-dev` |
| Versión tras la unificación de versionado | `1.0.0` |

### 6.2 Eventos y dashboard

| Consulta | Resultado |
| --- | --- |
| `GET /api/events` | 183 eventos |
| `GET /api/dashboard?period=30d` | 183 analizados, 114 permitidos, 21 advertidos, 48 bloqueados |
| Dominios únicos | 20 |
| Indicadores principales | IND05, IND07, IND06, IND01, IND03 |

La consulta confirma que la API, la base de datos y las métricas responden con los datos de presentación. No se escribieron eventos ni se modificó configuración durante la comprobación.

## 7. Build y paquete de la extensión

### 7.1 Resultado del build

| Elemento | Valor |
| --- | --- |
| Comando | `npm run build -w @webguard/extension` |
| Salida | `apps/extension/.output/chrome-mv3` |
| Archivos | 18 |
| Tamaño del directorio | 526 435 bytes |
| Paquete ZIP | `WebGuard-MVP-1.0.0-chrome.zip` (246 799 bytes) |
| SHA-256 del ZIP | `059c1922d9125990ba6f2754ec078c009f2feb0def91f78d54973e490edaf3a6` |
| Manifest | `version: 1.0.0`, `minimum_chrome_version: 120` |
| Service worker | `background.js` |
| Content script | `content-scripts/content.js` |

### 7.2 Observación de configuración

La compilación de producción usa `https://webguard-api-hw8o.onrender.com` y `https://playonline-security.github.io/webguard/` como URL por defecto; el modo de desarrollo conserva `http://localhost:8000` y `http://localhost:5173`. La página de opciones permite ajustar la API, el centro de control y el token de ingesta en el almacenamiento local.

El cambio se limita a los valores por defecto de compilación; la lógica de detección y el mecanismo de configuración en tiempo de ejecución no cambiaron.

## 8. Hallazgos y limitaciones

| Hallazgo | Impacto | Tratamiento |
| --- | --- | --- |
| CA1 parcial por exclusión de Firefox | Cobertura académica incompleta respecto del criterio original | Documentado; no se amplió el alcance |
| Bloqueo DOM no impide la recepción del documento | La solicitud de red puede haberse completado | Documentado como límite del enfoque |
| Preferencias de alertas y notificaciones no consumidas por la extensión | La interfaz permite guardarlas, pero no alteran el comportamiento en `1.0.0` | Documentado; no se corrigió en P9 |
| Compilación de producción utilizada en el laboratorio local | Una instalación nueva apunta inicialmente a los servicios desplegados | Configurar explícitamente las URL locales siguiendo la guía del entorno |
| Catálogo TLD del código y del backend no coincide | El comportamiento depende de la configuración remota | Documentado; no se modificó |
| CS09 con `authorized: true` tras bloqueo final | Posible incoherencia temporal del contexto de pestaña | Documentado como limitación observada |
| Capturas de interfaz provenientes de PC2/P7 | No son capturas nuevas de P9 | Se identifican por procedencia; no se presentan como capturas de P8 |
| Sin capturas dedicadas de offline y recuperación | La evidencia es JSON y logs | Documentado; no se fabricaron capturas |
| Tokens estáticos compartidos | Sin cuentas, roles ni revocación individual | Documentado como alcance académico |

## 9. Alcance de la entrega

La entrega comprende el código fuente, la extensión compilada, el centro de control desplegado, la documentación de usuario y técnica y las guías de reproducción del laboratorio. La integridad del paquete se identifica mediante el SHA-256 del apartado 7. La preparación final incluyó el cambio de direcciones predeterminadas de producción y comentarios explicativos en el código. Se reportaron comprobaciones satisfactorias de TypeScript, Oxlint, compilación de Python y build de la extensión, sin repetir la matriz completa de aceptación.

## 10. Reproducción de comprobaciones

```bash
# Estado del repositorio
git rev-parse HEAD
git status --short

# Build de la extensión
npm run build -w @webguard/extension

# Salud de la API desplegada
curl -fsS https://webguard-api-hw8o.onrender.com/api/health

# Eventos y dashboard
curl -fsS 'https://webguard-api-hw8o.onrender.com/api/events?page=1&pageSize=1'
curl -fsS 'https://webguard-api-hw8o.onrender.com/api/dashboard?period=30d'
```

Las consultas son de solo lectura. No ejecutes escrituras sobre la instancia desplegada sin autorización.

## 11. Conclusiones

En el entorno controlado, WebGuard alcanzó una detección del 100 % de los diez escenarios sospechosos y no generó alertas ni bloqueos en los diez escenarios legítimos. Los resultados superan los umbrales establecidos para CA2 y CA3, sin que ello permita extrapolar esas tasas a sitios reales. La matriz reporta nueve criterios cumplidos y uno parcial, debido a la exclusión de Firefox.

La evidencia de persistencia, sincronización y consulta respalda la integración de los componentes del MVP. Las limitaciones del bloqueo heurístico, la configuración y la cobertura de navegadores delimitan el alcance de la entrega académica. El paquete distribuible cuenta con comprobaciones de compilación e integridad, pero no con una nueva ejecución integral de la matriz de aceptación.

---

**Documentación relacionada**

- [Manual de usuario](../manuals/manual-usuario.md)
- [Manual técnico](../manuals/manual-tecnico.md)
- [Especificación del MVP](../mvp/specification.md)
- [Entorno local de validación](../mvp/local-validation-environment.md)
- [Guía de validación manual](../mvp/manual-validation-guide.md)
