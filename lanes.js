// lanes.js - v8ui di una corsia di uscita del Pendulum LFO
// Argomento (jsarguments): 1, 2 o 3 = quale uscita.
// Riceve ~30 volte al secondo "o1 o2 o3 sys v0 ... v7 tsim" da [p tap] e disegna:
// numero colorato, nome dell'uscita nel sistema attivo, traccia degli ultimi ~3 s e, a destra,
// la linguetta dei map con quanti degli 8 map dell'uscita sono usati.
// Un clic sulla linguetta apre o chiude la lista degli 8 map (multimap_place.js la mette al
// posto della sezione Physics). Niente fondo: sotto c'e' il pozzo LCD del device (panel "well").

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

var LANE = 0;
if (jsarguments.length > 1) LANE = Math.max(0, Math.min(2, Math.round(Number(jsarguments[1])) - 1));

// colori delle uscite: uguali in visualizer.js e mmhead.js
var COLORS = [[1.0, 0.36, 0.33], [0.36, 0.85, 0.42], [0.33, 0.58, 1.0]];

// nome delle tre uscite per ogni sistema, nell'ordine del menu (uguali in mmhead.js)
var NAMES = [
    ["Angle 1", "Angle 2", "Reach"],
    ["Angle 1", "Angle 2", "Stretch"],
    ["Angle 1", "Angle 2", "Angle 3"],
    ["Speed 1", "Speed 2", "Speed 3"],
    ["Phase 1", "Phase 2", "Phase 3"],
    ["Near 1", "Near 2", "Near 3"],
    ["Swing", "Radius", "Spin"],
    ["Ball 1", "Ball 2", "Ball 3"]
];

var HIST = 90;
var CHIP_W = 29;                // linguetta dei map
var POLL = 15;                  // ogni quanti fotogrammi (~0.5 s) si ricontano i map
var hist = [];
var sys = -1;
var maps = 0, open = 0, tick = 0;

function list() {
    var a = arrayfromargs(arguments);
    var s = Math.round(a[3]);
    // cambio sistema: la traccia riparte vuota
    if (s !== sys) {
        hist = [];
        sys = s;
    }
    var v = a[LANE];
    if (v === undefined) return;
    hist.push(Math.max(0, Math.min(1, v)));
    if (hist.length > HIST) hist.shift();
    if (++tick >= POLL) {
        tick = 0;
        refresh(this.patcher);
    }
    mgraphics.redraw();
}

// ---------------------------------------------------------------- MultiMap della corsia

// il patcher dentro il bpatcher mmapN (zs.MultiMap incorporato)
function multimap(p) {
    var b = p ? p.getnamed("mmap" + (LANE + 1)) : null;
    return b ? b.subpatcher() : null;
}

// map usati: in ogni riga (Abl.MapUi) la X che toglie il map e' visibile solo se la riga e' mappata
function countMaps(mm) {
    var n = 0;
    for (var o = mm.firstobject; o; o = o.nextobject) {
        // in JS un bpatcher (e un [p]) ha maxclass "jpatcher": le righe sono quelle con la X
        if (o.maxclass !== "jpatcher" && o.maxclass !== "bpatcher") continue;
        var row = o.subpatcher();
        var x = row ? row.getnamed("live.text[2]") : null;
        if (x && !x.hidden) n++;
    }
    return n;
}

function refresh(p) {
    var mm = multimap(p);
    if (!mm) return;
    var b = mm.getnamed("multimapbutton");
    if (b) {
        // la freccia del MultiMap stava sopra il campo Max del primo map: resta nascosta,
        // apre e chiude la linguetta di questa corsia
        if (!b.hidden) b.hidden = 1;
        open = Number(b.getvalueof()) ? 1 : 0;
    }
    maps = countMaps(mm);
}

function onclick(x, y, but) {
    var w = this.box.rect[2] - this.box.rect[0];
    if (x < w - CHIP_W - 2) return;
    var mm = multimap(this.patcher);
    var b = mm ? mm.getnamed("multimapbutton") : null;
    if (!b) return;
    b.message("int", Number(b.getvalueof()) ? 0 : 1);
    refresh(this.patcher);
    mgraphics.redraw();
}

// ---------------------------------------------------------------- disegno

function paint() {
    var w = this.box.rect[2] - this.box.rect[0], h = this.box.rect[3] - this.box.rect[1];
    var c = COLORS[LANE];

    // --- numero dell'uscita su un quadratino colorato ---
    mgraphics.select_font_face("Ableton Sans Medium");
    mgraphics.set_font_size(9);
    var cs = h - 4;
    mgraphics.set_source_rgba(c[0], c[1], c[2], 1.0);
    mgraphics.rectangle_rounded(2, 2, cs, cs, 3, 3);
    mgraphics.fill();
    var num = String(LANE + 1);
    var tm = mgraphics.text_measure(num);
    mgraphics.set_source_rgba(0.06, 0.06, 0.06, 1.0);
    mgraphics.move_to(2 + (cs - tm[0]) / 2, h / 2 + 3.2);
    mgraphics.show_text(num);

    // --- nome dell'uscita nel sistema attivo ---
    var name = (sys >= 0 && sys < NAMES.length) ? NAMES[sys][LANE] : "";
    mgraphics.set_source_rgba(0.85, 0.85, 0.85, 1.0);
    mgraphics.move_to(cs + 7, h / 2 + 3.2);
    mgraphics.show_text(name);

    // --- linguetta dei map: icona a lista + numero di map usati, colorata se la lista e' aperta ---
    var cx = w - CHIP_W - 1;
    if (open) mgraphics.set_source_rgba(c[0], c[1], c[2], 1.0);
    else mgraphics.set_source_rgba(1, 1, 1, 0.1);
    mgraphics.rectangle_rounded(cx, 1.5, CHIP_W, h - 3, 3, 3);
    mgraphics.fill();
    var fg = open ? 0.07 : 0.85;
    mgraphics.set_source_rgba(fg, fg, fg, 1.0);
    for (var k = 0; k < 3; k++) mgraphics.rectangle(cx + 5, h / 2 - 3 + 2.5 * k, 6, 1);
    mgraphics.fill();
    mgraphics.set_font_size(8.5);
    var ns = String(maps);
    var tn = mgraphics.text_measure(ns);
    mgraphics.move_to(cx + CHIP_W - 9 - tn[0] / 2, h / 2 + 3);
    mgraphics.show_text(ns);

    // --- traccia: il valore piu' recente a destra, 0.5 = riposo ---
    var x0 = 66, x1 = cx - 7, y0 = 3, y1 = h - 3;
    mgraphics.set_source_rgba(1, 1, 1, 0.08);
    mgraphics.set_line_width(1);
    mgraphics.move_to(x0, (y0 + y1) / 2);
    mgraphics.line_to(x1, (y0 + y1) / 2);
    mgraphics.stroke();
    if (hist.length < 2) return;
    var dx = (x1 - x0) / (HIST - 1);
    var xs = x1 - dx * (hist.length - 1);
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.9);
    mgraphics.set_line_width(1.2);
    for (var i = 0; i < hist.length; i++) {
        var x = xs + dx * i, y = y1 - hist[i] * (y1 - y0);
        if (i === 0) mgraphics.move_to(x, y); else mgraphics.line_to(x, y);
    }
    mgraphics.stroke();
    var yl = y1 - hist[hist.length - 1] * (y1 - y0);
    mgraphics.ellipse(x1 - 2, yl - 2, 4, 4);
    mgraphics.fill();
}
