# Cuándo está "al 100%" y se valora migrar

La fase local termina cuando se cumplen **todos** estos criterios. Hasta entonces no se migra a ningún servicio.

| # | Criterio | Cómo se comprueba |
|---|---|---|
| 1 | Las 12 reglas prioritarias están verificadas por una persona (idealmente con segunda revisión) | `npm run doctor` muestra verificadas |
| 2 | El modelo elegido pasa el banco de casos: **100 % en los 2 de seguridad** y al menos 6 de 7 en total | `npm run evaluar:modelo` |
| 3 | El lector de manuscritos y croquis transcribe correctamente un conjunto de **inspecciones reales** (lo defines tú: por ejemplo 5) | Comparación con la lectura humana, campo a campo |
| 4 | Esas inspecciones se procesan de principio a fin y las confirma una persona | Informe en Word, Excel y PDF con plantillas de GSA |
| 5 | El resultado coincide con lo que habría emitido un inspector, o las diferencias están explicadas | Revisión por ti y, mejor, por otra persona de GSA |
| 6 | Se sabe cuánto cuesta cada inspección en tokens | Tokens que muestra `evaluar:modelo` y `preguntar` |
| 7 | Hay copia de seguridad y registro de quién confirmó qué | Por definir en la fase de informe |
| 8 | GSA autoriza por escrito qué datos pueden salir a servicios externos | Pregunta pendiente en `PEDIR_A_GSA.md` |

## Antes de migrar, decidir
- **Qué servicio:** ver `EXPLORACION_MODELO_ABIERTO.md` (Railway, VPS en la UE, Oracle u otro).
- **Coste aceptable:** con el criterio 6 se calcula el gasto por inspección y al mes. "No abusivo" se mide contra el tiempo que ahorra cada informe.
- **Qué se queda en local:** el PC de GSA seguiría para terminar en AutoCAD o Word, si se quiere.
