# Arquitectura objetivo — GSA Office local

**Estado:** decisión de arquitectura aprobada; implementación por fases.  
**Ámbito:** herramienta interna de la oficina técnica de GSA, inicialmente operada por una persona y desde un único PC Windows.

## 1. Decisiones de despliegue

- La aplicación se instala y ejecuta en el PC de la oficina.
- El acceso de usuario se realiza únicamente desde ese PC, mediante navegador en `http://127.0.0.1:<puerto>` y un acceso directo de Windows.
- El servidor web debe enlazarse exclusivamente a loopback (`127.0.0.1` / `::1`). No escuchar en `0.0.0.0`, no publicar puertos en la LAN y no configurar acceso remoto.
- El arranque debe ser sencillo: acceso directo y, opcionalmente, inicio con la sesión de Windows. El usuario no debe tener que abrir PowerShell ni ejecutar varios servicios manualmente.
- La interfaz y los datos de trabajo son locales. El uso de un proveedor de IA remoto es una conexión saliente opcional y configurable; no convierte la aplicación ni su almacenamiento en un servicio cloud.
- El apagado o reinicio del PC no debe borrar conversaciones, expedientes, documentos, índices ni configuración.

## 2. Directorios persistentes

Separar el código desplegable de los datos que no deben versionarse. Objetivo de directorios bajo el perfil de Windows:

```text
%LOCALAPPDATA%\\GSA Office\\
  data\\
    gsa.sqlite
    documents\\originals\\
    documents\\extracted\\
    indexes\\
    workspace\\
  backups\\local\\
  logs\\
```

La ruta efectiva debe poder configurarse mediante variables de entorno. La migración desde el actual `datos/gsa.sqlite` debe ser explícita, con copia previa y comprobación de integridad; nunca sobrescribir ni borrar automáticamente una base existente.

Los archivos originales se conservan. Los textos extraídos, fragmentos e índices son derivados regenerables y deben mantener relación con el documento de origen mediante ID, hash SHA-256, versión y metadatos.

## 3. Persistencia y memoria

La memoria no pertenece al proveedor LLM ni a una conversación efímera. Se implementa en almacenamiento local y se recupera al abrir la aplicación.

Capas:

1. **Historial conversacional:** mensajes, fechas, sesión y referencias a expedientes/documentos.
2. **Memoria de trabajo:** tarea activa, expediente, decisiones, datos confirmados, estado y próximos pasos. Debe guardarse de forma incremental.
3. **Memoria de proyecto:** expedientes, inspecciones, observaciones, versiones, responsables, validaciones e historial.
4. **Biblioteca técnica:** documentos, metadatos, extracción, fragmentos indexados y relaciones.
5. **Configuración AI Hub:** proveedores habilitados, modelos, perfiles y preferencias; secretos fuera de SQLite en el almacén seguro de Windows.

La recuperación de contexto debe poder funcionar sin llamar a un LLM. El LLM ayuda a resumir, interpretar y redactar, pero no es la fuente de verdad ni el único lugar donde se guarda el trabajo.

## 4. Centro Documental GSA

La carga documental se realiza desde la interfaz de GSA Office. Flujo objetivo:

1. Selección o arrastre de archivos.
2. Validación de formato, tamaño y seguridad básica.
3. Conservación del original en el almacenamiento local.
4. Cálculo de hash para detectar duplicados y cambios.
5. Extracción de texto y tablas; OCR cuando el PDF sea imagen.
6. Registro de metadatos: nombre, tipo, fecha, origen, fabricante, sistema, versión y expediente asociado.
7. División en fragmentos con página/hoja de procedencia.
8. Indexación textual local (SQLite FTS5 como primera opción); índice vectorial como capacidad adicional, no requisito para el MVP.
9. Consulta con recuperación de fragmentos y referencias al documento/página.
10. Reindexación controlada cuando cambie el original o el extractor.

Formatos iniciales previstos: PDF, DOCX, XLSX, CSV, TXT, JPG y PNG. La disponibilidad real de extracción se debe indicar por formato. Los documentos escaneados requieren OCR y revisión de calidad.

La respuesta basada en documentación debe distinguir texto encontrado, inferencias y ausencia de evidencia. Siempre que sea posible, debe mostrar el archivo y la página/hoja. No inventar cargas, tolerancias ni criterios técnicos ausentes.

Los documentos normativos con copyright deben permanecer en el equipo de GSA y solo incorporarse si GSA dispone de derechos/licencia suficientes para el uso previsto. No subirlos al repositorio Git.

## 5. AI Hub y libertad de proveedores

- Adaptadores desacoplados del núcleo ITE.
- Proveedores locales y remotos configurables, sin política obligatoria FREE_ONLY ni bloqueo por marca/proveedor.
- Selección manual y enrutamiento por tarea/capacidad.
- Claves y secretos solo en servidor y, en Windows, preferentemente Windows Credential Manager/DPAPI; nunca en el navegador, repositorio o SQLite en texto claro.
- Los endpoints remotos se configuran en servidor. Validar URL, TLS y destino para evitar SSRF/exfiltración, sin prohibir servicios remotos legítimos configurados expresamente.
- Coste y consumo visibles. Umbrales y bloqueos económicos optativos, activados por el usuario; sin bloqueo predeterminado.
- Antes de enviar documentos a un proveedor externo, informar qué contenido saldrá del PC y permitir decidir según la sensibilidad del documento.

La aplicación debe seguir permitiendo trabajar con expedientes y documentación local aunque no haya conexión a Internet. Las funciones de IA remota, por su naturaleza, requerirán conexión.

## 6. Copias de seguridad y recuperación

Objetivo: dos destinos, ambos bajo control de GSA.

- **Copia local:** automática y versionada en `%LOCALAPPDATA%\\GSA Office\\backups\\local`.
- **Copia externa:** automática cuando la unidad externa configurada esté conectada. La ruta o identificador de volumen se configura explícitamente; no asumir que cualquier USB es el destino correcto.
- Ejecutar copia al cierre/arranque y mediante tarea programada diaria. Si la unidad externa no está conectada, registrar el pendiente y reintentar en la siguiente ejecución.
- Copiar de forma consistente la base SQLite usando su mecanismo de backup (no copiar a ciegas solo el archivo principal mientras está abierto). Incluir originales documentales, datos de trabajo, índices necesarios y manifiesto de copia.
- Generar manifiesto con fecha, versión de esquema, número/tamaño de archivos y hashes. Verificar la copia después de escribirla.
- Mantener varias generaciones y rotación configurable. Nunca borrar la última copia válida para reemplazarla por una copia fallida.
- Cifrar la unidad externa (por ejemplo, BitLocker) y restringir permisos de las carpetas locales. No incluir secretos API en las copias ordinarias; documentar cómo restaurar credenciales desde el almacén de Windows o volver a introducirlas.
- Probar restauración periódicamente en una ubicación temporal y ejecutar comprobación SQLite `PRAGMA integrity_check`.

Una copia no se considera válida hasta que su manifiesto y verificación terminan correctamente. La restauración debe ser un procedimiento documentado y probado.

## 7. Seguridad proporcional al uso local

- Servidor web y APIs escuchan solo en loopback.
- No habilitar acceso LAN, túneles, exposición pública ni telemetría externa por defecto.
- No aceptar claves, proveedor ni URL de endpoint arbitrarios desde el navegador.
- Secretos protegidos en el servidor; logs sin credenciales ni contenido sensible innecesario.
- Validar cargas de archivos y limitar rutas a los directorios de datos gestionados.
- Mantener protección contra SSRF en conexiones de proveedores, pero permitir destinos remotos configurados expresamente.
- La seguridad de Windows (cuenta, bloqueo de sesión, actualizaciones y cifrado de disco) forma parte del perímetro.

## 8. Fases de implementación

1. **P0 — Decisiones y perímetro local:** documentar el modelo, revisar los endpoints y fijar loopback como único acceso.
2. **P1 — Persistencia estable:** directorio de datos configurable, migraciones SQLite y recuperación de sesión/expediente.
3. **P2 — Copias:** backup SQLite consistente a destino local y externo, manifiesto, retención y restauración probada.
4. **P3 — Arranque:** lanzador Windows, acceso directo y arranque opcional con sesión.
5. **P4 — Centro Documental:** carga, originales, extracción, metadatos, búsqueda textual y citas por página.
6. **P5 — Memoria contextual:** tareas, decisiones y resúmenes persistentes vinculados a proyectos y documentos.
7. **P6 — AI Hub libre:** credenciales protegidas, proveedores intercambiables, costes visibles y controles configurables.

Cada fase debe tener pruebas automáticas y, cuando dependa de Windows, una prueba real en el PC de GSA antes de declararse terminada.

## 9. Fuera de alcance de esta decisión

- Acceso desde móvil, otros ordenadores, LAN o Internet.
- SaaS multiusuario y sincronización cloud de datos.
- Migración inmediata a Supabase/PostgreSQL.
- Ejecución obligatoria de modelos grandes en el PC.
- Activación automática de proveedores nuevos.
- Cambios en los criterios técnicos ITE por motivos de infraestructura.
