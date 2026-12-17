"""Kontroly výstupů. Výsledek zapíše do vystup/kontrola.md.

Návratový kód: 0 = vše v pořádku nebo jen varování, 1 = chyba (výstup nepoužívat).

Použití:  python scripts/kontrola.py
"""
import csv
import json
import sys
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
VYSTUP = KOREN / "vystup"
STAZENE = KOREN / "data" / "stazene"
ZDROJE = KOREN / "data" / "zdroje.json"
STATICKE = KOREN / "data" / "staticke" / "sldb_mc_1961_2021_csu_jmk.csv"
KOD_BRNO = "582786"
POCET_MC = 29
MEZIROCNI_LIMIT = 0.10      # změna odhadu MČ za rok nad 10 % → varování
ROKY_ZLOMU = {2011, 2023}   # ČSÚ: přepočet podle sčítání 2011; od 2023 dočasná ochrana


def cti(cesta, kod="utf-8"):
    with open(cesta, encoding=kod, newline="") as f:
        return list(csv.DictReader(f))


def main() -> int:
    vysledky = []  # (stav, název, detail)

    def zapis(ok: bool | None, nazev: str, detail: str = ""):
        vysledky.append(("OK" if ok else ("VAROVÁNÍ" if ok is None else "CHYBA"), nazev, detail))

    sc = cti(VYSTUP / "mc_scitani.csv")
    ro = cti(VYSTUP / "mc_rocne.csv")
    gj = json.loads((VYSTUP / "mc_hranice.geojson").read_text(encoding="utf-8"))
    kody_sc = {r["kod_mc"] for r in sc} - {KOD_BRNO}

    # 1. počet MČ
    zapis(len(kody_sc) == POCET_MC, "Sčítání: 29 městských částí", f"nalezeno {len(kody_sc)}")
    kody_hr = {f["properties"]["kod_mc"] for f in gj["features"]}
    zapis(kody_hr == kody_sc, "Hranice: stejné kódy MČ jako data", f"chybí v hranicích {sorted(kody_sc - kody_hr)}, navíc {sorted(kody_hr - kody_sc)}")

    # 2. součty sčítání = Brno
    chyby = []
    for rok in sorted({r["rok"] for r in sc}):
        radky = [r for r in sc if r["rok"] == rok]
        brno = next(int(r["obyvatele"]) for r in radky if r["kod_mc"] == KOD_BRNO)
        soucet = sum(int(r["obyvatele"] or 0) for r in radky if r["kod_mc"] != KOD_BRNO)
        if soucet != brno:
            chyby.append(f"{rok}: součet MČ {soucet} × Brno {brno}")
    zapis(not chyby, "Sčítání: součet MČ = Brno ve všech letech", "; ".join(chyby))

    # 3. otevřená data 2011/2021 = tabulka ČSÚ (PDF)
    pdf = {r["kod_mc"]: r for r in cti(STATICKE)}
    rozdily = []
    for r in sc:
        if r["rok"] in ("2011", "2021") and r["obyvatele"]:
            v_pdf = int(pdf[r["kod_mc"]][r["rok"]])
            if int(r["obyvatele"]) != v_pdf:
                rozdily.append(f"{r['nazev_mc']} {r['rok']}: OD {r['obyvatele']} × PDF {v_pdf}")
    zapis(not rozdily, "Sčítání 2011 a 2021: otevřená data = tabulka ČSÚ", "; ".join(rozdily))

    # 4. roční řada: každý rok 29 MČ + Brno, součet odhadů ≈ Brno
    roky = sorted({int(r["rok"]) for r in ro})
    chyby, var = [], []
    for rok in roky:
        radky = [r for r in ro if int(r["rok"]) == rok]
        mc = [r for r in radky if r["kod_mc"] != KOD_BRNO]
        if len(mc) != POCET_MC:
            chyby.append(f"{rok}: {len(mc)} MČ")
            continue
        brno = next(r for r in radky if r["kod_mc"] == KOD_BRNO)
        s_odhad = sum(int(r["odhad_obyvatel"]) for r in mc)
        s_mv = sum(int(r["mv_celkem"]) for r in mc)
        if abs(s_odhad - int(brno["odhad_obyvatel"])) > 0.0005 * int(brno["odhad_obyvatel"]):
            chyby.append(f"{rok}: součet odhadů {s_odhad} × Brno {brno['odhad_obyvatel']}")
        elif s_odhad != int(brno["odhad_obyvatel"]):
            var.append(f"{rok}: {s_odhad - int(brno['odhad_obyvatel']):+d}")
        if abs(s_mv - int(brno["mv_celkem"])) > 0.0005 * int(brno["mv_celkem"]):
            chyby.append(f"{rok}: součet MV {s_mv} × Brno {brno['mv_celkem']}")
    zapis(not chyby, f"Roční řada {roky[0]}–{roky[-1]}: 29 MČ a součty sedí na Brno (tolerance 0,05 %)", "; ".join(chyby))
    if var:
        zapis(None, "Roční řada: drobné rozdíly součtu odhadů MČ proti Brnu (cizinci bez určené MČ)", ", ".join(var))

    # 5. meziroční skoky
    podle = {}
    for r in ro:
        podle.setdefault(r["kod_mc"], {})[int(r["rok"])] = int(r["odhad_obyvatel"])
    skoky = []
    for kod, rady in podle.items():
        for rok in sorted(rady)[1:]:
            if rok in ROKY_ZLOMU or rok - 1 not in rady:
                continue
            zmena = rady[rok] / rady[rok - 1] - 1
            if abs(zmena) > MEZIROCNI_LIMIT:
                nazev = next(r["nazev_mc"] for r in ro if r["kod_mc"] == kod)
                skoky.append(f"{nazev} {rok}: {zmena:+.1%}")
    zapis(True if not skoky else None, f"Meziroční změna odhadu MČ do ±{MEZIROCNI_LIMIT:.0%} (mimo zlomy {sorted(ROKY_ZLOMU)})", "; ".join(skoky))

    # 6. odhad × sčítání v letech sčítání (informativně: jak dobře model rozděluje město mezi MČ).
    #    Úrovně se liší metodicky (bilance ČSÚ × obvyklý pobyt při sčítání), proto se porovnávají podíly MČ na Brně.
    sc_map = {(r["kod_mc"], int(r["rok"])): int(r["obyvatele"]) for r in sc if r["obyvatele"]}
    nazvy = {r["kod_mc"]: r["nazev_mc"] for r in sc}
    for rok in (2011, 2021):
        if (KOD_BRNO, rok) not in sc_map or rok not in podle.get(KOD_BRNO, {}):
            continue
        uroven = podle[KOD_BRNO][rok] / sc_map[(KOD_BRNO, rok)] - 1
        odch = []
        for kod in kody_sc:
            if (kod, rok) in sc_map and rok in podle.get(kod, {}):
                podil_odhad = podle[kod][rok] / podle[KOD_BRNO][rok]
                podil_sc = sc_map[(kod, rok)] / sc_map[(KOD_BRNO, rok)]
                odch.append((podil_odhad / podil_sc - 1, kod))
        odch.sort()
        nejhorsi = [o for o in odch if abs(o[0]) > 0.05]
        detail = f"Brno: odhad k 1. 1. proti sčítání {uroven:+.1%} (metodika); podíl MČ na Brně max. odchylka {max(abs(o[0]) for o in odch):.1%}"
        if nejhorsi:
            detail += "; nad 5 %: " + ", ".join(f"{nazvy[k]} {o:+.1%}" for o, k in nejhorsi)
        zapis(True if not nejhorsi else None, f"Odhad k 1. 1. {rok} × sčítání {rok} (podíly MČ)", detail)

    # 7. hash uzavřených zdrojů
    stav = json.loads((STAZENE / "stav.json").read_text(encoding="utf-8"))["zdroje"]
    zmenene = [k for k, v in stav.items() if v.get("shoda_hash") is False]
    zapis(True if not zmenene else None, "Uzavřené zdroje (sčítání) beze změny", f"změnil se obsah: {', '.join(zmenene)}" if zmenene else "")

    # zápis
    radky = ["# Kontrola dat", "", "| Stav | Kontrola | Detail |", "|---|---|---|"]
    for stav_k, nazev, detail in vysledky:
        radky.append(f"| {stav_k} | {nazev} | {detail.replace('|', '/')} |")
    pocet_chyb = sum(1 for v in vysledky if v[0] == "CHYBA")
    pocet_var = sum(1 for v in vysledky if v[0] == "VAROVÁNÍ")
    radky += ["", f"Chyby: {pocet_chyb}, varování: {pocet_var}."]
    (VYSTUP / "kontrola.md").write_text("\n".join(radky) + "\n", encoding="utf-8")
    print("\n".join(radky))
    return 1 if pocet_chyb else 0


if __name__ == "__main__":
    sys.exit(main())
