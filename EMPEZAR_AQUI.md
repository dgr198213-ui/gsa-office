# Empezar aquí

**Qué es:** un agente de oficina técnica que prepara informes de inspección de estanterías (ITE) con criterios que siguen siempre las normas. El criterio vive en el código (catálogo de reglas y comprobaciones deterministas); el modelo de IA solo transcribe y redacta. Nada se emite sin confirmación de una persona.

## Dónde estamos
| Hecho | Falta |
|---|---|
| Catálogo de 25 reglas con norma, apartado y página del PDF (todas sin verificar) | Que una persona las verifique (primero las 12 prioritarias) |
| Clasificador verde/ámbar/rojo, placa contra nave, UNE 58014, cotas, pendientes | Lector de manuscritos y croquis (necesita ejemplos reales) |
| Emparejado de fotos por hora | Informe Word/Excel/PDF con las plantillas de GSA |
| Prototipos de plano (DXF) y cartel de carga (PDF) | Ofertas y stock (más adelante) |
| Conectores: MCP, API local y cualquier modelo compatible con OpenAI | Decidir dónde corre y qué cerebro usa (en exploración) |
| Simulación completa y banco de pruebas de modelos | |

## Qué hacer, en este orden
0. **Instalar en local:** `INSTALACION_LOCAL.md` (`npm run doctor -- --probar` es la primera prueba real con un modelo).
1. **Subir el repo a GitHub (privado):** `scripts/subir-a-github.ps1` (Windows) o los pasos de más abajo.
2. **Pedir material a GSA:** `PEDIR_A_GSA.md` y repartir la ficha de necesidades.
3. **Verificar las 12 reglas prioritarias:** `verificacion/` (hoja en PDF + CSV de decisiones). Tu experiencia como inspector es lo que hace falta.
4. **Cuándo migrar:** `CRITERIOS_MIGRACION.md`. Primero local; luego se valora Railway, VPS u Oracle (`EXPLORACION_MODELO_ABIERTO.md`).
5. **Cuando llegue el material:** lector de manuscritos, casos de prueba reales e informe con las plantillas.

## Mapa del repo
- `OBJETIVO.md` qué es y qué no · `ROADMAP.md` fases y decisiones abiertas
- `rules/` catálogo de reglas · `src/core/` herramientas y evaluación · `src/lib/` lógica (clasificación, UNE 58014, fotos...)
- `src/adapters/` conectores (MCP, API local, OpenAI-compatible) · `src/eval/` banco de pruebas de modelos
- `planos/` `carteles/` prototipos en Python · `simulacion/` traza de una inspección simulada
- `verificacion/` hojas y plantillas para verificar reglas · `evals/` tests

## Comandos útiles
`npm install` · `npm test` · `npm run simular` · `npm run api` · `npm run mcp` · `npm run rules:verificar` · `MODEL_NAME=<modelo> npm run evaluar:modelo`

## Subir a GitHub a mano
```
git init -b main
git add .
git commit -m "Primera versión"
gh repo create gsa-oficina-tecnica --private --source . --push
```
Antes: comprueba que no hay PDFs, normas, planos de clientes ni claves (el `.gitignore` los bloquea).
