"""
ESQUEMA DE IMPLANTACIÓN (DXF para AutoCAD) a partir de una instalación v2.0 ya evaluada por el código determinista.

Uso: python planos/generar_plano.py entrada.json salida.dxf [vista.png ...] [--formato A3] [--orientacion auto|horizontal|vertical] [--escala N]
`entrada.json` lo prepara `src/lib/plano.ts` (npm run plano): no se escribe a mano.

Reglas del dibujo (iguales que en el resto del proyecto):
  - NO se inventa geometría: una fila sin módulos, largo o fondo se marca con una cruz y "DIMENSIONES PENDIENTES".
  - La clasificación de daños llega ya calculada (verde/ámbar/rojo/revisar). Este script no clasifica.
  - Una ubicación de daño sin verificar se dibuja con trazos y se rotula "ubic. pendiente".
  - Si las cotas de una cadena no suman, se dibujan en rojo, en su propia capa, rotuladas "NO SUMA".
  - Mientras no haya revisión de una persona, el cajetín dice BORRADOR.
Hoja: el modelo se dibuja a tamaño real (1:1, mm) en el espacio modelo. La hoja (A4/A3/A2/A1, horizontal o vertical) es un
layout de espacio papel con marco, cajetín y una ventana a la escala normalizada MÁS GRANDE en la que cabe toda la planta.
Los textos miden 2,5 mm en papel a cualquier escala. Con `escala` se fuerza una concreta (se avisa si no cabe).
Convenciones (confirmadas por GSA el 09/12/2026; las capas GSA-* son del generador mientras no haya estándar de nave):
  - Unidades mm (INSUNITS=4). DXF R2013 (AutoCAD 2013 o posterior).
  - Origen (0,0): esquina de la nave de la que parten las cotas. Cadena X: tramos consecutivos desde x=0; cadena Y: desde y=0.
  - Fila: (x, y) = esquina de origen; los módulos corren a lo largo del eje de la fila y el fondo se mide a su izquierda.
    orientacion_grados = giro antihorario del eje de la fila (0: módulos hacia +X, fondo hacia +Y).
  - Pilar: (x, y) = CENTRO del pilar.
  - Posición del daño: centro del módulo cuando no hay coordenada más precisa. Sin alzado hasta definir la cota 0.
  - Todos los fabricantes se dibujan igual en la planta general; el detalle de fabricante va en notas o datos.
"""
import json
import math
import sys

import ezdxf

SEP_DOBLE = 100       # mm entre las dos filas de bastidores de una estantería doble (valor nominal de dibujo)
ANCHO_BASTIDOR = 100  # mm, solo para dibujarlo

HOJAS = {"A4": (210, 297), "A3": (297, 420), "A2": (420, 594), "A1": (594, 841)}   # mm, lado corto x lado largo
ESCALAS = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 10000]
TXT = 2.5          # mm de altura de texto EN PAPEL
MARCO = {"izq": 20, "otros": 10}   # mm de margen del marco (20 a la izquierda para encuadernar)
PAD = 3            # mm de holgura entre el dibujo y el borde de la ventana
FRANJA = {"A4": 42, "A3": 46, "A2": 50, "A1": 50}   # mm de altura de la franja inferior (cajetín, leyenda, hallazgos)

CAPAS = {
    "GSA-NAVE": 7, "GSA-PILARES": 8, "GSA-ESTANTERIAS": 5, "GSA-BASTIDORES": 5, "GSA-MODULOS": 8,
    "GSA-PASILLOS": 8, "GSA-COTAS": 7, "GSA-COTAS-REVISAR": 1, "GSA-TEXTO": 7, "GSA-PENDIENTE": 6, "GSA-CAJETIN": 7,
    "GSA-VENTANA": 8, "GSA-DANO-VERDE": 3, "GSA-DANO-AMBAR": 30, "GSA-DANO-ROJO": 1, "GSA-DANO-REVISAR": 6,
}
CAPA_NIVEL = {"verde": "GSA-DANO-VERDE", "ambar": "GSA-DANO-AMBAR", "rojo": "GSA-DANO-ROJO"}
ROTULO_NIVEL = {"verde": "VERDE", "ambar": "ÁMBAR", "rojo": "ROJO", "descargar_consultar": "DESCARGAR/CONSULTAR",
                "requiere_dato": "FALTA DATO", "evaluar_caso": "EVALUAR", None: "SIN CLASIFICAR"}


def transformar(f, u, v):
    """Coordenadas locales de la fila (u a lo largo, v de fondo) -> mundo. Solo giros de 0/90/180/270."""
    a = math.radians(f.get("orientacion_grados", 0))
    c, s = round(math.cos(a)), round(math.sin(a))
    return (f["x"] + u * c - v * s, f["y"] + u * s + v * c)


def rect_mundo(f, u0, v0, u1, v1):
    return [transformar(f, u0, v0), transformar(f, u1, v0), transformar(f, u1, v1), transformar(f, u0, v1)]


def dimensiones_fila(f):
    m, L, F = f.get("modulos"), f.get("largo_modulo_mm"), f.get("fondo_bastidor_mm")
    if m is None or L is None or F is None:
        return None
    return m, L, F, (F * 2 + SEP_DOBLE if f.get("doble") else F)


def bbox(puntos):
    xs = [p[0] for p in puntos]
    ys = [p[1] for p in puntos]
    return min(xs), min(ys), max(xs), max(ys)


def texto(msp, s, pos, h, capa="GSA-TEXTO", rot=0):
    t = msp.add_text(s, height=h, dxfattribs={"layer": capa, "rotation": rot})
    t.set_placement(pos)
    return t


def construir_modelo(d, S):
    """Dibuja el espacio modelo a tamaño real con textos de TXT mm EN PAPEL a la escala 1:S."""
    avisos = []
    doc = ezdxf.new("R2013", setup=True)
    doc.units = ezdxf.units.MM
    doc.header["$MEASUREMENT"] = 1
    for nombre, color in CAPAS.items():
        doc.layers.add(nombre, color=color)
    msp = doc.modelspace()
    # Estilo de cotas propio. El estilo por defecto de ezdxf escala la medida (dimlfac=100) y rotularía 3000 mm como "300000".
    doc.dimstyles.duplicate_entry("EZDXF", "GSA")
    doc.dimstyles.get("GSA").dxf.dimlfac = 1   # también en el estilo: AutoCAD recalcula la cota al regenerar
    doc.dimstyles.get("GSA").dxf.dimdec = 0

    # --- extensión del dibujo -----------------------------------------------------------------------------
    puntos = [(0, 0)]
    nave = d.get("nave")
    nave_ok = bool(nave and nave.get("largo_mm") and nave.get("ancho_mm"))
    if nave_ok:
        puntos.append((nave["largo_mm"], nave["ancho_mm"]))
    filas_ok = {}
    for f in d["filas"]:
        dim = dimensiones_fila(f)
        if dim:
            filas_ok[f["id"]] = (f, dim)
            puntos += rect_mundo(f, 0, 0, dim[0] * dim[1], dim[3])
        else:
            puntos.append((f["x"], f["y"]))
    x0, y0, x1, y1 = bbox(puntos)
    H = TXT * S                                            # altura de texto en el modelo
    sep_cota = H * 5
    ODIM = {"dimlfac": 1, "dimdec": 0, "dimtxt": H, "dimasz": H * 0.8, "dimexe": H * 0.5, "dimexo": H * 0.3, "dimgap": H * 0.3}

    # --- nave y pilares -----------------------------------------------------------------------------------
    if nave_ok:
        W, A = nave["largo_mm"], nave["ancho_mm"]
        msp.add_lwpolyline([(0, 0), (W, 0), (W, A), (0, A)], close=True, dxfattribs={"layer": "GSA-NAVE", "lineweight": 50})
        texto(msp, f"NAVE {W} x {A} mm", (0, A + H), H, "GSA-NAVE")
    else:
        avisos.append("Nave sin largo o ancho: no se dibuja su contorno.")
    for p in (nave or {}).get("pilares", []):
        hx, hy = p["ancho_mm"] / 2, p["fondo_mm"] / 2
        msp.add_lwpolyline([(p["x"] - hx, p["y"] - hy), (p["x"] + hx, p["y"] - hy), (p["x"] + hx, p["y"] + hy), (p["x"] - hx, p["y"] + hy)],
                           close=True, dxfattribs={"layer": "GSA-PILARES"})
        msp.add_line((p["x"] - hx, p["y"] - hy), (p["x"] + hx, p["y"] + hy), dxfattribs={"layer": "GSA-PILARES"})
        msp.add_line((p["x"] - hx, p["y"] + hy), (p["x"] + hx, p["y"] - hy), dxfattribs={"layer": "GSA-PILARES"})
        texto(msp, p["id"], (p["x"] + hx + H * 0.3, p["y"] + hy + H * 0.3), H * 0.8, "GSA-PILARES")

    # --- filas y hallazgos --------------------------------------------------------------------------------
    contador_h = 0
    tabla = []
    for f in d["filas"]:
        if f["id"] not in filas_ok:
            msp.add_line((f["x"] - H * 2, f["y"]), (f["x"] + H * 2, f["y"]), dxfattribs={"layer": "GSA-PENDIENTE"})
            msp.add_line((f["x"], f["y"] - H * 2), (f["x"], f["y"] + H * 2), dxfattribs={"layer": "GSA-PENDIENTE"})
            texto(msp, f"FILA {f['id']}: DIMENSIONES PENDIENTES", (f["x"] + H * 2.5, f["y"] - H * 0.4), H, "GSA-PENDIENTE")
            avisos.append(f"Fila {f['id']}: faltan módulos, largo de módulo o fondo; solo se marca su origen.")
            continue
        m, L, F, D = filas_ok[f["id"]][1]
        msp.add_lwpolyline(rect_mundo(f, 0, 0, m * L, D), close=True, dxfattribs={"layer": "GSA-ESTANTERIAS", "lineweight": 35})
        if f.get("doble"):
            for v in (F, F + SEP_DOBLE):
                msp.add_line(transformar(f, 0, v), transformar(f, m * L, v), dxfattribs={"layer": "GSA-MODULOS"})
        for k in range(m + 1):
            msp.add_lwpolyline(rect_mundo(f, k * L - ANCHO_BASTIDOR / 2, 0, k * L + ANCHO_BASTIDOR / 2, D), close=True,
                               dxfattribs={"layer": "GSA-BASTIDORES"})
        for k in range(1, m + 1):
            texto(msp, str(k), transformar(f, (k - 0.5) * L - H * 0.3, D / 2 - H * 0.4), H * 0.8, "GSA-MODULOS")
        etq = f"FILA {f['id']} · {m} módulos x {L} mm · fondo {F} mm" + (" · DOBLE" if f.get("doble") else "")
        if f.get("fabricante"):
            etq += f" · {f['fabricante']}"
        texto(msp, etq, transformar(f, 0, D + H * 1.5), H, "GSA-TEXTO")

        por_modulo = {}
        for h in f.get("hallazgos", []):
            contador_h += 1
            n = f"H{contador_h}"
            k = por_modulo.get(h["modulo"], 0)
            por_modulo[h["modulo"]] = k + 1
            desp = (1 if k % 2 == 0 else -1) * ((k + 1) // 2) * H * 4.5   # 0, +, -, ++, ... si coinciden varios en un módulo
            c = transformar(f, (h["modulo"] - 0.5) * L, D / 2 + desp)
            capa = CAPA_NIVEL.get(h.get("nivel_riesgo"), "GSA-DANO-REVISAR")
            ubic_ok = h.get("ubicacion_verificada", False)
            atr = {"layer": capa} if ubic_ok else {"layer": capa, "linetype": "DASHED"}
            msp.add_circle(c, H * 1.8, dxfattribs=atr)
            msp.add_circle(c, H * 0.5, dxfattribs={"layer": capa})
            texto(msp, n, (c[0] + H * 2.0, c[1] + H * 0.3), H, capa)
            tabla.append({"n": n, "fila": f["id"], "modulo": h["modulo"], "nivel": h.get("nivel"), "elemento": h["elemento"], "tipo": h["tipo"],
                          "medida": h.get("desviacion_mm"), "riesgo": h.get("nivel_riesgo"), "foto": h.get("foto"), "ubic_ok": ubic_ok})

    # --- pasillos -----------------------------------------------------------------------------------------
    for p in d.get("pasillos", []):
        filas_p = [filas_ok[i] for i in p.get("entre_filas", []) if i in filas_ok]
        ancho = p.get("ancho_mm")
        etq = f"{p['id']} · {p['tipo']}" + (f" · circulación {p['circulacion']}" if p.get("circulacion") else "") + \
              (f" · {ancho} mm" if ancho is not None else " · ANCHO PENDIENTE")
        colocado = False
        if len(filas_p) == 2:
            (fa, da), (fb, db) = filas_p
            ra = bbox(rect_mundo(fa, 0, 0, da[0] * da[1], da[3]))
            rb = bbox(rect_mundo(fb, 0, 0, db[0] * db[1], db[3]))
            sx = (max(ra[0], rb[0]), min(ra[2], rb[2]))
            sy = (max(ra[1], rb[1]), min(ra[3], rb[3]))
            banda = dib = None
            if sx[0] < sx[1] and (ra[3] <= rb[1] or rb[3] <= ra[1]):
                ya, yb = (ra[3], rb[1]) if ra[3] <= rb[1] else (rb[3], ra[1])
                banda, dib = [(sx[0], ya), (sx[1], ya), (sx[1], yb), (sx[0], yb)], yb - ya
            elif sy[0] < sy[1] and (ra[2] <= rb[0] or rb[2] <= ra[0]):
                xa, xb = (ra[2], rb[0]) if ra[2] <= rb[0] else (rb[2], ra[0])
                banda, dib = [(xa, sy[0]), (xb, sy[0]), (xb, sy[1]), (xa, sy[1])], xb - xa
            if banda:
                msp.add_lwpolyline(banda, close=True, dxfattribs={"layer": "GSA-PASILLOS", "linetype": "DASHED"})
                cx, cy = sum(q[0] for q in banda) / 4, sum(q[1] for q in banda) / 4
                texto(msp, etq, (cx - H * 6, cy - H * 0.4), H, "GSA-PASILLOS")
                if ancho is not None and abs(dib - ancho) > max(d.get("tolerancia_mm", 20), 0):
                    avisos.append(f"{p['id']}: el dibujo da {round(dib)} mm entre filas y el ancho declarado es {ancho} mm: revisar coordenadas o medida.")
                colocado = True
        if not colocado:
            if filas_p:
                texto(msp, etq + f" (junto a la fila {filas_p[0][0]['id']})", transformar(filas_p[0][0], 0, -H * 2.5), H, "GSA-PASILLOS")
            else:
                texto(msp, etq + " (sin fila asociada)", (x0, y0 - sep_cota * 0.5), H, "GSA-PASILLOS")

    # --- cadenas de cotas ---------------------------------------------------------------------------------
    n_eje = {"x": 0, "y": 0}
    for c in d.get("cadenas", []):
        eje = c["eje"]
        n_eje[eje] += 1
        off = -sep_cota * n_eje[eje]
        mala = c["estado"] == "no_suma"
        capa = "GSA-COTAS-REVISAR" if mala else "GSA-COTAS"
        pos = 0
        for t in c["tramos"]:
            if t["mm"] is None:
                avisos.append(f"Cadena {c['id']}: el tramo «{t['etiqueta']}» no tiene medida; no se acota.")
                continue
            a, b = pos, pos + t["mm"]
            if eje == "x":
                dim = msp.add_linear_dim(base=(0, off), p1=(a, 0), p2=(b, 0), dxfattribs={"layer": capa}, dimstyle="GSA", override=ODIM)
            else:
                dim = msp.add_linear_dim(base=(off, 0), p1=(0, a), p2=(0, b), angle=90, dxfattribs={"layer": capa}, dimstyle="GSA", override=ODIM)
            dim.render()
            pos = b
        if c.get("total_medido_mm") is not None and c["estado"] != "incompleta":
            o2 = off - sep_cota * 0.9
            if eje == "x":
                td = msp.add_linear_dim(base=(0, o2), p1=(0, 0), p2=(c["total_medido_mm"], 0), dxfattribs={"layer": capa}, dimstyle="GSA", override=ODIM)
            else:
                td = msp.add_linear_dim(base=(o2, 0), p1=(0, 0), p2=(0, c["total_medido_mm"]), angle=90, dxfattribs={"layer": capa}, dimstyle="GSA", override=ODIM)
            td.render()
        if mala:
            avisos.append(f"Cadena {c['id']}: las cotas NO SUMAN ({c.get('aviso', '')}). Dibujadas en la capa GSA-COTAS-REVISAR.")
            punto = (0, off - sep_cota * 1.9) if eje == "x" else (off - sep_cota * 1.9, 0)
            texto(msp, f"{c['id']}: NO SUMA (suma {c.get('suma_mm')} / total {c.get('total_medido_mm')}) - REVISAR", punto, H, "GSA-COTAS-REVISAR", 0 if eje == "x" else 90)
        elif c["estado"] == "incompleta":
            avisos.append(f"Cadena {c['id']}: incompleta; no se puede comprobar la suma.")

    n_x, n_y = n_eje["x"], n_eje["y"]
    return doc, avisos, tabla, H, sep_cota, (n_x, n_y)


def extension(doc):
    from ezdxf import bbox
    e = bbox.extents(doc.modelspace())
    return e.extmin.x, e.extmin.y, e.extmax.x, e.extmax.y


def dims_hoja(fmt, orient):
    corto, largo = HOJAS[fmt]
    return (largo, corto) if orient == "horizontal" else (corto, largo)


def ventana_hoja(fmt, orient):
    """Rectángulo de la ventana (papel, mm): dentro del marco y sobre la franja inferior."""
    W, Hh = dims_hoja(fmt, orient)
    return MARCO["izq"], MARCO["otros"] + FRANJA[fmt], W - MARCO["otros"], Hh - MARCO["otros"]


def cabe(ext, S, fmt, orient):
    vx0, vy0, vx1, vy1 = ventana_hoja(fmt, orient)
    return (ext[2] - ext[0]) / S <= (vx1 - vx0) - 2 * PAD and (ext[3] - ext[1]) / S <= (vy1 - vy0) - 2 * PAD


def buscar_escala(d, fmt, orient, escala):
    """Escala normalizada más grande en la que cabe todo el dibujo (o la forzada, con aviso si no cabe)."""
    candidatas = [escala] if escala else ESCALAS
    for S in candidatas:
        doc, avisos, tabla, H, sep, ns = construir_modelo(d, S)
        ext = extension(doc)
        if cabe(ext, S, fmt, orient):
            return S, doc, avisos, tabla, ext, True
    avisos = avisos + [f"El dibujo no cabe en {fmt} {orient} a la escala " + (f"1:{escala} forzada" if escala else "1:%d (la mayor disponible)" % candidatas[-1]) + ": elige un formato mayor u otra escala."]
    return S, doc, avisos, tabla, ext, False


def montar_hoja(doc, d, S, fmt, orient, ext, tabla, avisos):
    W, Hh = dims_hoja(fmt, orient)
    lay = doc.layouts.new(f"{fmt} {orient} 1-{S}")
    if "Layout1" in doc.layouts.names():      # ezdxf no deja borrar el último: se borra el de serie después de crear el nuestro
        doc.layouts.delete("Layout1")
    lay.page_setup(size=(W, Hh), margins=(0, 0, 0, 0), units="mm", offset=(0, 0), rotation=0, scale=16, name=f"GSA {fmt}")
    xi, yi, xs, ys = MARCO["izq"], MARCO["otros"], W - MARCO["otros"], Hh - MARCO["otros"]
    fr = FRANJA[fmt]

    def t(s_, x, y, h=TXT, capa="GSA-CAJETIN"):
        e = lay.add_text(s_, height=h, dxfattribs={"layer": capa})
        e.set_placement((x, y))

    lay.add_lwpolyline([(xi, yi), (xs, yi), (xs, ys), (xi, ys)], close=True, dxfattribs={"layer": "GSA-CAJETIN", "lineweight": 50})
    lay.add_line((xi, yi + fr), (xs, yi + fr), dxfattribs={"layer": "GSA-CAJETIN", "lineweight": 35})
    ancho = xs - xi
    c1, c2 = xi + ancho * 0.40, xi + ancho * 0.64
    for cx in (c1, c2):
        lay.add_line((cx, yi), (cx, yi + fr), dxfattribs={"layer": "GSA-CAJETIN"})

    # ventana al modelo a escala 1:S, centrada en el dibujo
    vx0, vy0, vx1, vy1 = ventana_hoja(fmt, orient)
    vw, vh = vx1 - vx0, vy1 - vy0
    lay.add_viewport(center=((vx0 + vx1) / 2, (vy0 + vy1) / 2), size=(vw, vh), view_center_point=((ext[0] + ext[2]) / 2, (ext[1] + ext[3]) / 2),
                     view_height=vh * S, status=1, dxfattribs={"layer": "GSA-VENTANA"})

    # columna 1: cajetín
    y = yi + fr - 5
    t(f"REF.: {d.get('referencia', '')}", xi + 2, y, 3.0)
    t(f"FECHA DEL LEVANTAMIENTO: {d.get('fecha', '')}", xi + 2, y - 4.2)
    if d.get("borrador", True):
        t("BORRADOR · SIN REVISAR · NO EMITIR", xi + 2, y - 9, 3.0, "GSA-DANO-ROJO")
        for i, mtv in enumerate(d.get("motivos_borrador", [])[:2]):
            t(("· " + mtv)[:int((c1 - xi - 4) / 1.15)], xi + 2, y - 12.4 - 3.1 * i, 2.0)
    else:
        t(f"REVISADO POR {d.get('revisado_por', '')} · {d.get('fecha_revision', '')}", xi + 2, y - 9, 2.6)
    t(f"HOJA {fmt} {orient.upper()}   ESCALA 1:{S}", xi + 2, yi + 13.5, 3.0)
    t("Cotas en mm. Daños en el centro del módulo. No es un plano de replanteo.", xi + 2, yi + 9.5, 1.8)
    t(f"Datos pendientes: {len(d.get('pendientes', []))}", xi + 2, yi + 5.5, 2.0)

    # columna 2: leyenda y escala gráfica
    t("LEYENDA", c1 + 2, yi + fr - 5, 3.0)
    for i, (k, nombre) in enumerate([("verde", "VERDE"), ("ambar", "ÁMBAR"), ("rojo", "ROJO"), (None, "REVISAR")]):
        capa = CAPA_NIVEL.get(k, "GSA-DANO-REVISAR")
        yy = yi + fr - 10.5 - 4.2 * i
        lay.add_circle((c1 + 5, yy + 1), 1.4, dxfattribs={"layer": capa})
        t(nombre, c1 + 9, yy, 2.2, capa)
    lay.add_circle((c1 + 5, yi + fr - 10.5 - 4.2 * 4 + 1), 1.4, dxfattribs={"layer": "GSA-DANO-REVISAR", "linetype": "DASHED"})
    t("trazos: ubic. pendiente", c1 + 9, yi + fr - 10.5 - 4.2 * 4, 2.0, "GSA-DANO-REVISAR")
    for largo in (500, 1000, 2000, 5000, 10000, 20000, 50000):       # escala gráfica de 20 a 60 mm en papel
        if 20 <= largo / S <= 60:
            break
    bx, by = c1 + 3, yi + 5
    lay.add_lwpolyline([(bx, by), (bx + largo / S, by)], dxfattribs={"layer": "GSA-CAJETIN", "lineweight": 50})
    for pos in (0, largo / S):
        lay.add_line((bx + pos, by - 1), (bx + pos, by + 1.5), dxfattribs={"layer": "GSA-CAJETIN"})
    t("0", bx - 0.5, by + 2, 1.8)
    t(f"{largo / 1000:g} m", bx + largo / S - 2, by + 2, 1.8)

    # columna 3: hallazgos (los que quepan; el resto, en el informe)
    t("HALLAZGOS", c2 + 2, yi + fr - 5, 3.0)
    caben = int((fr - 11) / 3.5)
    car = int((xs - c2 - 4) / 1.2)
    for i, r in enumerate(tabla[:caben]):
        nivel = "?" if r["nivel"] is None else r["nivel"]
        medida = f" {r['medida']}mm" if r["medida"] is not None else ""
        linea = f"{r['n']} {r['fila']} M{r['modulo']} N{nivel} {r['elemento']}{medida} {ROTULO_NIVEL.get(r['riesgo'], r['riesgo'])}" + ("" if r["ubic_ok"] else " ubic.?")
        t(linea[:car], c2 + 2, yi + fr - 10 - 3.5 * i, 2.1, CAPA_NIVEL.get(r["riesgo"], "GSA-DANO-REVISAR"))
    if not tabla:
        t("Sin hallazgos registrados.", c2 + 2, yi + fr - 10, 2.2)
    if len(tabla) > caben:
        t(f"... y {len(tabla) - caben} más (ver informe)", c2 + 2, yi + 3, 2.0)
        avisos.append(f"La tabla de hallazgos de la hoja muestra {caben} de {len(tabla)}; el resto va en el informe.")
    return lay


def generar(d, ruta_dxf, formato="A3", orientacion="auto", escala=None):
    formato = formato.upper()
    if formato not in HOJAS:
        raise SystemExit(f"Formato desconocido: {formato} (A4, A3, A2 o A1)")
    if orientacion not in ("auto", "horizontal", "vertical"):
        raise SystemExit("La orientación es auto, horizontal o vertical")
    opciones = ["horizontal", "vertical"] if orientacion == "auto" else [orientacion]
    mejor = None
    for o in opciones:
        r = buscar_escala(d, formato, o, escala)
        if mejor is None or (r[5], -r[0]) > (mejor[1][5], -mejor[1][0]):   # prefiere el que cabe y, entre ellos, la menor escala (mayor dibujo)
            mejor = (o, r)
    orient, (S, doc, avisos, tabla, ext, ajusta) = mejor
    lay = montar_hoja(doc, d, S, formato, orient, ext, tabla, avisos)
    doc.saveas(ruta_dxf)
    return doc, lay, avisos, {"hoja": f"{formato} {orient}", "escala": f"1:{S}", "ajusta": ajusta}


def previsualizar(doc, lay, ruta, dpi=200):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from ezdxf.addons.drawing import Frontend, RenderContext
    from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
    fig = plt.figure(figsize=(16, 11))
    ax = fig.add_axes([0, 0, 1, 1])
    Frontend(RenderContext(doc), MatplotlibBackend(ax)).draw_layout(lay, finalize=True)
    fig.savefig(ruta, dpi=dpi)
    plt.close(fig)


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        sys.exit(2)
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada"); ap.add_argument("dxf"); ap.add_argument("previas", nargs="*")
    ap.add_argument("--formato", default="A3"); ap.add_argument("--orientacion", default="auto"); ap.add_argument("--escala", type=int, default=None)
    a = ap.parse_args()
    doc, lay, avisos, info = generar(datos := json.load(open(a.entrada, encoding="utf8")), a.dxf, a.formato, a.orientacion, a.escala)
    for extra in a.previas:
        previsualizar(doc, lay, extra)
    print(json.dumps({"dxf": a.dxf, "avisos": avisos, **info}, ensure_ascii=False))
