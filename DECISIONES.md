# Decisiones de arquitectura

## ADR-001 · Registro local en SQLite (06/12/2026)
**Contexto.** Un solo usuario, datos de campo como manuscrito + fotos, sistema en el PC de GSA. Se quiere gestionar todas las inspecciones, no solo generar informes.

| Opción | Pros | Contras | Puntuación |
|---|---|---|---|
| A. Carpetas + SQLite local | Sin servidor, sin RGPD de nube, un archivo, copia simple, migrable | Sin acceso con el PC apagado; punto único de fallo | 8/10 |
| B. Supabase (nube) | Acceso desde cualquier sitio, multiusuario | Datos de clientes en la nube, coste, red, sobredimensionado para un usuario | 5/10 |
| C. Solo carpetas y JSON | Mínimo | Sin historial ni consultas ni alertas | 3/10 |

**Decisión.** A. Si eliges SQLite renuncias a acceso permanente y multiusuario, porque ahora no se necesitan y el modelo es migrable a Postgres.

**Consecuencias.**
- `datos/` y `*.sqlite` están en `.gitignore`: los datos de clientes no entran en el repo.
- La clasificación la propone el código determinista; solo cuenta si una persona la confirma con nombre y fecha.
- El plazo de 4 semanas del ámbar es `sin_verificar`.
- Hace falta copia de seguridad automática de `datos/`.
- La carpeta `supabase/` queda aparcada hasta que haya más de un usuario.

## ADR-002 · Fichas de inspección por sistema (07/12/2026)
**Contexto.** GSA aporta 20 maquetas de ficha (SYS-01..20). El esquema de instalación v2.0 solo cubre estantería convencional.

| Opción | Pros | Contras | Puntuación |
|---|---|---|---|
| A. Ficha genérica (puntos + resultado) para todos los sistemas; esquema detallado solo para SYS-01 | Cubre los 20 sistemas ya; refleja el papel de GSA; no inventa criterios | Sin geometría ni plano fuera de SYS-01 | 8/10 |
| B. Un esquema detallado por sistema | Máxima precisión | 20 esquemas sin criterios ni material real que los respalde | 3/10 |
| C. Dejar solo SYS-01 | Mínimo | Ignora lo que GSA inspecciona | 2/10 |

**Decisión.** A. Si eliges la ficha genérica renuncias a clasificación automática y a plano en los demás sistemas, porque no hay criterios verificados que los respalden.

**Consecuencias.** Resultado OK/NC/NA/NV por punto; la gravedad es texto libre hasta que GSA la defina; una ficha solo se valida con todos los puntos rellenos y con nombre y fecha; APQ/presión/gases quedan marcados fuera de las normas de estanterías.

## ADR-003 · Despliegue local de un único puesto (08/12/2026)
**Contexto.** GSA Office es una herramienta interna de oficina técnica, inicialmente utilizada por una persona y desde un único PC Windows. Se necesita acceso sencillo, continuidad entre días y control local de la documentación.

**Decisión.**
- Instalar y ejecutar la aplicación en el PC de la oficina.
- Acceso exclusivo desde ese PC mediante navegador y acceso directo; servidor enlazado solo a loopback.
- No habilitar acceso LAN, remoto ni público.
- Mantener base de datos, documentos, memoria e índices en almacenamiento persistente local.
- Usar dos destinos de copia: almacenamiento local del PC y unidad externa configurada.
- Permitir proveedores de IA remotos como conexiones salientes opcionales, sin trasladar por ello la aplicación o la biblioteca documental a la nube.

**Consecuencias.**
- No construir ahora autenticación multiusuario, SaaS, sincronización cloud ni despliegue remoto.
- La base SQLite y el repositorio de documentos deben sobrevivir a reinicios y actualizaciones de la aplicación.
- Las copias SQLite deben ser consistentes, versionadas y verificadas; la unidad externa desconectada se atenderá en el siguiente ciclo.
- La ingesta documental se realizará desde el Centro Documental de la interfaz, conservando originales y referencias a página/hoja.
- La memoria de trabajo y de proyectos se guarda en GSA Office, no en el historial del proveedor LLM.
- Los secretos de IA se guardan en el almacén seguro de Windows o equivalente, nunca en el navegador ni en SQLite en texto claro.
- La implementación se divide en fases; esta decisión no implica que el lanzador, backup o Centro Documental estén ya implementados.

## ADR-004 · Memoria y conocimiento desacoplados del proveedor (08/12/2026)
**Contexto.** El usuario debe poder continuar al día siguiente sin reconstruir el contexto ni depender de que el mismo modelo/proveedor conserve la conversación.

**Decisión.**
- Persistir mensajes, sesiones, tareas, decisiones y referencias de expediente en la base local.
- Persistir documentos originales y sus metadatos; almacenar extracción e índices como derivados regenerables.
- Empezar con búsqueda textual local; añadir búsqueda vectorial cuando las pruebas con documentación GSA demuestren valor.
- Recuperar el contexto relevante desde SQLite/índices antes de invocar el modelo.
- Mantener separados el conocimiento técnico común y los documentos propios de cada expediente.

**Consecuencias.**
- Una conversación no sustituye al expediente ni a los registros estructurados.
- Toda respuesta documental debe poder rastrearse al archivo y página/hoja de origen cuando exista evidencia.
- La IA puede resumir y proponer, pero no convertir automáticamente una afirmación no verificada en regla técnica validada.
- El sistema debe seguir permitiendo consultar y gestionar los datos locales aunque un proveedor remoto no esté disponible.
