// mmhead.js - v8ui "mmhead" del Pendulum LFO: testata e legenda della lista Multimap aperta.
// Sta sopra la scheda della sezione Physics (501, 3, 236 x 163) e sotto la lista dei map,
// che multimap_place.js mette a (506, 20) alta 137: qui si disegnano solo la testata (sopra
// la lista) e la legenda Parameter / Mode / Range (sotto). Niente fondo: si vede la scheda.
// "lane N" (da multimap_place.js) = lista aperta dell'uscita N, 0 = chiusa (oggetto nascosto).
// Clic sulla x della testata = chiude la lista, come la linguetta della corsia.
// Larghezza da mgraphics.size: box.rect e' il rettangolo di patching (piu' piccolo), non quello
// di presentazione.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

// uguali in lanes.js
var COLORS = [[1.0, 0.36, 0.33], [0.36, 0.85, 0.42], [0.33, 0.58, 1.0]];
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
var FONT = "Ableton Sans Medium";

// testata alta 15; la lista parte 2 px sotto (y 17 qui = 20 nel device) ed e' alta 137;
// colonne della legenda sulle righe di Abl.MapUi (lista 5 px a destra di questo oggetto)
var HEAD_H = 15, LIST_X = 5, LIST_BOTTOM = 17 + 137;
var COL_PARAM = LIST_X + 3, COL_MODE = LIST_X + 112, COL_RANGE = LIST_X + 187.5;

var cur = 0, maps = 0;
var tsk = new Task(tickTask, this);
tsk.interval = 400;

// "lane N" da multimap_place.js
function lane(n) { setLane(this.patcher, Math.round(Number(n))); }
function msg_int(n) { setLane(this.patcher, n); }

function setLane(p, n) {
    cur = (n >= 1 && n <= 3) ? n : 0;
    if (cur) {
        maps = countMaps(p);
        tsk.repeat();
    } else {
        tsk.cancel();
    }
    mgraphics.redraw();
}

// finche' la lista e' aperta, il numero di map usati si aggiorna da se'
function tickTask() {
    if (!cur) return;
    var n = countMaps(this.patcher);
    if (n !== maps) {
        maps = n;
        mgraphics.redraw();
    }
}

function multimap(p) {
    var b = p ? p.getnamed("mmap" + cur) : null;
    return b ? b.subpatcher() : null;
}

// come in lanes.js: la X che toglie il map e' visibile solo nelle righe mappate
function countMaps(p) {
    var mm = multimap(p);
    if (!mm) return 0;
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

function system(p) {
    var m = p ? p.getnamed("system") : null;
    return m ? Math.round(Number(m.getvalueof())) : 0;
}

function paint() {
    if (!cur) return;
    var w = mgraphics.size[0];
    var c = COLORS[cur - 1];
    var s = system(this.patcher);
    var name = (s >= 0 && s < NAMES.length) ? NAMES[s][cur - 1] : "Out " + cur;

    // --- testata: striscia scura, numero colorato, nome, map usati, x ---
    mgraphics.set_source_rgba(0, 0, 0, 0.35);
    mgraphics.rectangle_rounded(0, 0, w, HEAD_H, 3, 3);
    mgraphics.fill();
    mgraphics.set_source_rgba(c[0], c[1], c[2], 1);
    mgraphics.rectangle_rounded(3, 2, 11, 11, 3, 3);
    mgraphics.fill();
    mgraphics.select_font_face(FONT);
    mgraphics.set_font_size(9);
    var num = String(cur), tn = mgraphics.text_measure(num);
    mgraphics.set_source_rgba(0.06, 0.06, 0.06, 1);
    mgraphics.move_to(3 + (11 - tn[0]) / 2, 11);
    mgraphics.show_text(num);
    mgraphics.set_source_rgba(0.9, 0.9, 0.9, 1);
    mgraphics.move_to(19, 11);
    mgraphics.show_text(name + "  ·  Map");
    var cnt = maps + " / 8", tc = mgraphics.text_measure(cnt);
    mgraphics.set_source_rgba(0.6, 0.6, 0.6, 1);
    mgraphics.move_to(w - 20 - tc[0], 11);
    mgraphics.show_text(cnt);
    // x per chiudere
    mgraphics.set_source_rgba(0.85, 0.85, 0.85, 1);
    mgraphics.set_line_width(1.2);
    var xc = w - 9, yc = HEAD_H / 2;
    mgraphics.move_to(xc - 3, yc - 3); mgraphics.line_to(xc + 3, yc + 3);
    mgraphics.move_to(xc + 3, yc - 3); mgraphics.line_to(xc - 3, yc + 3);
    mgraphics.stroke();

    // --- legenda sotto la lista ---
    mgraphics.set_font_size(8);
    mgraphics.set_source_rgba(0.6, 0.6, 0.6, 1);
    var yl = LIST_BOTTOM + 8;
    mgraphics.move_to(COL_PARAM, yl);
    mgraphics.show_text("Parameter");
    var tm = mgraphics.text_measure("Mode");
    mgraphics.move_to(COL_MODE - tm[0] / 2, yl);
    mgraphics.show_text("Mode");
    var tr = mgraphics.text_measure("Range");
    mgraphics.move_to(COL_RANGE - tr[0] / 2, yl);
    mgraphics.show_text("Range");
}

function onclick(x, y, but) {
    if (!cur) return;
    var w = mgraphics.size[0];
    if (x < w - 18 || y > HEAD_H) return;
    var mm = multimap(this.patcher);
    var b = mm ? mm.getnamed("multimapbutton") : null;
    if (b) b.message("int", 0);
}
