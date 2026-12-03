# Objetivo del agente

Agente de oficina técnica de GSA para **sacar informes de inspección técnica de estanterías (ITE) con rapidez y con criterios que siguen siempre las normativas**.

## Usuario y entorno
- Un solo usuario: Dani. No hay inspectores ni oficina como usuarios del agente.
- Corre en el PC de GSA, que se enciende solo cuando hace falta. Se le piden cosas desde el móvil.
- Modelo: Claude por ahora; el modelo es intercambiable (ver `README.md`).

## Punto de partida real
- El inspector entrega un **manuscrito escaneado en PDF** (con croquis a mano alzada y medidas) y **fotos**.
- Cada foto se identifica por la **hora de captura**, que el inspector apunta en el manuscrito (ej. "estantería 1 foto 10:08").
- Los clientes aportan datos distintos: nada del proveedor (croquis a mano), plano parcial en papel, o en muy pocos casos plano en archivo.
- Los fabricantes pueden ser cualquiera de España o Portugal, actuales o antiguos, y un mismo almacén puede mezclar varios.
- La placa de características puede estar bien, faltar o ser incorrecta (los clientes cambian alzados y distribución sin avisar).

## MVP
Manuscrito PDF + fotos → datos que Dani confirma → comprobaciones automáticas → Excel → Word → PDF con costes del comercial y un plano con estanterías y daños.

## Reglas que no se negocian
1. Un criterio normativo solo sale del catálogo, con su ID, norma, apartado y estado de verificación.
2. El agente **nunca calcula cargas**. Sin datos fiables: "sin datos". Nunca se deduce por parecido con otro sistema.
3. Si la placa no coincide con la nave, falta o es ilegible, sus cargas no se aplican.
4. Nada se emite sin confirmación de Dani (datos extraídos, asignación de fotos, criterios aplicados).
5. Ante la duda, el agente pregunta o lo deja marcado. No adivina.
6. Las normas UNE y los datos de clientes no entran en el repo.

## Brújula
Una idea entra solo si **acorta el camino de manuscrito a informe** o **hace más fiable el criterio normativo**.

Fuera de alcance por ahora: multiusuario, web pública, app para inspectores (GSA desarrolla su propia tablet), chat genérico, control de stock completo.

## Cómo se separa el conocimiento
- **Catálogo de reglas** (autoridad): cita ID y estado.
- **Base de conocimiento de consulta** (manuales, NTP, TFG): solo contexto, siempre etiquetada "referencia, no norma", con documento y página.
- **Documentos de GSA y de clientes**: plantillas y ejemplos, no conocimiento normativo.
