"""Genera la hoja de verificación (PDF) del catálogo: cada regla con su fuente, página del PDF y casillas de decisión."""
import json, sys
from xml.sax.saxutils import escape
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer

cat = json.load(open("rules/ite.v0.1.json", encoding="utf8"))
pag = json.load(open("verificacion/paginas.json", encoding="utf8"))
salida = sys.argv[1] if len(sys.argv) > 1 else "verificacion/hoja_verificacion.pdf"
IDS_FILTRO = [x for x in sys.argv[2].split(",") if x] if len(sys.argv) > 2 else None
if IDS_FILTRO:
    cat["reglas"] = [r for r in cat["reglas"] if r["id"] in IDS_FILTRO]
AZUL = colors.HexColor("#1F4E8C")
p = ParagraphStyle("p", fontName="Helvetica", fontSize=8, leading=9.6)
pb = ParagraphStyle("pb", parent=p, fontName="Helvetica-Bold")
h = ParagraphStyle("h", parent=p, fontName="Helvetica-Bold", textColor=colors.white)
t = ParagraphStyle("t", fontName="Helvetica-Bold", fontSize=14, leading=17, textColor=AZUL)
n = ParagraphStyle("n", parent=p, fontSize=8.5, leading=11)

doc = SimpleDocTemplate(salida, pagesize=landscape(A4), leftMargin=10*mm, rightMargin=10*mm, topMargin=10*mm, bottomMargin=10*mm,
                        title="Hoja de verificación del catálogo de reglas")
cuerpo = [
    Paragraph("Hoja de verificación: reglas prioritarias" if IDS_FILTRO else "Hoja de verificación del catálogo de reglas", t),
    Paragraph(f"Versión del catálogo {escape(cat['version'])} · {len(cat['reglas'])} reglas{' (las que usa la simulación de inspección)' if IDS_FILTRO else ''}, pendientes de verificar. "
              "Contrasta cada una <b>con el texto de la norma en la página indicada</b> (página del PDF, no la impresa), no de memoria. "
              "Marca una decisión, anota lo que haga falta y pasa las decisiones a <b>verificacion/decisiones.csv</b>. "
              "La severidad de las reglas que no son verde/ámbar/rojo la asignó el catálogo: dime si estás de acuerdo.", n),
    Spacer(1, 4*mm),
]
filas = [[Paragraph(x, h) for x in ("ID", "Fuente y página del PDF", "Qué afirma la regla", "Sev.", "Decisión", "Notas")]]
for r in cat["reglas"]:
    g = pag[r["id"]]
    fuente = f"<b>{escape(r['norma'])}</b><br/>apartado {escape(r['apartado'])}<br/><font color='#555555'>{escape(g['archivo'])}<br/>pág. PDF {escape(g['pagina_pdf'])}</font>"
    extra = f"<br/><i>Nota del catálogo: {escape(r['notas'])}</i>" if r.get("notas") else ""
    estado = " <font color='#C0392B'>(OBSOLETA)</font>" if r["estado"] == "obsoleta" else ""
    filas.append([Paragraph(f"<b>{r['id']}</b>{estado}", p), Paragraph(fuente, p),
                  Paragraph(f"<b>{escape(r['titulo'])}</b><br/>{escape(r['texto'])}{extra}", p),
                  Paragraph(escape(r["severidad"]), p),
                  Paragraph("[&nbsp;&nbsp;] Correcta<br/>[&nbsp;&nbsp;] Corregir<br/>[&nbsp;&nbsp;] Descartar", p), ""])
tabla = Table(filas, colWidths=[17*mm, 52*mm, 110*mm, 21*mm, 24*mm, 53*mm], repeatRows=1)
tabla.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, 0), AZUL), ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9AA9BF")),
    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F4F7FB")]),
    ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
]))
cuerpo.append(tabla)
cuerpo += [Spacer(1, 5*mm), Paragraph("Verificado por: ______________________   Fecha: ______________   "
                                      "<i>(El agente nunca marca una regla como verificada: solo se hace al aplicar tus decisiones con tu nombre y fecha.)</i>", n)]
doc.build(cuerpo)
print("OK", salida)
