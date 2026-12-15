"""Filtros desplegables de «Sustancia» y «Minerales de mena» de los yacimientos.

Los dos campos vienen como texto libre («Cu/Au», «Zn (Pb/Ag/Au)», «Cris, Mal, Atac, Cpy»…). Aquí se parten en elementos y se
unifican (abreviaturas → nombre, con/sin tilde) para que la interfaz los ofrezca como lista con buscador.
La partición se repite igual en datos.js (compilar → f.tok): ambas leen la MISMA definición, que va en datos/index.json:
  tok = {sep: <regex que parte el texto>, quitar: <regex de lo que se descarta antes de partir>, etq: {clave: etiqueta}}
  clave = el elemento en minúsculas, sin tildes y sin «?».
Uso suelto (parchea datos/index.json sin regenerar nada): python -I -X utf8 tools/filtros_yacimientos.py
La regeneración completa (exportar_gdb_a_datos.escribir) lo llama sola."""
import json
import pathlib
import re
import sys
import unicodedata
from collections import Counter

SEP = r"\s+y/o\s+|[/,;()\-]+|\s+(?:y|o|e)\s+"
# Nombres de elementos: la etiqueta lleva el nombre y el símbolo
ELEMENTOS = {"cu": "Cobre (Cu)", "au": "Oro (Au)", "ag": "Plata (Ag)", "fe": "Hierro (Fe)", "pb": "Plomo (Pb)", "zn": "Zinc (Zn)",
             "mo": "Molibdeno (Mo)", "mn": "Manganeso (Mn)", "co": "Cobalto (Co)", "u": "Uranio (U)", "w": "Tungsteno (W)",
             "ni": "Níquel (Ni)", "hg": "Mercurio (Hg)", "ti": "Titanio (Ti)", "cr": "Cromo (Cr)", "sb": "Antimonio (Sb)",
             "al": "Aluminio (Al)", "li": "Litio (Li)", "as": "Arsénico (As)", "bi": "Bismuto (Bi)", "sn": "Estaño (Sn)", "v": "Vanadio (V)"}
SUSTANCIA = dict(ELEMENTOS, **{"arido": "Áridos", "aridos": "Áridos", "arcillas": "Arcilla", "marmol": "Mármol"})
# Mena: abreviaturas de las tablas → mineral. Las de contexto dudoso se dedujeron de las asociaciones (p. ej. «Mal, Atac, Cris, Cup, Bor, Cs»
# en yacimientos de Cu: Cup = cuprita, Bor = bornita, Cs = calcosina). Lo que no está aquí queda con su propio texto.
MENA = dict(ELEMENTOS)
MENA.update({
    "cris": "Crisocola", "crisocola": "Crisocola", "mal": "Malaquita", "malaquita": "Malaquita", "cpy": "Calcopirita", "calcopirita": "Calcopirita",
    "atac": "Atacamita", "atacamita": "Atacamita", "py": "Pirita", "pirita": "Pirita", "cs": "Calcosina", "calcosina": "Calcosina",
    "bor": "Bornita", "bo": "Bornita", "bornita": "Bornita", "gal": "Galena", "ga": "Galena", "galena": "Galena",
    "cv": "Covelina", "cov": "Covelina", "covelina": "Covelina", "azur": "Azurita", "azurita": "Azurita", "broc": "Brochantita",
    "brochantita": "Brochantita", "cup": "Cuprita", "cuprita": "Cuprita", "mgt": "Magnetita", "magnetita": "Magnetita",
    "hematita": "Hematita", "esp": "Especularita", "especularita": "Especularita", "alm": "Almagre", "almg": "Almagre", "almagre": "Almagre",
    "esf": "Esfalerita", "sph": "Esfalerita", "esfalerita": "Esfalerita", "blenda": "Esfalerita",
    "oro": "Oro (Au)", "plata": "Plata (Ag)", "molibdenita": "Molibdenita", "pirrotina": "Pirrotina", "chalcantita": "Calcantita",
    "oxcu": "Óxidos de cobre", "ox.cu": "Óxidos de cobre", "oxido de cobre": "Óxidos de cobre", "minerales oxidados de cu": "Óxidos de cobre",
    "oxag": "Óxidos de plata", "ox.ag": "Óxidos de plata", "ox.mn": "Óxidos de manganeso", "sfs.ag": "Sulfosales de plata",
    "sulfosales de plata": "Sulfosales de plata", "ripios": "Ripios", "arenas": "Arenas", "arido": "Áridos", "aridos": "Áridos",
})
NULOS = {"", "no especificado", "sin informacion", "sin dato", "s/i", "n/d"}


def clave(t):
    t = unicodedata.normalize("NFD", t).encode("ascii", "ignore").decode().lower().strip().rstrip("?").strip()
    return re.sub(r"\s+", " ", t)


def elementos(texto, sep, quitar=None):
    """Devuelve las claves distintas de un texto (misma lógica que datos.js)."""
    if texto is None or str(texto).startswith("ASS-"):   # «ASS-MN-43» = código de dominio sin resolver
        return []
    s = re.sub(quitar, "", texto) if quitar else texto
    out = []
    for p in re.split(sep, s):
        k = clave(p)
        if k in NULOS or not re.search(r"[a-z]", k) or k in out:
            continue
        out.append(k)
    return out


def construir(campo, valores, etiqueta):
    """valores: textos crudos (uno por registro, con repetidos y None). Devuelve la definición del filtro."""
    alias = SUSTANCIA if campo == "sustancia" else MENA
    quitar = r"\([^)]*\)" if campo == "mena" else None   # en mena lo de paréntesis son leyes y notas («ley: 27% Cu»)
    var, cnt = {}, Counter()
    for v in valores:
        for k in elementos(v, SEP, quitar):
            cnt[k] += 1
    for v in {x for x in valores if x}:   # forma de escribirlo más usada, para las claves sin nombre propio
        for p in re.split(SEP, re.sub(quitar, "", v) if quitar else v):
            k = clave(p)
            if k in cnt:
                var.setdefault(k, Counter())[p.strip().rstrip("?").strip()] += 1
    etq = {}
    for k in cnt:
        if k in alias:
            etq[k] = alias[k]
        else:
            f = var[k].most_common(1)[0][0]
            etq[k] = f[:1].upper() + f[1:]
    por_etq = Counter()
    for v in valores:   # recuento por etiqueta (varias claves pueden compartir etiqueta: «Cris» y «Crisocola»)
        for e in {etq[k] for k in elementos(v, SEP, quitar)}:
            por_etq[e] += 1
    return {"campo": campo, "control": "multi", "etiqueta": etiqueta, "tok": {"sep": SEP, "quitar": quitar, "etq": etq},
            "valores": [[k, n] for k, n in sorted(por_etq.items(), key=lambda kv: (-kv[1], kv[0]))]}


def aplicar(filtros, data, decodificar):
    """Cambia en la lista de filtros de yacimientos los de texto «sustancia» y «mena» por estos desplegables."""
    for i, f in enumerate(filtros):
        if f["campo"] in ("sustancia", "mena") and f["campo"] in data:
            filtros[i] = construir(f["campo"], decodificar(data[f["campo"]]), f["etiqueta"])
    return filtros


def main():
    aqui = pathlib.Path(__file__).resolve().parent
    sys.path.insert(0, str(aqui))
    import datos_lib as L
    datos = aqui.parent / "datos"
    index = json.loads((datos / "index.json").read_text(encoding="utf-8"))
    data = json.loads((datos / "yacimientos.json").read_text(encoding="utf-8"))
    y = index["tipos"]["yacimientos"]
    y["filtros"] = aplicar(y["filtros"], data, L.decodificar)
    (datos / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for f in y["filtros"]:
        if "tok" in f:
            print(f["campo"], len(f["valores"]), "elementos;", f["valores"][:8])


if __name__ == "__main__":
    main()
