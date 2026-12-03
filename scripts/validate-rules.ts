import { readFileSync } from "node:fs";
import { Catalogo } from "../rules/schema";

const cat = Catalogo.parse(JSON.parse(readFileSync("rules/ite.v0.1.json", "utf8")));
const por = (e: string) => cat.reglas.filter((r) => r.estado === e).length;
console.log(`OK · ${cat.reglas.length} reglas · verificadas ${por("verificada")} · sin verificar ${por("sin_verificar")} · en revisión ${por("en_revision")}`);
