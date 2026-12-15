"""Capa 📍 «Grandes yacimientos» (compilación, NO sale de las GDB): tools/grandes_yacimientos.csv -> datos/.

Idempotente. `escribir()` de exportar_gdb_a_datos.py la llama al final, porque regenera index.json.
Suelto: python -I -X utf8 tools/sumar_grandes_yacimientos.py  (después subir DATA_V, como siempre).
Solo trae yacimientos ausentes de la capa «Yacimientos minerales» de las GDB.
"""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import datos_lib as L  # noqa: E402

CSV = AQUI / "grandes_yacimientos.csv"
TIPO = "grandes"
NOTA = ("Compilación no oficial basada en el Atlas de yacimientos de EduCore (GRAIPH), consultado el 14-12-2026; no sale de las cartas oficiales. "
        "«Verificación» se refiere a la existencia y el estado; sustancia, modelo y franja no se contrastaron una a una.")
CAMPOS = [("nombre", "Nombre"), ("sustancia", "Sustancia"), ("tipo_yacimiento", "Tipo / modelo"),
          ("franja", "Franja metalogénica"), ("estado", "Estado"), ("region", "Región"), ("subtipo", "Recurso"),
          ("verificacion", "Verificación"), ("fuente", "Fuente"), ("fuente_url", "Enlace")]
FILTROS = [("subtipo", "multi", "Tipo de recurso"), ("estado", "multi", "Estado"), ("franja", "multi", "Franja metalogénica"),
           ("verificacion", "multi", "Verificación"),
           ("region", "multi", "Región"), ("sustancia", "texto", "Sustancia"), ("nombre", "texto", "Nombre")]


def sumar(out):
    filas = list(csv.DictReader(CSV.open(encoding="utf-8")))
    ruta = out / "index.json"
    index = json.loads(ruta.read_text(encoding="utf-8"))
    cartas = [c for c in index["cartas"] if not c.get("nota")]
    n_carta = len(cartas)
    index["cartas"] = cartas + [{"titulo": "Grandes yacimientos (compilación)", "nota": NOTA}]
    data = {"n": len(filas), "esc": 100000,
            "lon": [round(float(r["lon"]) * 1e5) for r in filas],
            "lat": [round(float(r["lat"]) * 1e5) for r in filas],
            "c": [n_carta] * len(filas)}
    for campo, _ in CAMPOS:
        data[campo] = L.columna([r[campo] for r in filas])
    destino = out / f"{TIPO}.json"
    destino.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    filtros = []
    for campo, control, etiqueta in FILTROS:
        f = {"campo": campo, "control": control, "etiqueta": etiqueta}
        if control == "multi":
            cnt = Counter(r[campo] for r in filas if r[campo])
            f["valores"] = [[k, n] for k, n in sorted(cnt.items(), key=lambda kv: (-kv[1], kv[0]))]
        filtros.append(f)
    index["tipos"][TIPO] = {"archivo": f"datos/{TIPO}.json", "n": len(filas),
                            "titulo": "Grandes yacimientos (compilación)", "filtros": filtros,
                            "popup": [list(p) for p in CAMPOS], "color_por": "subtipo",
                            "bytes": destino.stat().st_size}
    ruta.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return len(filas)


if __name__ == "__main__":
    print(sumar(AQUI.parent / "datos"), "yacimientos")
