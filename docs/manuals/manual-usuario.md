# Manual de usuario — WebGuard MVP

**Versión del documento:** 1.0.0-mvp  
**Producto documentado:** extensión de Chrome y centro de control de WebGuard  
**Fecha:** 5 de diciembre de 2026  
**Alcance:** Chrome de escritorio 120 o superior. Firefox queda fuera de esta versión.

WebGuard es una solución académica de protección durante la navegación web. Analiza señales de riesgo en la URL y en los formularios de una página, permite el acceso, muestra una advertencia o bloquea la navegación. Los eventos de los escenarios autorizados pueden sincronizarse con la API y consultarse desde el centro de control.

> Este manual describe el comportamiento real de la versión `0.2.0` del producto, empaquetada para el cierre como `v1.0.0-mvp`. No es un producto comercial y no sustituye soluciones profesionales de seguridad.

## Contenido

1. [Qué necesitas para usar WebGuard](#1-qué-necesitas-para-usar-webguard)
2. [Instalar la extensión](#2-instalar-la-extensión)
3. [Configurar la conexión](#3-configurar-la-conexión)
4. [Interpretar el popup](#4-interpretar-el-popup)
5. [Navegación permitida, advertencia y bloqueo](#5-navegación-permitida-advertencia-y-bloqueo)
6. [Centro de control](#6-centro-de-control)
7. [Historial y detalle de eventos](#7-historial-y-detalle-de-eventos)
8. [Configuración de protección](#8-configuración-de-protección)
9. [Reglas de detección](#9-reglas-de-detección)
10. [Listas de dominios](#10-listas-de-dominios)
11. [Copiar un informe de bloqueo](#11-copiar-un-informe-de-bloqueo)
12. [Problemas frecuentes](#12-problemas-frecuentes)
13. [Privacidad, límites y alcance](#13-privacidad-límites-y-alcance)
14. [Funcionamiento sin conexión](#14-funcionamiento-sin-conexión)
15. [Actualización y desinstalación](#15-actualización-y-desinstalación)
16. [Glosario](#16-glosario)

## 1. Qué necesitas para usar WebGuard

Para utilizar la extensión necesitas:

- Un equipo de escritorio con Google Chrome 120 o superior.
- La carpeta compilada de la extensión, o el paquete ZIP preparado para el cierre del MVP.

La protección local no requiere token. La conexión permite consultar el centro de control y actualizar la configuración remota. El token de ingesta se requiere para enviar eventos autorizados a la instancia protegida; el administrativo, para gestionar su configuración.

La instancia académica publicada utiliza estos servicios:

| Servicio | URL |
| --- | --- |
| API | <https://webguard-api-hw8o.onrender.com> |
| Estado de la API | <https://webguard-api-hw8o.onrender.com/api/health> |
| Centro de control | <https://playonline-security.github.io/webguard/> |
| Prototipo visual | <https://playonline-security.github.io/webguard/prototype/> |

La API usa el plan gratuito de Render y puede tardar unos segundos en responder después de un periodo de inactividad. Los tokens no se incluyen en la documentación ni en el repositorio: se entregan por el canal privado definido por el responsable del despliegue.

## 2. Instalar la extensión

La extensión se instala en Chrome desde una carpeta desempaquetada. El paquete del cierre no se publica en Chrome Web Store ni se distribuye como extensión firmada.

1. Descarga la extensión desde [GitHub Releases](https://github.com/Playonline-security/webguard/releases/tag/v1.0.0-mvp). Descomprime el paquete `WebGuard-MVP-0.2.0-chrome.zip` en una carpeta local. Debe quedar visible un archivo `manifest.json` en la raíz de esa carpeta.
2. Abre Chrome y escribe `chrome://extensions` en la barra de direcciones.

   ![Administración de extensiones](assets/usuario/11-chrome-extensiones.png)

3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y selecciona la carpeta que contiene `manifest.json`.

   ![Modo desarrollador y carga descomprimida](assets/usuario/12-modo-desarrollador-cargar-descomprimida.png)

5. Verifica que la extensión **WebGuard MVP** aparezca activa.

   ![WebGuard instalado](assets/usuario/13-extension-instalada.png)

6. Fija el icono de WebGuard en la barra de herramientas para acceder al popup con facilidad.

Si Chrome muestra un error al cargar la carpeta, comprueba que seleccionaste la carpeta correcta y que el archivo `manifest.json` está en su raíz. La extensión requiere Chrome 120 o superior.

## 3. Configurar la conexión

La compilación distribuible incluye las direcciones de producción. No necesitas cambiarlas para comenzar a utilizar la protección local. Si administras otra instancia o dispones de autorización para sincronizar eventos, puedes ajustar la conexión:

1. Abre el popup de WebGuard y pulsa el acceso a **Ajustes**, o abre las opciones de la extensión desde `chrome://extensions`.
2. En **URL de la API**, escribe la dirección base de la API, por ejemplo `https://webguard-api-hw8o.onrender.com`.
3. En **URL del centro de control**, escribe `https://playonline-security.github.io/webguard/`.
4. Solo si dispones de autorización, introduce el token de ingesta entregado por el responsable del despliegue.
5. Pulsa **Guardar**. La extensión guarda la configuración en el almacenamiento local del navegador y solicita una comprobación remota.

![Opciones de conexión](assets/usuario/14-opciones-produccion.png)

*Opciones con las direcciones de producción. Las capturas de instalación y opciones corresponden a Chromium.*

![Popup inicial de WebGuard](assets/usuario/01-popup-inicial.png)

*Figura 1. Popup inicial después de instalar la extensión. El estado y la conectividad se actualizan al abrir el popup.*

La compilación de producción ya apunta a la API y al centro de control indicados arriba. Si usas otra instancia, puedes ajustar ambas URL desde las opciones. El token de ingesta no se compila y debe configurarse aparte. El laboratorio local conserva `http://localhost:8000` y `http://localhost:5173` en modo de desarrollo.

El token de ingesta es obligatorio únicamente para enviar eventos a una API que exige autorización. La detección local sigue disponible sin él. La cola de sincronización se limita a eventos de escenarios autorizados.

## 4. Interpretar el popup

El popup resume el estado de la pestaña activa y de la conexión con la API.

| Estado | Qué significa | Qué hacer |
| --- | --- | --- |
| Sin analizar | La pestaña aún no tiene una evaluación disponible o no es una página web. | Navega a un sitio `http` o `https` y vuelve a abrir el popup. |
| Sitio permitido | No se detectaron señales suficientes para advertir o bloquear. | Puedes continuar. La ausencia de alertas no garantiza que el sitio sea seguro. |
| Advertencia | Se detectó riesgo medio. La página requiere confirmación. | Revisa el dominio y los motivos antes de continuar. |
| Bloqueo | Se detectó riesgo alto o crítico, o una regla de bloqueo. | No continúes. Revisa el evento en el centro de control. |
| Protección pausada | La protección está desactivada. No se analizan páginas nuevas. | Reactiva la protección local desde el popup y comprueba que la protección global esté habilitada. |

### 4.1 Sitio permitido

![Popup de sitio permitido](assets/usuario/02-popup-sitio-permitido.png)

*Figura 2. Popup con una navegación permitida. La puntuación se muestra sobre el máximo posible configurado.*

El popup muestra el dominio evaluado, el protocolo, la puntuación, el nivel de riesgo y las comprobaciones aplicadas. Una puntuación de `0` con riesgo `none` indica que no se activó ningún indicador. No es una garantía de seguridad.

### 4.2 Advertencia

![Popup de advertencia](assets/usuario/03-popup-advertencia.png)

*Figura 3. Popup de riesgo medio. El usuario puede volver atrás o continuar bajo su responsabilidad.*

Cuando el resultado es `warn`, la extensión muestra una advertencia antes de permitir el acceso. El popup permite abrir la página de advertencia, revisar los motivos y decidir si continuar.

### 4.3 Bloqueo

![Popup de bloqueo](assets/usuario/04-popup-bloqueo.png)

*Figura 4. Popup de bloqueo. El botón de continuación no está disponible.*

Cuando el resultado es `block`, la navegación se interrumpe o se interviene antes de que puedas interactuar con el contenido. El popup permite abrir el centro de control para revisar el evento.

### 4.4 Protección pausada

![Popup con la protección pausada](assets/usuario/05-popup-proteccion-pausada.png)

*Figura 5. Popup con la protección pausada. La navegación continúa sin análisis.*

Si pausas la protección, WebGuard deja de analizar páginas nuevas y no muestra advertencias ni bloqueos. Los eventos ya registrados permanecen en el centro de control.

## 5. Navegación permitida, advertencia y bloqueo

WebGuard evalúa la URL al iniciar la navegación y vuelve a evaluar cuando detecta formularios en la página. La decisión final puede cambiar si el contenido analizado aporta nuevas señales.

### 5.1 Navegación permitida

La página se carga normalmente. Solo las navegaciones de escenarios autorizados pueden generar registros persistentes y sincronizarse con la API. Las navegaciones personales ordinarias se analizan localmente sin incorporarse al historial central.

### 5.2 Página de advertencia

![Página de advertencia de WebGuard](assets/usuario/06-pagina-advertencia.png)

*Figura 6. Página de advertencia con dominio, URL saneada, puntuación, motivos e indicadores.*

La página de advertencia muestra:

- El dominio y la URL evaluada, sin parámetros de consulta ni fragmento.
- La puntuación de riesgo y el máximo posible.
- El nivel de riesgo calculado por el motor local.
- Los motivos y los indicadores que activaron la advertencia.
- Las condiciones críticas, si existen.
- Las acciones **Volver atrás** y **Continuar bajo mi responsabilidad**.

La autorización es temporal y se aplica solo a esa navegación. Si el contexto cambia, WebGuard vuelve a evaluar el sitio. En una condición crítica no se ofrece una autorización que anule el bloqueo.

Recomendaciones antes de continuar:

- Comprueba que el dominio corresponde al servicio que esperas.
- No introduzcas contraseñas, datos bancarios ni información personal si no reconoces el sitio.
- Si la advertencia menciona una condición crítica, vuelve atrás.

### 5.3 Página de bloqueo

![Página de bloqueo de WebGuard](assets/usuario/07-pagina-bloqueo.png)

*Figura 7. Página de bloqueo. No existe un botón para continuar hacia el contenido.*

La página de bloqueo no ofrece continuar. Puedes volver atrás, copiar un informe o abrir el centro de control. El bloqueo puede producirse en la capa de navegación o en la capa DOM; en este último caso el documento puede haberse recibido, pero la interacción y la visualización quedan intervenidas.

## 6. Centro de control

El centro de control permite consultar la actividad, revisar eventos y administrar la configuración compartida. Las lecturas no requieren token. Las escrituras solicitan el token administrativo y lo guardan solo en la sesión del navegador.

![Resumen del centro de control](assets/usuario/08-centro-control.png)

*Figura 8. Resumen de protección con métricas, actividad y distribución de riesgo.*

El resumen muestra:

- Navegaciones analizadas en el periodo seleccionado.
- Navegaciones permitidas, advertidas y bloqueadas.
- Dominios únicos.
- Distribución por nivel de riesgo.
- Indicadores más frecuentes.
- Eventos recientes.
- Gráfico de actividad por hora o por día.

Puedes cambiar el periodo entre **24 h**, **7 días** y **30 días**. El periodo inicial es de 30 días. Las ventanas son móviles: un evento puede dejar de aparecer en el resumen sin desaparecer del historial. El resumen se calcula sobre los eventos registrados en la API. La instancia pública contiene datos de laboratorio preparados para presentación.

### 6.1 Acceso y token administrativo

Al abrir el centro de control por primera vez no se solicita token para consultar. Cuando intentas guardar un cambio de configuración, el navegador muestra un cuadro de diálogo para introducir el token administrativo. El token se conserva en `sessionStorage` y se elimina al cerrar la sesión del navegador.

Si el token es incorrecto o falta, la API devuelve un error de autorización y el cambio no se aplica. No existe un sistema de cuentas, roles o recuperación de contraseña en esta versión.

## 7. Historial y detalle de eventos

La sección **Historial** permite buscar por dominio, URL o ruta, filtrar por nivel de riesgo y por acción, ordenar los resultados y exportar un CSV con los filtros activos.

![Detalle de un evento](assets/usuario/09-detalle-evento.png)

*Figura 9. Detalle de un evento con dominio, URL saneada, puntuación, acción, decisión del usuario y navegador.*

El detalle de un evento incluye:

- Identificador y fecha del evento.
- Dominio, URL reducida y ruta.
- Puntuación y máximo posible.
- Nivel de riesgo y acción aplicada.
- Decisión del usuario: permitida, advertida o bloqueada.
- Indicadores y condiciones críticas.
- Navegador y versión de configuración.
- Número de revisión del evento.

Un mismo evento puede actualizarse si WebGuard vuelve a evaluar la navegación. La revisión más reciente reemplaza el estado anterior del mismo identificador; no se crea un evento duplicado.

## 8. Configuración de protección

La sección **Configuración** permite activar o pausar la protección y ajustar la sensibilidad. Los cambios se guardan en la API y se aplican cuando la extensión sincroniza la configuración.

### 8.1 Protección

El interruptor del centro de control modifica la protección global. La pausa del popup corresponde a la instalación local. Ambas deben estar habilitadas para que funcione la protección. Al pausarla, la extensión deja de analizar páginas nuevas y no muestra advertencias ni bloqueos. Los eventos existentes no se eliminan.

### 8.2 Sensibilidad

| Nivel | Comportamiento | Uso recomendado |
| --- | --- | --- |
| Baja | Solo advierte ante señales más fuertes. | Menos interrupciones y menor cobertura. |
| Equilibrada | Equilibrio entre protección y fricción. | Nivel recomendado para la mayoría de equipos. |
| Alta | Advierte ante señales más débiles. | Mayor protección y más interrupciones. |

La sensibilidad modifica los umbrales de puntuación. No cambia los pesos de los indicadores ni las condiciones críticas.

### 8.3 Preferencias de alertas y navegación

La interfaz incluye preferencias de alertas, notificaciones de escritorio, análisis de pestañas nuevas, estado en la barra y estadísticas locales. Estas preferencias se guardan en la API, pero la versión `0.2.0` de la extensión todavía no las consume para alterar su comportamiento. El comportamiento efectivo se controla con la protección, la sensibilidad, las reglas y las listas de dominios.

### 8.4 Restablecer configuración

El botón **Restablecer configuración** devuelve la protección, la sensibilidad y las preferencias a sus valores iniciales. No elimina eventos ni listas de dominios.

## 9. Reglas de detección

La sección **Reglas** muestra los indicadores del motor. Cada regla tiene un código, un nombre, una descripción, un peso y un estado.

| Código | Indicador | Peso inicial |
| --- | --- | ---: |
| IND01 | Longitud anómala de URL | 1 |
| IND02 | Exceso de subdominios | 1 |
| IND03 | Caracteres especiales inusuales | 2 |
| IND04 | Dirección IP en lugar de dominio | 2 |
| IND05 | Ausencia de HTTPS | 1 |
| IND06 | TLD de riesgo | 1 |
| IND07 | Palabras de suplantación | 2 |
| IND08 | Unicode sospechoso | 3 |
| IND09 | Formulario no confiable | 3 |

Puedes activar o desactivar una regla mediante su interruptor, con autorización administrativa. La interfaz muestra los pesos asignados, pero no permite editarlos. Los cambios afectan a la puntuación y a las decisiones posteriores. Las condiciones críticas no son reglas independientes: se derivan de combinaciones de indicadores y siempre producen riesgo crítico y bloqueo.

El máximo posible es la suma de los pesos de las reglas activas. Con la configuración inicial, el máximo es 16.

## 10. Listas de dominios

Las listas de dominios son excepciones persistentes que se guardan en la API y se sincronizan con la extensión.

- **Dominios permitidos (allowlist):** permiten un dominio aunque el riesgo no sea crítico. No anulan una condición crítica ni una coincidencia con la lista de bloqueos.
- **Dominios bloqueados (blocklist):** bloquean el dominio sin analizarlo. Tienen prioridad sobre la allowlist.

Puedes añadir un dominio y eliminarlo desde la sección **Configuración**. La extensión aplica las listas al sincronizar la configuración. La coincidencia se registra en el evento como `allowlist`, `blocklist` o `none`.

## 11. Copiar un informe de bloqueo

En la página de bloqueo, pulsa **Copiar informe**. WebGuard genera un informe de texto con el identificador del evento, la fecha, el dominio, la URL saneada, la puntuación, el nivel de riesgo, el tipo de bloqueo, los indicadores y las condiciones críticas.

![Confirmación de copia del informe](assets/usuario/10-informe-copiado.png)

*Figura 10. Confirmación después de copiar el informe. El texto queda disponible en el portapapeles.*

Si el navegador no permite escribir en el portapapeles, el informe se muestra en un área de texto seleccionable para copiarlo manualmente. El informe no relaja el bloqueo ni modifica el evento.

## 12. Problemas frecuentes

| Problema | Causa probable | Solución |
| --- | --- | --- |
| El popup indica que no puede conectar con la API. | URL incorrecta, API inactiva o token ausente. | Revisa la URL en Ajustes, espera a que Render despierte y comprueba el token. |
| Los eventos no aparecen en el centro de control. | Navegación fuera del laboratorio autorizado, interrupción de conexión o falta de autorización. | Comprueba el alcance de sincronización. Si el escenario está autorizado, revisa la conexión y el token. |
| Una página legítima muestra advertencia. | La heurística detectó señales compatibles con riesgo. | Revisa los indicadores y considera añadir el dominio a la allowlist si es confiable. |
| Un sitio crítico no se puede autorizar. | Las condiciones críticas siempre bloquean. | No continúes. Revisa el evento y consulta con el responsable del entorno. |
| El centro de control no guarda cambios. | Token administrativo ausente o incorrecto. | Introduce el token cuando el navegador lo solicite. |
| La extensión no aparece en Chrome. | Carpeta incorrecta o modo de desarrollador desactivado. | Vuelve a cargar la carpeta que contiene `manifest.json`. |
| La página de advertencia expiró. | El contexto temporal de la navegación ya no está disponible. | Vuelve al origen y accede de nuevo. |

## 13. Privacidad, límites y alcance

- WebGuard analiza la URL y la estructura de los formularios sin leer los valores introducidos, contraseñas ni cookies. La reducción de URL disminuye la exposición de información sensible, pero no garantiza anonimización absoluta.
- Los eventos incluyen dominio, URL saneada, ruta, puntuación, indicadores y decisión. No incluyen el contenido de los campos.
- La detección es heurística y puede producir falsos positivos y falsos negativos.
- El bloqueo evita la visualización e interacción, pero no garantiza que no exista una solicitud de red previa.
- No se utilizan servicios externos de reputación, inteligencia artificial ni análisis avanzado de tráfico.
- La autorización usa tokens estáticos compartidos. No hay cuentas, roles, rotación automática ni revocación individual.
- La extensión está dirigida a Chrome de escritorio. Firefox queda fuera de esta versión.
- El proyecto es académico y no incluye alta disponibilidad, soporte comercial ni garantías de seguridad.

## 14. Funcionamiento sin conexión

Si la API deja de responder, WebGuard continúa evaluando páginas compatibles con la última configuración válida almacenada localmente o con sus valores iniciales. Los eventos autorizados pendientes se conservan para su sincronización posterior. El centro de control requiere conexión para consultar datos actualizados.

## 15. Actualización y desinstalación

Para actualizar WebGuard, descarga el nuevo paquete desde [GitHub Releases](https://github.com/Playonline-security/webguard/releases), extrae sus archivos y sustituye el contenido de la carpeta instalada. En `chrome://extensions`, pulsa **Recargar** en la tarjeta de WebGuard y comprueba las opciones y el estado de protección.

Para desinstalarlo, abre `chrome://extensions`, localiza WebGuard y pulsa **Quitar**. Esto no elimina los registros previamente sincronizados con la API.

## 16. Glosario

| Término | Definición |
| --- | --- |
| Advertencia (`warn`) | Decisión que muestra una página intermedia y permite continuar bajo responsabilidad del usuario. |
| Allowlist | Lista de dominios considerados de confianza. |
| Blocklist | Lista de dominios bloqueados sin análisis. |
| Condición crítica | Combinación de señales que fuerza riesgo crítico y bloqueo. |
| Indicador | Señal heurística detectada en la URL o en los formularios. |
| Motor local | Componente de la extensión que calcula la puntuación y la acción. |
| Puntuación | Suma de los pesos de los indicadores activos. |
| Riesgo crítico | Nivel máximo, asociado a condiciones críticas y bloqueo. |
| Sensibilidad | Nivel que ajusta los umbrales de riesgo. |
| TLD | Dominio de nivel superior, por ejemplo `.com` o `.tk`. |

---

**Documentación relacionada**

- [Manual técnico](manual-tecnico.md)
- [Validación final del MVP](../validation/final-validation.md)
- [Especificación técnica del MVP](../mvp/specification.md)
- [Entorno local de validación](../mvp/local-validation-environment.md)
- [Guía de validación manual](../mvp/manual-validation-guide.md)
