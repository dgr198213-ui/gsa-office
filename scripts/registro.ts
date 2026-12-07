/** CLI del registro local. Uso:
 *  npm run registro -- importar datos.json "Cliente" "Nave" "Instalación" [carpeta]
 *  npm run registro -- alertas [AAAA-MM-DD]
 *  npm run registro -- confirmar <idHallazgo> "Nombre" [AAAA-MM-DD]
 *  npm run registro -- reparado <idHallazgo> [AAAA-MM-DD]
 *  npm run registro -- ficha-nueva SYS-07 "Referencia" "Cliente" "Nave" "Equipo" [AAAA-MM-DD]
 *  npm run registro -- punto <idInspeccion> <n> <OK|NC|NA|NV> ["observación"] ["gravedad"] ["foto ID"]
 *  npm run registro -- ficha <idInspeccion>        (puntos y resumen)
 *  npm run registro -- ficha-validar <idInspeccion> "Nombre" [AAAA-MM-DD]
 *  npm run registro -- plantilla SYS-07
 */
import { abrir, importarArchivo, alertas, confirmarHallazgo, marcarReparado, crearInspeccionFicha, registrarPunto, puntosFicha, resumenFicha, validarFicha } from "../src/db/registro";
import { plantillaFicha } from "../src/lib/fichas";

const [cmd, ...a] = process.argv.slice(2);
const hoy = () => new Date().toISOString().slice(0, 10);
const db = abrir();
switch (cmd) {
  case "importar": {
    if (a.length < 4) throw new Error('Uso: importar datos.json "Cliente" "Nave" "Instalación" [carpeta]');
    console.log("Inspección importada, id", importarArchivo(db, a[0], { cliente: a[1], nave: a[2], instalacion: a[3], carpeta: a[4] }));
    break;
  }
  case "alertas": {
    const r = alertas(db, a[0] ?? hoy());
    console.log(r.length ? r.map((x) => `[${x.tipo}] ${x.detalle}`).join("\n") : "Sin alertas.");
    break;
  }
  case "confirmar": confirmarHallazgo(db, Number(a[0]), a[1] ?? "", a[2] ?? hoy()); console.log("Confirmado."); break;
  case "reparado": marcarReparado(db, Number(a[0]), a[1] ?? hoy()); console.log("Marcado como reparado."); break;
  case "ficha-nueva": {
    if (a.length < 5) throw new Error('Uso: ficha-nueva SYS-xx "Referencia" "Cliente" "Nave" "Equipo" [fecha]');
    console.log("Inspección creada, id", crearInspeccionFicha(db, { sistema: a[0], referencia: a[1], cliente: a[2], nave: a[3], instalacion: a[4], fecha: a[5] ?? hoy() }));
    break;
  }
  case "punto": registrarPunto(db, Number(a[0]), Number(a[1]), a[2] ?? "", { observacion: a[3], gravedad: a[4], evidencia: a[5] }); console.log("Punto registrado."); break;
  case "ficha": {
    for (const p of puntosFicha(db, Number(a[0]))) console.log(`${String(p.n).padStart(2)} [${p.resultado ?? "  "}] ${p.texto}${p.observacion ? " — " + p.observacion : ""}`);
    console.log(resumenFicha(db, Number(a[0])));
    break;
  }
  case "ficha-validar": validarFicha(db, Number(a[0]), a[1] ?? "", a[2] ?? hoy()); console.log("Ficha validada."); break;
  case "plantilla": console.log(JSON.stringify(plantillaFicha(a[0] ?? "SYS-01"), null, 1)); break;
  default: console.log("Comandos: importar | alertas | confirmar | reparado | ficha-nueva | punto | ficha | ficha-validar | plantilla");
}
