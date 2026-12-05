// pages.js - [v8 pages.js] del Pendulum LFO
// A ogni cambio di sistema (e al caricamento) ridisegna la sezione dei parametri:
// mostra solo i dial del sistema, li mette nei loro gruppi, scrive i titoli dei gruppi
// e mette una scheda (panel pnl1-3) sotto ogni gruppo. Uscita -> [thispatcher]
// (messaggi "script sendbox ...").
// Con una lista Multimap aperta ("listopen N" da multimap_place.js) la sezione resta una sola
// scheda vuota sotto la lista; "listclose" rimette la pagina del sistema scelto nel menu.

inlets = 1;
outlets = 1;

// ---------------------------------------------------------------- geometria
// bordi delle celle: World (499.5..560), poi 3 celle uguali fino al bordo destro (737).
// Ogni dial ha lo stesso margine (~7 px) dai bordi della sua scheda.
var B = [499.5, 560, 619, 678, 737];
// y dei titoli e dei dial per le due righe, dial = 44 x 48
var TY = [4, 76];
var RY = [22, 94];
var DW = 44, DH = 48;
var MW = 52, MH = 15;
// schede: 3 px fra una e l'altra, alte come la scheda System (3..166);
// un gruppo di una riga sola occupa la meta' alta (3..72.5) o bassa (75.5..166)
var GAP = 3, PY = [3, 72.5, 75.5, 166];

// ---------------------------------------------------------------- gruppi per sistema
// c = celle [da, a), r = righe [da, a), rows = righe di dial, ognuna centrata nelle sue celle.
// Un gruppo alto due righe con una sola riga di dial la mette a meta' altezza.
// mid = menu (52 x 15) centrati nelle celle fra le due righe, all'altezza dei titoli di riga.
var LAYOUT = [
    // 0 Double
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"], ["damping"]] },
     { t: "Arms", c: [1, 4], r: [0, 2], rows: [["mass1", "mass2"], ["length1", "length2"]] }],
    // 1 Elastic
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"], ["damping"]] },
     { t: "Arms", c: [1, 3], r: [0, 2], rows: [["mass1", "mass2"], ["length1", "length2"]] },
     { t: "Springs", c: [3, 4], r: [0, 2], rows: [["stiffness"]] }],
    // 2 Triple
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"], ["damping"]] },
     { t: "Arms", c: [1, 4], r: [0, 2], rows: [["mass1", "mass2", "mass3"], ["length1", "length2", "length3"]] }],
    // 3 3 Body
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"], ["damping"]], mid: ["edge"] },
     { t: "Bodies", c: [1, 4], r: [0, 1], rows: [["mass1", "mass2", "mass3"]] },
     { t: "Attractor", c: [1, 4], r: [1, 2], rows: [["attx", "atty", "attraction"]] }],
    // 4 Kuramoto: un solo gruppo, l'accoppiamento sotto il clock centrale
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"]] },
     { t: "Clocks", c: [1, 4], r: [0, 2], rows: [["length1", "length2", "length3"], ["coupling"]] }],
    // 5 Magnetic
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"]] },
     { t: "Magnets", c: [1, 4], r: [0, 1], rows: [["magnet1", "magnet2", "magnet3"]] },
     { t: "Pendulum", c: [1, 4], r: [1, 2], rows: [["length1", "height", "damping"]] }],
    // 6 Atwood
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"], ["damping"]] },
     { t: "Masses", c: [1, 3], r: [0, 2], rows: [["mass1"], ["mass2"]] },
     { t: "Rope", c: [3, 4], r: [0, 2], rows: [["length1"]] }],
    // 7 Bounce
    [{ t: "World", c: [0, 1], r: [0, 2], rows: [["gravity"]] },
     { t: "Balls", c: [1, 4], r: [0, 1], rows: [["drop1", "drop2", "drop3"]] },
     { t: "Floor", c: [1, 4], r: [1, 2], rows: [["elasticity", "plateamp", "platefreq"]] }]
];

// tutti i dial della sezione, 3 titoli e 3 schede disponibili
var DIALS = ["gravity", "damping", "mass1", "mass2", "mass3", "length1", "length2", "length3",
    "magnet1", "magnet2", "magnet3", "drop1", "drop2", "drop3", "stiffness", "coupling",
    "height", "elasticity", "plateamp", "platefreq", "attx", "atty", "attraction", "edge"];
var TITLES = ["grp1", "grp2", "grp3"];
var PANELS = ["pnl1", "pnl2", "pnl3"];
// scheda unica sotto la lista Multimap aperta: tutta la sezione
var PANEL_ALL = [B[0] + GAP / 2, PY[0], B[4] - B[0] - GAP / 2, PY[3] - PY[0]];

var listLane = 0;          // lista Multimap aperta (1..3), 0 = nessuna

// ---------------------------------------------------------------- calcolo
// per il sistema s: { nome: [x, y, w, h] } dei dial, titoli [testo, x, y, w] e schede [x, y, w, h]
function layout(s) {
    var pos = {}, titles = [], panels = [];
    var groups = LAYOUT[s];
    for (var g = 0; g < groups.length; g++) {
        var G = groups[g];
        var x0 = B[G.c[0]], x1 = B[G.c[1]];
        // titolo largo quanto il gruppo, testo centrato (textjustification 1) sopra i suoi dial
        titles.push([G.t, x0 + 2, TY[G.r[0]], x1 - x0 - 4]);
        // scheda del gruppo: meta' dello spazio fra due celle per parte, a destra fino al bordo
        var px0 = x0 + GAP / 2, px1 = G.c[1] === 4 ? x1 : x1 - GAP / 2;
        var py0 = G.r[0] === 0 ? PY[0] : PY[2], py1 = G.r[1] === 2 ? PY[3] : PY[1];
        panels.push([px0, py0, px1 - px0, py1 - py0]);
        var tall = G.r[1] - G.r[0] === 2;
        for (var j = 0; j < G.rows.length; j++) {
            var row = G.rows[j], n = row.length;
            // gruppo alto due righe con una riga sola: a meta' altezza
            var y = tall ? (G.rows.length === 2 ? RY[j] : (RY[0] + RY[1]) / 2) : RY[G.r[0]];
            for (var k = 0; k < n; k++) {
                var cx = x0 + (x1 - x0) * (k + 0.5) / n;
                pos[row[k]] = [Math.round(cx - DW / 2), y, DW, DH];
            }
        }
        // menu fra le due righe di dial, alla y dei titoli della seconda riga
        var mid = G.mid || [];
        for (var q = 0; q < mid.length; q++) {
            var mx = x0 + (x1 - x0) * (q + 0.5) / mid.length;
            pos[mid[q]] = [Math.round(mx - MW / 2), TY[1], MW, MH];
        }
    }
    return { pos: pos, titles: titles, panels: panels };
}

function show(p, s) {
    if (s < 0 || s >= LAYOUT.length) return;
    // lista Multimap aperta: la pagina si rimette alla chiusura ("listclose")
    if (listLane) return;
    var L = layout(s);
    for (var i = 0; i < DIALS.length; i++) {
        var o = p.getnamed(DIALS[i]);
        if (!o) continue;
        var r = L.pos[DIALS[i]];
        if (r) {
            outlet(0, "script", "sendbox", DIALS[i], "presentation_rect", r[0], r[1], r[2], r[3]);
            o.hidden = 0;
        } else {
            o.hidden = 1;
        }
    }
    for (var t = 0; t < TITLES.length; t++) {
        var c = p.getnamed(TITLES[t]);
        if (!c) continue;
        if (t < L.titles.length) {
            var T = L.titles[t];
            c.message("set", T[0]);
            outlet(0, "script", "sendbox", TITLES[t], "presentation_rect", T[1], T[2], T[3], 18);
            outlet(0, "script", "sendbox", TITLES[t], "textjustification", 1);
            c.hidden = 0;
        } else {
            c.hidden = 1;
        }
    }
    for (var q = 0; q < PANELS.length; q++) {
        var d = p.getnamed(PANELS[q]);
        if (!d) continue;
        if (q < L.panels.length) {
            var R = L.panels[q];
            outlet(0, "script", "sendbox", PANELS[q], "presentation_rect", R[0], R[1], R[2], R[3]);
            d.hidden = 0;
        } else {
            d.hidden = 1;
        }
    }
}

// sistema scelto nel menu
function current(p) {
    var m = p.getnamed("system");
    return m ? Math.round(Number(m.getvalueof())) : 0;
}

// bang (al caricamento): il sistema si legge dal menu
function bang() {
    show(this.patcher, current(this.patcher));
}

// lista Multimap aperta: via dial e titoli, una sola scheda sotto la lista
function listopen(n) {
    var p = this.patcher;
    listLane = n;
    for (var i = 0; i < DIALS.length; i++) {
        var o = p.getnamed(DIALS[i]);
        if (o) o.hidden = 1;
    }
    for (var t = 0; t < TITLES.length; t++) {
        var c = p.getnamed(TITLES[t]);
        if (c) c.hidden = 1;
    }
    for (var q = 0; q < PANELS.length; q++) {
        var d = p.getnamed(PANELS[q]);
        if (!d) continue;
        if (q === 0) {
            outlet(0, "script", "sendbox", PANELS[q], "presentation_rect", PANEL_ALL[0], PANEL_ALL[1], PANEL_ALL[2], PANEL_ALL[3]);
            d.hidden = 0;
        } else {
            d.hidden = 1;
        }
    }
}

function listclose() {
    listLane = 0;
    show(this.patcher, current(this.patcher));
}

function msg_int(v) {
    show(this.patcher, v);
}

function msg_float(v) {
    show(this.patcher, Math.round(v));
}

// per il generatore del device (node): stesso calcolo delle posizioni
if (typeof module !== "undefined") module.exports = { layout: layout, LAYOUT: LAYOUT, DIALS: DIALS };
