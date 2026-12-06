# Entorno local de validación — WebGuard MVP

Este documento describe cómo levantar, usar y detener el entorno local que permite validar el MVP de WebGuard sin usar sitios reales ni credenciales reales.

El entorno incluye:

- laboratorio HTTP/HTTPS con veinte casos de prueba;
- backend FastAPI con PostgreSQL local;
- centro de control;
- extensión Chrome MV3 compilada;
- Chrome de escritorio con perfil dedicado, resolución DNS controlada y confianza limitada al certificado del laboratorio.

## 1. Requisitos

| Componente | Requisito |
|---|---|
| Sistema | Windows 10/11 con WSL2, o Linux con Chrome de escritorio |
| WSL | Ubuntu o distribución compatible con `bash`, `curl`, `openssl`, `hostname -I` y `wslpath` |
| Node.js / npm | Node 22 o superior / npm 11 o superior |
| Python | 3.12 gestionado por `uv` |
| Chrome | Chrome estable de escritorio |
| Puertos libres | `5173`, `8000`, `8787`, `8443` |
| Repositorio | Rama `main` |

No se requiere `sudo` ni modificar los hosts globales de Windows. El entorno usa un perfil de Chrome aislado y reglas de resolución pasadas por línea de comandos.

## 2. Arquitectura local

| Servicio | URL / puerto | Función |
|---|---|---|
| Laboratorio HTTP | `http://127.0.0.1:8787` | Casos HTTP y rutas auxiliares `/__frame`, `/__form` |
| Laboratorio HTTPS | `https://127.0.0.1:8443` | Casos HTTPS con certificado autofirmado del laboratorio |
| Backend | `http://127.0.0.1:8000` | API REST, health, eventos y configuración |
| Dashboard | `http://127.0.0.1:5173` | Centro de control |
| PostgreSQL | socket local en `~/.local/share/webguard/postgres` | Persistencia real del backend |
| Extensión | `apps/extension/.output/chrome-mv3` | Build MV3 que se carga en Chrome |

El laboratorio escucha en `0.0.0.0` para que Windows pueda acceder a través de la IP de WSL. Chrome recibe reglas `--host-resolver-rules` que mapean todos los dominios de prueba a la IP de WSL. No se edita el archivo `hosts` de Windows.

El certificado del laboratorio se genera automáticamente en `tests/acceptance/p6/.certs/` y cubre todos los hosts de los veinte casos, los hosts manuales y `localhost`. La confianza se limita al SPKI de ese certificado mediante `--ignore-certificate-errors-spki-list`; no se usa `--ignore-certificate-errors` global.

## 3. Preparación inicial

Desde WSL o Linux, en la raíz del repositorio:

```bash
npm install
cd backend && uv sync && cd ..
npm run build -w @webguard/extension
```

Comprobaciones rápidas:

```bash
npm run lint
npm run test -w @webguard/extension
npm run test -w @webguard/dashboard
cd backend && uv run pytest -q && cd ..
```

La extensión debe existir en `apps/extension/.output/chrome-mv3` antes de cargarla en Chrome.

## 4. Arranque y parada

### 4.1 Arranque integrado

```bash
scripts/mvp/start.sh
```

El script:

1. compila la extensión;
2. arranca el laboratorio en `8787`/`8443`;
3. arranca el backend en `8000` y aplica migraciones;
4. arranca el dashboard en `5173`;
5. calcula el SPKI del certificado en `.run/lab-spki.txt`;
6. muestra la ruta de la extensión, la IP de WSL y el comando de Chrome.

Si ya hay procesos registrados, detén primero:

```bash
scripts/mvp/stop.sh
scripts/mvp/start.sh
```

### 4.2 Estado

```bash
scripts/mvp/status.sh
```

Comprueba laboratorio, backend, dashboard, `/api/health`, el centro de control y muestra la IP de WSL y la ruta de la extensión.

### 4.3 Parada

```bash
scripts/mvp/stop.sh
```

También se puede parar por componente:

```bash
scripts/mvp/stop.sh backend
scripts/mvp/stop.sh dashboard
scripts/mvp/stop.sh lab
```

### 4.4 Reinicio de datos

```bash
scripts/mvp/reset-demo.sh
```

Restablece la base manual `webguard_manual`, vacía eventos y listas y vuelve a sembrar las nueve reglas y la configuración inicial. Antes de truncar guarda un `pg_dump` en `.run/backups/`. Funciona con el backend encendido o apagado. Si está apagado, levanta PostgreSQL temporalmente, restablece y lo detiene.

### 4.5 Separación de bases y perfiles

| Entorno | Base de datos | Perfil de Chrome | Uso |
|---|---|---|---|
| Pruebas unitarias backend | `webguard_test` | n/a | `pytest`; PostgreSQL temporal |
| Aceptación automatizada | `webguard_acceptance` | `mkdtemp` por ejecución | Pruebas de navegación; PostgreSQL temporal |
| Validación manual / grabación | `webguard_manual` | `.run/chrome-profile` | Chrome de escritorio |
| Despliegue remoto | `neondb` | n/a | `DATABASE_URL` de producción |

Los harness de aceptación comprueban `GET /api/health` y abortan si `databaseName` no es `webguard_acceptance`. Así, si el backend manual sigue ocupando el puerto `8000`, la prueba falla en vez de escribir en `webguard_manual`.

La cola de eventos vive en el perfil de Chrome. Para dejar el entorno manual con cero eventos hay que limpiar también la cola del perfil, no solo la base de datos:

```bash
scripts/mvp/stop.sh
scripts/mvp/reset-demo.sh
scripts/mvp/reset-manual-profile.sh --yes
scripts/mvp/start.sh
```

`reset-manual-profile.sh` respalda el almacenamiento de WebGuard en `.run/backups/manual-profile-*` antes de retirarlo. No borra el perfil completo ni las evidencias de aceptación.

## 5. Abrir Chrome en Windows

Sustituye `<ruta-del-repositorio>` por la ruta absoluta del repositorio en Windows:

```powershell
powershell.exe -ExecutionPolicy Bypass -File "<ruta-del-repositorio>\scripts\mvp\chrome-windows.ps1"
```

El script:

- usa un perfil dedicado en `.run/chrome-profile`;
- aplica las reglas DNS del laboratorio desde `.run/lab-config.json`;
- aplica el SPKI desde `.run/lab-spki.txt`;
- abre una única pestaña `about:blank`;
- no carga la extensión automáticamente.

Antes de continuar, verifica la salida del script:

- `Laboratorio:` debe mostrar una IPv4, por ejemplo `172.29.205.22`.
- `Reglas DNS:` debe empezar por `MAP cl01.test <IPv4>`.
- `Pestana:` debe ser `about:blank`.

Si una ejecución anterior abrió decenas de pestañas, cierra solo la instancia del perfil del laboratorio. No cierres las instancias personales de Chrome. En PowerShell:

```powershell
$profile = '<ruta-del-repositorio>\.run\chrome-profile'
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  Where-Object { $_.CommandLine -like "*$profile*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

No borres `.run/chrome-profile`: la extensión cargada se conserva. Vuelve a ejecutar `chrome-windows.ps1`. Si la extensión no aparece, cárgala de nuevo desde `chrome://extensions` con la misma ruta.

Si Chrome no está en una ruta estándar:

```powershell
powershell.exe -ExecutionPolicy Bypass -File "<ruta-del-repositorio>\scripts\mvp\chrome-windows.ps1" -ChromePath "C:\ruta\chrome.exe"
```

Si la IP de WSL no se detecta automáticamente:

```powershell
powershell.exe -ExecutionPolicy Bypass -File "<ruta-del-repositorio>\scripts\mvp\chrome-windows.ps1" -LabHost 172.29.205.22
```

La IP puede cambiar al reiniciar WSL. En ese caso vuelve a ejecutar `start.sh` y el lanzador de Chrome.

## 6. Cargar y configurar la extensión

En el Chrome lanzado con el perfil del laboratorio:

1. abre `chrome://extensions`;
2. activa **Modo de desarrollador**;
3. pulsa **Cargar descomprimida**;
4. selecciona `<ruta-del-repositorio>\apps\extension\.output\chrome-mv3`;
5. fija la extensión en la barra si quieres ver el popup;
6. comprueba que el service worker está activo.

El script de inicio genera una compilación de producción, cuyas URL predeterminadas apuntan a Render y GitHub Pages. Antes de abrir cualquier escenario del laboratorio, configura explícitamente estos valores en las opciones de la extensión:

- API: `http://localhost:8000`;
- dashboard: `http://localhost:5173`;
- protección: activada;
- token de ingesta: vacío para el backend local sin autenticación.

Guarda los cambios y verifica que `/api/health` identifica la base `webguard_manual`. No uses tokens ni servicios de producción para esta validación.

En WSL2, `localhost` de Windows suele reenviarse a WSL. Si el popup muestra la API como no disponible, comprueba `http://localhost:8000/api/health` en Windows y ajusta la URL desde la página de opciones de la extensión.

Para abrir la configuración local de la extensión:

1. pulsa el engranaje del popup; o
2. abre los detalles de la extensión en `chrome://extensions` y selecciona **Opciones de la extensión**.

Configura la URL de la API, la URL del centro de control y, si el backend exige autenticación, el token de ingesta. El token se guarda únicamente en el almacenamiento local del navegador y no se incluye en la compilación.

La API local no exige tokens con `AUTH_REQUIRED=false`. Si usas la configuración de producción, activa `AUTH_REQUIRED=true` y define `DASHBOARD_ADMIN_TOKEN` y `EXTENSION_INGEST_TOKEN`.

## 7. Flujo de validación

1. Ejecuta `scripts/mvp/start.sh`.
2. Abre Chrome con `chrome-windows.ps1`.
3. Carga la extensión una sola vez.
4. Configura las URL locales según el apartado 6 y verifica `chrome://extensions`, el popup y la base de datos local.
5. Sigue `docs/mvp/manual-validation-guide.md`.
6. Consulta los eventos en `http://localhost:5173`.
7. Al terminar, ejecuta `scripts/mvp/stop.sh`.

No uses este perfil para navegación real. No introduzcas credenciales reales. Los formularios del laboratorio son ficticios.

## 8. Rutas y hosts del laboratorio

Además de los veinte casos, el laboratorio expone rutas auxiliares:

| Ruta | Uso |
|---|---|
| `/__frame?child=<url>` | Página con iframe para probar subframes |
| `/__form?action=<ruta>&method=post` | Formulario con contraseña para probar formularios |
| `/executed` | Baliza interna del laboratorio; no es una página de validación |

Hosts manuales adicionales: `legit.test`, `url-block.test`, `warn.test`, `dom-block.test`, `dnr-blocked.test`, `critical.test`.

## 9. Solución de problemas

| Síntoma | Causa probable | Acción |
|---|---|---|
| `No respondio backend` | PostgreSQL no pudo iniciar o puerto ocupado | Revisa `.run/backend.log`; usa `scripts/mvp/stop.sh` y reintenta |
| `invalid permissions` en PostgreSQL | Datos en una ruta drvfs de Windows | El entorno usa `~/.local/share/webguard/postgres`; no apuntes `PGDATA` a una ruta drvfs |
| Procesos PostgreSQL huérfanos | Cierre abrupto del backend | `scripts/mvp/stop-postgres.py` limpia handles obsoletos; luego `scripts/mvp/stop.sh` |
| HTTPS con error de certificado | SPKI desactualizado o Chrome sin reglas | Reinicia `start.sh` y vuelve a abrir Chrome con el script |
| Decenas de pestañas y `DNS_PROBE_FINISHED_NXDOMAIN` | Argumentos sin citar o IP de WSL leída como carácter | Usa `chrome-windows.ps1`; cierra solo la instancia del perfil y relanza |
| Dominios resuelven mal | Chrome se abrió sin `--host-resolver-rules` o con una IPv4 incorrecta | Comprueba `Laboratorio:` y `Reglas DNS:` en la salida |
| La extensión no aparece | Build ausente o ruta incorrecta | `npm run build -w @webguard/extension` y carga `.output/chrome-mv3` |
| API offline en el popup | `localhost` no reenvía a WSL | Ajusta la URL de la API desde las opciones de la extensión |
| Dashboard sin eventos | Backend caído o cola pendiente | Comprueba `/api/health` y pulsa sincronizar en el popup |

Logs:

```bash
tail -f .run/lab.log
tail -f .run/backend.log
tail -f .run/dashboard.log
```

## 10. Límites conocidos

- El bloqueo heurístico evita la visualización e interacción, pero no garantiza que no exista una solicitud de red o ejecución previa.
- Firefox queda excluido de esta versión; el criterio de compatibilidad con Firefox se reporta como cumplimiento parcial.
- El entorno está pensado para validación académica y no para navegación real.
