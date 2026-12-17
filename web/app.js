/* Trendy počtu obyvatel městských částí Brna – vykreslení bez knihoven (SVG). Data: data/data.json (scripts/zpracuj.py). */
(() => {
  "use strict";
  const KOD_BRNO = "582786";
  const SVG = "http://www.w3.org/2000/svg";
  const fmt = new Intl.NumberFormat("cs-CZ");
  const fmt1 = new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const cislo = (v) => (v == null ? "–" : fmt.format(v));
  const proc = (v) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + fmt1.format(Math.abs(v)) + " %");
  const rozdil = (v) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + fmt.format(Math.abs(v)));
  const kratsi = (n) => n.replace(/^Brno-/, "");

  // barevné třídy změny v %: 3 kroky úbytku, neutrální střed, 3 kroky růstu
  const HRANICE = [-15, -5, -1, 1, 5, 15];
  const TRIDY = ["--d-3", "--d-2", "--d-1", "--d0", "--d1", "--d2", "--d3"];
  const POPISY = ["pod −15 %", "−15 až −5 %", "−5 až −1 %", "±1 %", "+1 až +5 %", "+5 až +15 %", "nad +15 %"];
  const trida = (v) => { if (v == null) return null; let i = 0; while (i < HRANICE.length && v >= HRANICE[i]) i++; return TRIDY[i]; };
  const barva = (v) => (v == null ? "var(--nic)" : `var(${trida(v)})`);

  const stav = { kod: KOD_BRNO, obdobi: "s1991" };
  let D = null;
  const el = (id) => document.getElementById(id);
  const tooltip = el("tooltip");

  function svg(tag, attrs = {}, rodic) {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
    if (rodic) rodic.appendChild(e);
    return e;
  }
  function text(rodic, x, y, obsah, attrs = {}) { const t = svg("text", { x, y, ...attrs }, rodic); t.textContent = obsah; return t; }
  function pekneKroky(min, max, n = 5) {
    const krok0 = (max - min) / n, mag = 10 ** Math.floor(Math.log10(krok0)), r = krok0 / mag;
    const krok = (r >= 5 ? 10 : r >= 2 ? 5 : r >= 1 ? 2 : 1) * mag;
    const a = Math.floor(min / krok) * krok, b = Math.ceil(max / krok) * krok, out = [];
    for (let v = a; v <= b + krok / 2; v += krok) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }
  const sirka = (box, min) => Math.max(min, Math.round(box.clientWidth || 600));
  function zkratka(v) { return Math.abs(v) >= 1000 ? fmt.format(Math.round(v / 100) / 10).replace(/,0$/, "") + " tis." : fmt.format(v); }

  // ---------- tooltip ----------
  function ukazTip(html, ev) {
    tooltip.innerHTML = html; tooltip.hidden = false;
    const r = tooltip.getBoundingClientRect(), pad = 14;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - pad;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad;
    tooltip.style.left = Math.max(8, x) + "px"; tooltip.style.top = Math.max(8, y) + "px";
  }
  const skryjTip = () => { tooltip.hidden = true; };

  // ---------- data ----------
  const nazev = (kod) => (D.mcMap[kod] || {}).nazev || kod;
  const sc = (kod, rok) => (D.scitani[kod] || {})[rok] ?? null;
  const od = (kod, rok) => ((D.rocne[kod] || {})[rok] || {}).o ?? null;
  const OBDOBI = () => [
    { id: "s1991", text: "1991–2021", popis: "mezi sčítáními 1991 a 2021", od: 1991, do: 2021, zdroj: "sc" },
    { id: "s2011", text: "2011–2021", popis: "mezi sčítáními 2011 a 2021", od: 2011, do: 2021, zdroj: "sc" },
    { id: "r2021", text: `2021–${D.rok_posledni}`, popis: `od 1. 1. 2021 do 1. 1. ${D.rok_posledni} (roční odhad)`, od: 2021, do: D.rok_posledni, zdroj: "od" },
  ];
  const obdobi = () => OBDOBI().find((o) => o.id === stav.obdobi);
  function zmena(kod, o = obdobi()) {
    const f = o.zdroj === "sc" ? sc : od;
    const a = f(kod, o.od), b = f(kod, o.do);
    if (a == null || b == null || a === 0) return { a, b, abs: null, pct: null };
    return { a, b, abs: b - a, pct: (b / a - 1) * 100 };
  }

  // ---------- výběr a URL ----------
  function vyber(kod, zdroj) {
    stav.kod = kod && D.mcMap[kod] ? kod : KOD_BRNO;
    const h = new URLSearchParams(location.hash.slice(1));
    if (stav.kod === KOD_BRNO) h.delete("mc"); else h.set("mc", stav.kod);
    h.set("obdobi", stav.obdobi);
    history.replaceState(null, "", "#" + h.toString());
    if (zdroj !== "select") el("vyber-mc").value = stav.kod;
    vykresli();
  }

  // ---------- dlaždice ----------
  function dlazdice() {
    const k = stav.kod, posl = D.rok_posledni;
    const z1 = zmena(k, { od: 1991, do: 2021, zdroj: "sc" });
    const z2 = zmena(k, { od: 2021, do: posl, zdroj: "od" });
    const podil = k === KOD_BRNO ? null : (sc(k, 2021) / sc(KOD_BRNO, 2021)) * 100;
    const t = (hodnota, popis, cls = "") => `<div class="${cls}"><b>${hodnota}</b><small>${popis}</small></div>`;
    const cl = (v) => (v == null ? "" : v > 1 ? "zmena-plus" : v < -1 ? "zmena-minus" : "");
    el("dlazdice").innerHTML =
      t(cislo(sc(k, 2021)), "obyvatel při sčítání 2021" + (podil != null ? `, ${fmt1.format(podil)} % Brna` : "")) +
      t(proc(z1.pct), `změna 1991–2021 (${rozdil(z1.abs)} obyvatel)`, cl(z1.pct)) +
      t(cislo(od(k, posl)), `obyvatel k 1. 1. ${posl}${k === KOD_BRNO ? " podle ČSÚ" : " (odhad)"}`) +
      t(proc(z2.pct), `změna od 1. 1. 2021 (${rozdil(z2.abs)} obyvatel)`, cl(z2.pct));
    el("nadpis-vyber").textContent = k === KOD_BRNO ? "Celé Brno" : nazev(k);
    document.querySelectorAll("[data-nazev]").forEach((e) => (e.textContent = nazev(k)));
  }

  // ---------- mapa ----------
  let mapaCesty = null;
  function mapa() {
    const box = el("mapa");
    if (!mapaCesty) {
      const W = 600, feats = D.hranice.features;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const lat0 = 49.2 * Math.PI / 180, k = Math.cos(lat0);
      const proj = ([lon, lat]) => [lon * k, -lat];
      const prochazej = (g, fn) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((p) => p.forEach((r) => r.forEach(fn)));
      feats.forEach((f) => prochazej(f.geometry, (c) => { const [x, y] = proj(c); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }));
      const s = W / (maxX - minX), H = Math.round((maxY - minY) * s);
      const s2 = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "Mapa městských částí Brna" }, box);
      mapaCesty = {};
      feats.forEach((f) => {
        const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
        const d = polys.map((p) => p.map((r) => "M" + r.map((c) => { const [x, y] = proj(c); return ((x - minX) * s).toFixed(1) + "," + ((y - minY) * s).toFixed(1); }).join("L") + "Z").join("")).join("");
        const kod = f.properties.kod_mc;
        const p = svg("path", { d, tabindex: 0, role: "button", "data-kod": kod }, s2);
        p.addEventListener("click", () => vyber(stav.kod === kod ? KOD_BRNO : kod));
        p.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); vyber(stav.kod === kod ? KOD_BRNO : kod); } });
        p.addEventListener("mousemove", (e) => { const z = zmena(kod); ukazTip(`<b>${nazev(kod)}</b>${obdobi().text}: ${proc(z.pct)}<br>${cislo(z.a)} → ${cislo(z.b)} obyvatel`, e); });
        p.addEventListener("mouseleave", skryjTip);
        mapaCesty[kod] = p;
      });
      el("legenda-mapa").innerHTML = TRIDY.map((t, i) => `<span><i style="background:var(${t})"></i>${POPISY[i]}</span>`).join("");
    }
    let vybrana = null;
    for (const [kod, p] of Object.entries(mapaCesty)) {
      const z = zmena(kod);
      p.setAttribute("fill", barva(z.pct));
      p.setAttribute("aria-label", `${nazev(kod)}: změna ${obdobi().text} ${proc(z.pct)}`);
      p.setAttribute("aria-pressed", String(kod === stav.kod));
      p.classList.toggle("vybrana", kod === stav.kod);
      if (kod === stav.kod) vybrana = p;
    }
    if (vybrana) vybrana.parentNode.appendChild(vybrana); // obrys vybrané navrch
  }

  // ---------- vývoj ----------
  function vyvoj() {
    const box = el("graf-vyvoj"); box.innerHTML = "";
    const k = stav.kod, W = sirka(box, 320), H = Math.round(Math.min(320, Math.max(240, W * 0.55))), m = { l: 54, r: 14, t: 14, b: 30 };
    const bodyS = D.roky_scitani.map((r) => ({ r, v: sc(k, r) })).filter((b) => b.v != null);
    const bodyO = D.roky.map((r) => ({ r, v: od(k, r) })).filter((b) => b.v != null);
    const vse = [...bodyS, ...bodyO].map((b) => b.v);
    let lo = Math.min(...vse), hi = Math.max(...vse); const pad = (hi - lo) * 0.12 || hi * 0.1;
    const kroky = pekneKroky(Math.max(0, lo - pad), hi + pad, 5);
    lo = kroky[0]; hi = kroky[kroky.length - 1];
    const x0 = 1958, x1 = D.rok_posledni + 1;
    const X = (r) => m.l + ((r - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => H - m.b - ((v - lo) / (hi - lo)) * (H - m.t - m.b);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Vývoj počtu obyvatel ${nazev(k)}: sčítání ${bodyS.map((b) => b.r + " " + cislo(b.v)).join(", ")}; roční odhad ${bodyO[0]?.r}–${D.rok_posledni}.` }, box);
    const g = svg("g", { class: "mrizka" }, s);
    kroky.forEach((v) => { svg("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g); text(s, m.l - 6, Y(v) + 4, zkratka(v), { "text-anchor": "end" }); });
    const osa = svg("g", { class: "osa" }, s);
    svg("line", { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b }, osa);
    [1960, 1970, 1980, 1990, 2000, 2010, 2020].forEach((r) => { if (r >= x0 && r <= x1) text(s, X(r), H - m.b + 18, r, { "text-anchor": "middle" }); });
    // sčítání: tenké přerušované úsečky mezi body (neinterpolovat křivkou), body ≥ 8 px s prstencem
    svg("path", { d: bodyS.map((b, i) => (i ? "L" : "M") + X(b.r) + "," + Y(b.v)).join(""), fill: "none", stroke: "var(--scit)", "stroke-width": 1, "stroke-dasharray": "3 4", opacity: 0.7 }, s);
    // roční odhad: plná 2px čára
    svg("path", { d: bodyO.map((b, i) => (i ? "L" : "M") + X(b.r) + "," + Y(b.v)).join(""), fill: "none", stroke: "var(--odh)", "stroke-width": 2, "stroke-linejoin": "round" }, s);
    bodyS.forEach((b) => svg("circle", { cx: X(b.r), cy: Y(b.v), r: 4.5, fill: "var(--scit)", stroke: "var(--bg)", "stroke-width": 2 }, s));
    // přímé popisky: první a poslední sčítání, poslední odhad
    const prvni = bodyS[0], posl = bodyS[bodyS.length - 1], po = bodyO[bodyO.length - 1];
    if (prvni) text(s, X(prvni.r) + 6, Y(prvni.v) - 8, cislo(prvni.v), { class: "popis" });
    const odhadPod = po && posl && po.v < posl.v;
    if (posl) text(s, X(posl.r) - 6, Y(posl.v) + (odhadPod ? -9 : 18), cislo(posl.v), { class: "popis", "text-anchor": "end" });
    if (po) text(s, X(po.r), Y(po.v) + (odhadPod ? 18 : -9), cislo(po.v), { class: "popis", "text-anchor": "end" });
    // hover: svislý ukazatel + tooltip pro nejbližší rok
    const ukaz = svg("line", { y1: m.t, y2: H - m.b, stroke: "var(--osa)", "stroke-width": 1, visibility: "hidden" }, s);
    const terc = svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent" }, s);
    const roky = [...new Set([...bodyS, ...bodyO].map((b) => b.r))].sort((a, b) => a - b);
    terc.addEventListener("mousemove", (e) => {
      const bb = s.getBoundingClientRect(), xr = ((e.clientX - bb.left) / bb.width) * W;
      const rok = roky.reduce((a, b) => (Math.abs(X(b) - xr) < Math.abs(X(a) - xr) ? b : a), roky[0]);
      ukaz.setAttribute("x1", X(rok)); ukaz.setAttribute("x2", X(rok)); ukaz.setAttribute("visibility", "visible");
      const vs = sc(k, rok), vo = od(k, rok);
      let html = `<b>${rok}</b><table>`;
      if (vs != null) html += `<tr><td>Sčítání (${D.pobyt[rok]} pobyt)</td><td>${cislo(vs)}</td></tr>`;
      if (vo != null) html += `<tr><td>${k === KOD_BRNO ? "ČSÚ" : "Odhad"} k 1. 1.</td><td>${cislo(vo)}</td></tr>`;
      ukazTip(html + "</table>", e);
    });
    terc.addEventListener("mouseleave", () => { ukaz.setAttribute("visibility", "hidden"); skryjTip(); });
    el("legenda-vyvoj").innerHTML = `<span><i class="bod"></i>Sčítání lidu</span><span><i class="cara"></i>${k === KOD_BRNO ? "Počet obyvatel podle ČSÚ k 1. 1." : "Roční odhad k 1. 1."}</span>`;
    el("pozn-vyvoj").textContent = k === KOD_BRNO
      ? "Rozdíl mezi čárou a body v roce 2021 je daný metodikou: sčítání započítalo i lidi bez trvalého pobytu. Skok 2023: dočasná ochrana."
      : "Roční odhad je počet obyvatel Brna podle ČSÚ rozdělený mezi MČ podle registru MV a sčítání 2021; sčítání a odhad nejsou na stejném základě.";
  }

  // ---------- pořadí ----------
  function poradi() {
    const box = el("graf-poradi"); box.innerHTML = "";
    const o = obdobi();
    const rady = D.mc.filter((m) => m.kod !== KOD_BRNO).map((m) => ({ kod: m.kod, ...zmena(m.kod, o) })).filter((r) => r.pct != null).sort((a, b) => b.pct - a.pct);
    const brno = zmena(KOD_BRNO, o).pct;
    const W = sirka(box, 320), uzky = W < 560, rh = 22, m = { l: uzky ? 128 : 190, r: uzky ? 58 : 70, t: 22, b: 8 }, H = m.t + rady.length * rh + m.b;
    // velmi vzdálené hodnoty (např. Útěchov +336 %) ořízneme, aby nezploštily ostatní
    const kladne = rady.map((r) => r.pct).sort((a, b) => b - a);
    let hi = Math.max(0, kladne[0]); const druhe = kladne[1] ?? hi;
    const orez = hi > 2.2 * Math.max(druhe, 1) ? Math.max(druhe * 1.15, 5) : null; if (orez) hi = orez;
    const lo = Math.min(0, ...rady.map((r) => r.pct));
    const a = lo < 0 ? lo * 1.12 - (hi - lo) * 0.04 : 0, b = hi * 1.02;
    const kroky = pekneKroky(a, b, uzky ? 3 : 6).filter((v) => v >= a && v <= b);
    const X = (v) => m.l + ((Math.min(v, b) - a) / (b - a)) * (W - m.l - m.r);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": `Pořadí městských částí podle změny počtu obyvatel ${o.text}` }, box);
    const g = svg("g", { class: "mrizka" }, s);
    kroky.forEach((v) => { svg("line", { x1: X(v), x2: X(v), y1: m.t - 4, y2: H - m.b }, g); text(s, X(v), m.t - 8, (v > 0 ? "+" : v < 0 ? "−" : "") + fmt.format(Math.abs(v)) + " %", { "text-anchor": "middle" }); });
    svg("line", { x1: X(0), x2: X(0), y1: m.t - 4, y2: H - m.b, stroke: "var(--osa)" }, s);
    rady.forEach((r, i) => {
      const y = m.t + i * rh, gr = svg("g", { class: "poradi-radek" + (r.kod === stav.kod ? " vybrana" : ""), tabindex: 0, role: "button", "aria-pressed": String(r.kod === stav.kod), "aria-label": `${nazev(r.kod)}: ${proc(r.pct)}` }, s);
      svg("rect", { class: "pozadi", x: 0, y, width: W, height: rh, fill: r.kod === stav.kod ? "var(--soft)" : "transparent" }, gr);
      text(gr, m.l - 10, y + rh / 2 + 4, kratsi(nazev(r.kod)), { "text-anchor": "end" });
      const x0 = X(0), x1 = X(r.pct), w = Math.max(1.5, Math.abs(x1 - x0));
      svg("rect", { x: Math.min(x0, x1), y: y + 4, width: w, height: rh - 8, rx: 3, fill: barva(r.pct), stroke: r.kod === stav.kod ? "var(--sel)" : "none", "stroke-width": 1.5 }, gr);
      const prerus = orez && r.pct > b;
      if (prerus) text(gr, X(b) - 4, y + rh / 2 + 4, "»", { "text-anchor": "end", class: "popis" });
      text(gr, (r.pct >= 0 ? Math.max(x0, x1) + 6 : Math.min(x0, x1) - 6), y + rh / 2 + 4, proc(r.pct), { "text-anchor": r.pct >= 0 ? "start" : "end", class: r.kod === stav.kod ? "popis" : null });
      const klik = () => vyber(stav.kod === r.kod ? KOD_BRNO : r.kod);
      gr.addEventListener("click", klik);
      gr.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); klik(); } });
      gr.addEventListener("mousemove", (e) => ukazTip(`<b>${nazev(r.kod)}</b>${o.text}: ${proc(r.pct)}<br>${cislo(r.a)} → ${cislo(r.b)} (${rozdil(r.abs)})`, e));
      gr.addEventListener("mouseleave", skryjTip);
    });
    if (brno != null) {
      svg("line", { x1: X(brno), x2: X(brno), y1: m.t - 2, y2: H - m.b, stroke: "var(--fg)", "stroke-width": 1, "stroke-dasharray": "4 3" }, s);
      text(s, X(brno) + 4, H - m.b - 4, `Brno ${proc(brno)}`, { class: "popis" });
    }
  }

  // ---------- složení (MV) ----------
  function slozeni() {
    const box = el("graf-slozeni"); box.innerHTML = "";
    const k = stav.kod, W = sirka(box, 320), H = 260, m = { l: 54, r: 10, t: 12, b: 28 };
    const rady = D.roky.map((r) => { const v = (D.rocne[k] || {})[r]; return v && { r, c: v.c, z: v.z - (v.d || 0), d: v.d || 0, m: v.m }; }).filter(Boolean);
    const hi0 = Math.max(...rady.map((r) => r.c + r.z + r.d));
    const kroky = pekneKroky(0, hi0, 4), hi = kroky[kroky.length - 1];
    const bw = (W - m.l - m.r) / rady.length;
    const Y = (v) => H - m.b - (v / hi) * (H - m.t - m.b);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Občané a cizinci v registru MV, ${nazev(k)}, ${rady[0].r}–${rady[rady.length - 1].r}` }, box);
    const g = svg("g", { class: "mrizka" }, s);
    kroky.forEach((v) => { svg("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g); text(s, m.l - 6, Y(v) + 4, zkratka(v), { "text-anchor": "end" }); });
    const barvy = { c: "var(--s1)", z: "var(--s2)", d: "var(--s3)" };
    rady.forEach((r, i) => {
      const x = m.l + i * bw + bw * 0.18, w = bw * 0.64;
      let zakl = 0; const gr = svg("g", {}, s);
      ["c", "z", "d"].forEach((klic) => {
        const v = r[klic]; if (!v) return;
        const y1 = Y(zakl + v), y0 = Y(zakl), mezera = zakl > 0 ? 2 : 0;
        svg("rect", { x, y: y1, width: w, height: Math.max(0.5, y0 - y1 - mezera), fill: barvy[klic], rx: klic === "c" && !r.z && !r.d ? 3 : 0 }, gr);
        zakl += v;
      });
      const krokPopisu = bw < 22 ? 5 : bw < 40 ? 2 : 1;
      if ((rady.length - 1 - i) % krokPopisu === 0) text(s, x + w / 2, H - m.b + 17, r.r, { "text-anchor": "middle" });
      const terc = svg("rect", { x: m.l + i * bw, y: m.t, width: bw, height: H - m.t - m.b, fill: "transparent" }, s);
      terc.addEventListener("mousemove", (e) => ukazTip(`<b>1. 1. ${r.r}</b><table><tr><td>Občané ČR</td><td>${cislo(r.c)}</td></tr><tr><td>Cizinci</td><td>${cislo(r.z)}</td></tr>${r.d ? `<tr><td>Dočasná ochrana</td><td>${cislo(r.d)}</td></tr>` : ""}<tr><td><b>Celkem MV</b></td><td><b>${cislo(r.m)}</b></td></tr></table>`, e));
      terc.addEventListener("mouseleave", skryjTip);
    });
    svg("line", { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: "var(--osa)" }, s);
    el("legenda-slozeni").innerHTML = `<span><i style="background:var(--s1)"></i>Občané ČR</span><span><i style="background:var(--s2)"></i>Cizinci s pobytem</span><span><i style="background:var(--s3)"></i>Dočasná ochrana (od 2023)</span>`;
  }

  // ---------- tabulka ----------
  const tab = { klic: "nazev", smer: 1 };
  function tabulka() {
    const posl = D.rok_posledni;
    const sloupce = [
      { k: "nazev", t: "Městská část" },
      ...D.roky_scitani.map((r) => ({ k: "s" + r, t: "Sčítání " + r, f: cislo })),
      { k: "o2021", t: "1. 1. 2021", f: cislo },
      { k: "oP", t: `1. 1. ${posl}`, f: cislo },
      { k: "z1", t: "Změna 1991–2021", f: proc, z: true },
      { k: "z2", t: `Změna 2021–${posl}`, f: proc, z: true },
    ];
    const radky = D.mc.map((m) => {
      const r = { kod: m.kod, nazev: m.nazev };
      D.roky_scitani.forEach((rok) => (r["s" + rok] = sc(m.kod, rok)));
      r.o2021 = od(m.kod, 2021); r.oP = od(m.kod, posl);
      r.z1 = zmena(m.kod, { od: 1991, do: 2021, zdroj: "sc" }).pct;
      r.z2 = zmena(m.kod, { od: 2021, do: posl, zdroj: "od" }).pct;
      return r;
    });
    const brno = radky.find((r) => r.kod === KOD_BRNO), ost = radky.filter((r) => r.kod !== KOD_BRNO);
    ost.sort((a, b) => {
      const x = a[tab.klic], y = b[tab.klic];
      if (tab.klic === "nazev") return tab.smer * kratsi(x).localeCompare(kratsi(y), "cs");
      return tab.smer * ((x ?? -Infinity) - (y ?? -Infinity));
    });
    const t = el("tabulka");
    t.innerHTML = `<caption class="mut" style="caption-side:bottom;text-align:left;padding:6px 10px">Sčítání: do 2001 trvalý, od 2011 obvyklý pobyt. 1. 1.: Brno podle ČSÚ, MČ odhad.</caption><thead><tr>${sloupce.map((c) => `<th scope="col" aria-sort="${tab.klic === c.k ? (tab.smer > 0 ? "ascending" : "descending") : "none"}"><button data-k="${c.k}">${c.t}</button></th>`).join("")}</tr></thead><tbody>${[brno, ...ost].map((r) => `<tr class="${r.kod === KOD_BRNO ? "brno" : ""}${r.kod === stav.kod ? " vybrana" : ""}">${sloupce.map((c, i) => {
      const v = r[c.k]; const cls = c.z && v != null ? (v > 1 ? "plus" : v < -1 ? "minus" : "") : "";
      return i === 0 ? `<th scope="row" style="text-align:left;font-weight:inherit">${v}</th>` : `<td class="${cls}">${c.f(v)}</td>`;
    }).join("")}</tr>`).join("")}</tbody>`;
    t.querySelectorAll("thead button").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.k; tab.smer = tab.klic === k ? -tab.smer : (k === "nazev" ? 1 : -1); tab.klic = k; tabulka();
    }));
  }

  // ---------- vše ----------
  function vykresli() {
    document.querySelectorAll("[data-obdobi-text]").forEach((e) => (e.textContent = obdobi().popis));
    dlazdice(); mapa(); vyvoj(); poradi(); slozeni(); tabulka();
    posliVysku();
  }
  function posliVysku() {
    if (window.parent !== window) window.parent.postMessage({ type: "trendy-mc-vyska", vyska: document.documentElement.scrollHeight }, "*");
  }

  async function start() {
    const p = new URLSearchParams(location.search);
    if (p.has("vlozeni")) document.body.classList.add("vlozeni");
    D = await (await fetch("data/data.json")).json();
    D.mcMap = Object.fromEntries(D.mc.map((m) => [m.kod, m]));
    const h = new URLSearchParams(location.hash.slice(1));
    if (OBDOBI().some((o) => o.id === h.get("obdobi"))) stav.obdobi = h.get("obdobi");
    document.querySelectorAll("[data-rok-posledni]").forEach((e) => (e.textContent = D.rok_posledni));
    const sel = el("vyber-mc");
    sel.innerHTML = `<option value="${KOD_BRNO}">Celé Brno</option>` + D.mc.filter((m) => m.kod !== KOD_BRNO).map((m) => `<option value="${m.kod}">${m.nazev}</option>`).join("");
    sel.addEventListener("change", () => vyber(sel.value, "select"));
    el("vyber-obdobi").innerHTML = OBDOBI().map((o) => `<label><input type="radio" name="obdobi" value="${o.id}"${o.id === stav.obdobi ? " checked" : ""}><span>${o.text}</span></label>`).join("");
    el("vyber-obdobi").addEventListener("change", (e) => { stav.obdobi = e.target.value; vyber(stav.kod); });
    const d = new Date(D.vytvoreno);
    el("aktualizace").textContent = `Data naposledy zpracována ${d.toLocaleDateString("cs-CZ")}. Roční údaje k 1. 1. ${D.rok_posledni}.`;
    document.querySelectorAll("[data-aktualizace]").forEach((e) => (e.textContent = `Roční údaje k 1. 1. ${D.rok_posledni}, zpracováno ${d.toLocaleDateString("cs-CZ")}.`));
    vyber(h.get("mc") || KOD_BRNO);
    let casovac = null, posledniSirka = innerWidth;
    addEventListener("resize", () => {
      clearTimeout(casovac);
      casovac = setTimeout(() => { if (innerWidth !== posledniSirka) { posledniSirka = innerWidth; vyvoj(); poradi(); slozeni(); } posliVysku(); }, 150);
    });
    addEventListener("hashchange", () => {
      const n = new URLSearchParams(location.hash.slice(1));
      const o = n.get("obdobi");
      if (OBDOBI().some((x) => x.id === o) && o !== stav.obdobi) {
        stav.obdobi = o;
        el("vyber-obdobi").querySelector(`input[value="${o}"]`).checked = true;
      }
      if ((n.get("mc") || KOD_BRNO) !== stav.kod || o) vyber(n.get("mc") || KOD_BRNO);
    });
  }
  start().catch((e) => { el("obsah").insertAdjacentHTML("afterbegin", `<p role="alert">Data se nepodařilo načíst: ${e.message}</p>`); });
})();
