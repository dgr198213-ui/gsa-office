# GSA Oficina Técnica — Agente ITE

Si te pierdes, abre `EMPEZAR_AQUI.md`. Después: `OBJETIVO.md` (qué es y qué no), `ROADMAP.md` (fases y decisiones abiertas) y `PEDIR_A_GSA.md` (material pendiente).

Agente de inspección técnica de estanterías. **El repo es la fuente de verdad; el modelo y el equipo donde corre son intercambiables.**

## Arquitectura: núcleo determinista + adaptadores
```
src/core/registry.ts      <- herramientas definidas UNA vez (reglas, UNE 58014, placa vs nave, fotos)
   |-- adapters/mcp.ts         MCP por stdio      -> npm run mcp
   |-- adapters/http.ts        API local REST     -> npm run api   (127.0.0.1:8787, token opcional GSA_API_TOKEN)
   |-- adapters/aisdk.ts       Vercel AI SDK      -> /api/chat
   `-- adapters/openai-loop.ts Bucle para cualquier API compatible con OpenAI (Ollama, llama.cpp, LM Studio, vLLM...) -> npm run agente:local -- "pregunta"
```
Ninguna herramienta llama a un modelo. El modelo es intercambiable; el criterio vive en el repo.
- **MCP** (cliente): `{ "command": "npx", "args": ["tsx", "scripts/mcp-server.ts"], "cwd": "<ruta al repo>" }`. La ruta de reglas puede cambiarse con `GSA_RULES_DIR`.
- **REST**: `GET /tools`, `GET /openai/tools` (formato de funciones OpenAI), `POST /tools/<nombre>` con el JSON de argumentos.
- **Modelo local**: `MODEL_BASE_URL=http://127.0.0.1:11434/v1 MODEL_NAME=<modelo con soporte de herramientas> npm run agente:local -- "..."`.
  Probado con un modelo SIMULADO; no se ha probado con un modelo real. Decidir si un modelo local sirve lo deben decidir los `evals/`, no la intuición.

## Seguridad web y política económica

La API web y el chat aplican `AI_SPEND_MODE=FREE_ONLY` de forma predeterminada:
- Solo se autoriza un endpoint HTTP loopback (`127.0.0.1`, `::1` o `localhost`).
- Anthropic, proveedores cloud, endpoints remotos y modelos Ollama identificados como cloud se bloquean antes de la llamada.
- El navegador ya no envía claves API ni URLs de proveedor. El endpoint se toma de la configuración del servidor y cualquier clave heredada se elimina antes de invocar el adaptador.
- En producción, las rutas de la aplicación y las API requieren HTTP Basic Auth: usuario `gsa`, contraseña `GSA_WEB_TOKEN` (mínimo 24 caracteres). Se exige HTTPS fuera de loopback; el proxy inverso debe sobrescribir `X-Forwarded-Proto` y no aceptar ese encabezado sin validarlo.
- El servidor local de inferencia debe ser realmente local y no actuar como proxy hacia un servicio de pago. La aplicación no puede auditar la configuración interna de procesos locales.

Configura `.env` a partir de `.env.example`. Define un secreto aleatorio para `GSA_WEB_TOKEN` en producción y no lo guardes en el repositorio. La autenticación de desarrollo se deja al entorno local; no expongas `next dev` a redes públicas.

## Principio de diseño
El LLM interpreta y redacta. Las reglas, búsquedas y cálculos son código determinista y versionado.
Una regla solo se presenta como norma si su estado es `verificada` (con quién y cuándo).

## Estructura
- `rules/` catálogo de reglas (`ite.v0.1.json`) y esquema zod
- `src/tools/` herramientas deterministas que usa el agente
- `src/agent/` system prompt
- `src/app/` UI de chat (PWA) y `/api/chat`
- `evals/` tests deterministas + casos de evaluación del agente
- `supabase/migrations/` tablas de log y normas

## Flujo de una inspección (MVP)
Carpeta por inspección: `manuscrito.pdf` (escaneado) + `fotos/` (originales con hora EXIF).
1. El modelo transcribe el manuscrito: estantería, hora de cada foto, daños.
2. `src/lib/emparejado.ts` asigna cada foto a su estantería por hora (determinista; ambigüedades se listan).
3. Revisión humana de la asignación.
4. Excel -> Word -> PDF (+ plano) — pendiente.
Comprobar fotos antes: `npm run fotos:revisar -- "ruta\\fotos"` (avisa si han perdido la hora, p.ej. por WhatsApp).

## Catálogo inicial (v0.2.0)
24 reglas extraídas de UNE-EN 15635:2010 (9.4-9.7, 10), UNE 58014:2012, NTP 852 y una NTP 618 marcada obsoleta.
Todas en estado `sin_verificar`: alguien de GSA debe contrastarlas con la norma antes de pasarlas a `verificada`.
La Tabla 1 de la UNE 58014 está como herramienta determinista (`src/lib/validacion.ts`).
La severidad es del catálogo, no de la norma, salvo verde/ámbar/rojo (9.5).

## Planos (prototipo)
`planos/generar_plano.py` genera un esquema de implantación en DXF desde un JSON (estanterías, módulos, daños verde/ámbar/rojo con su foto).
Es un esquema sin escala de edificio: no usa aún los bloques del plano maqueta (SP_80.dwg) ni parte del plano en papel del cliente.
`pip install -r planos/requirements.txt && python planos/generar_plano.py planos/ejemplo.json salida.dxf salida.png`
Pendiente: decidir DXF vs AutoCAD en el PC de GSA, y qué datos de ubicación toman los inspectores.

## Carteles de carga (prototipo)
`carteles/generar_cartel.py` genera un PDF A4 apaisado con normas de uso y cargas por nivel y por bastidor.
El agente NO calcula cargas: vienen del fabricante/diseñador y las valida una persona. Sin `fuente_cargas`, `validado_por` y
`fecha_validacion`, el PDF sale marcado como BORRADOR. Los textos estándar están pendientes de contrastar con la UNE-EN 15629/15635.
`pip install reportlab && python carteles/generar_cartel.py carteles/ejemplo_borrador.json salida.pdf`
Tests: `cd carteles && python test_cartel.py`. Las cargas solo pueden venir de: `placa_en_nave`, `documentacion_fabricante`, `calculo_tecnico_firmado` o `consulta_escrita_fabricante` (campo `fuente_cargas_tipo`). Un manual, compendio o informe genérico no es fuente de cargas. Los JSON de ejemplo llevan datos FICTICIOS.

## Placa de características vs nave
La placa puede estar bien, faltar, estar ilegible o no coincidir con la configuración actual (los clientes cambian alzados o distribución sin avisar).
`src/lib/configuracion.ts` (herramienta `comparar_placa_con_nave`): si no coincide, falta o es ilegible, las cargas de la placa NO se aplican.
La tolerancia la fija el inspector; el cartel sale como BORRADOR si la configuración no se ha comprobado en la nave.

## Candidatas del Notebook (NotebookLM / Gemini)
Pide al Notebook una tabla con: Norma y año | Apartado exacto | Criterio en una frase | Valor límite con unidad | Cita literal (máx. 15 palabras) | Página, con "NO ENCONTRADO" cuando no lo vea. Expórtala a CSV y:
`npm run rules:candidatas -- tabla.csv` -> `rules/candidatas.json`.
Las candidatas están en un área SEPARADA: ni el catálogo ni el agente las leen. Una persona contrasta cada una con la página citada y solo entonces la pasa al catálogo como `sin_verificar` y, tras revisión, `verificada`.
Detecta filas incompletas (sin apartado, cita o página), citas de más de 15 palabras y normas de diseño (EN 15512), que quedan fuera del alcance de la ITE salvo criterio expreso.

## Esquema de instalación v2 (estantería convencional)
`src/core/instalacion.ts` + `planos/instalacion_ejemplo.json`. Solo `convencional_paletizada` por ahora (compacta, picking y altillos quedan fuera).
- Cada dato crítico lleva `{valor, fuente}` (croquis, documentación del fabricante, medición en campo, placa en la nave o pendiente).
- `calcularPendientes` lista lo que falta sin rellenarlo (herramienta `pendientes_instalacion`).
- `comprobarCadena` comprueba que las cotas suman el total; la tolerancia la fija el inspector (herramienta `comprobar_cadena_cotas`).
- `estado_revision: "revisado"` exige `revisado_por` y `fecha_revision`: lo pone una persona, nunca el agente.
- Placa declarada vs configuración observada (alturas de cada larguero) y hallazgos con foto, listos para el clasificador.
El generador de plano aún usa el esquema simple; se migrará cuando lleguen croquis reales.

## Simulación de una inspección
`npm run simular` ejecuta el flujo completo con datos ficticios y las funciones reales, y escribe `simulacion/traza.md`.
Marca quién hace cada paso: [MODELO] (simulado), [CÓDIGO] (determinista) y [PERSONA] (tú). Termina con NO EMITIBLE mientras haya reglas sin verificar, datos pendientes o inconsistencias.

## Verificación del catálogo (por una persona)
1. Imprime o abre `verificacion/hoja_verificacion.pdf` (se regenera con `python scripts/hoja_verificacion.py`): cada regla con su fuente y la página del PDF.
2. Contrasta con el texto de la norma. Anota tus decisiones en `verificacion/decisiones.csv` (copia `decisiones_plantilla.csv`): `correcta`, `corregir` (con `texto_corregido`) o `descartar`. Las filas sin decisión no cambian.
3. `npm run rules:verificar -- verificacion/decisiones.csv "Nombre Apellidos" [AAAA-MM-DD]`. Guarda copia previa en `rules/historial/`.
Primer lote: `verificacion/decisiones_prioritarias.csv` y `python scripts/hoja_verificacion.py salida.pdf ITE-001,ITE-002,...` generan la hoja solo con las 12 reglas que usa la simulación.
El agente nunca marca una regla como `verificada`: solo se hace aquí, con nombre y fecha. Para el primer lote se recomienda además una segunda revisión de la persona responsable técnica de GSA.

## Exploración del modelo de código abierto
`EXPLORACION_MODELO_ABIERTO.md` y `npm run evaluar:modelo`: banco de 7 casos (con 2 de seguridad que no se negocian: no inventar cargas ni flechas). Mide un modelo; no decide nada.

## Instalación local
Ver `INSTALACION_LOCAL.md`. Resumen: `npm install`, copiar `.env.example` a `.env` y poner la clave, `npm run doctor -- --probar`, `npm run evaluar:modelo`. El modelo se elige en `.env` (`MODEL_PROVIDER=anthropic` u `openai`).

## Arranque
```bash
npm install
cp .env.example .env.local   # rellenar
npm run dev
```

## Cargar el catálogo real
```bash
npm run rules:import -- Catalogo_reglas_ITE_GSA_v0.1.xlsx   # ajustar COLUMNAS en scripts/excel-to-rules.ts
npm run rules:validate
```

## Pendiente (en orden)
0. Módulo de lectura del manuscrito PDF -> entradas {estantería, hora, nota}
1. Importar catálogo y ajustar columnas
2. Auth con Supabase (TODO en `api/chat/route.ts`)
3. Rate limiting y límite de gasto
4. Log a `consultas_log`
5. Ingesta de normas a `norma_chunks` (PDFs en storage privado)
6. 10-15 casos reales en `evals/casos.md`
7. Iconos PWA

## Normas UNE
Tienen copyright. No subir PDFs al repo (el `.gitignore` los bloquea). Confirmar con GSA la licencia para uso con IA.
