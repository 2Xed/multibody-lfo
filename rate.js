// rate.js - [v8 rate.js] del Pendulum LFO
// Rate in Hz oppure a tempo di Live (Hz / nota): calcola il simrate del motore
// (secondi simulati per secondo) = frequenza voluta / frequenza propria del sistema,
// e mostra il dial del modo attivo. Uscita "simrate <valore>" -> gen~.
// A tempo, quando il transport di Live parte, il sistema riparte dalla posizione iniziale:
// uscita "restart <n>" -> gen~ (n negativo e sempre nuovo, il pulsante Restart usa 1, 2, 3...).
// Messaggi: hz <Hz>, div <indice>, mode <0 Hz | 1 tempo>, tempo <bpm>, sys <0..7>,
// play <0 | 1> (transport, da plugsync~), bang (rilegge i dial).

inlets = 1;
outlets = 1;

// ---------------------------------------------------------------- tabelle
// frequenza delle uscite a simrate 1 con i parametri di default, in Hz di tempo simulato:
// attraversamenti della media / 2, mediana delle tre uscite, Perpetual acceso, 360 s simulati
// (misurata sul motore il 2026-12-04). Rate 1 Hz = circa un'oscillazione al secondo.
// Con Length / Gravity / Mass diversi dal default il sistema va piu' veloce o piu' lento, come in fisica.
//            Double Elastic Triple 3Body  Kuramoto Magnetic Atwood Bounce
var FREF = [0.413, 0.475, 0.446, 1.886, 0.356, 0.678, 0.344, 0.574];

// divisioni del dial "ratesync" (stesso ordine dell'enum) e durata di ognuna in beat
var DIVS = ["1/32", "1/16T", "1/32D", "1/16", "1/8T", "1/16D", "1/8", "1/4T", "1/8D", "1/4",
    "1/2T", "1/4D", "1/2", "1/1T", "1/2D", "1 Bar", "2 Bars", "4 Bars", "8 Bars", "16 Bars", "32 Bars"];
function beats(i) {
    // fino a 1/2D: terne (pari, terzina, puntata) che raddoppiano; poi battute da 4 beat
    if (i < 15) return 0.125 * Math.pow(2, Math.floor(i / 3)) * [1, 4 / 3, 1.5][i % 3];
    return 4 * Math.pow(2, i - 15);
}

// limite del Param simrate nel gen~ (60: circa 20 Hz anche nei sistemi lenti)
var SIMRATE_MAX = 60;

// ---------------------------------------------------------------- stato
var st = { hz: 1, div: 12, mode: 0, tempo: 120, sys: 0, play: 0 };
var rst = 0;               // ultimo restart mandato da qui: -1, -2, ...

// frequenza voluta in Hz reali
function target() {
    if (st.mode) return st.tempo / 60 / beats(st.div);
    return st.hz;
}

function update() {
    var f = FREF[st.sys] > 0 ? FREF[st.sys] : 1;
    var r = target() / f;
    outlet(0, "simrate", Math.min(SIMRATE_MAX, Math.max(0, r)));
}

// dial visibile: Rate in Hz oppure la divisione a tempo, nello stesso posto
function showMode(p) {
    var a = p.getnamed("rate"), b = p.getnamed("ratesync");
    if (a) a.hidden = st.mode ? 1 : 0;
    if (b) b.hidden = st.mode ? 0 : 1;
}

function num(p, name, dflt) {
    var o = p.getnamed(name);
    if (!o) return dflt;
    var v = Number(o.getvalueof());
    return isFinite(v) ? v : dflt;
}

// ---------------------------------------------------------------- messaggi
// bang al caricamento: rilegge i dial e il sistema
function bang() {
    var p = this.patcher;
    st.hz = num(p, "rate", st.hz);
    st.div = Math.round(num(p, "ratesync", st.div));
    st.mode = num(p, "ratemode", st.mode) > 0.5 ? 1 : 0;
    st.sys = Math.round(num(p, "system", st.sys));
    showMode(p);
    update();
}

function anything() {
    var v = Number(arguments[0]);
    if (!isFinite(v)) return;
    switch (messagename) {
        case "hz": st.hz = Math.max(0, v); break;
        case "div": st.div = Math.max(0, Math.min(DIVS.length - 1, Math.round(v))); break;
        case "mode": st.mode = v > 0.5 ? 1 : 0; showMode(this.patcher); break;
        // fuori da Live (o senza audio) plugsync~ puo' dare 0: si resta all'ultimo tempo valido
        // plugsync~ lo manda a ogni giro del qmetro: si ricalcola solo se cambia
        case "tempo": if (v > 0 && v !== st.tempo) st.tempo = v; else return; break;
        case "sys": st.sys = Math.max(0, Math.min(FREF.length - 1, Math.round(v))); break;
        // plugsync~ lo manda a ogni giro del qmetro: conta solo il passaggio da fermo a play
        case "play":
            v = v > 0.5 ? 1 : 0;
            if (v === st.play) return;
            st.play = v;
            if (v && st.mode) {
                rst -= 1;
                outlet(0, "restart", rst);
            }
            return;
        default: return;
    }
    update();
}

// per i test in node
if (typeof module !== "undefined") module.exports = { FREF: FREF, DIVS: DIVS, beats: beats };
