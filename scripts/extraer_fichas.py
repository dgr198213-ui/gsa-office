"""Genera fichas/fichas_sys.v0.1.json a partir de las 20 maquetas PDF de GSA (SYS-01..SYS-20).
Uso: python3 scripts/extraer_fichas.py carpeta_con_pdfs
Solo copia estructura (campos, puntos a comprobar). No contiene criterios normativos."""
import json, re, subprocess, sys
from pathlib import Path

# Familia y documentación a consultar: hoja 'Sistemas' de Base_datos_tecnica_estanterias_Espana_Europa_v1.xlsx
META = {
 1:("Estática","EN 15512; EN 15620; EN 15629; EN 15635"),
 2:("Estática compacta","Normas aplicables al sistema y documentación de proyecto"),
 3:("Dinámica por gravedad / carros","Manual del fabricante y cálculo de configuración"),
 4:("Dinámica por gravedad","Manual del fabricante; velocidades y cargas de canal"),
 5:("Semiautomático","Manual de operación y mantenimiento; límites del fabricante"),
 6:("Móvil","Manual instalación/operación; cargas y condiciones del suelo"),
 7:("Estática","Tabla de carga por brazo/columna y configuración"),
 8:("Estática","Carga por nivel y módulo; instrucciones de montaje"),
 9:("Estructural","Proyecto, cálculo, carga uniformemente repartida y puntual"),
 10:("Especial","Carga admisible y accesorios específicos"),
 11:("Móvil","Manual del fabricante y capacidad por estante/módulo"),
 12:("Estructura + edificio","Proyecto estructural, acciones ambientales y de uso"),
 13:("Automatizado","Manual de operación y mantenimiento; documentación de seguridad"),
 14:("Almacenamiento químico","Certificado de ensayo, capacidad y compatibilidad química"),
 15:("Almacenamiento químico","Proyecto/ficha, certificación, compatibilidad y APQ aplicable"),
 16:("Contención","Ficha técnica y dimensionado conforme a instalación"),
 17:("Almacenamiento químico","Placa, código de diseño, inspecciones reglamentarias y APQ"),
 18:("Almacenamiento de gases","Normativa de equipos a presión y APQ aplicable; ficha del proveedor"),
 19:("Estática especial","Tabla de carga por brazo, longitud y distribución"),
 20:("Automatizado","Manual de operación, capacidad total y por bandeja"),
}
# Sistemas con catálogo de reglas ITE propio (solo APR convencional). El resto: sin criterio verificado.
CON_CATALOGO = {1}
# Fuera del ámbito de las normas de estanterías (la hoja 'Instrucciones' del Excel exige no usarlas para estos)
FUERA_RACKS = {14, 15, 16, 17, 18}

def texto(p): return subprocess.run(["pdftotext","-layout",str(p),"-"],capture_output=True,text=True,check=True).stdout

def puntos(t):
    pts=[]
    for l in t.splitlines():
        m=re.match(r"^\s{0,8}(\d{1,2})\s+(\S.*?)\s*$",l)
        if m and not l.strip().startswith(("Total","Conformes")):
            n=int(m.group(1))
            if n<=40 and (not pts or n==pts[-1][0]+1):
                pts.append([n,re.split(r"\s{3,}",m.group(2))[0]]); continue
        if pts and re.match(r"^\s{6,}\S",l) and len(l.strip())<80 and not re.match(r"^\s*(N\.º|GSA|LISTA|RESUMEN|Total|Conformes|No |CONCLUSI|Inspector|Página)",l.strip()):
            pts[-1][1]+=" "+l.strip()
    return [{"n":n,"texto":x.strip().rstrip(".")} for n,x in pts]

def main(carpeta):
    out={"version":"0.1.0","origen":"Maquetas de inspección GSA (ITE_20_PDF.zip). Estructura de la ficha; no contiene criterios normativos.",
         "resultados":["OK","NC","NA","NV"],
         "resultados_significado":{"OK":"Conforme","NC":"No conformidad","NA":"No aplica","NV":"No verificado"},
         "columnas":["N.º","Punto a comprobar","Resultado","Gravedad","Observación / medición","Evidencia / foto ID","Acción / recomendación","Responsable / plazo"],
         "gravedad":"ESCALA NO DEFINIDA en las maquetas: se guarda como texto libre hasta que GSA la defina.",
         "cabecera":["Cliente / razón social","Centro / instalación","Dirección","Nave / zona / pasillo","Fecha y hora","N.º expediente","Inspector / empresa","Acompañante / responsable","Fabricante","Modelo / serie","Año instalación","ID equipo / QR","Configuración / dimensiones","Uso / carga almacenada","Documentos revisados","Revisión / fecha documentos","Condiciones / limitaciones","Zonas no accesibles"],
         "cierre":["Conclusión, limitaciones y derivación a especialista","Inspector / firma","Revisión / validación responsable"],
         "sistemas":{}}
    comunes=None
    for i in range(1,21):
        t=texto(Path(carpeta)/f"SYS-{i:02d}.pdf")
        nombre=t.splitlines()[1].strip()
        p=puntos(t)
        total=int(re.search(r"Total de puntos\s+(\d+)",t).group(1))
        assert len(p)==total, (i,len(p),total)
        if comunes is None: comunes=p[:7]
        assert p[:7]==comunes, f"SYS-{i:02d}: puntos 1-7 distintos"
        fam,marco=META[i]
        out["sistemas"][f"SYS-{i:02d}"]={"nombre":nombre,"familia":fam,"marco_a_consultar":marco,
            "criterio":"catalogo_ite_sin_verificar" if i in CON_CATALOGO else "sin_criterio_verificado",
            "fuera_de_normas_de_estanterias":i in FUERA_RACKS,
            "puntos_especificos":p[7:]}
    out["puntos_comunes"]=comunes
    prev=Path("fichas/fichas_sys.v0.1.json")
    if prev.exists() and "reglas_por_punto" in (old:=json.loads(prev.read_text(encoding="utf-8"))):
        out["reglas_por_punto"]=old["reglas_por_punto"]  # mapeo manual punto->reglas: no se pierde al regenerar
    Path("fichas/fichas_sys.v0.1.json").write_text(json.dumps(out,ensure_ascii=False,indent=1)+"\n",encoding="utf-8")
    print("OK", {k:len(v["puntos_especificos"])+7 for k,v in out["sistemas"].items()})
main(sys.argv[1])
