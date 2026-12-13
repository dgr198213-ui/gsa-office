# Roadmap

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Catálogo v0.2 (24 reglas, sin verificar), herramientas deterministas, emparejado de fotos por hora, placa vs nave, prototipo de plano (DXF) y cartel de carga (PDF), conectores MCP / API local / OpenAI-compatible | Hecha |
| 1b | Generador DXF con hoja A4/A3/A2/A1, orientación automática y escala normalizada en layouts de papel (`npm run plano`) | Implementado; apertura y ploteo en AutoCAD de GSA pendientes |
| 1a | Registro local SQLite: importar inspección confirmada, clasificación determinista de hallazgos, confirmación con nombre, historial y alertas (ámbar a 4 semanas, rojos sin cerrar, ITE próxima). CLI `npm run registro` | Hecha (rama `feat/registro-local`) |
| 1 | Lector de manuscrito y croquis (cadenas de cotas con comprobación de sumas). Conjunto de casos de prueba con inspecciones reales | Falta material de GSA |
| 2 | Informe completo con plantillas Word/Excel de GSA. Plano y cartel integrados | Falta material de GSA |
| 3 | Ofertas a partir de los daños detectados (necesita tarifas y catálogo de materiales). Stock solo como consulta de un listado | Falta material de GSA |
| 4 | Base de conocimiento de consulta. Evaluar un modelo local con los casos de prueba | Después |

## Línea prioritaria: convertirlo en puesto de trabajo local persistente

Decisión aprobada el 08/12/2026: GSA Office se instalará en un único PC Windows de la oficina, accesible solo desde ese PC. Los datos se conservarán localmente y habrá copias automáticas en el PC y en una unidad externa. No se habilita acceso LAN, remoto ni SaaS. Los proveedores de IA remotos se permiten como conexiones salientes opcionales.

| Hito | Alcance | Estado |
|---|---|---|
| L0 | Decisiones de arquitectura local, memoria desacoplada del LLM y Centro Documental | Documentado |
| L1 | Directorio persistente configurable, migraciones y memoria de sesiones/tareas | Pendiente |
| L2 | Backup SQLite consistente, copia local + externa, manifiestos, retención y restauración | Pendiente |
| L3 | Lanzador Windows, acceso directo y arranque opcional con sesión | Pendiente |
| L4 | Centro Documental: carga, originales, extracción, OCR, indexación y citas | Pendiente |
| L5 | Memoria de trabajo/proyectos recuperable entre días | Pendiente |
| L6 | AI Hub libre: credenciales protegidas, proveedores intercambiables, consumo visible y límites configurables | Pendiente |

## Plano de implantación

Las capas `GSA-*` son la convención del generador mientras GSA no defina un estándar de capas; una plantilla `.dwt` podrá añadirse después, pero no es obligatoria. El pilar se representa por su centro. La fila parte de su esquina de origen y el daño se ubica en el centro del módulo cuando no hay una coordenada más precisa. No se dibuja alzado hasta definir la cota cero. Los fabricantes se representan con la misma geometría general.

Las cotas que no cierran o los datos que faltan se marcan para revisión; no se ajustan para encajar. El modelo usa milímetros a tamaño real y la hoja A4/A3/A2/A1 se resuelve en espacio papel. La escala automática elige la escala normalizada mayor que cabe; una escala forzada que no cabe se avisa. Véase ADR-005 en `DECISIONES.md`. La inspección en ezdxf pasó, pero falta la prueba en el AutoCAD instalado en GSA.

## Decisiones abiertas

- **Escala de gravedad de las fichas:** las maquetas tienen la columna "Gravedad" pero no la definen. Se guarda como texto libre hasta que GSA la fije (¿verde/ámbar/rojo, 1-3, otra?).
- **Criterios por sistema:** solo SYS-01 tiene reglas en el catálogo. Para SYS-02..13 y 19-20 hace falta el manual del fabricante o la norma aplicable; SYS-14..18 dependen de APQ y de equipos a presión (RD 656/2017, RD 809/2021).
- **UNE 58014:** la edición de 2012 está anulada desde el 09/04/2025 y la vigente es la de 2025. La Tabla 1 de `validacion.ts` sigue siendo la de 2012 y no se ha contrastado con la 2025: hace falta el texto vigente.
- **Plazo del ámbar:** el registro usa 4 semanas (NTP 852 / diagrama de EN 15635), sin verificar. Otras fuentes dicen 45 días o un mes; decide el texto de la norma.
- **Material de GSA:** se necesitan plantillas de informe Word/Excel, croquis y manuscritos reales anonimizados, documentación de fabricantes y confirmación de licencias de normas.
- **Versión de AutoCAD en el PC de GSA:** decidir entre generar DXF o manejar AutoCAD con script.
- **Quién en GSA verifica las reglas del catálogo para pasarlas a `verificada`.
- **Tolerancia de alturas** que se usa en la práctica para dar una placa por buena.

## Riesgos

- Las reglas del catálogo están sin verificar.
- La calidad de manuscritos y croquis condiciona todo.
- El PC es el punto principal de operación: mantener dos destinos de backup y probar restauración.
- Los documentos originales y los datos de clientes no deben entrar en Git.
- La memoria contextual no puede convertirse en fuente de verdad de criterios técnicos; mantener trazabilidad y validación humana.
- Falta la UNE 58013:2016 (tratamiento de elementos dañados).
- Permisos amplios en el PC: trabajar sobre carpetas de datos dedicadas, con copias y registro.

## Evaluación de modelos

La decisión de qué modelo usar (Claude u otro, incluso local) la toman los casos de prueba con inspecciones reales (`evals/`), no la intuición.
