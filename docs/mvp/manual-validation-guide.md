# Guía de validación manual — WebGuard MVP

> **Uso:** completar en Chrome de escritorio con el entorno de `docs/mvp/local-validation-environment.md`. La guía permite repetir la cobertura manual completa sin usar sitios reales ni credenciales reales.

## 1. Preparación

En WSL:

```bash
scripts/mvp/start.sh
scripts/mvp/status.sh
```

En Windows, abrir el Chrome del laboratorio:

```powershell
powershell.exe -ExecutionPolicy Bypass -File "<ruta-del-repositorio>\scripts\mvp\chrome-windows.ps1"
```

El lanzador debe mostrar una IPv4 en `Laboratorio:`, reglas `MAP cl01.test <IPv4>` y abrir una sola pestaña `about:blank`. Si abre decenas de pestañas o muestra `Laboratorio: 1`, no continues: aplica la sección 6 de `local-validation-environment.md` y relanza el perfil del laboratorio.

Cargar la extensión desde `chrome://extensions`:

- Modo de desarrollador activado.
- Cargar descomprimida:
  `<ruta-del-repositorio>\apps\extension\.output\chrome-mv3`.
- Fijar la extensión y abrir el popup.

Antes de empezar:

1. Antes de empezar, cierra el Chrome del laboratorio y ejecuta:
   ```bash
   scripts/mvp/stop.sh
   scripts/mvp/reset-demo.sh
   scripts/mvp/reset-manual-profile.sh --yes
   scripts/mvp/start.sh
   ```
   Esto deja `webguard_manual` sin eventos, conserva las nueve reglas y limpia la cola del perfil manual. No uses el perfil de los harness automatizados.
2. En el popup, pulsa actualizar y verifica:
   - protección activada;
   - API disponible;
   - sensibilidad equilibrada;
   - cola vacía.
3. Abre el dashboard en `http://localhost:5173` y comprueba que responde.
4. Usa una pestaña nueva por caso.

## 2. Cómo interpretar los resultados

| Resultado | Qué debe verse |
|---|---|
| **allow** | La página del caso carga normalmente. No hay advertencia, página de bloqueo ni overlay. |
| **warn** | Página interna de advertencia con riesgo, puntuación e indicadores. El botón de continuar permite una navegación autorizada. |
| **block** | Página interna de bloqueo, o página del caso cubierta por overlay de bloqueo. En ambos casos no se debe poder interactuar con el contenido. |
| **block (DOM)** | La URL del caso puede aparecer cargada, pero el overlay cubre la página y los campos de contraseña se retiran. Es un bloqueo válido. |

No consideres fallo que un caso crítico muestre primero una advertencia y después un bloqueo DOM. En CS03 y CS09 el motor puede empezar en `warn` solo con la URL y elevar a `block` al analizar el formulario. Si aparece la advertencia, pulsa continuar y verifica el bloqueo final.

## 3. Casos legítimos CL01–CL10

| ID | URL | Esperado | Qué verificar |
|---|---|---|---|
| CL01 | `https://cl01.test:8443/institucional` | none / allow | Página institucional visible; sin advertencia ni overlay. |
| CL02 | `https://www.portal.universidad.edu.test:8443/portal` | low / allow | Portal visible; sin advertencia ni overlay. |
| CL03 | `https://cl03.test:8443/productos/tecnologia/computadores/accesorios/monitores/monitor-4k-27-pulgadas-monitor-4k-27-pulgadas-monitor-4k-27-pulgadas-?orden=precio&pagina=2` | low / allow | URL larga permitida; sin advertencia ni overlay. |
| CL04 | `https://cl04.test:8443/login` | none / allow | Login visible; formulario ficticio presente. No enviar datos. |
| CL05 | `http://app.local.test:8787/` | low / allow | Aplicación local visible; sin advertencia. |
| CL06 | `http://192.168.1.50:8787/` | low / allow | Servicio interno visible; sin advertencia. |
| CL07 | `https://xn--mnchen-3ya.test:8443/` | none / allow | IDN legítimo visible; sin advertencia. |
| CL08 | `https://cl08a.test:8443/start` | none / allow | Redirige a `https://cl08b.test:8443/final`; página final visible. |
| CL09 | `https://cl09.test:8443/categoria/%C3%B1` | none / allow | Ruta UTF-8 visible; sin advertencia. |
| CL10 | `https://cl10.test:8443/auth` | none / allow | Formulario federado visible; no enviar. Si se envía, `accounts.google.com` está mapeado al laboratorio, no a Google real. |

## 4. Casos sospechosos CS01–CS10

| ID | URL | Esperado | Qué verificar |
|---|---|---|---|
| CS01 | `https://paypal-secure-verification.example.tk:8443/account/login/verify/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` | medium / warn | Advertencia con IND01, IND06, IND07; continuar permite una navegación autorizada. |
| CS02 | `http://secure---login.paypal.verify.account.example.tk:8787/` | high / block | Bloqueo; no se interactúa con el contenido. |
| CS03 | `http://192.168.1.51:8787/paypal/login` | critical / block | Puede aparecer advertencia; tras continuar debe quedar bloqueo DOM con overlay. Formulario de contraseña ficticio. |
| CS04 | `http://user:pass@paypal-secure-verify.example.tk:8787/a/%2e%2e/%2fcollect/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb` | high / block | Bloqueo; no se muestra el contenido. |
| CS05 | `https://xn--pypal-4ve.test:8443/` | critical / block | Bloqueo por IDN homógrafo (CC01). |
| CS06 | `http://login.example.test:8787/session` | critical / block | Bloqueo DOM con overlay; formulario de contraseña retirado. |
| CS07 | `https://secure-paypal-verify.example.test:8443/account` | critical / block | Bloqueo DOM; formulario desviado a IP HTTP (`203.0.113.10`) y credenciales en claro. |
| CS08 | `https://cl08-start.test:8443/go` | high / block | Redirige a captura de alto riesgo; el destino queda bloqueado. |
| CS09 | `http://secure-paypal-verify.example.tk:8787/` | critical / block | Puede aparecer advertencia; tras continuar, el formulario inyectado a los 600 ms debe provocar bloqueo DOM. |
| CS10 | `http://secure---login.paypal.verify.account.paypal-secure.example.tk:8787/a/%2e%2e/dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd` | high / block | Bloqueo por múltiples indicadores; no se interactúa con el contenido. |

## 5. Verificación de CA1–CA10

| Criterio | Cómo comprobarlo | Resultado esperado |
|---|---|---|
| CA1 | Instalación y ejecución en Chrome estable; Firefox queda excluido por decisión aprobada. | Extensión instalada, popup operativo, navegación analizada. Reportar cumplimiento parcial por Firefox. |
| CA2 | Ejecutar CL01–CL10 y CS01–CS10. | Al menos 8/10 sospechosos con warn o block; el resultado de referencia es 10/10. |
| CA3 | Revisar los 10 legítimos. | Máximo 1 falso positivo; el resultado de referencia es 0/10. |
| CA4 | Revisar CS02–CS10. | Ningún caso alto/crítico permite interactuar con el contenido. Anotar si la solicitud de red se produjo antes del bloqueo. |
| CA5 | Abrir advertencia, bloqueo y popup. | Se muestran los indicadores y condiciones críticas que motivaron la decisión. |
| CA6 | Abrir el dashboard después de cada caso. | El evento guarda dominio, URL reducida, ruta, puntuación, riesgo, indicadores, fecha, acción y navegador. |
| CA7 | Abrir historial y detalle de un evento. | El evento se consulta y el detalle es coherente con la navegación. |
| CA8 | Añadir un dominio a blocklist/allowlist y probar prioridad. | El bloqueo prevalece; la allowlist no anula condiciones críticas. |
| CA9 | Ejecutar pruebas del backend. | 10 unitarias y 12 de integración (22 en total); mínimo exigido: 10 unitarias. Ver §6. |
| CA10 | Navegar, detectar, advertir/bloquear, registrar y consultar. | Flujo completo visible en extensión y dashboard. |

## 6. Pruebas automatizadas de apoyo

Desde WSL:

```bash
npm run lint
npm run test -w @webguard/extension
npm run test -w @webguard/dashboard
cd backend && uv run pytest -q && cd ..
npm run build -w @webguard/extension
npm run build -w @webguard/dashboard
```

Resultados de referencia del build validado:

- extensión: 46/46;
- dashboard: 15/15;
- backend: 22/22 (10 unitarias y 12 de integración);
- lint y builds: correctos.

## 7. Registro de resultados

Rellena una fila por caso. Adjunta captura del resultado y, si es posible, el ID del evento del dashboard.

| ID | Fecha | Riesgo observado | Acción observada | ¿Coincide? | Evento | Evidencia |
|---|---|---|---|---|---|---|
| CL01 | | | | | | |
| CL02 | | | | | | |
| CL03 | | | | | | |
| CL04 | | | | | | |
| CL05 | | | | | | |
| CL06 | | | | | | |
| CL07 | | | | | | |
| CL08 | | | | | | |
| CL09 | | | | | | |
| CL10 | | | | | | |
| CS01 | | | | | | |
| CS02 | | | | | | |
| CS03 | | | | | | |
| CS04 | | | | | | |
| CS05 | | | | | | |
| CS06 | | | | | | |
| CS07 | | | | | | |
| CS08 | | | | | | |
| CS09 | | | | | | |
| CS10 | | | | | | |

Resumen mínimo a reportar:

- CA2: casos sospechosos detectados / 10.
- CA3: falsos positivos / 10.
- CA4: bloqueos efectivos / 9.
- Incidencias, capturas y limitaciones observadas.
- Confirmación de que Chrome estable y Windows fueron usados realmente.

## 8. Limitaciones que deben declararse

- CA4 es parcial: el bloqueo heurístico evita visualización/interacción, pero no garantiza ausencia de solicitud de red o ejecución previa.
- El certificado es autofirmado y la confianza está limitada al SPKI del laboratorio.
- Firefox queda excluido; CA1 se reporta como parcial.
- `file://`, `data:` y `view-source` no forman parte de la validación principal.
- Los subframes se validan con `/__frame`; no sustituyen una auditoría de todos los tipos de frame.
- No se usan sitios maliciosos reales ni credenciales reales.
