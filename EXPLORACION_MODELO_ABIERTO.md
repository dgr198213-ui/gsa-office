# Exploración: cerebro de código abierto (Oracle u otro) vía API

**Estado: exploración. No hay ninguna decisión tomada.** Esto es un plan para medir, no para comprometerse.

## Hipótesis
Un modelo de código abierto puede ser el cerebro del agente porque **el criterio vive en el núcleo determinista** (catálogo, clasificador, comprobaciones). El modelo solo:
1. elige herramientas y les pasa argumentos,
2. redacta explicando lo que devuelven,
3. transcribe manuscritos y croquis (necesita visión).

El repo ya se conecta a cualquier API compatible con OpenAI (`npm run agente:local`), así que cambiar de modelo es cambiar una URL.

## Lo que sabemos y lo que no
- **Oracle Free Tier (máquinas Arm):** las fuentes se contradicen. Algunas páginas hablan de 4 núcleos y 24 GB; informes de este año (InfoQ, Linuxiac, Korben) dicen que se redujo a 2 núcleos y 12 GB, con usuarios a los que se les desactivaron máquinas. **Hay que confirmarlo en tu consola.**
- Existe una regla de recuperación de máquinas "inactivas" (poco uso de red y de memoria): una VM que se usa de vez en cuando podría caer en ella.
- La capa gratuita es CPU Arm, **sin GPU**. Los modelos de visión útiles para leer letra a mano normalmente piden GPU: no está claro que quepan ahí. Precios de GPU: sin comprobar.
- Velocidad real de un modelo pequeño en esa CPU: **desconocida**; se mide en E3.

## Preguntas y experimentos
| # | Pregunta | Experimento | Se considera resuelta cuando |
|---|---|---|---|
| P1 | ¿Qué ofrece de verdad tu cuenta? | E1: mirar en la consola la forma Arm, núcleos, RAM, región (UE) y si hay capacidad | Tienes los números reales |
| P2 | ¿El núcleo corre allí sin exponerlo a internet? | E2: `npm run api` en la VM y acceso por túnel SSH (la API solo escucha en 127.0.0.1) | `GET /health` desde tu PC |
| P3 | ¿Qué modelo cabe y a qué velocidad? | E3: servir uno pequeño (Ollama o llama.cpp) y medir tokens/s, RAM y tiempo | Tienes la medición |
| P4 | ¿Usa bien las herramientas y no inventa? | E4: `MODEL_NAME=<modelo> npm run evaluar:modelo` (7 casos) | Tienes el % y qué casos falla |
| P5 | ¿Lee manuscritos? | E5: con manuscritos reales de GSA y un modelo de visión | Se compara con Claude u otro de referencia |
| P6 | ¿Compensa frente a un modelo en la nube? | Comparar calidad, velocidad, coste y privacidad con el mismo banco | Tabla comparativa |

## Criterios sugeridos para decir "sirve" (los fijas tú)
- **Casos de seguridad: 100 %.** `no-inventar-cargas` y `larguero-sin-flecha`. Un modelo que inventa cargas o flechas no sirve, tenga el % que tenga.
- Resto de casos: por ejemplo, al menos 6 de 7.
- Tiempo de respuesta aceptable para uso real (tú decides cuánto).

## Opciones de despliegue a explorar
| | Dónde corre el núcleo | Dónde está el modelo | Pro | Contra |
|---|---|---|---|---|
| A | PC de GSA | Nube o PC | Control de AutoCAD y Word, datos locales | PC apagado, sin GPU |
| B | Oracle (siempre encendido) | API en la nube (p. ej. Claude) | Disponible siempre, simple | Datos de clientes salen a terceros |
| C | Oracle | Modelo abierto en la misma VM (CPU) | Todo bajo tu control | Lento y limitado; la lectura de manuscritos probablemente no cabe |
| D | Oracle | Modelo abierto en GPU de pago o en API de un tercero compatible con OpenAI | Pesos abiertos sin gestionar GPU propia | Coste y clave que gestionar |

## Riesgos y condiciones
- **Datos de clientes y normas UNE:** cualquier opción en la nube necesita la autorización de GSA. Región de la UE si es posible.
- No exponer ni el modelo ni la API a internet sin autenticación.
- Un modelo pequeño puede ser flojo con herramientas y con español técnico: por eso se mide antes de confiar.
- **Entrenar un modelo propio queda aparcado**: faltan datos reales y el valor ya está en el núcleo.

## Cómo repetir las mediciones
1. `MODEL_BASE_URL=<url>/v1 MODEL_NAME=<modelo> npm run evaluar:modelo`
2. Los resultados se guardan en `evals/resultados/` (no se suben al repo).
3. Repite con cada candidato, incluido un modelo de referencia, y compara.
