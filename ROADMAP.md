# Roadmap

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Catálogo v0.2 (24 reglas, sin verificar), herramientas deterministas, emparejado de fotos por hora, placa vs nave, prototipo de plano (DXF) y de cartel de carga (PDF), conectores MCP / API local / OpenAI-compatible | Hecha |
| 1 | Lector de manuscrito y croquis (cadenas de cotas con comprobación de sumas). Conjunto de casos de prueba con inspecciones reales | Falta material de GSA |
| 2 | Informe completo con plantillas Word/Excel de GSA. Plano y cartel integrados | Falta material de GSA |
| 3 | Ofertas a partir de los daños detectados (necesita tarifas y catálogo de materiales). Stock solo como consulta de un listado | Falta material de GSA |
| 4 | Base de conocimiento de consulta. Evaluar un modelo local con los casos de prueba | Después |

## Decisiones abiertas
- **Decidido:** primero en local, con la base determinista y un modelo por API. Se valora migrar cuando se cumplan los criterios de `CRITERIOS_MIGRACION.md`. Alternativas en `EXPLORACION_MODELO_ABIERTO.md`.
- Versión de AutoCAD en el PC de GSA: decide entre generar DXF o manejar AutoCAD con script.
- Cómo se habla con el agente desde el móvil y cómo se enciende el PC cuando hace falta.
- Quién en GSA verifica las reglas del catálogo para pasarlas a `verificada`.
- Licencia de uso de las normas UNE con IA (las copias disponibles llevan sello de otra entidad).
- Tolerancia de alturas que se usa en la práctica para dar una placa por buena.

## Riesgos
- Las reglas del catálogo están sin verificar.
- La calidad de manuscritos y croquis condiciona todo.
- Falta la UNE 58013:2016 (tratamiento de elementos dañados).
- Permisos amplios en el PC de GSA: trabajar sobre una carpeta de trabajo con copia y registro.

## Evaluación de modelos
La decisión de qué modelo usar (Claude u otro, incluso local) la toman los casos de prueba con inspecciones reales (`evals/`), no la intuición.
