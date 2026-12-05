// multimap_place.js - [v8 multimap_place.js] del Pendulum LFO
// La lista Multimap (8 map) di un'uscita si apre al posto della sezione Physics e si richiude
// nella sua riga dentro il pozzo LCD. Una lista alla volta. Uscita -> [thispatcher].
// Riceve "multimap N script sendbox multimap presentation_rect x y w h" dal bpatcher
// dell'uscita N (tramite [prepend multimap N]): h = 165 lista aperta, 18 chiusa.
// La lista si apre con la linguetta della corsia (lanes.js), si chiude con la stessa linguetta
// o con la x della testata (mmhead.js).
// Aperta: pages.js nasconde i dial e lascia una sola scheda ("listopen"), mmhead.js disegna
// testata e legenda, la lista mostra solo le 8 righe. Chiusa: pages.js rimette la pagina del
// sistema ("listclose").

inlets = 1;
outlets = 1;

// riga chiusa di ogni uscita [x, y]; lista aperta: angolo e altezza (solo le 8 righe)
var CLOSED = [[168, 40], [168, 87], [168, 134]];
var OPEN = [506, 20];
var OPEN_H = 137;

var openLane = 0;          // 1..3, 0 = nessuna lista aperta

function button(p, n) {
    var b = p.getnamed("mmap" + n);
    var s = b ? b.subpatcher() : null;
    return s ? s.getnamed("multimapbutton") : null;
}

function multimap(lane, ...a) {
    var p = this.patcher;
    var h = Number(a[a.length - 1]);
    var w = Number(a[a.length - 2]);
    var name = "mmap" + lane;
    var pages = p.getnamed("pages"), head = p.getnamed("mmhead");
    if (h > 100) {
        openLane = lane;
        // una lista alla volta: le altre si richiudono (il loro bottone rimanda "chiusa")
        for (var n = 1; n <= 3; n++) {
            if (n === lane) continue;
            var b = button(p, n);
            if (b && Number(b.getvalueof())) b.message("int", 0);
        }
        if (pages) pages.message("listopen", lane);
        if (head) {
            head.message("lane", lane);
            head.hidden = 0;
        }
        outlet(0, "script", "sendbox", name, "presentation_rect", OPEN[0], OPEN[1], w, OPEN_H);
        // ordine: scheda (pages) < testata < lista
        outlet(0, "script", "bringtofront", "mmhead");
        outlet(0, "script", "bringtofront", name);
    } else {
        var r = CLOSED[lane - 1];
        outlet(0, "script", "sendbox", name, "presentation_rect", r[0], r[1], w, h);
        if (openLane === lane) {
            openLane = 0;
            if (head) {
                head.message("lane", 0);
                head.hidden = 1;
            }
            if (pages) pages.message("listclose");
        }
    }
}
