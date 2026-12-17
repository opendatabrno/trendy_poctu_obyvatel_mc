# Trendy počtu obyvatel městských částí Brna

Jak se měnil počet obyvatel 29 městských částí Brna: sčítání lidu 1961–2021 a roční odhad k 1. 1.
od roku 2008. Data se aktualizují automaticky, web je statická stránka bez knihoven.

- **Web:** https://opendatabrno.github.io/trendy_poctu_obyvatel_mc/ (po zapnutí GitHub Pages)
- **Na data.brno.cz:** stránka [Trendy počtu obyvatel městských částí](https://data.brno.cz/pages/trendy-po-tu-obyvatel-m-stsk-ch-st~1441085558d94728a5154b6a8e96c1c3) (vložení iframem, viz [Vložení](#vložení-do-data-brno-cz))

**Obsah:** [Datové sady](#datové-sady) · [Zdroje](#zdroje) · [Na co si dát pozor](#na-co-si-dát-pozor) ·
[Aktualizace](#aktualizace) · [Kontroly](#kontroly) · [Lokální spuštění](#lokální-spuštění) · [Vložení](#vložení-do-data-brno-cz)

---

## Datové sady

| Soubor | Co obsahuje | Jeden řádek |
|---|---|---|
| [`vystup/mc_scitani.csv`](vystup/mc_scitani.csv) | počet obyvatel podle sčítání 1961, 1970, 1980, 1991, 2001, 2011, 2021 | MČ × sčítání |
| [`vystup/mc_rocne.csv`](vystup/mc_rocne.csv) | roční odhad počtu obyvatel k 1. 1. a složení podle registru MV (občané, cizinci, dočasná ochrana), 2008→ | MČ × rok |
| [`vystup/mc_hranice.geojson`](vystup/mc_hranice.geojson) | hranice 29 MČ (WGS84, zjednodušené) | MČ |
| [`vystup/kontrola.md`](vystup/kontrola.md) | výsledek kontrol posledního zpracování | kontrola |

Řádek `582786 Brno` je celé město. **Nesčítej ho s MČ.** Kódy MČ (`kod_mc`) jsou kódy ČSÚ a sedí s hranicemi
i s [opendatabrno/obyvatele](https://github.com/opendatabrno/obyvatele). CSV jsou v UTF-8 a oddělená čárkou.

### Sloupce `mc_rocne.csv`

| Sloupec | Význam |
|---|---|
| `odhad_obyvatel` | Brno: počet obyvatel podle ČSÚ k 1. 1. MČ: počet obyvatel města podle ČSÚ rozdělený mezi MČ podle registru MV a sčítání 2021 (sloupec `odhad_csu` v [opendatabrno/obyvatele](https://github.com/opendatabrno/obyvatele#sloupce)) |
| `odhad_typ` | `ČSÚ` = oficiální údaj, `odhad` = rozdělení mezi MČ |
| `mv_celkem` | registr MV: občané ČR + cizinci s trvalým nebo přechodným pobytem (od 2023 včetně dočasné ochrany) |
| `mv_obcane`, `mv_cizinci`, `mv_docasna_ochrana` | složení `mv_celkem`; dočasná ochrana je podmnožina cizinců |

## Zdroje

| Zdroj | Co se bere | Jak se stahuje | Frekvence | Licence |
|---|---|---|---|---|
| MV ČR, informativní počty obyvatel, zpracované v [opendatabrno/obyvatele](https://github.com/opendatabrno/obyvatele) | roční řada MČ a Brna | raw CSV z `main` | 1× ročně (leden), ČSÚ stav k 1. 1. v květnu | data MV volně, repozitář MIT |
| ČSÚ, [Sčítání 2021 – otevřená data](https://csu.gov.cz/produkty/vysledky-scitani-2021-otevrena-data) (`sldb2021_pohlavi.csv`) | sčítání 2021 | pevná URL + kontrola SHA-256 | uzavřené | ČSÚ, s uvedením zdroje |
| ČSÚ, [Sčítání 2011 – otevřená data](https://csu.gov.cz/csu/czso/otevrena_data_pro_vysledky_scitani_lidu_domu_a_bytu_2011_sldb_2011) (`sldb_zv.csv`) | sčítání 2011 | pevná URL + SHA-256 | uzavřené | ČSÚ, s uvedením zdroje |
| ČSÚ, Krajská správa v Brně: [Počet obyvatel podle MČ města Brna 1961–2021](https://csu.gov.cz/docs/107540/cd65496a-95f1-7d33-af32-6a236e98874f/1g_mestske_casti.pdf) (PDF) | sčítání 1961–2001 | jednou přepsané do [`data/staticke/`](data/staticke/sldb_mc_1961_2021_csu_jmk.csv), PDF se stahuje jen kvůli hlídání změn | uzavřené | ČSÚ, s uvedením zdroje |
| [data.brno.cz](https://data.brno.cz), vrstva *Hranice městských částí* | hranice MČ | ArcGIS REST (`f=geojson`) | podle RÚIAN | CC BY 4.0, podklad RÚIAN © ČÚZK |

Seznam zdrojů s URL a hashi je v [`data/zdroje.json`](data/zdroje.json).

## Na co si dát pozor

- **Sčítání a roční odhad nejsou na stejném základě.** Do roku 2001 se při sčítání počítal trvalý pobyt,
  v letech 2011 a 2021 obvyklý pobyt. ČSÚ k 1. 1. vychází z evidence pobytu. V roce 2021 je proto Brno podle
  ČSÚ o 5 % menší (378 244) než podle sčítání (398 510). Rozdíl je daný metodikou, ne úbytkem.
- **Roční údaje za MČ jsou odhad.** ČSÚ za MČ Brna ročně nic nevydává. Zpětně k roku 2011 se podíl MČ
  na Brně od sčítání liší nejvýš o 11 % (Brno-jih −10,8 %, Žebětín +9,3 %); viz [`vystup/kontrola.md`](vystup/kontrola.md).
- **Zlom 2011:** ČSÚ přepočítal počty podle sčítání 2011. **Zlom 2023:** ČSÚ i MV započítávají dočasnou ochranu.
- **Registr MV je vyšší než ČSÚ**, v Brně-střed výrazně (105 tis. proti 78 tis. v roce 2026): trvalý pobyt na
  adrese úřadu a cizinci s přechodným pobytem.
- **Sčítání 1961–1980** jsou přepočtená na dnešní hranice MČ (údaj ČSÚ). Vinohrady v roce 1961 nemají údaj.
- Tabulka ČSÚ uvádí výměru Brna 23 018 ha, součet MČ je 23 020 ha (zaokrouhlení ve zdroji).

## Aktualizace

Workflow [**Aktualizace dat**](.github/workflows/aktualizace.yml) běží v lednu až květnu každé pondělí, jinak 1. den
v měsíci, a spustit se dá ručně (*Actions → Aktualizace dat → Run workflow*).

| Co se stane | Co udělá workflow | Co uděláš ty |
|---|---|---|
| Nic nového | nic (výstupy se nezmění) | nic |
| Nová data nebo změna hranic | **pull request** `aktualizace-dat` s výsledkem kontrol | projdi kontroly a změny, PR slouč; web se nasadí sám |
| Kontrola nesedí | PR s názvem začínajícím **„⚠️ Kontrola nesedí“** | zjisti příčinu, neslučuj bez opravy |
| Zdroj nedostupný nebo změnil strukturu | **issue** `vypadek-aktualizace` se stavem stahování; po dalším úspěšném běhu se samo zavře | podívej se do logu, uprav skript |

Roční řada závisí na [opendatabrno/obyvatele](https://github.com/opendatabrno/obyvatele): nová data se tu objeví
až po sloučení tamního PR s daty MV.

[**GitHub Pages**](.github/workflows/pages.yml) nasadí složku `web/` po každém push do `main`, který ji mění.

Nastavení repozitáře: *Settings → Pages → Source: GitHub Actions* a *Settings → Actions → General → Allow GitHub
Actions to create and approve pull requests*.

## Kontroly

[`scripts/kontrola.py`](scripts/kontrola.py) zapíše výsledek do `vystup/kontrola.md`. Při chybě skončí kódem 1.

- 29 MČ v datech i v hranicích, kódy se shodují.
- Součet MČ = Brno ve všech sčítáních. Sčítání 2011 a 2021 z otevřených dat = tabulka ČSÚ.
- Roční řada: každý rok 29 MČ, součet odhadů i registru MV sedí na Brno (tolerance 0,05 %).
- Meziroční změna odhadu MČ nad ±10 % → varování (mimo zlomy 2011 a 2023).
- Podíl MČ na Brně: odhad × sčítání v letech 2011 a 2021 (informativně: jak dobře sedí model).
- Uzavřené zdroje (sčítání) mají stejný SHA-256 jako v `data/zdroje.json`, jinak varování.

## Lokální spuštění

Stačí Python 3.10+ bez dalších balíčků.

```
python scripts/stahni.py      # stáhne zdroje do data/stazene/ (není v gitu)
python scripts/zpracuj.py     # vystup/ a web/data/
python scripts/kontrola.py    # vystup/kontrola.md
python -m http.server 8794 --directory web
```

Pak otevři http://localhost:8794/. Výběr MČ a období se ukládá do adresy (`#mc=551082&obdobi=s1991`), takže jde sdílet.

## Vložení do data.brno.cz

Na Hub stránce iframe karta s adresou `https://opendatabrno.github.io/trendy_poctu_obyvatel_mc/?vlozeni=1`.
Parametr `vlozeni` skryje hlavičku a metodiku a místo nich ukáže krátkou patičku se zdroji. Nadpis, úvod a metodika
patří do textových karet Hubu, kde je vidí i vyhledávače. Hub iframe karta má pevnou výšku: obsah je na počítači
vysoký asi 2 800 px a na mobilu 3 400 px, proto výška 2900 a zapnutý posuvník. Stránka navíc posílá rodičovskému oknu
výšku zprávou `postMessage({type: "trendy-mc-vyska", vyska})` pro případné jiné vložení.

## Licence

Kód: MIT (viz [LICENSE](LICENSE)). Data ve `vystup/` a `web/data/`: CC BY 4.0 s uvedením zdrojů výše
(ČSÚ, MV ČR, data.brno.cz / RÚIAN © ČÚZK).
