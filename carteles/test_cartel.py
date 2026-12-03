import unittest, copy, json, os, tempfile
from generar_cartel import validar, es_borrador, generar

BASE = json.load(open(os.path.join(os.path.dirname(__file__), "ejemplo_validado.json"), encoding="utf8"))

class T(unittest.TestCase):
    def test_valido(self): self.assertEqual(validar(BASE), [])
    def test_niveles_no_coinciden(self):
        d = copy.deepcopy(BASE); d["carga_nivel_kg"] = [2700]; self.assertTrue(validar(d))
    def test_alturas_desordenadas(self):
        d = copy.deepcopy(BASE); d["alturas_nivel_mm"] = [3000, 1500, 4500, 6000]; self.assertTrue(validar(d))
    def test_cargas_negativas(self):
        d = copy.deepcopy(BASE); d["carga_nivel_kg"][0] = -5; self.assertTrue(validar(d))
    def test_borrador_sin_validacion(self):
        d = copy.deepcopy(BASE); d["validado_por"] = ""; self.assertTrue(es_borrador(d))
    def test_borrador_si_configuracion_no_comprobada(self):
        d = copy.deepcopy(BASE); d["configuracion_comprobada_en_nave"] = False; self.assertTrue(es_borrador(d))
    def test_fuente_generica_no_vale(self):
        d = copy.deepcopy(BASE); d["fuente_cargas_tipo"] = "compendio_generico"
        self.assertTrue(validar(d))
    def test_borrador_sin_tipo_de_fuente(self):
        d = copy.deepcopy(BASE); d["fuente_cargas_tipo"] = ""; self.assertTrue(es_borrador(d))
    def test_no_borrador_si_validado(self): self.assertFalse(es_borrador(BASE))
    def test_genera_pdf(self):
        with tempfile.TemporaryDirectory() as t:
            r = os.path.join(t, "c.pdf"); generar(BASE, r); self.assertGreater(os.path.getsize(r), 1000)

if __name__ == "__main__": unittest.main()
