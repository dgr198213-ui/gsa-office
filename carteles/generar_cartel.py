"""
Cartel de cargas máximas y normas de uso (PDF A4 apaisado) desde un JSON.
REGLA: el agente NO calcula cargas. Las cargas vienen del fabricante/diseñador y las valida una persona.
Sin fuente_cargas_tipo válido + fuente_cargas + validado_por + fecha_validacion + configuracion_comprobada_en_nave=true, el PDF sale marcado como BORRADOR.
Los textos estándar están PENDIENTES de contrastar con la UNE-EN 15629 / 15635.
Uso: python carteles/generar_cartel.py entrada.json salida.pdf
"""
import json, sys, re
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.lib.colors import HexColor, white, black

AMARILLO, AZUL, ROJO = HexColor("#FFD500"), HexColor("#1F6FB5"), HexColor("#D32F2F")
NARANJA, GRIS = HexColor("#E8681A"), HexColor("#555555")

TEXTOS = [
    (AMARILLO, "aviso", "Realizar inspecciones periódicas para controlar:",
     ["Aplicación y uso correctos", "Cargas dentro de los límites de seguridad permitidos",
      "Daños accidentales o caídas de componentes estructurales"]),
    (AZUL, "info", "Informar de todos los daños a la persona responsable de la seguridad de la estantería", []),
    (ROJO, "prohibido", "No modificar la configuración estructural sin:",
     ["Contrastar los efectos con los datos técnicos del fabricante", "Obtener la aprobación del proveedor"]),
    (ROJO, "prohibido", "NO SUBIR A LA ESTANTERÍA", []),
    (AMARILLO, "aviso", "Consultar la norma UNE-EN 15635 (uso y mantenimiento de equipos de almacenaje)", []),
    (AMARILLO, "aviso", "Ante cualquier duda, consultar siempre con el proveedor", []),
]


# Solo estas fuentes sirven para las cargas de un cartel. Un manual, compendio o informe genérico NO es fuente de cargas.
FUENTES_VALIDAS = {"placa_en_nave", "documentacion_fabricante", "calculo_tecnico_firmado", "consulta_escrita_fabricante"}


def kg(n):
    return f"{int(round(n)):,}".replace(",", ".") + " kg"


def validar(d):
    e = []
    for k in ("instalacion", "suministrador", "fecha"):
        if not str(d.get(k, "")).strip(): e.append(f"falta {k}")
    if d.get("fecha") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d["fecha"])): e.append("fecha debe ser AAAA-MM-DD")
    n = d.get("niveles")
    if not isinstance(n, int) or n < 1: return e + ["niveles debe ser un entero >= 1"]
    for k in ("alturas_nivel_mm", "carga_nivel_kg"):
        v = d.get(k)
        if not isinstance(v, list) or len(v) != n: e.append(f"{k} debe tener {n} valores")
        elif not all(isinstance(x, (int, float)) and x > 0 for x in v): e.append(f"{k}: valores positivos")
    t = str(d.get("fuente_cargas_tipo", "")).strip()
    if t and t not in FUENTES_VALIDAS: e.append(f"fuente_cargas_tipo '{t}' no válida; usar una de {sorted(FUENTES_VALIDAS)}")
    a = d.get("alturas_nivel_mm")
    if isinstance(a, list) and len(a) == n and all(isinstance(x, (int, float)) for x in a) and a != sorted(a): e.append("alturas_nivel_mm debe ir en orden ascendente")
    if not isinstance(d.get("carga_bastidor_kg"), (int, float)) or d["carga_bastidor_kg"] <= 0: e.append("falta carga_bastidor_kg")
    return e


def es_borrador(d):
    """Borrador si faltan fuente/validación de las cargas o si la configuración no se ha comprobado en la nave."""
    validado = (d.get("fuente_cargas_tipo") in FUENTES_VALIDAS) and str(d.get("fuente_cargas", "")).strip() and str(d.get("validado_por", "")).strip() and str(d.get("fecha_validacion", "")).strip()
    return not (validado and d.get("configuracion_comprobada_en_nave") is True)


def icono(c, tipo, x, y, s):
    c.saveState(); c.setStrokeColor(black); c.setFillColor(black); c.setLineWidth(1.6)
    if tipo == "aviso":
        c.setFillColor(AMARILLO); c.setStrokeColor(black)
        p = c.beginPath(); p.moveTo(x, y); p.lineTo(x + s, y); p.lineTo(x + s / 2, y + s * 0.9); p.close(); c.drawPath(p, fill=1, stroke=1)
        c.setFillColor(black); c.setFont("Helvetica-Bold", s * 0.6); c.drawCentredString(x + s / 2, y + s * 0.12, "!")
    else:
        c.setFillColor(white); c.circle(x + s / 2, y + s / 2, s / 2, fill=1, stroke=1)
        c.setFillColor(black)
        if tipo == "info":
            c.setFont("Helvetica-Bold", s * 0.7); c.drawCentredString(x + s / 2, y + s * 0.2, "i")
        else:
            c.setStrokeColor(ROJO); c.setLineWidth(2.2); c.circle(x + s / 2, y + s / 2, s / 2, fill=0, stroke=1)
            c.line(x + s * 0.15, y + s * 0.85, x + s * 0.85, y + s * 0.15)
    c.restoreState()


def generar(d, ruta):
    W, H = landscape(A4)
    c = canvas.Canvas(ruta, pagesize=(W, H)); c.setTitle("Cartel de cargas máximas")
    borrador = es_borrador(d)
    c.setFillColor(AZUL); c.rect(0, H - 16 * mm, W, 16 * mm, fill=1, stroke=0)
    c.setFillColor(white); c.setFont("Helvetica-Bold", 17)
    c.drawString(10 * mm, H - 11 * mm, "CARGAS MÁXIMAS ADMISIBLES Y NORMAS DE USO")
    c.setFont("Helvetica", 9); c.drawRightString(W - 10 * mm, H - 11 * mm, f"Ref. {d.get('referencia', '')}")

    # columna izquierda: normas de uso
    x0, ancho, top, bottom, gap = 10 * mm, 140 * mm, H - 20 * mm, 24 * mm, 2 * mm
    alto = (top - bottom - gap * (len(TEXTOS) - 1)) / len(TEXTOS)
    for i, (col, ico, titulo, lineas) in enumerate(TEXTOS):
        y = top - alto - i * (alto + gap)
        c.setFillColor(col); c.setStrokeColor(black); c.setLineWidth(0.8); c.rect(x0, y, ancho, alto, fill=1, stroke=1)
        icono(c, ico, x0 + 3 * mm, y + (alto - 14 * mm) / 2, 14 * mm)
        c.setFillColor(white if col in (AZUL, ROJO) else black)
        yy = y + alto - 6 * mm; c.setFont("Helvetica-Bold", 9.5)
        for t in simpleSplit(titulo, "Helvetica-Bold", 9.5, ancho - 24 * mm):
            c.drawString(x0 + 21 * mm, yy, t); yy -= 4.3 * mm
        c.setFont("Helvetica", 8.2)
        for l in lineas:
            for t in simpleSplit("• " + l, "Helvetica", 8.2, ancho - 24 * mm):
                c.drawString(x0 + 21 * mm, yy, t); yy -= 3.7 * mm

    # columna derecha: alzado con cargas por nivel
    rx0, rx1 = 160 * mm, W - 10 * mm
    c.setFillColor(AMARILLO); c.setStrokeColor(black); c.rect(rx0, H - 38 * mm, rx1 - rx0, 15 * mm, fill=1, stroke=1)
    c.setFillColor(black); c.setFont("Helvetica-Bold", 8.5); c.drawCentredString((rx0 + rx1) / 2, H - 28 * mm, "CARGA MÁXIMA POR BASTIDOR")
    c.setFont("Helvetica-Bold", 15); c.drawCentredString((rx0 + rx1) / 2, H - 35.5 * mm, kg(d["carga_bastidor_kg"]))
    suelo = 30 * mm; alt_max = d["alturas_nivel_mm"][-1] + 400
    esc = (H - 44 * mm - suelo) / alt_max
    ux1, ux2 = rx0 + 14 * mm, rx1 - 22 * mm
    c.setFillColor(AZUL)
    for ux in (ux1, ux2): c.rect(ux, suelo, 3.5 * mm, alt_max * esc, fill=1, stroke=0)
    c.setStrokeColor(black); c.setLineWidth(1); c.line(rx0, suelo, rx1, suelo)
    for i, (h, q) in enumerate(zip(d["alturas_nivel_mm"], d["carga_nivel_kg"])):
        yb = suelo + h * esc
        c.setFillColor(NARANJA); c.rect(ux1 + 3.5 * mm, yb - 1.5 * mm, ux2 - ux1 - 3.5 * mm, 3 * mm, fill=1, stroke=0)
        c.setFillColor(AMARILLO); c.setStrokeColor(black); c.setLineWidth(0.8)
        c.rect(ux1 + 9 * mm, yb + 2 * mm, ux2 - ux1 - 15 * mm, 8 * mm, fill=1, stroke=1)
        c.setFillColor(black); c.setFont("Helvetica-Bold", 9)
        c.drawCentredString((ux1 + ux2) / 2 + 2 * mm, yb + 4.4 * mm, f"NIVEL {i + 1}:  {kg(q)} MÁX.")
        c.setFont("Helvetica", 7); c.setFillColor(GRIS)
        c.drawString(ux2 + 5 * mm, yb - 1 * mm, f"{h:,} mm".replace(",", "."))

    # pie
    c.setFillColor(black); c.setFont("Helvetica-Bold", 8.5)
    c.drawString(10 * mm, 17 * mm, "TODAS LAS CARGAS DEBEN ESTAR UNIFORMEMENTE DISTRIBUIDAS")
    c.setFont("Helvetica", 7.5)
    c.drawString(10 * mm, 12.5 * mm, f"Instalación: {d['instalacion']}   ·   Suministrador: {d['suministrador']}   ·   Fecha: {d['fecha']}   ·   Unidad de carga: {d.get('unidad_carga', '—')}")
    cfg = "sí" if d.get("configuracion_comprobada_en_nave") is True else "NO"
    c.drawString(10 * mm, 8.5 * mm, f"Configuración comprobada en la nave: {cfg}   ·   Cargas validadas por: {d.get('validado_por') or '—'} ({d.get('fecha_validacion') or '—'})   ·   Fuente: {d.get('fuente_cargas') or '—'}")
    c.setFont("Helvetica-Oblique", 6.5); c.setFillColor(GRIS)
    c.drawString(10 * mm, 4.8 * mm, "Textos estándar pendientes de contrastar con UNE-EN 15629 / 15635. Las cargas no las calcula el agente.")
    if borrador:
        c.saveState(); c.translate(W / 2, H / 2); c.rotate(28); c.setFillColor(HexColor("#D32F2F")); c.setFillAlpha(0.22)
        c.setFont("Helvetica-Bold", 78); c.drawCentredString(0, 0, "BORRADOR")
        c.setFont("Helvetica-Bold", 26); c.drawCentredString(0, -16 * mm, "CARGAS SIN VALIDAR – NO IMPRIMIR")
        c.restoreState()
    c.showPage(); c.save()
    return borrador


if __name__ == "__main__":
    d = json.load(open(sys.argv[1], encoding="utf8"))
    errs = validar(d)
    if errs: print("ERRORES:", *errs, sep="\n - "); sys.exit(1)
    b = generar(d, sys.argv[2])
    print("OK", sys.argv[2], "(BORRADOR: cargas sin validar)" if b else "(validado)")
