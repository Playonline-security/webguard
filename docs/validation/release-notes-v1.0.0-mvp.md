# Notas de la versión `v1.0.0-mvp`

**Fecha:** 5 de diciembre de 2026  
**Producto:** WebGuard MVP académico  
**Versión de la extensión:** `1.0.0`  
**Versión de la entrega:** `1.0.0-mvp`

## Resumen

`v1.0.0-mvp` cierra documentalmente el MVP de WebGuard: extensión de Chrome, API, base de datos PostgreSQL y centro de control. Incluye los manuales de usuario y técnico, la validación final consolidada y el paquete distribuible de la extensión.

La entrega incorpora los valores predeterminados de producción, comentarios técnicos selectivos y documentación de instalación, operación y mantenimiento. No modifica la lógica del motor de detección respecto de P8.

## Componentes incluidos

| Componente | Estado |
| --- | --- |
| Extensión Chrome MV3 | Compilada y empaquetada |
| API FastAPI | Desplegada y verificada en modo lectura |
| PostgreSQL | Operativo en la instancia desplegada |
| Centro de control React | Publicado en GitHub Pages |
| Prototipo visual | Publicado en GitHub Pages |
| Manual de usuario | Incluido |
| Manual técnico | Incluido |
| Validación final | Incluida |

## Documentación

- [Manual de usuario](../manuals/manual-usuario.md)
- [Manual técnico](../manuals/manual-tecnico.md)
- [Validación final](final-validation.md)
- [Especificación del MVP](../mvp/specification.md)

## Validación de referencia

| Aspecto | Resultado |
| --- | --- |
| Escenarios de aceptación | 20/20 |
| CA2 | 10/10 |
| CA3 | 0/10 falsos positivos |
| CA4 | 9/9 |
| CA5 | 10/10 |
| CA6 | 20/20 |
| CA9 | 22 backend, 46 motor, 15 dashboard |
| CA1 | Parcial por exclusión de Firefox |
| Build de extensión | Correcto, 18 archivos, 526 435 bytes |

La evidencia P8 de 183 registros se usa para validar la presentación del centro de control. No se usa como métrica de eficacia ni como actividad real de usuarios. La matriz de aceptación se ejecutó sobre la versión funcional `0.2.0`; la versión `1.0.0` unifica el versionado sin cambios de lógica.

## Paquete

| Elemento | Valor |
| --- | --- |
| Archivo | `WebGuard-MVP-1.0.0-chrome.zip` |
| Tamaño | 246 799 bytes |
| SHA-256 | `059c1922d9125990ba6f2754ec078c009f2feb0def91f78d54973e490edaf3a6` |
| Formato | ZIP con `manifest.json` en la raíz |

## Instalación

1. Descomprimir `WebGuard-MVP-1.0.0-chrome.zip`.
2. Abrir `chrome://extensions`.
3. Activar **Modo de desarrollador**.
4. Pulsar **Cargar descomprimida** y seleccionar la carpeta que contiene `manifest.json`.
5. Fijar WebGuard en la barra de herramientas y comprobar el estado en el popup.
6. Si se dispone de autorización para sincronizar eventos, configurar el token de ingesta desde las opciones. La protección local no requiere token.

La compilación de producción usa por defecto `https://webguard-api-hw8o.onrender.com` y `https://playonline-security.github.io/webguard/`; el modo de desarrollo conserva `http://localhost:8000` y `http://localhost:5173`. Las URL siguen siendo editables desde la página de opciones.

## Cambios del cierre documental

- Manual de usuario con instalación, configuración, estados del popup, advertencia, bloqueo, centro de control, reglas, listas e informe.
- Manual técnico con arquitectura, modelo de datos, endpoints, flujos, despliegue, build, pruebas y limitaciones.
- Diagramas Mermaid de arquitectura, evaluación, autorización y recuperación sin API.
- Capturas de referencia de popup, advertencia, bloqueo, dashboard y detalle.
- Validación final consolidada con resultados P7, evidencia P8 y comprobación de la API desplegada.
- Actualización del README principal y del índice de documentación.
- Paquete distribuible de la extensión con verificación de integridad.
- Configuración predeterminada de producción y comentarios técnicos en español.

## Problemas conocidos y limitaciones

- CA1 es parcial: Firefox queda fuera del alcance.
- El bloqueo DOM no impide que el documento se reciba; interviene la visualización y la interacción.
- Las preferencias de alertas y notificaciones se guardan, pero la extensión `1.0.0` no las consume.
- El catálogo TLD por defecto del código y el del backend no coinciden; en producción prevalece el catálogo remoto.
- La autorización temporal no anula condiciones críticas.
- En CS09 se observó `authorized: true` después de un bloqueo final; el backend persistió el bloqueo crítico. Es una limitación de coherencia temporal documentada.
- Los tokens son estáticos y compartidos; no hay cuentas, roles ni revocación individual.
- El rate limit es en memoria y por proceso.
- La API gratuita de Render puede tardar en responder tras inactividad.

## Distribución

La extensión se distribuye como ZIP mediante [GitHub Releases](https://github.com/Playonline-security/webguard/releases). No se contempla su publicación en Chrome Web Store. La matriz de aceptación corresponde a las pruebas previas; el paquete final cuenta con comprobaciones de compilación e integridad, sin una nueva ejecución integral de aceptación.
