"""
Genera un ESQUEMA DE IMPLANTACIÓN en DXF a partir de datos estructurados (JSON).
No es un plano a escala del edificio: coloca las estanterías con las posiciones (x, y en mm) que se le dan.
Uso: python planos/generar_plano.py entrada.json salida.dxf [salida.png]
Capas: ESTANTERIA, MODULOS, BASTIDORES, ID, DANO_VERDE, DANO_AMBAR, DANO_ROJO, COTAS, CAJETIN
"""
import json, sys
import ezdxf

COLOR = {"verde": 3, "ambar": 30, "rojo": 1}
CAPA_DANO = {"verde": "DANO_VERDE", "ambar": "DANO_AMBAR", "rojo": "DANO_ROJO"}
SEP_DOBLE = 100  # mm entre las dos filas de una estantería doble


def validar(datos):
    errores, ids = [], set()
    for e in datos.get("estanterias", []):
        i = e.get("id", "?")
        if i in ids: errores.append(f"id duplicado: {i}")
        ids.add(i)
        for k in ("x", "y", "modulos", "largo_modulo", "fondo"):
            if not isinstance(e.get(k), (int, float)): errores.append(f"{i}: falta {k}")
        for d in e.get("danos", []):
            if d.get("nivel_riesgo") not in COLOR: errores.append(f"{i}: nivel_riesgo inválido {d.get('nivel_riesgo')}")
            m = d.get("modulo")
            if not isinstance(m, int) or not 1 <= m <= e.get("modulos", 0): errores.append(f"{i}: módulo fuera de rango {m}")
    return errores


def generar(datos, ruta_dxf):
    doc = ezdxf.new("R2013", setup=True)
    doc.units = ezdxf.units.MM
    for nombre, color in [("ESTANTERIA", 5), ("MODULOS", 8), ("BASTIDORES", 5), ("ID", 7), ("COTAS", 2), ("CAJETIN", 7),
                          ("DANO_VERDE", 3), ("DANO_AMBAR", 30), ("DANO_ROJO", 1)]:
        doc.layers.add(nombre, color=color)
    msp = doc.modelspace()
    x_min = y_min = 10**9
    x_max = y_max = -10**9

    for e in datos["estanterias"]:
        x0, y0 = e["x"], e["y"]
        largo = e["modulos"] * e["largo_modulo"]
        prof = e["fondo"] * (2 if e.get("doble") else 1) + (SEP_DOBLE if e.get("doble") else 0)
        msp.add_lwpolyline([(x0, y0), (x0 + largo, y0), (x0 + largo, y0 + prof), (x0, y0 + prof)], close=True,
                           dxfattribs={"layer": "ESTANTERIA"})
        if e.get("doble"):
            msp.add_line((x0, y0 + e["fondo"]), (x0 + largo, y0 + e["fondo"]), dxfattribs={"layer": "MODULOS"})
            msp.add_line((x0, y0 + e["fondo"] + SEP_DOBLE), (x0 + largo, y0 + e["fondo"] + SEP_DOBLE), dxfattribs={"layer": "MODULOS"})
        for m in range(e["modulos"] + 1):  # bastidores en los límites de módulo
            xm = x0 + m * e["largo_modulo"]
            msp.add_lwpolyline([(xm - 50, y0), (xm + 50, y0), (xm + 50, y0 + prof), (xm - 50, y0 + prof)], close=True,
                               dxfattribs={"layer": "BASTIDORES"})
        msp.add_text(f"ESTANTERÍA {e['id']}  ·  {e['modulos']} módulos  ·  {e.get('niveles', '?')} niveles",
                     height=180, dxfattribs={"layer": "ID", "insert": (x0, y0 + prof + 250)})
        msp.add_linear_dim(base=(x0, y0 - 500), p1=(x0, y0), p2=(x0 + largo, y0), dxfattribs={"layer": "COTAS"}).render()

        for d in e.get("danos", []):
            cx = x0 + (d["modulo"] - 0.5) * e["largo_modulo"]
            cy = y0 + prof / 2
            capa = CAPA_DANO[d["nivel_riesgo"]]
            msp.add_circle((cx, cy), 220, dxfattribs={"layer": capa})
            msp.add_circle((cx, cy), 60, dxfattribs={"layer": capa})
            etiqueta = f"M{d['modulo']} {d.get('elemento', '')} {d['nivel_riesgo'].upper()}"
            if d.get("foto"): etiqueta += f" [{d['foto']}]"
            msp.add_text(etiqueta, height=110, dxfattribs={"layer": capa, "insert": (cx - 600, cy - 420)})

        x_min, y_min = min(x_min, x0), min(y_min, y0 - 700)
        x_max, y_max = max(x_max, x0 + largo), max(y_max, y0 + prof + 500)

    # leyenda y cajetín sencillo bajo el dibujo
    ly = y_min - 1800
    for i, (k, nombre) in enumerate([("verde", "VERDE"), ("ambar", "ÁMBAR"), ("rojo", "ROJO")]):
        msp.add_circle((x_min + 200 + i * 2000, ly), 150, dxfattribs={"layer": CAPA_DANO[k]})
        msp.add_text(nombre, height=130, dxfattribs={"layer": CAPA_DANO[k], "insert": (x_min + 450 + i * 2000, ly - 60)})
    w = max(x_max - x_min, 9000)
    msp.add_lwpolyline([(x_min, ly - 1700), (x_min + w, ly - 1700), (x_min + w, ly - 400), (x_min, ly - 400)], close=True,
                       dxfattribs={"layer": "CAJETIN"})
    msp.add_text(f"CLIENTE: {datos.get('cliente', '')}", height=150, dxfattribs={"layer": "CAJETIN", "insert": (x_min + 150, ly - 800)})
    msp.add_text(f"REF.: {datos.get('referencia', '')}    FECHA: {datos.get('fecha', '')}    ESQUEMA SIN ESCALA DE EDIFICIO",
                 height=120, dxfattribs={"layer": "CAJETIN", "insert": (x_min + 150, ly - 1300)})
    doc.saveas(ruta_dxf)
    return doc


def previsualizar(doc, ruta_png):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from ezdxf.addons.drawing import RenderContext, Frontend
    from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
    fig = plt.figure(figsize=(12, 7)); ax = fig.add_axes([0, 0, 1, 1])
    ctx = RenderContext(doc)
    ctx.set_current_layout(doc.modelspace())
    Frontend(ctx, MatplotlibBackend(ax)).draw_layout(doc.modelspace(), finalize=True)
    fig.savefig(ruta_png, dpi=110)


if __name__ == "__main__":
    datos = json.load(open(sys.argv[1], encoding="utf8"))
    errs = validar(datos)
    if errs:
        print("ERRORES:", *errs, sep="\n - "); sys.exit(1)
    doc = generar(datos, sys.argv[2])
    if len(sys.argv) > 3: previsualizar(doc, sys.argv[3])
    print("OK", sys.argv[2])
