"""Lee un DXF y vuelca en JSON lo que importa comprobar: versión, unidades, capas usadas, recuento y posiciones. Uso: python planos/inspeccionar_dxf.py archivo.dxf"""
import collections, json, sys
import ezdxf

doc = ezdxf.readfile(sys.argv[1])
msp = doc.modelspace()
aud = doc.audit()
capas = collections.defaultdict(lambda: collections.Counter())
for e in msp:
    capas[e.dxf.layer][e.dxftype()] += 1
def bb(e):
    pts = [(p[0], p[1]) for p in e.get_points("xy")]
    return [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)]
def cotas():
    out = []
    for e in msp:
        if e.dxftype() != "DIMENSION":
            continue
        blk = doc.blocks.get(e.dxf.geometry)
        txt = [(t.text if t.dxftype() == "MTEXT" else t.dxf.text) for t in blk if t.dxftype() in ("MTEXT", "TEXT")]
        out.append({"capa": e.dxf.layer, "medida": round(e.get_measurement(), 1), "texto": txt})
    return out


def hojas():
    out = []
    for lay in doc.layouts:
        if lay.name == "Model":
            continue
        vps = [v for v in lay.query("VIEWPORT") if v.dxf.get("status", 0) != 0 and v.dxf.view_height > 0 and v.dxf.id != 1]
        v = vps[0] if vps else None
        out.append({
            "nombre": lay.name, "papel": [round(float(lay.dxf.paper_width), 1), round(float(lay.dxf.paper_height), 1)],
            "ventana": None if v is None else {"centro": [round(v.dxf.center.x, 1), round(v.dxf.center.y, 1)], "tam": [round(v.dxf.width, 1), round(v.dxf.height, 1)],
                                               "vista_centro": [round(v.dxf.view_center_point.x, 1), round(v.dxf.view_center_point.y, 1)], "vista_alto": round(v.dxf.view_height, 1)},
            "textos": [e.dxf.text for e in lay if e.dxftype() == "TEXT"],
        })
    return out


from ezdxf import bbox as _bbox
_e = _bbox.extents(msp)
print(json.dumps({
    "hojas": hojas(), "extension_modelo": [round(_e.extmin.x, 1), round(_e.extmin.y, 1), round(_e.extmax.x, 1), round(_e.extmax.y, 1)],
    "cotas": cotas(),
    "altura_texto_modelo": next((e.dxf.height for e in msp if e.dxftype() == "TEXT" and e.dxf.layer == "GSA-NAVE"), None),
    "version": doc.dxfversion, "unidades": doc.header.get("$INSUNITS"), "errores_auditoria": len(aud.errors),
    "capas": {k: dict(v) for k, v in capas.items()},
    "circulos": [{"capa": e.dxf.layer, "x": round(e.dxf.center.x, 1), "y": round(e.dxf.center.y, 1), "r": round(e.dxf.radius, 1), "trazos": e.dxf.linetype != "BYLAYER"}
                 for e in msp if e.dxftype() == "CIRCLE"],
    "polilineas": [{"capa": e.dxf.layer, "bbox": bb(e)} for e in msp if e.dxftype() == "LWPOLYLINE"],
    "textos": [e.dxf.text for e in msp if e.dxftype() == "TEXT"],
}, ensure_ascii=False))
