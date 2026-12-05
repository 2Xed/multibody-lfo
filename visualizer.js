// visualizer.js - v8ui del Pendulum LFO
// Riceve ~30 volte al secondo da [p tap] la lista "o1 o2 o3 sys v0 ... v7 tsim":
//   o1-o3  le tre uscite (0..1, 0.5 = riposo)
//   sys    sistema attivo
//   v0-v7  coordinate del sistema, in unita' della simulazione
//   tsim   tempo simulato dal restart: fermo = pausa, torna indietro = restart
// Rosso / verde / blu = uscite 1 / 2 / 3, gli stessi colori di lanes.js e dei dial.
//
// Due viste; un clic sul display (fuori dalle maniglie) passa dall'una all'altra:
//   Scene  la scena fisica, con sopra cio' che misura ogni uscita
//   Phase  ritratto di fase: uscita 1 in orizzontale, 2 in verticale, 3 = spessore della scia
// La vista e' il parametro nascosto "viewmode" (live.text): si salva con il Live set e
// torna qui come "view 0/1".
// Nella scena si trascinano l'attrattore (3 Body: Att X / Att Y) e le altezze di lancio
// (Bounce: Drop 1-3): il display muove i dial, che restano automatizzabili.
// Le scie durano un tempo SIMULATO: a Rate 0 si fermano, a ogni Rate coprono lo stesso tratto.
// Inquadratura fissa per sistema, calcolata dai parametri (lunghezze, corda, altezze): cambia
// solo se cambia un parametro, al restart o al cambio di sistema. Se un corpo esce, si allarga
// (al massimo x2; oltre, il corpo e' una freccia sul bordo) e torna indietro quando il massimo
// si riabbassa e resta basso per ~10 secondi di moto.
// Stile "LCD Live+": niente fondo proprio (sotto c'e' il pozzo LCD del device, colore del tema),
// vignettatura chiara al centro, griglia a punti in unita' del mondo, nome del sistema e della
// vista fra gli angoli in alto, tre barre delle uscite fra gli angoli in basso, angoli dei
// bracci scritti in gradi.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

// --- colori: uguali in lanes.js ---
var cRed = [1.0, 0.36, 0.33], cGreen = [0.36, 0.85, 0.42], cBlue = [0.33, 0.58, 1.0], cWhite = [1, 1, 1];
var COLS = [cRed, cGreen, cBlue];
var colorAsta = [0.9, 0.95, 1.0, 0.6];
var SYS_NAMES = ["DOUBLE", "ELASTIC", "TRIPLE", "3 BODY", "KURAMOTO", "MAGNETIC", "ATWOOD", "BOUNCE"];
var FONT = "Ableton Sans Medium";
var MAGNETS = [[0, 1], [-0.8660254, -0.5], [0.8660254, -0.5]];
var BALL_X = [-0.6, 0, 0.6];                     // Bounce: x delle palline nel motore

// --- durate, in secondi simulati ---
var TRAIL_T = 3.3;                               // scie della scena (40 fotogrammi a Rate 2.5)
var PHASE_T = 6.0;                               // scia del ritratto di fase
var MAXPTS = 120;                                // punti per scia: a Rate bassi se ne salta qualcuno
var SCROLL = 0.144;                              // Bounce: la scia scorre a sinistra, unita' per secondo
var FLASH_MS = 350;                              // lampo del restart, in millisecondi reali

// --- stato ---
var sys = -1, mode = 0;
var out = [0.5, 0.5, 0.5];
var v = [0, 0, 0, 0, 0, 0, 0, 0];
var tsim = 0, still = 0, flashAt = 0;
var trails = [[], [], []], phase = [];
var drops = [1, 1.6, 2.5], pull = 0.5;           // dial letti per disegnare le maniglie
var elastic = { L1: 1, L2: 1, m1: 1, m2: 1, k: 150, g: 5 }, plate = 0;   // dial che decidono l'inquadratura
var edge = 0;                                    // 3 Body: bordo della scatola, 0 rimbalzo 1 avvolgimento 2 stop
var EBOX = 1.85;                                 // 3 Body: mezzo lato della scatola, come nel motore
// --- inquadratura: centro e mezzo lato in unita' del mondo ---
var GROW_MAX = 2;                                // allargamento massimo oltre l'inquadratura dei parametri
var GROW_HOLD = 300;                             // fotogrammi di moto (~10 s) prima di tornare indietro
var base = null, grow = 1, snap = true, peaks = [];
var frame = { x: 0, y: 0, r: 1 };
var T = null;                                    // trasformazione dell'ultima scena, per il mouse
var hover = null, drag = null;

// ------------------------------------------------------------------ dati

function list() {
    var a = arrayfromargs(arguments);
    var s = Math.round(a[3]);
    var t = (a[12] === undefined) ? tsim + 0.08 : a[12];
    var dt = t - tsim;
    if (s !== sys) {
        // altro sistema: si riparte da zero, l'inquadratura salta subito a quella nuova
        clearHistory();
        snap = true;
        flashAt = Date.now();
        dt = 0;
    } else if (dt < -1e-9) {
        // il tempo simulato e' tornato indietro: restart
        clearHistory();
        flashAt = Date.now();
        dt = 0;
    }
    sys = s;
    tsim = t;
    for (var c = 0; c < 3; c++) out[c] = a[c];
    for (var i = 0; i < 8; i++) v[i] = (a[i + 4] === undefined) ? 0 : a[i + 4];
    // pausa = tempo fermo per tre fotogrammi di fila
    still = (dt === 0) ? still + 1 : 0;
    readDials(this.patcher);
    updateFrame(dt > 0);
    if (dt > 0) record();
    mgraphics.redraw();
}

function view(n) {
    mode = n ? 1 : 0;
    hover = null;
    drag = null;
    mgraphics.redraw();
}

function clearHistory() {
    trails = [[], [], []];
    phase = [];
    grow = 1;
    peaks = [];
}

// valori dei dial che servono alle maniglie e all'inquadratura
function num(p, name, dflt) {
    var o = p.getnamed(name);
    return o ? Number(o.getvalueof()) : dflt;
}

function readDials(p) {
    if (!p) return;
    if (sys === 1) {
        elastic = { L1: num(p, "length1", 1), L2: num(p, "length2", 1), m1: num(p, "mass1", 1),
                    m2: num(p, "mass2", 1), k: num(p, "stiffness", 150), g: num(p, "gravity", 5) };
    }
    if (sys === 7) plate = num(p, "plateamp", 0);
    if (sys === 7) {
        for (var k = 0; k < 3; k++) {
            var d = p.getnamed("drop" + (k + 1));
            if (d && !(drag && drag.kind === "drop" && drag.k === k)) drops[k] = Number(d.getvalueof());
        }
    }
    if (sys === 3) {
        var a = p.getnamed("attraction");
        if (a) pull = Number(a.getvalueof());
        edge = Math.round(num(p, "edge", 0));
    }
}

// scie, solo quando il tempo simulato avanza
function record() {
    var pts = bodies();
    var gap = TRAIL_T / MAXPTS;
    for (var i = 0; i < pts.length; i++) {
        var tr = trails[i];
        if (!tr.length || tsim - tr[tr.length - 1][2] >= gap) tr.push([pts[i][0], pts[i][1], tsim]);
        while (tr.length && tsim - tr[0][2] > TRAIL_T) tr.shift();
    }
    if (!phase.length || tsim - phase[phase.length - 1][3] >= PHASE_T / MAXPTS) phase.push([out[0], out[1], out[2], tsim]);
    while (phase.length && tsim - phase[0][3] > PHASE_T) phase.shift();
}

// corpi con scia (coordinate del mondo), nell'ordine delle uscite 1 2 3
function bodies() {
    if (sys === 0 || sys === 1 || sys === 6) return [[v[0], v[1]], [v[2], v[3]]];
    if (sys === 2 || sys === 3 || sys === 4 || sys === 7) return [[v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
    if (sys === 5) return [[v[0], v[1]]];
    return [];
}

function dropCentre() {
    return 0.5 * Math.max(drops[0], Math.max(drops[1], drops[2]));
}

// inquadratura dai parametri: centro (x, y) e mezzo lato r, in unita' del mondo
function baseFrame() {
    if (sys === 0 || sys === 2) {
        // pendoli rigidi: la portata massima e' la somma dei bracci, misurati dalle coordinate
        var reach = Math.hypot(v[0], v[1]) + Math.hypot(v[2] - v[0], v[3] - v[1]);
        if (sys === 2) reach += Math.hypot(v[4] - v[2], v[5] - v[3]);
        return { x: 0, y: 0, r: 1.04 * Math.max(reach, 0.1) };
    }
    if (sys === 1) {
        // elastico: bracci a riposo + allungamento statico delle due molle, (m1 + 2 m2) g / k
        var e = elastic;
        return { x: 0, y: 0, r: 1.1 * (e.L1 + e.L2 + (e.m1 + 2 * e.m2) * Math.abs(e.g) / Math.max(e.k, 1)) };
    }
    // 3 Body: i corpi restano nella scatola del motore, l'inquadratura e' la scatola con un margine
    if (sys === 3) return { x: 0, y: 0, r: EBOX + 0.15 };
    if (sys === 4) return { x: 0, y: 0, r: 1.05 };
    if (sys === 5) return { x: 0, y: 0, r: 1.6 };
    if (sys === 6) {
        // Atwood: la massa resta nel cerchio di raggio 0.95 * corda attorno alla puleggia sinistra
        var ltot = 2 * v[5];
        return { x: -v[4], y: v[5], r: 0.95 * ltot + 0.1 };
    }
    if (sys === 7) {
        // palline: dal piatto piu' basso all'altezza di lancio piu' alta
        var hc = dropCentre(), top = hc + 0.15, bottom = -hc - plate - 0.05;
        return { x: 0, y: (top + bottom) / 2, r: Math.max(0.85, (top - bottom) / 2) };
    }
    return { x: 0, y: 0, r: 1 };
}

// ferma mentre si trascina una maniglia; se cambia un parametro riparte dall'inquadratura nuova
function updateFrame(moving) {
    if (drag) return;
    var b = baseFrame();
    if (!base || Math.abs(b.x - base.x) + Math.abs(b.y - base.y) + Math.abs(b.r - base.r) > 1e-3 * b.r) {
        base = b;
        grow = 1;
        peaks = [];
    }
    // distanza del corpo piu' lontano, in unita' dell'inquadratura dei parametri
    var pts = bodies(), d = 0;
    for (var i = 0; i < pts.length; i++) {
        d = Math.max(d, Math.abs(pts[i][0] - base.x) / base.r, Math.abs(pts[i][1] - base.y) / base.r);
    }
    // un corpo fuori: si allarga subito, con un po' di margine cosi' non insegue a piccoli passi
    if (d > grow) grow = Math.min(GROW_MAX, d * 1.1);
    // massimo degli ultimi ~10 s di moto (in pausa non cambia nulla): se si e' riabbassato
    // di almeno il 10% l'inquadratura torna indietro, al piu' fino a quella dei parametri
    if (moving) {
        peaks.push(d);
        if (peaks.length > GROW_HOLD) peaks.shift();
        if (grow > 1 && peaks.length === GROW_HOLD) {
            var pk = 0;
            for (var j = 0; j < peaks.length; j++) pk = Math.max(pk, peaks[j]);
            var want = Math.max(1, Math.min(GROW_MAX, pk * 1.1));
            if (want < grow * 0.9) grow = want;
        }
    }
    var r = base.r * grow;
    if (snap) {
        frame = { x: base.x, y: base.y, r: r };
        snap = false;
    } else {
        frame.x += (base.x - frame.x) * 0.25;
        frame.y += (base.y - frame.y) * 0.25;
        frame.r += (r - frame.r) * 0.25;
    }
}

// ------------------------------------------------------------------ disegno

function paint() {
    var w = this.box.rect[2] - this.box.rect[0], h = this.box.rect[3] - this.box.rect[1];
    vignette(w, h);
    if (sys >= 0) {
        if (mode === 1) paintPhase(w, h);
        else paintScene(w, h);
    }
    var fl = flashLevel();
    drawHUD(w, h, fl);
    if (sys >= 0) {
        if (still >= 3) drawPause(w, h);
        drawLabels(w, h);
        drawBars(w, h);
    }
    if (fl > 0) {
        mgraphics.set_source_rgba(1, 1, 1, 0.14 * fl);
        mgraphics.rectangle(0, 0, w, h);
        mgraphics.fill();
    }
}

function flashLevel() {
    var age = Date.now() - flashAt;
    return (age >= 0 && age < FLASH_MS) ? 1 - age / FLASH_MS : 0;
}

// fondo: nessun riempimento (si vede il pannello LCD del tema), solo un alone chiaro al centro.
// Radiale di mgraphics: raggi 0 e raggio vero = distanza fra i due centri
function vignette(w, h) {
    var r = 0.75 * Math.max(w, h);
    var g = mgraphics.pattern_create_radial(w / 2, h / 2, 0, w / 2, h / 2 + r, 0);
    g.add_color_stop_rgba(0, 1, 1, 1, 0.035);
    g.add_color_stop_rgba(1, 1, 1, 1, 0);
    mgraphics.set_source(g);
    mgraphics.rectangle(0, 0, w, h);
    mgraphics.fill();
}

// griglia a punti in unita' del mondo: un passo "tondo" ~ 1/6 dell'inquadratura,
// cosi' i punti dicono la scala e seguono l'inquadratura
var NICE = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5];

function gridStep(r) {
    var raw = r / 6;
    for (var i = 0; i < NICE.length; i++) if (NICE[i] >= raw) return NICE[i];
    return 10;
}

function dotGrid(w, h, X, Y, z) {
    var st = gridStep(frame.r);
    var i0 = Math.ceil((frame.x - w / 2 / z) / st), i1 = Math.floor((frame.x + w / 2 / z) / st);
    var j0 = Math.ceil((frame.y - h / 2 / z) / st), j1 = Math.floor((frame.y + h / 2 / z) / st);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 900) return;
    mgraphics.set_source_rgba(1, 1, 1, 0.11);
    for (var i = i0; i <= i1; i++) {
        for (var j = j0; j <= j1; j++) mgraphics.ellipse(X(i * st) - 0.5, Y(j * st) - 0.5, 1, 1);
    }
    mgraphics.fill();
}

function paintScene(w, h) {
    var cx = w / 2, cy = h / 2;
    // l'inquadratura occupa l'80% del display: il resto e' per gli angoli
    var z = (Math.min(w, h) / 2.0) * 0.8 / frame.r, fx = frame.x, fy = frame.y;
    T = { cx: cx, cy: cy, z: z, ox: fx, oy: fy, w: w, h: h };
    function X(x) { return cx + (x - fx) * z; }
    function Y(y) { return cy - (y - fy) * z; }
    function P(i) { return [X(v[i]), Y(v[i + 1])]; }
    var o = [X(0), Y(0)];
    dotGrid(w, h, X, Y, z);

    if (sys === 0) {
        // uscita 3, reach: cerchio della portata massima e linea perno-punta
        var p1 = P(0), p2 = P(2);
        var reach = Math.hypot(v[0], v[1]) + Math.hypot(v[2] - v[0], v[3] - v[1]);
        ring(o[0], o[1], reach * z, cBlue, 0.12);
        seg(o, p2, cBlue, 0.55, 1.2);
        seg(o, p1, colorAsta, colorAsta[3], 2);
        seg(p1, p2, colorAsta, colorAsta[3], 2);
        // uscite 1 e 2: angolo di ciascun braccio dalla verticale
        angleArc(o, p1, cRed);
        angleArc(p1, p2, cGreen);
        trail(trails[0], cRed, X, Y);
        trail(trails[1], cGreen, X, Y);
        node(p1, 4, cRed);
        node(p2, 4, cGreen);
        node(o, 2, cWhite);

    } else if (sys === 1) {
        // uscita 3, stretch: molle blu, piu' accese quanto piu' sono tirate o compresse
        var q1 = P(0), q2 = P(2);
        var st = Math.min(1, Math.abs(out[2] - 0.5) * 2);
        spring(o, q1, st);
        spring(q1, q2, st);
        angleArc(o, q1, cRed);
        angleArc(q1, q2, cGreen);
        trail(trails[0], cRed, X, Y);
        trail(trails[1], cGreen, X, Y);
        node(q1, 4, cRed);
        node(q2, 5, cGreen);
        node(o, 2, cWhite);

    } else if (sys === 2) {
        var j1 = P(0), j2 = P(2), j3 = P(4);
        seg(o, j1, colorAsta, colorAsta[3], 2);
        seg(j1, j2, colorAsta, colorAsta[3], 2);
        seg(j2, j3, colorAsta, colorAsta[3], 2);
        angleArc(o, j1, cRed);
        angleArc(j1, j2, cGreen);
        angleArc(j2, j3, cBlue);
        trail(trails[0], cRed, X, Y);
        trail(trails[1], cGreen, X, Y);
        trail(trails[2], cBlue, X, Y);
        node(j1, 3, cRed);
        node(j2, 3, cGreen);
        node(j3, 3, cBlue);
        node(o, 2, cWhite);

    } else if (sys === 3) {
        box3(X, Y);
        trail(trails[0], cRed, X, Y);
        trail(trails[1], cGreen, X, Y);
        trail(trails[2], cBlue, X, Y);
        cross(o[0], o[1], 5);
        node(P(0), 4, cRed);
        node(P(2), 4, cGreen);
        node(P(4), 4, cBlue);
        // attrattore: maniglia trascinabile (Att X / Att Y), piu' visibile quanto piu' tira
        var at = [X(v[6]), Y(v[7])];
        var on = isActive("att");
        ring(at[0], at[1], on ? 6 : 4, cWhite, on ? 0.9 : 0.3 + 0.5 * Math.min(1, pull / 10));
        cross(at[0], at[1], 2);
        if (on) readout(at[0], at[1] - 10, "X " + v[6].toFixed(2) + "  Y " + v[7].toFixed(2), w);

    } else if (sys === 4) {
        ring(o[0], o[1], 0.45 * z, cRed, 0.12);
        ring(o[0], o[1], 0.7 * z, cGreen, 0.12);
        ring(o[0], o[1], 0.95 * z, cBlue, 0.12);
        // uscite 1-3 = seno della fase = posizione orizzontale: proiezione sull'asse
        mgraphics.set_source_rgba(1, 1, 1, 0.1);
        mgraphics.set_line_width(1);
        mgraphics.move_to(X(-1), o[1]);
        mgraphics.line_to(X(1), o[1]);
        mgraphics.stroke();
        for (var k = 0; k < 3; k++) {
            var nk = P(2 * k), ck = COLS[k];
            seg(o, nk, ck, 0.5, 1.5);
            seg(nk, [nk[0], o[1]], ck, 0.3, 1);
            mgraphics.set_source_rgba(ck[0], ck[1], ck[2], 0.95);
            mgraphics.ellipse(nk[0] - 2, o[1] - 2, 4, 4);
            mgraphics.fill();
        }
        trail(trails[0], cRed, X, Y);
        trail(trails[1], cGreen, X, Y);
        trail(trails[2], cBlue, X, Y);
        node(P(0), 3, cRed);
        node(P(2), 3, cGreen);
        node(P(4), 3, cBlue);
        // campo medio: lungo = orologi sincronizzati, corto = sparsi
        seg(o, [X(v[6] * 0.95), Y(v[7] * 0.95)], cWhite, 0.85, 2);
        cross(o[0], o[1], 3);

    } else if (sys === 5) {
        // uscite 1-3, near: un filo verso ogni magnete, piu' spesso quanto piu' il pendolo e' vicino
        var bob = P(0);
        for (var m = 0; m < 3; m++) {
            var mx = MAGNETS[m][0] - v[0], my = MAGNETS[m][1] - v[1];
            var near = 1 / (1 + 4 * (mx * mx + my * my));
            var pm = [X(MAGNETS[m][0]), Y(MAGNETS[m][1])];
            seg(bob, pm, COLS[m], 0.1 + 0.6 * near, 0.5 + 2.5 * near);
            ring(pm[0], pm[1], 6 + 6 * near, COLS[m], 0.2 + 0.6 * near);
            node(pm, 2.5, COLS[m]);
        }
        seg(o, bob, [0.9, 0.95, 1.0], 0.25, 2);
        trail(trails[0], cWhite, X, Y);
        node(bob, 4, cWhite);
        cross(o[0], o[1], 3);

    } else if (sys === 6) {
        var pl = [X(-v[4]), Y(v[5])], pr = [X(v[4]), Y(v[5])];
        var sm = P(0), cw = P(2);
        // uscita 2, radius: il tratto di corda dalla puleggia alla massa che oscilla
        seg(pl, sm, cGreen, 0.85, 2);
        seg(pl, pr, colorAsta, colorAsta[3], 2);
        seg(pr, cw, colorAsta, colorAsta[3], 2);
        ring(pl[0], pl[1], 4, cWhite, 0.6);
        ring(pr[0], pr[1], 4, cWhite, 0.6);
        // uscita 1, swing: angolo della corda dalla verticale
        angleArc(pl, sm, cRed);
        trail(trails[0], cRed, X, Y);
        node(sm, 4, cRed);
        node(cw, 6, cGreen);

    } else if (sys === 7) {
        var hc = dropCentre();
        seg([0, Y(v[6])], [w, Y(v[6])], [0.9, 0.95, 1.0], 0.5, 2);
        for (var q = 0; q < 3; q++) {
            // uscite 1-3: dal piatto (0) all'altezza di lancio (1), la tacca si trascina (Drop 1-3)
            var gx = X(BALL_X[q]), gy = Y(drops[q] - hc), cq = COLS[q];
            var act = isActive("drop", q);
            seg([gx, Y(v[6])], [gx, gy], cq, 0.15, 1);
            seg([gx - (act ? 10 : 7), gy], [gx + (act ? 10 : 7), gy], cq, act ? 1 : 0.7, act ? 2 : 1.2);
        }
        trail(trails[0], cRed, X, Y, true);
        trail(trails[1], cGreen, X, Y, true);
        trail(trails[2], cBlue, X, Y, true);
        node(P(0), 4, cRed);
        node(P(2), 4, cGreen);
        node(P(4), 4, cBlue);
        var ad = activeDrop();
        if (ad >= 0) readout(X(BALL_X[ad]), Y(drops[ad] - hc) - 8, "Drop " + (ad + 1) + "  " + drops[ad].toFixed(2), w);
    }
    offscreen(w, h, X, Y);
}

// 3 Body: bordo della scatola. Rimbalzo = linea continua, stop = linea piu' marcata,
// avvolgimento = tratteggio (il bordo si attraversa)
function box3(X, Y) {
    var x0 = X(-EBOX), x1 = X(EBOX), y0 = Y(EBOX), y1 = Y(-EBOX);
    mgraphics.set_source_rgba(1, 1, 1, edge === 2 ? 0.3 : 0.16);
    mgraphics.set_line_width(1);
    if (edge !== 1) {
        mgraphics.rectangle(x0, y0, x1 - x0, y1 - y0);
        mgraphics.stroke();
        return;
    }
    var n = 14, sx = (x1 - x0) / n, sy = (y1 - y0) / n;
    for (var k = 0; k < n; k += 2) {
        var a = k + 0.5, b = k + 1.5;
        mgraphics.move_to(x0 + a * sx, y0); mgraphics.line_to(x0 + b * sx, y0);
        mgraphics.move_to(x0 + a * sx, y1); mgraphics.line_to(x0 + b * sx, y1);
        mgraphics.move_to(x0, y0 + a * sy); mgraphics.line_to(x0, y0 + b * sy);
        mgraphics.move_to(x1, y0 + a * sy); mgraphics.line_to(x1, y0 + b * sy);
    }
    mgraphics.stroke();
}

// corpi fuori dal display: una freccia sul bordo, nel loro colore, che punta verso di loro
function offscreen(w, h, X, Y) {
    var pts = bodies(), m = 5;
    for (var i = 0; i < pts.length; i++) {
        var px = X(pts[i][0]), py = Y(pts[i][1]);
        if (px >= m && px <= w - m && py >= m && py <= h - m) continue;
        var dx = px - w / 2, dy = py - h / 2, len = Math.hypot(dx, dy);
        var s = Math.min((w / 2 - m) / Math.max(Math.abs(dx), 1e-9), (h / 2 - m) / Math.max(Math.abs(dy), 1e-9));
        var ex = w / 2 + dx * s, ey = h / 2 + dy * s, ux = dx / len, uy = dy / len;
        var c = (sys === 5) ? cWhite : COLS[i];
        mgraphics.set_source_rgba(c[0], c[1], c[2], 0.95);
        mgraphics.move_to(ex, ey);
        mgraphics.line_to(ex - ux * 7 - uy * 4, ey - uy * 7 + ux * 4);
        mgraphics.line_to(ex - ux * 7 + uy * 4, ey - uy * 7 - ux * 4);
        mgraphics.close_path();
        mgraphics.fill();
    }
}

// ritratto di fase: uscita 1 in orizzontale, 2 in verticale, 3 = spessore e colore della scia
function paintPhase(w, h) {
    T = null;
    var m = 16, W = w - 2 * m, H = h - 2 * m;
    function PX(u) { return m + u * W; }
    function PY(u) { return h - m - u * H; }
    // griglia a punti, un ottavo dell'escursione
    mgraphics.set_source_rgba(1, 1, 1, 0.11);
    for (var gi = 0; gi <= 8; gi++) {
        for (var gj = 0; gj <= 8; gj++) mgraphics.ellipse(PX(gi / 8) - 0.5, PY(gj / 8) - 0.5, 1, 1);
    }
    mgraphics.fill();
    // assi del riposo (0.5)
    mgraphics.set_source_rgba(1, 1, 1, 0.08);
    mgraphics.set_line_width(1);
    mgraphics.move_to(PX(0.5), PY(0));
    mgraphics.line_to(PX(0.5), PY(1));
    mgraphics.move_to(PX(0), PY(0.5));
    mgraphics.line_to(PX(1), PY(0.5));
    mgraphics.stroke();
    for (var i = 1; i < phase.length; i++) {
        var p0 = phase[i - 1], p1 = phase[i];
        var k = 1 - (tsim - p1[3]) / PHASE_T;
        if (k <= 0) continue;
        var u = p1[2];
        mgraphics.set_source_rgba(0.55 + (cBlue[0] - 0.55) * u, 0.6 + (cBlue[1] - 0.6) * u, 0.7 + (cBlue[2] - 0.7) * u,
                                  k * (0.25 + 0.6 * u));
        mgraphics.set_line_width(0.5 + 2.5 * u);
        mgraphics.move_to(PX(p0[0]), PY(p0[1]));
        mgraphics.line_to(PX(p1[0]), PY(p1[1]));
        mgraphics.stroke();
    }
    // punto attuale e le sue proiezioni: rosso = uscita 1 sul bordo in basso, verde = uscita 2 a sinistra
    var hx = PX(out[0]), hy = PY(out[1]);
    seg([hx, hy], [hx, h - m], cRed, 0.25, 1);
    seg([hx, hy], [m, hy], cGreen, 0.25, 1);
    seg([hx, h - m], [hx, h - m + 3.5], cRed, 1, 2);
    seg([m - 5, hy], [m, hy], cGreen, 1, 2);
    node([hx, hy], 2 + 2.5 * out[2], cBlue);
}

function drawHUD(w, h, fl) {
    var m = 10, s = 12;
    mgraphics.set_line_width(1);
    mgraphics.set_source_rgba(1, 1, 1, 0.28 + 0.6 * fl);
    mgraphics.move_to(m, m + s); mgraphics.line_to(m, m); mgraphics.line_to(m + s, m);
    mgraphics.move_to(w - m, m + s); mgraphics.line_to(w - m, m); mgraphics.line_to(w - m - s, m);
    mgraphics.move_to(m, h - m - s); mgraphics.line_to(m, h - m); mgraphics.line_to(m + s, h - m);
    mgraphics.move_to(w - m, h - m - s); mgraphics.line_to(w - m, h - m); mgraphics.line_to(w - m - s, h - m);
    mgraphics.stroke();
}

// Rate 0: scena attenuata (la "II" sta accanto al nome della vista, in drawLabels)
function drawPause(w, h) {
    mgraphics.set_source_rgba(0, 0, 0, 0.35);
    mgraphics.rectangle(0, 0, w, h);
    mgraphics.fill();
}

// fra gli angoli in alto: sistema a sinistra, vista a destra (preceduta da "II" in pausa)
function drawLabels(w, h) {
    mgraphics.select_font_face(FONT);
    mgraphics.set_font_size(7.5);
    mgraphics.set_source_rgba(1, 1, 1, 0.5);
    mgraphics.move_to(26, 13.5);
    mgraphics.show_text(SYS_NAMES[sys] || "");
    var r = mode ? "PHASE" : "SCENE";
    var xr = w - 26 - mgraphics.text_measure(r)[0];
    mgraphics.move_to(xr, 13.5);
    mgraphics.show_text(r);
    if (still >= 3) {
        mgraphics.set_source_rgba(1, 1, 1, 0.75);
        mgraphics.rectangle(xr - 9, 8, 1.6, 5.5);
        mgraphics.rectangle(xr - 5.5, 8, 1.6, 5.5);
        mgraphics.fill();
    }
}

// fra gli angoli in basso: le tre uscite (0..1) come barre, sulla linea degli angoli
function drawBars(w, h) {
    var gap = 4, bw = (w - 52 - 2 * gap) / 3, y = h - 11;
    for (var i = 0; i < 3; i++) {
        var x = 26 + i * (bw + gap), c = COLS[i];
        mgraphics.set_source_rgba(1, 1, 1, 0.1);
        mgraphics.rectangle(x, y, bw, 2);
        mgraphics.fill();
        mgraphics.set_source_rgba(c[0], c[1], c[2], 0.95);
        mgraphics.rectangle(x, y, bw * Math.max(0, Math.min(1, out[i])), 2);
        mgraphics.fill();
    }
}

// angolo dalla verticale del segmento o -> p: riferimento verso il basso, spicchio, arco
// e valore in gradi (positivo verso destra, come gli angoli del motore)
function angleArc(o, p, c) {
    var dx = p[0] - o[0], dy = p[1] - o[1];
    var len = Math.hypot(dx, dy);
    if (len < 4) return;
    var r = Math.min(13, len * 0.45);
    // sullo schermo la y scende: "giu'" = pi/2
    var d = Math.atan2(dy, dx) - Math.PI / 2;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    var lo = Math.min(Math.PI / 2, Math.PI / 2 + d), hi = Math.max(Math.PI / 2, Math.PI / 2 + d);
    mgraphics.set_source_rgba(1, 1, 1, 0.22);
    mgraphics.set_line_width(1);
    mgraphics.move_to(o[0], o[1]);
    mgraphics.line_to(o[0], o[1] + r + 4);
    mgraphics.stroke();
    degrees(o, r, (lo + hi) / 2, Math.round(-d * 180 / Math.PI), c);
    if (hi - lo < 0.02) return;
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.16);
    mgraphics.move_to(o[0], o[1]);
    mgraphics.arc(o[0], o[1], r, lo, hi);
    mgraphics.close_path();
    mgraphics.fill();
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.9);
    mgraphics.set_line_width(1.4);
    mgraphics.arc(o[0], o[1], r, lo, hi);
    mgraphics.stroke();
}

// testo dei gradi appena fuori dall'arco, a meta' dello spicchio
function degrees(o, r, mid, deg, c) {
    var s = deg + "°";
    mgraphics.select_font_face(FONT);
    mgraphics.set_font_size(7);
    var tm = mgraphics.text_measure(s);
    var tx = o[0] + Math.cos(mid) * (r + 7), ty = o[1] + Math.sin(mid) * (r + 7);
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.95);
    mgraphics.move_to(tx - tm[0] / 2, ty + tm[1] / 2 - 1.5);
    mgraphics.show_text(s);
}

// molla a zig-zag da a a b; st = 0..1 quanto e' tirata
function spring(a, b, st) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var len = Math.hypot(dx, dy);
    if (len < 2) return;
    var ux = dx / len, uy = dy / len, amp = 3, n = 10;
    mgraphics.set_source_rgba(cBlue[0], cBlue[1], cBlue[2], 0.45 + 0.5 * st);
    mgraphics.set_line_width(1.2);
    mgraphics.move_to(a[0], a[1]);
    mgraphics.line_to(a[0] + dx * 0.15, a[1] + dy * 0.15);
    for (var i = 0; i < n; i++) {
        var f = 0.15 + 0.7 * (i + 0.5) / n, sg = (i % 2) ? -amp : amp;
        mgraphics.line_to(a[0] + dx * f - uy * sg, a[1] + dy * f + ux * sg);
    }
    mgraphics.line_to(a[0] + dx * 0.85, a[1] + dy * 0.85);
    mgraphics.line_to(b[0], b[1]);
    mgraphics.stroke();
}

function seg(a, b, c, alpha, width) {
    mgraphics.set_source_rgba(c[0], c[1], c[2], alpha);
    mgraphics.set_line_width(width);
    mgraphics.move_to(a[0], a[1]);
    mgraphics.line_to(b[0], b[1]);
    mgraphics.stroke();
}

function node(p, r, c) {
    var x = p[0], y = p[1];
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.15); mgraphics.ellipse(x - r * 3, y - r * 3, r * 6, r * 6); mgraphics.fill();
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.5); mgraphics.ellipse(x - r, y - r, r * 2, r * 2); mgraphics.fill();
    mgraphics.set_source_rgba(1, 1, 1, 0.9); mgraphics.ellipse(x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.6); mgraphics.fill();
}

function ring(x, y, r, c, a) {
    mgraphics.set_source_rgba(c[0], c[1], c[2], a);
    mgraphics.set_line_width(1.2);
    mgraphics.ellipse(x - r, y - r, r * 2, r * 2);
    mgraphics.stroke();
}

// croce bianca sottile con alone
function cross(x, y, s) {
    mgraphics.set_source_rgba(1.0, 1.0, 1.0, 0.12); mgraphics.set_line_width(3.5);
    mgraphics.move_to(x - s - 1, y); mgraphics.line_to(x + s + 1, y);
    mgraphics.move_to(x, y - s - 1); mgraphics.line_to(x, y + s + 1);
    mgraphics.stroke();
    mgraphics.set_source_rgba(1.0, 1.0, 1.0, 0.85); mgraphics.set_line_width(0.8);
    mgraphics.move_to(x - s, y); mgraphics.line_to(x + s, y);
    mgraphics.move_to(x, y - s); mgraphics.line_to(x, y + s);
    mgraphics.stroke();
}

// scia con eta' in tempo simulato: piu' vecchia = piu' sottile e trasparente
function trail(t, c, X, Y, scroll) {
    if (!t || t.length < 2) return;
    for (var i = 1; i < t.length; i++) {
        var k = 1 - (tsim - t[i][2]) / TRAIL_T;
        if (k <= 0) continue;
        var x0 = t[i - 1][0], x1 = t[i][0];
        // 3 Body in avvolgimento: il salto da un lato all'altro non e' un tratto di scia
        if (sys === 3 && edge === 1 && (Math.abs(x1 - x0) > EBOX || Math.abs(t[i][1] - t[i - 1][1]) > EBOX)) continue;
        if (scroll) {
            x0 -= (tsim - t[i - 1][2]) * SCROLL;
            x1 -= (tsim - t[i][2]) * SCROLL;
        }
        mgraphics.set_source_rgba(c[0], c[1], c[2], k * 0.6);
        mgraphics.set_line_width(k * 3.5);
        mgraphics.move_to(X(x0), Y(t[i - 1][1]));
        mgraphics.line_to(X(x1), Y(t[i][1]));
        mgraphics.stroke();
    }
}

// valore della maniglia mentre la si tocca, nello stile dei display di Live
function readout(x, y, txt, w) {
    mgraphics.select_font_face("Ableton Sans Medium");
    mgraphics.set_font_size(9);
    var tm = mgraphics.text_measure(txt);
    var bx = Math.max(3, Math.min(w - tm[0] - 9, x - tm[0] / 2 - 3)), by = Math.max(3, y - tm[1] - 2);
    mgraphics.set_source_rgba(0, 0, 0, 0.7);
    mgraphics.rectangle(bx, by, tm[0] + 6, tm[1] + 3);
    mgraphics.fill();
    mgraphics.set_source_rgba(1, 1, 1, 0.92);
    mgraphics.move_to(bx + 3, by + tm[1]);
    mgraphics.show_text(txt);
}

// ------------------------------------------------------------------ mouse

function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

function isActive(kind, k) {
    var a = drag || hover;
    return !!a && a.kind === kind && (k === undefined || a.k === k);
}

function activeDrop() {
    var a = drag || hover;
    return (a && a.kind === "drop") ? a.k : -1;
}

// maniglia sotto il mouse (solo nella scena)
function hitTest(x, y) {
    if (mode !== 0 || !T) return null;
    if (sys === 3) {
        var dx = x - (T.cx + (v[6] - T.ox) * T.z), dy = y - (T.cy - (v[7] - T.oy) * T.z);
        if (dx * dx + dy * dy < 81) return { kind: "att" };
    }
    if (sys === 7) {
        var hc = dropCentre();
        for (var k = 0; k < 3; k++) {
            var hx = T.cx + (BALL_X[k] - T.ox) * T.z, hy = T.cy - (drops[k] - hc - T.oy) * T.z;
            if (Math.abs(x - hx) < 12 && Math.abs(y - hy) < 6) return { kind: "drop", k: k };
        }
    }
    return null;
}

function setDial(p, name, val) {
    var d = p.getnamed(name);
    if (d) d.message("float", val);
}

function onclick(x, y, but, mod1, shift, caps, opt, mod2) {
    var hit = hitTest(x, y);
    if (hit) {
        drag = hit;
        mgraphics.redraw();
        return;
    }
    // fuori dalle maniglie: cambia vista passando dal parametro, che la salva
    var t = this.patcher.getnamed("viewmode");
    if (t) t.message("int", mode ? 0 : 1);
    else view(mode ? 0 : 1);
}

function ondrag(x, y, but) {
    if (!drag) return;
    if (!but) {
        drag = null;
        mgraphics.redraw();
        return;
    }
    var p = this.patcher;
    if (drag.kind === "att") {
        var ax = clamp(T.ox + (x - T.cx) / T.z, -1.5, 1.5), ay = clamp(T.oy + (T.cy - y) / T.z, -1.5, 1.5);
        setDial(p, "attx", ax);
        setDial(p, "atty", ay);
        // disegnata subito: il motore la conferma al fotogramma dopo
        v[6] = ax;
        v[7] = ay;
    } else {
        // la tacca resta sotto il mouse anche quando la pallina piu' alta sposta il centro della scena
        var u = T.oy + (T.cy - y) / T.z, mo = 0;
        for (var k = 0; k < 3; k++) if (k !== drag.k) mo = Math.max(mo, drops[k]);
        var d = clamp(u <= 0.5 * mo ? u + 0.5 * mo : 2 * u, 0.1, 3);
        setDial(p, "drop" + (drag.k + 1), d);
        drops[drag.k] = d;
    }
    mgraphics.redraw();
}

function onidle(x, y) {
    var hit = hitTest(x, y);
    var same = (!hit && !hover) || (hit && hover && hit.kind === hover.kind && hit.k === hover.k);
    if (!same) {
        hover = hit;
        mgraphics.redraw();
    }
}

function onidleout() {
    if (hover) {
        hover = null;
        mgraphics.redraw();
    }
}
