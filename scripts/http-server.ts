/** API local: solo escucha en 127.0.0.1. Con GSA_API_TOKEN exige 'Authorization: Bearer <token>'. */
import { crearServidorHttp } from "../src/adapters/http";

const puerto = Number(process.env.PORT ?? 8787);
crearServidorHttp().listen(puerto, "127.0.0.1", () => console.log(`GSA API en http://127.0.0.1:${puerto}  (GET /tools, GET /openai/tools, POST /tools/<nombre>)`));
