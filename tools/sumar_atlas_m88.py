"""Suma el Atlas de yacimientos de la III Región (M88) a datos/yacimientos.json SIN regenerar el resto.

Para cuando no conviene rehacer todo desde las GDB; exportar_recursos_a_datos.py ya incluye M88 en una regeneración
completa. Idempotente. Uso: python -I -X utf8 tools/sumar_atlas_m88.py  (después subir DATA_V en datos.js)."""
import argparse
import json
import pathlib
import shutil
import sys
import tempfile
from collections import Counter

AQUI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import datos_lib as L  # noqa: E402
import exportar_gdb_a_datos as G  # noqa: E402
import exportar_recursos_a_datos as R  # noqa: E402

M = "M88"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", type=pathlib.Path, default=G.RAIZ / "datos")
    args = ap.parse_args()
    index = json.loads((args.datos / "index.json").read_text(encoding="utf-8"))
    if any(c.get("m") == M for c in index["cartas"]):
        sys.exit("M88 ya está en datos/.")
    d = json.loads((args.datos / "yacimientos.json").read_text(encoding="utf-8"))
    cols = {k: L.decodificar(v) for k, v in d.items() if k not in ("n", "esc", "lon", "lat", "c")}
    filas = []
    for i in range(d["n"]):
        r = {k: v[i] for k, v in cols.items()}
        r["lon"], r["lat"], r["_c"] = d["lon"][i] / d["esc"], d["lat"][i] / d["esc"], d["c"][i]
        filas.append(r)

    trabajo = pathlib.Path(tempfile.mkdtemp(prefix="geochile_m88_"))
    zips, R.EXTRA_ZIPS = R.EXTRA_ZIPS, []
    vacio = trabajo / "vacio"
    vacio.mkdir()
    R.EXTRA_ZIPS = zips
    R.extraer(vacio, trabajo)
    rep, salida = Counter(), {"yacimientos": [], "geocronologia": [], "estructuras": []}
    R.paquete_access(M, trabajo / M, rep, salida)

    cat = G.cargar_catalogo(G.CATALOGO)[M]
    ci = len(index["cartas"])
    index["cartas"].append({"m": M, "gb": None, "titulo": cat["titulo"], "anio": cat["ano"], "autor": cat["autor"],
                            "escala": cat["escala"], "region": cat["region"]})
    previos = R.indice_atlas(filas)
    nuevos = [r for r in salida["yacimientos"] if not R.duplicado_atlas(r, previos)]
    for r in nuevos:
        r["region"], r["_c"] = r.get("region") or cat["region"], ci

    G.POPUP["yacimientos"] += [("produccion", "Producción"), ("reservas", "Reservas"), ("labores", "Labores"),
                               ("ambiente", "Ambiente"), ("textura", "Textura"), ("ley", "Ley"),
                               ("orientacion", "Orientación"), ("uso", "Uso"), ("mercado", "Mercado"),
                               ("cota", "Cota (m)"), ("referencia", "Referencia")]
    G.FILTROS["yacimientos"] += [("distrito", "texto", "Distrito")]
    tmp = trabajo / "datos"
    G.escribir({"yacimientos": filas + nuevos}, index["cartas"], {"generado": index["generado"]}, tmp)
    index["tipos"]["yacimientos"] = json.loads((tmp / "index.json").read_text(encoding="utf-8"))["tipos"]["yacimientos"]
    shutil.copy(tmp / "yacimientos.json", args.datos / "yacimientos.json")
    (args.datos / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    ing = json.loads((args.datos / "ingesta.json").read_text(encoding="utf-8"))
    ing["recursos"]["paquetes"][M] = {"M88:yacimientos": len(salida["yacimientos"]), "cargados_yacimientos": len(nuevos),
                                      "duplicados_yacimientos": len(salida["yacimientos"]) - len(nuevos)}
    ing["recursos"]["datum"][M] = R.DATUM[M]
    ing["totales"]["yacimientos"] = len(filas) + len(nuevos)
    (args.datos / "ingesta.json").write_text(json.dumps(ing, ensure_ascii=False, indent=1), encoding="utf-8")
    shutil.rmtree(trabajo, ignore_errors=True)
    print("M88:", len(salida["yacimientos"]), "en el atlas ·", len(nuevos), "nuevos · total", len(filas) + len(nuevos))


if __name__ == "__main__":
    main()
