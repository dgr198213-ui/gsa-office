# Simulación de una inspección (datos ficticios)
Usa las funciones reales del repo. Simulado: la lectura del manuscrito por el modelo y la hora EXIF de las fotos.

## 0. [ENTRADA] Llega la carpeta de la inspección
- manuscrito.pdf (escaneado, con croquis a mano alzada y medidas)
- fotos/ con 6 imágenes originales

## 1. [MODELO] Transcribe el manuscrito y el croquis a datos (SIMULADO)
- 4 entradas con estantería y hora: A 10:08, A 10:15, B 10:31, B 10:40
- mediciones, cotas del croquis y lo que se ve en la placa (si la hay)
- El modelo solo transcribe: no decide ningún criterio. Aquí se usan datos de ejemplo; no se ha probado con un modelo real.

## 2. [CÓDIGO] Asigna cada foto a su estantería por la hora (determinista)
- A 10:08 → IMG_0101.jpg, IMG_0102.jpg
- A 10:15 → IMG_0103.jpg (±1 min)
- B 10:31 → IMG_0104.jpg
- B 10:40 → SIN FOTO
- Fotos sin asignar: IMG_0105.jpg, IMG_0106.jpg · sin hora (¿pasaron por WhatsApp?): IMG_0106.jpg
- Ambiguas: 0

## 3. [CÓDIGO] Valida el esquema de instalación (v2, convencional)
- Válido: 2 filas, 1 pasillo, 2 cadenas de cotas.
- Cada dato crítico lleva su fuente; lo que no se sabe queda como pendiente, no se rellena.

## 4. [CÓDIGO] Comprueba las cadenas de cotas (tolerancia 20 mm, fijada por el inspector)
- X1: suma_ok
- X2: no_suma (diferencia 1800 mm) Revisar la lectura de las cotas (posible número mal leído) antes de dibujar.

## 5. [CÓDIGO] Compara la placa con lo que hay en la nave, fila a fila
- Fila A: placa ausente · cargas aplicables: NO
- Fila B: placa no_coincide · cargas aplicables: NO · Niveles: placa 4, observado 5 · UNE 58014 exige: estatica, montaje, documental, uso

## 6. [CÓDIGO] Clasifica cada hallazgo con las reglas del catálogo
- Fila A, módulo 3, nivel no indicado · ubicación PARCIAL (puntal): AMBAR · ITE-002, ITE-001, ITE-007 · foto IMG_0101.jpg
- Fila A, módulo 5, nivel no indicado · ubicación PARCIAL (larguero): DESCARGAR_CONSULTAR · ITE-009 · foto IMG_0103.jpg
- Fila A, módulo 2, nivel no indicado · ubicación PARCIAL (puntal): REQUIERE_DATO · ITE-001 · sin foto
- Fila B, módulo 2, nivel no indicado · ubicación PARCIAL (puntal): ROJO · ITE-025, ITE-001, ITE-008 · foto IMG_0104.jpg
- Fila B, módulo 4, nivel no indicado · ubicación PARCIAL (celosia): VERDE · ITE-005, ITE-001, ITE-006 · sin foto
- Fila B, módulo 1, nivel no indicado · ubicación PARCIAL (clavija): EVALUAR_CASO · ITE-013 · sin foto

## 7. [CÓDIGO] Lista lo que falta (sin rellenarlo)
- nave.altura_libre_min_mm: dato pendiente de medir o confirmar
- pasillos[PAS-01].ancho_max_equipo_o_carga_mm: dato pendiente de medir o confirmar
- fila A.serie_o_modelo: dato pendiente de medir o confirmar
- fila A.altura_total_mm: dato pendiente de medir o confirmar
- Fila A, hallazgo 1: no se indicó nivel; la ubicación vertical queda pendiente de verificar
- Fila A, hallazgo 2: no se indicó nivel; la ubicación vertical queda pendiente de verificar
- Fila A, hallazgo 3: no se indicó nivel; la ubicación vertical queda pendiente de verificar
- Fila A: identificar fabricante y serie (necesario para documentación y cargas)
- Fila A: placa ausente: sin datos de cargas; pedir documentación del fabricante o criterio de técnico competente
- fila B.serie_o_modelo: dato pendiente de medir o confirmar
- Fila B, hallazgo 1: no se indicó nivel; la ubicación vertical queda pendiente de verificar
- Fila B, hallazgo 2: no se indicó nivel; la ubicación vertical queda pendiente de verificar
- Fila B, hallazgo 3: no se indicó nivel; la ubicación vertical queda pendiente de verificar
- Fila B: comprobar la placa de características
- Fila B: comprobar clavijas seguridad

## 8. [CÓDIGO] Comprueba el estado de las reglas citadas
- 12 reglas citadas: ITE-001 (sin_verificar), ITE-002 (sin_verificar), ITE-005 (sin_verificar), ITE-006 (sin_verificar), ITE-007 (sin_verificar), ITE-008 (sin_verificar), ITE-009 (sin_verificar), ITE-013 (sin_verificar), ITE-018 (sin_verificar), ITE-022 (sin_verificar), ITE-023 (sin_verificar), ITE-025 (sin_verificar)
- 12 de 12 reglas citadas aún no están verificadas.
- Sin revisión de una persona.

## 9. [PERSONA] Lo que tendrías que confirmar o resolver antes de emitir
- Fila A: sin cargas utilizables (placa ausente).
- Fila A, módulo 2: falta un dato.
- Fila B: sin cargas utilizables (placa no_coincide).
- Fila B, módulo 1: requiere evaluación técnica.
- Fila B: hay un hallazgo de clavija ausente pero 'clavijas_seguridad' figura como 'no_comprobado'. Corregir la inconsistencia.
- Cadena X2: las cotas no suman.
- 15 datos pendientes.
- Confirmar los datos que el modelo leyó del manuscrito y la asignación de fotos (incluida la foto sin hora y la que no tiene entrada).
- Decidir los hallazgos que requieren evaluación técnica y pedir los datos que faltan.
- Aprobar (con nombre y fecha) o rechazar. Sin eso, el informe queda en BORRADOR.

## 10. [SALIDA] Resultado de la simulación
- Hallazgos: rojo 1 · descargar y consultar 1 · ámbar 1 · evaluar caso 1 · falta dato 1 · verde 1
- Estado: NO EMITIBLE — BORRADOR (7 bloqueos)
- Aún no genera Word, Excel ni PDF con estos datos: esa parte se construye con las plantillas de GSA.
