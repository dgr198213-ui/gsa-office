# Roadmap

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Catálogo v0.2 (24 reglas, sin verificar), herramientas deterministas, emparejado de fotos por hora, placa vs nave, prototipo de plano (DXF) y de cartel de carga (PDF), conectores MCP / API local / OpenAI-compatible | Hecha |
| 1a | Registro local SQLite: importar inspección confirmada, clasificación determinista de hallazgos, confirmación con nombre, historial y alertas (ámbar a 4 semanas, rojos sin cerrar, ITE próxima). CLI `npm run registro` | Hecha (rama `feat/registro-local`) |
| 1 | Lector de manuscrito y croquis (cadenas de cotas con comprobación de sumas). Conjunto de casos de prueba con inspecciones reales | Falta material de GSA |
| 2 | Informe completo con plantillas Word/Excel de GSA. Plano y cartel integrados | Falta material de GSA |
| 3 | Ofertas a partir de los daños detectados (necesita tarifas y catálogo de materiales). Stock solo como consulta de un listado | Falta material de GSA |
| 4 | Base de conocimiento de consulta. Evaluar un modelo local con los casos de prueba | Después |

## Decisiones abiertas
- **Escala de gravedad de las fichas:** las maquetas tienen la columna "Gravedad" pero no la definen. Se guarda como texto libre hasta que GSA la fije (¿verde/ámbar/rojo, 1-3, otra?).
- **Criterios por sistema:** solo SYS-01 tiene reglas en el catálogo. Para SYS-02..13 y 19-20 hace falta el manual del fabricante o la norma aplicable; SYS-14..18 dependen de APQ y de equipos a presión (RD 656/2017, RD 809/2021).
- **UNE 58014:** la edición de 2012 está anulada desde el 09/04/2025 y la vigente es la de 2025. La Tabla 1 de `validacion.ts` sigue siendo la de 2012 y no se ha contrastado con la 2025: hace falta el texto vigente.
- **Plazo del ámbar:** el registro usa 4 semanas (NTP 852 / diagrama de EN 15635), sin verificar. Otras fuentes dicen 45 días o un mes; decide el texto de la norma.
- **Decidido:** primero en local, con la base determinista y un modelo por API. Se valora migrar cuando se cumplan los criterios de `CRITERIOS_MIGRACION.md`. Alternativas en `EXPLORACION_MODELO_ABIERTO.md`.
- Versión de AutoCAD en el PC de GSA: decide entre generar DXF o manejar AutoCAD con script.
- Cómo se habla con el agente desde el móvil y cómo se enciende el PC cuando hace falta.
- Quién en GSA verifica las reglas del catálogo para pasarlas a `verificada`.
- Licencia de uso de las normas UNE con IA (las copias disponibles llevan sello de otra entidad).
- Tolerancia de alturas que se usa en la práctica para dar una placa por buena.

## Riesgos
- Las reglas del catálogo están sin verificar.
- La calidad de manuscritos y croquis condiciona todo.
- El PC de GSA es punto único de fallo del registro: copia de seguridad automática de `datos/` (disco externo o nube cifrada).
- Falta la UNE 58013:2016 (tratamiento de elementos dañados).
- Permisos amplios en el PC de GSA: trabajar sobre una carpeta de trabajo con copia y registro.

## Evaluación de modelos
La decisión de qué modelo usar (Claude u otro, incluso local) la toman los casos de prueba con inspecciones reales (`evals/`), no la intuición.
