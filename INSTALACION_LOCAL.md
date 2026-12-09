# Instalación local de GSA Office

## Objetivo

GSA Office se instalará en el PC Windows de la oficina técnica. Se abrirá mediante un acceso directo y solo escuchará en el propio ordenador. Los datos de trabajo y documentos permanecerán en el equipo. Las conexiones a proveedores de IA remotos serán opcionales y salientes.

**Estado:** el repositorio contiene una aplicación Next.js y scripts de instalación/CLI. El arranque integrado, el backup automatizado, la ingesta documental y la memoria contextual completa aún requieren implementación y validación real en Windows.

## Requisitos actuales del repositorio

- Node.js 20 o superior.
- npm.
- Python 3.10 o superior solo para las funciones de plano/cartel.
- Windows PowerShell.
- Espacio suficiente para base de datos, documentos originales, índices y copias.

## Instalación de desarrollo actual

1. Clonar o descargar el repositorio en una carpeta de trabajo, por ejemplo `C:\\GSA\\gsa-office`.
2. Abrir PowerShell en esa carpeta.
3. Ejecutar `powershell -ExecutionPolicy Bypass -File scripts\\instalar-local.ps1`.
4. El script instala dependencias, crea `.env` desde `.env.example` si no existe, ejecuta tests y doctor.
5. Revisar la configuración de IA. No pegar claves en el código ni compartirlas. No se necesita una clave para las funciones deterministas y locales.
6. Para desarrollo, `npm run dev`. No publicar el servidor en la red.

## Acceso de usuario objetivo

- URL local: `http://127.0.0.1:<puerto>`.
- Solo loopback; no usar `--hostname 0.0.0.0`, IP de red ni túneles.
- Un acceso directo de Windows iniciará el servicio local y abrirá el navegador.
- El inicio automático con la sesión de Windows será opcional.
- El usuario no debe tener que gestionar terminales o varios procesos para el uso diario.

El lanzador de producción y el acceso directo aún requieren implementación y validación en Windows. El comando de desarrollo actual no equivale a una instalación de producción.

## Ubicación de datos

En Windows, la ruta predeterminada de SQLite pasa a ser:

```text
%LOCALAPPDATA%\\GSA Office\\data\\gsa.sqlite
```

La variable `GSA_DB` permite definir una ruta explícita. En entornos de desarrollo no Windows se conserva `datos/gsa.sqlite`.

El código y los datos persistentes se mantienen separados. Las bases antiguas no se borran ni se migran automáticamente: antes de migrar una base previa se debe crear una copia, verificarla y ejecutar un procedimiento explícito. No sobrescribir ni borrar automáticamente una base existente.

## Persistencia y memoria — P1

Se incorpora una capa SQLite independiente del proveedor LLM para guardar:

- Espacios de trabajo.
- Sesiones de trabajo y su estado.
- Mensajes de conversación, rol, fecha y proveedor/modelo utilizado.
- Tareas, prioridades y estado.
- Decisiones registradas.
- Valores de memoria estructurada por espacio de trabajo.

La memoria se guarda de forma incremental. Cerrar el navegador o reiniciar el PC no elimina los registros. La interfaz todavía debe conectarse a estas funciones para ofrecer recuperación de sesión de extremo a extremo; esta fase implementa la base y las operaciones de persistencia, no declara terminada la experiencia visual.

## Copias de seguridad

- Copia automática y versionada en el disco del PC.
- Segunda copia en una unidad externa seleccionada explícitamente.
- Si la unidad externa no está conectada, conservar la copia local y reintentar después.
- Usar backup consistente de SQLite, incluir documentos originales y manifiesto de hashes.
- Verificar cada copia y probar restauración periódicamente.
- Cifrar la unidad externa (por ejemplo, BitLocker).
- No incluir claves API en texto claro; se guardan en el almacén seguro de Windows y se restauran por separado.

El mecanismo automatizado de backup/restore está pendiente de implementación y prueba real en Windows.

## Centro Documental

La aplicación permitirá cargar PDF, DOCX, XLSX, CSV, TXT e imágenes. El flujo previsto conserva el original, extrae texto/tablas, realiza OCR cuando corresponda, indexa el contenido localmente y permite buscar con referencias al documento y página/hoja. No subir documentación a GitHub.

La ingesta desde la interfaz, OCR, indexación y citas documentales están pendientes de implementación.

## AI Hub

Se podrán configurar proveedores locales y remotos. Las claves se gestionarán en el servidor y el almacén seguro de Windows; nunca se devolverán al navegador. Los costes serán visibles y los límites restrictivos solo se activarán si el usuario los configura.

## Verificaciones antes del uso real

- Ejecutar tests, typecheck y build.
- Confirmar que el servidor escucha solo en loopback.
- Reiniciar Windows y comprobar acceso y persistencia.
- Cargar documentos de prueba y comprobar extracción, búsqueda y referencias.
- Desconectar la unidad externa, ejecutar backup y verificar que no falla la copia local; reconectar y comprobar el reintento.
- Restaurar una copia en una carpeta temporal y verificar integridad SQLite y apertura de documentos.
- No introducir datos reales de clientes hasta completar estas comprobaciones y acordar la licencia de uso de documentos normativos.
