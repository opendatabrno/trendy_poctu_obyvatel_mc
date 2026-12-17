"""Stáhne zdrojová data podle data/zdroje.json do data/stazene/.

Průběžné zdroje (MV, hranice) se stahují pokaždé. Uzavřené zdroje (sčítání)
jen když chybí. U uzavřených se spočítá SHA-256 a porovná s hodnotou
v zdroje.json; výsledek se zapíše do data/stazene/stav.json, kontrola ho čte.

Použití:  python scripts/stahni.py [--vse]   (--vse stáhne znovu i uzavřené zdroje)
"""
import hashlib
import json
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
ZDROJE = KOREN / "data" / "zdroje.json"
CIL = KOREN / "data" / "stazene"
HLAVICKY = {"User-Agent": "trendy-poctu-obyvatel-mc (github.com/opendatabrno/trendy_poctu_obyvatel_mc)"}


def sha256(cesta: Path) -> str:
    h = hashlib.sha256()
    with open(cesta, "rb") as f:
        for blok in iter(lambda: f.read(1 << 20), b""):
            h.update(blok)
    return h.hexdigest()


def stahni(url: str, cesta: Path, pokusy: int = 3) -> None:
    for pokus in range(1, pokusy + 1):
        try:
            req = urllib.request.Request(url, headers=HLAVICKY)
            with urllib.request.urlopen(req, timeout=120) as odp:
                data = odp.read()
            if not data:
                raise ValueError("prázdná odpověď")
            docasny = cesta.with_suffix(cesta.suffix + ".part")
            docasny.write_bytes(data)
            docasny.replace(cesta)
            return
        except Exception as chyba:  # noqa: BLE001 - chceme zkusit znovu při jakékoli chybě sítě
            print(f"  pokus {pokus}/{pokusy} selhal: {chyba}")
            if pokus == pokusy:
                raise
            time.sleep(5 * pokus)


def main() -> int:
    vse = "--vse" in sys.argv
    CIL.mkdir(parents=True, exist_ok=True)
    zdroje = json.loads(ZDROJE.read_text(encoding="utf-8"))["zdroje"]
    stav = {"stazeno": datetime.now(timezone.utc).isoformat(timespec="seconds"), "zdroje": {}}
    chyby = 0
    for z in zdroje:
        cesta = CIL / z["soubor"]
        if z["prubezny"] or vse or not cesta.exists():
            print(f"Stahuji {z['id']} …")
            try:
                stahni(z["url"], cesta)
            except Exception as chyba:  # noqa: BLE001
                print(f"  CHYBA: {chyba}")
                chyby += 1
                stav["zdroje"][z["id"]] = {"chyba": str(chyba)}
                continue
        else:
            print(f"{z['id']}: už stažené, přeskakuji")
        h = sha256(cesta)
        ocekavany = z.get("sha256")
        stav["zdroje"][z["id"]] = {
            "soubor": z["soubor"],
            "velikost": cesta.stat().st_size,
            "sha256": h,
            "shoda_hash": None if z["prubezny"] or not ocekavany else h == ocekavany,
        }
    (CIL / "stav.json").write_text(json.dumps(stav, ensure_ascii=False, indent=2), encoding="utf-8")
    if chyby:
        print(f"Nepodařilo se stáhnout {chyby} zdrojů.")
        return 1
    print("Hotovo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
