# Instalación local

Objetivo de esta fase: que el agente funcione en tu PC, con la base determinista y un modelo de IA por API como cerebro. Sin servidores ni nube propia.

## Requisitos
- **Node.js 20 o superior** y **Python 3.10 o superior** (Python solo para plano y cartel).
- Una **clave de API** del modelo. Con Claude se crea en la consola de Anthropic. La API se factura por uso, aparte de cualquier suscripción de chat.

## Pasos
1. Descomprime el repo (o clónalo) y abre PowerShell en esa carpeta.
2. `powershell -ExecutionPolicy Bypass -File scripts\instalar-local.ps1` (o a mano: `npm install` y `pip install -r planos/requirements.txt`).
3. Edita `.env` y pega tu clave en `ANTHROPIC_API_KEY`. Ese archivo no se sube al repositorio.
4. `npm run doctor`: comprueba Node, catálogo, `.env`, modelo y Python.
5. `npm run doctor -- --probar`: hace una pregunta real al modelo (gasta unos pocos tokens) y comprueba que usa la herramienta correcta.
6. `npm run evaluar:modelo`: pasa el banco de 7 casos y guarda el resultado y los tokens gastados.
7. `npm run preguntar -- "¿Qué validaciones exige un cambio de niveles?"`.
8. `npm run simular`: recorre una inspección ficticia completa.

## Usar otro modelo
En `.env`, `MODEL_PROVIDER=openai` con `MODEL_BASE_URL` y `MODEL_NAME` (Ollama, LM Studio, llama.cpp u OpenAI). El resto no cambia.

## Qué NO está probado todavía
- Nunca se ha ejecutado contra un modelo real: los tests usan modelos simulados. El primer `doctor --probar` es la primera prueba real.
- El identificador `claude-sonnet-5-5` sale de la información disponible al escribir esto; si tu consola muestra otro, cámbialo en `.env`.
- Los scripts de PowerShell no se han podido probar en Windows.

## Seguridad
- La clave solo vive en `.env` (ignorado por git). Si se filtra, revócala y crea otra.
- No metas en el repo PDFs de normas, planos ni datos de clientes.
