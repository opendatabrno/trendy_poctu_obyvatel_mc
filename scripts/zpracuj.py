"""Ze stažených zdrojů (data/stazene/) a statické tabulky sčítání sestaví výstupy.

Výstupy:
  vystup/mc_scitani.csv      MČ × sčítání 1961–2021 (ČSÚ)
  vystup/mc_rocne.csv        MČ × rok 2008→ (odhad podle ČSÚ + složení podle MV)
  vystup/mc_hranice.geojson  hranice 29 MČ (WGS84, zjednodušené)
  web/data/data.json         vše, co potřebuje web

Použití:  python scripts/zpracuj.py
"""
import csv
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
STAZENE = KOREN / "data" / "stazene"
STATICKE = KOREN / "data" / "staticke" / "sldb_mc_1961_2021_csu_jmk.csv"
VYSTUP = KOREN / "vystup"
WEB_DATA = KOREN / "web" / "data"

KOD_BRNO = "582786"
ROKY_SCITANI = [1961, 1970, 1980, 1991, 2001, 2011, 2021]
POBYT = {1961: "trvalý", 1970: "trvalý", 1980: "trvalý", 1991: "trvalý", 2001: "trvalý",
         2011: "obvyklý", 2021: "obvyklý"}


def cti_csv(cesta: Path, kodovani: str = "utf-8-sig") -> list[dict]:
    with open(cesta, encoding=kodovani, newline="") as f:
        return list(csv.DictReader(f))


def zapis_csv(cesta: Path, radky: list[dict], sloupce: list[str]) -> None:
    cesta.parent.mkdir(parents=True, exist_ok=True)
    with open(cesta, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=sloupce, lineterminator="\n")
        w.writeheader()
        w.writerows(radky)


def cislo(text: str | None) -> int | None:
    if text is None or str(text).strip() == "":
        return None
    return int(round(float(text)))


def nacti_mc() -> tuple[list[dict], dict]:
    """Seznam MČ (kód, název, výměra) a hodnoty sčítání ze statické tabulky."""
    radky = cti_csv(STATICKE, "utf-8")
    mc, hodnoty = [], {}
    for r in radky:
        hodnoty[r["kod_mc"]] = {rok: cislo(r[str(rok)]) for rok in ROKY_SCITANI}
        if r["kod_mc"] != KOD_BRNO:
            mc.append({"kod": r["kod_mc"], "nazev": r["nazev_mc"], "vymera_ha": cislo(r["vymera_ha"])})
    mc.sort(key=lambda x: x["nazev"].replace("Brno-", "").lower())
    return mc, hodnoty


def scitani_otevrena_data(kody: set[str]) -> dict:
    """Počty obyvatel MČ ze strojově čitelných dat ČSÚ za 2011 a 2021."""
    vysledek = {2011: {}, 2021: {}}
    for r in cti_csv(STAZENE / "sldb2021_pohlavi.csv", "utf-8"):
        # počet obyvatel celkem = řádek bez pohlaví; 44 = MČ/MO, 43 = obec
        if r["ukaz_kod"] == "3162" and not r["pohlavi_kod"] and r["uzemi_kod"] in kody | {KOD_BRNO}:
            vysledek[2021][r["uzemi_kod"]] = int(r["hodnota"])
    for r in cti_csv(STAZENE / "sldb2011_zv.csv", "cp1250"):
        if r["uzkod"] in kody | {KOD_BRNO} and r["uzcis"] in ("43", "44"):
            vysledek[2011][r["uzkod"]] = cislo(r["u01"])
    return vysledek


def main() -> int:
    mc, scitani_pdf = nacti_mc()
    nazvy = {m["kod"]: m["nazev"] for m in mc} | {KOD_BRNO: "Brno"}
    kody = set(nazvy) - {KOD_BRNO}
    od = scitani_otevrena_data(kody)

    # --- sčítání: 2011 a 2021 z otevřených dat, starší roky z tabulky ČSÚ (PDF) ---
    scitani = {}
    radky_sc = []
    for kod in [KOD_BRNO] + [m["kod"] for m in mc]:
        scitani[kod] = {}
        for rok in ROKY_SCITANI:
            if rok in od and kod in od[rok]:
                hodnota, zdroj = od[rok][kod], f"ČSÚ, SLDB {rok}, otevřená data"
            else:
                hodnota, zdroj = scitani_pdf[kod][rok], "ČSÚ, Krajská správa v Brně, tabulka MČ 1961–2021"
            scitani[kod][rok] = hodnota
            radky_sc.append({"rok": rok, "kod_mc": kod, "nazev_mc": nazvy[kod], "obyvatele": "" if hodnota is None else hodnota,
                             "pobyt": POBYT[rok], "zdroj": zdroj})
    zapis_csv(VYSTUP / "mc_scitani.csv", radky_sc, ["rok", "kod_mc", "nazev_mc", "obyvatele", "pobyt", "zdroj"])

    # --- roční řada: odhad podle ČSÚ + složení podle MV ---
    mv = [r for r in cti_csv(STAZENE / "obyvatele_mestske_casti.csv") if r["kod_obce"] == KOD_BRNO]
    obce = {r["rok"]: r for r in cti_csv(STAZENE / "obyvatele_obce.csv") if r["kod_obce"] == KOD_BRNO}
    roky = sorted({int(r["rok"]) for r in mv})
    rocne = {kod: {} for kod in nazvy}
    radky_r = []

    def pridej(rok, kod, odhad, celk, obc, ciz, doch, ofic=False):
        rocne[kod][rok] = {"o": odhad, "m": celk, "c": obc, "z": ciz, "d": doch}
        radky_r.append({"rok": rok, "kod_mc": kod, "nazev_mc": nazvy[kod], "odhad_obyvatel": odhad,
                        "odhad_typ": "ČSÚ" if ofic else "odhad", "mv_celkem": celk, "mv_obcane": obc,
                        "mv_cizinci": ciz, "mv_docasna_ochrana": doch})

    for rok in roky:
        o = obce[str(rok)]
        pridej(rok, KOD_BRNO, cislo(o["odhad_csu"]), cislo(o["obyvatele_celkem"]), cislo(o["obcane_celkem"]),
               cislo(o["cizinci_celkem"]), cislo(o["cizinci_docasna_ochrana"]) or 0,
               ofic=o["obyvatele_csu"] not in ("", None))
        for r in mv:
            if int(r["rok"]) != rok or r["kod_mc"] not in kody:
                continue
            pridej(rok, r["kod_mc"], cislo(r["odhad_csu"]), cislo(r["obyvatele_celkem"]), cislo(r["obcane_celkem"]),
                   cislo(r["cizinci_celkem"]), cislo(r["cizinci_docasna_ochrana"]) or 0)
    zapis_csv(VYSTUP / "mc_rocne.csv", radky_r,
              ["rok", "kod_mc", "nazev_mc", "odhad_obyvatel", "odhad_typ", "mv_celkem", "mv_obcane", "mv_cizinci", "mv_docasna_ochrana"])

    # --- hranice ---
    gj = json.loads((STAZENE / "hranice_mc.geojson").read_text(encoding="utf-8"))
    prvky = []
    for f in gj["features"]:
        kod = str(f["properties"]["kod"])
        prvky.append({"type": "Feature", "properties": {"kod_mc": kod, "nazev_mc": nazvy.get(kod, f["properties"]["nazev"])},
                      "geometry": f["geometry"]})
    hranice = {"type": "FeatureCollection", "features": sorted(prvky, key=lambda p: p["properties"]["kod_mc"])}
    (VYSTUP / "mc_hranice.geojson").write_text(json.dumps(hranice, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # --- data pro web ---
    posledni = roky[-1]
    web = {
        "vytvoreno": None,  # doplní se níže: datum poslední změny obsahu, ne datum běhu
        "rok_posledni": posledni,
        "odhad_posledni_ofic": radky_r and next(r["odhad_typ"] for r in radky_r if r["rok"] == posledni and r["kod_mc"] == KOD_BRNO) == "ČSÚ",
        "roky_scitani": ROKY_SCITANI,
        "roky": roky,
        "pobyt": POBYT,
        "mc": [{"kod": KOD_BRNO, "nazev": "Brno", "vymera_ha": 23018}] + mc,
        "scitani": scitani,
        "rocne": {kod: {str(r): v for r, v in hodn.items()} for kod, hodn in rocne.items()},
        "hranice": hranice,
    }
    WEB_DATA.mkdir(parents=True, exist_ok=True)
    cesta_json = WEB_DATA / "data.json"
    # Datum nechat beze změny, pokud se obsah nezměnil: aktualizace bez nových dat pak nic necommituje.
    web["vytvoreno"] = datetime.now(timezone.utc).date().isoformat()
    if cesta_json.exists():
        stary = json.loads(cesta_json.read_text(encoding="utf-8"))
        novy = json.loads(json.dumps(web, ensure_ascii=False))  # stejné typy klíčů jako po načtení
        if {**stary, "vytvoreno": None} == {**novy, "vytvoreno": None}:
            web["vytvoreno"] = stary["vytvoreno"]
    cesta_json.write_text(json.dumps(web, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for soubor in ("mc_scitani.csv", "mc_rocne.csv", "mc_hranice.geojson"):
        shutil.copyfile(VYSTUP / soubor, WEB_DATA / soubor)
    print(f"Hotovo: {len(mc)} MČ, sčítání {ROKY_SCITANI[0]}–{ROKY_SCITANI[-1]}, roční řada {roky[0]}–{posledni}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
