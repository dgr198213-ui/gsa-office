# Conectar GSA Oficina Técnica con OpenAI API

## Configuración local

1. Crea una clave API de proyecto en OpenAI Platform. No uses una clave de administrador.
2. Copia `.env.example` a `.env`.
3. Configura:

```dotenv
MODEL_PROVIDER=openai
MODEL_BASE_URL=https://api.openai.com/v1
MODEL_NAME=gpt-6.2-sol
MODEL_API_KEY=sk-... # solo en .env local / secretos del servidor
GSA_OPENAI_MAX_OUTPUT_TOKENS=1800
```

4. Instala dependencias y ejecuta `npm run doctor -- --probar`.
5. Ejecuta una consulta sencilla: `npm run preguntar -- "Resume qué información falta para validar una instalación"`.
6. Ejecuta `npm run evaluar:modelo`. El modelo solo se considera apto si supera los casos de seguridad del banco de evaluación.

## Modelos y selección

Los identificadores API se configuran en `MODEL_NAME`. Comprueba siempre la disponibilidad en el catálogo de tu proyecto OpenAI.

- `gpt-6.2-sol`: modelo de trabajo inicial recomendado.
- `gpt-6-luna`: tareas pequeñas y frecuentes; opción económica.
- `gpt-6.1-terra`: entradas con imágenes y análisis visual.
- `gpt-6.3-astra`: arquitectura y problemas complejos; reservar para tareas que lo justifiquen.

Precios y disponibilidad pueden cambiar: consulta https://developers.openai.com/api/docs/pricing antes de estimar presupuesto.

## Arquitectura y seguridad

- La integración oficial utiliza **Responses API** y el registro determinista de herramientas de GSA.
- Ollama y servidores compatibles conservan el adaptador Chat Completions existente.
- La clave solo se lee en servidor desde `MODEL_API_KEY`; nunca debe estar en `NEXT_PUBLIC_*`, código fuente, commits, issues o capturas.
- No se almacenan respuestas en OpenAI desde este adaptador (`store: false`).
- Cada respuesta limita la salida a 1.800 tokens por defecto y el bucle de herramientas a 4 ciclos.
- Los argumentos de las herramientas se validan en el núcleo GSA antes de ejecutarse.
- El modelo no calcula cargas ni convierte reglas pendientes en verificadas. La validación técnica sigue siendo humana.
- No desplegar públicamente `/api/chat` hasta implementar autenticación, autorización, rate limiting, límite de gasto y registro de uso. La ruta ya identifica estas tareas como pendientes.

## Trazabilidad y coste

La CLI muestra el modelo, herramientas invocadas y tokens de entrada/salida. Los resultados de `npm run evaluar:modelo` se guardan en `evals/resultados/` (no deben incluir claves API ni datos personales de clientes).

Los tokens de entrada y salida se facturan según el modelo y tarifas vigentes. Mantén alertas y límites de gasto en OpenAI Platform y revisa Usage después de cada sesión. El saldo de créditos y los límites de gasto de proyecto son conceptos distintos.
