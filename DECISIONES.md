# Decisiones de arquitectura

## ADR-001 · Registro local en SQLite (06/12/2026)
**Contexto.** Un solo usuario (Dani), datos de campo como manuscrito + fotos, sistema en el PC de GSA. Se quiere gestionar todas las inspecciones, no solo generar informes.

| Opción | Pros | Contras | Puntuación |
|---|---|---|---|
| A. Carpetas + SQLite local | Sin servidor, sin RGPD de nube, un archivo, copia simple, migrable | Sin acceso con el PC apagado; punto único de fallo | 8/10 |
| B. Supabase (nube) | Acceso desde cualquier sitio, multiusuario | Datos de clientes en la nube, coste, red, sobredimensionado para un usuario | 5/10 |
| C. Solo carpetas y JSON | Mínimo | Sin historial ni consultas ni alertas | 3/10 |

**Decisión.** A. Si eliges SQLite renuncias a acceso permanente y multiusuario, porque ahora no se necesitan y el modelo es migrable a Postgres.

**Consecuencias.**
- `datos/` y `*.sqlite` están en `.gitignore`: los datos de clientes no entran en el repo.
- La clasificación la propone el código determinista; solo cuenta si una persona la confirma con nombre y fecha.
- El plazo de 4 semanas del ámbar es `sin_verificar`.
- Hace falta copia de seguridad automática de `datos/`.
- La carpeta `supabase/` queda aparcada hasta que haya más de un usuario.

## ADR-002 · Fichas de inspección por sistema (07/12/2026)
**Contexto.** GSA aporta 20 maquetas de ficha (SYS-01..20). El esquema de instalación v2.0 solo cubre estantería convencional.

| Opción | Pros | Contras | Puntuación |
|---|---|---|---|
| A. Ficha genérica (puntos + resultado) para todos los sistemas; esquema detallado solo para SYS-01 | Cubre los 20 sistemas ya; refleja el papel de GSA; no inventa criterios | Sin geometría ni plano fuera de SYS-01 | 8/10 |
| B. Un esquema detallado por sistema | Máxima precisión | 20 esquemas sin criterios ni material real que los respalden | 3/10 |
| C. Dejar solo SYS-01 | Mínimo | Ignora lo que GSA inspecciona | 2/10 |

**Decisión.** A. Si eliges la ficha genérica renuncias a clasificación automática y a plano en los demás sistemas, porque no hay criterios verificados que automatizar.

**Consecuencias.** Resultado OK/NC/NA/NV por punto; la gravedad es texto libre hasta que GSA la defina; una ficha solo se valida con todos los puntos rellenos y con nombre y fecha; APQ/presión/gases quedan marcados fuera de las normas de estanterías.
