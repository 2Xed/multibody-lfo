inlets = 1;
outlets = 1;

let dt = 0.05;
let g = 9.81;
let m1 = 1.0, m2 = 1.0, m3 = 1.0;
let L1 = 1.0, L2 = 1.0, L3 = 1.0;
let damp = 0.2;

// Attrattore puntuale del sistema 3-corpi: molla lineare che tira ogni corpo verso
// (attractX, attractY); attractK = quantita di attrazione (0 = libero). Default = origine, soft.
let attractX = 0.0, attractY = 0.0, attractK = 0.05;

let perpetual = 0;
const MAX_VELOCITY = 80.0;

//0=Doppio, 1=Doppio Elastico, 2=Triplo, 3=3-Corpi
let currentSystem = 0;

let uiPeak = 0.1;
let lfoPeaks = [0.1, 0.1, 0.1];
let dcOffsets = [0.0, 0.0, 0.0];

//Inizializzazione sistemi
function initStateForSystem(sysType) {
    switch (sysType) {
        case 0: return [Math.PI/2, Math.PI/2, 0.0, 0.0];
        case 1: return [L1, 0.5, L1+L2, 1.0, 0.0, 0.0, 0.0, 0.0];
        case 2: return [Math.PI/2, Math.PI/2, Math.PI/2, 0.0, 0.0, 0.0];
        case 3: return [0.0, 1.0, 0.86, -0.5, -0.86, -0.5, 0.5, 0.0, -0.25, 0.43, -0.25, -0.43];
        default: return [0, 0];
    }
}

let stateCurrent = initStateForSystem(currentSystem);

function isStateCorrupt(st) {
    for (let i = 0; i < st.length; i++) if (isNaN(st[i]) || !isFinite(st[i])) return true;
    return false;
}

function reset() {
    stateCurrent = initStateForSystem(currentSystem);
    uiPeak = 0.1; lfoPeaks = [0.1, 0.1, 0.1]; dcOffsets = [0, 0, 0];
}

// Velocita caratteristica del sistema (scala naturale delle velocita), derivata dai
// parametri correnti. In perpetual la usiamo per limitatore e rumore, cosi restano
// proporzionati anche con massa/gravita estreme (niente piu soglie fisse che spengono
// il sistema con g alta o lo fanno esplodere con g bassa). |g| per supportare g<0.
function charVelocity(sysType) {
    let Lmin = Math.min(L1, L2, L3);
    let mmin = Math.min(m1, m2, m3), mmax = Math.max(m1, m2, m3);
    let vc;
    if (sysType === 0 || sysType === 2)      vc = 3.5 * Math.sqrt((Math.abs(g) + 2.0) / Lmin);          // ~sqrt(g/L)
    else if (sysType === 1)                  vc = Math.sqrt(150.0 / mmin) + Math.sqrt((Math.abs(g) + 1.0) * (L1 + L2)); // molla + gravita
    else                                     vc = 1.3 * Math.sqrt((Math.abs(g) * 5.0 + 2.0) * mmax);    // velocita orbitale
    return Math.min(vc, 0.85 * MAX_VELOCITY); // il limitatore morbido scatta sempre prima del clamp duro
}

function getDerivatives(sysType, st) {
    let dst = new Array(st.length).fill(0);
    let appliedDamp = (perpetual > 0.5) ? 0.0 : damp;

    // Scala di energia del perpetual, relativa ai parametri correnti.
    let vc = (perpetual > 0.5) ? charVelocity(sysType) : 0.0;
    let noiseAmp = 0.03 * vc;

    // Micro-forza casuale per non far "morire" il perpetual, proporzionata alla scala.
    function getNoise() {
        return (perpetual > 0.5) ? (Math.random() - 0.5) * noiseAmp : 0.0;
    }

    switch (sysType) {
        case 0: // DOPPIO PENDOLO
            let t1_0=st[0], t2_0=st[1], w1_0=st[2], w2_0=st[3], delta0=t1_0-t2_0;
            let den0 = (2*m1+m2)-m2*Math.cos(2*delta0);
            dst[0]=w1_0; dst[1]=w2_0;
            dst[2]=((-g*(2*m1+m2)*Math.sin(t1_0)-m2*g*Math.sin(t1_0-2*t2_0)-2*Math.sin(delta0)*m2*(w2_0*w2_0*L2+w1_0*w1_0*L1*Math.cos(delta0)))/(L1*den0)) - (appliedDamp * w1_0) + getNoise();
            dst[3]=((2*Math.sin(delta0)*(w1_0*w1_0*L1*(m1+m2)+g*(m1+m2)*Math.cos(t1_0)+w2_0*w2_0*L2*m2*Math.cos(delta0)))/(L2*den0)) - (appliedDamp * w2_0) + getNoise();

            if (perpetual > 0.5) {
                if (Math.abs(w1_0) > vc) dst[2] -= w1_0 * 0.15;
                if (Math.abs(w2_0) > vc) dst[3] -= w2_0 * 0.15;
            }
            break;

        case 1: // DOPPIO PENDOLO ELASTICO
            let x1=st[0], y1=st[1], x2=st[2], y2=st[3], vx1=st[4], vy1=st[5], vx2=st[6], vy2=st[7];
            let d01=Math.max(0.01, Math.sqrt(x1*x1+y1*y1)), dx12=x2-x1, dy12=y2-y1, d12=Math.max(0.01, Math.sqrt(dx12*dx12+dy12*dy12));
            let F1 = -150.0*(d01-L1), F2 = -150.0*(d12-L2);

            dst[0]=vx1; dst[1]=vy1; dst[2]=vx2; dst[3]=vy2;

            dst[4]=((F1*(x1/d01)-F2*(dx12/d12))/m1) - (appliedDamp*vx1) + getNoise();
            dst[5]=((F1*(y1/d01)-F2*(dy12/d12)+m1*g)/m1) - (appliedDamp*vy1) + getNoise();
            dst[6]=(F2*(dx12/d12)/m2) - (appliedDamp*vx2) + getNoise();
            dst[7]=(F2*(dy12/d12)/m2+g) - (appliedDamp*vy2) + getNoise();

            if (perpetual > 0.5) {
                for(let i=4; i<8; i++) if(Math.abs(st[i]) > vc) dst[i] -= st[i]*0.2;
            }
            break;

        case 2: // TRIPLO PENDOLO
            let t1=st[0], t2=st[1], t3=st[2], w1=st[3], w2=st[4], w3=st[5];

            let M11=(m1+m2+m3)*L1*L1, M12=(m2+m3)*L1*L2*Math.cos(t1-t2), M13=m3*L1*L3*Math.cos(t1-t3);
            let M22=(m2+m3)*L2*L2, M23=m3*L2*L3*Math.cos(t2-t3), M33=m3*L3*L3;

            let R1=-(m1+m2+m3)*g*L1*Math.sin(t1)-(m2+m3)*L1*L2*w2*w2*Math.sin(t1-t2)-m3*L1*L3*w3*w3*Math.sin(t1-t3);
            let R2=-(m2+m3)*g*L2*Math.sin(t2)+(m2+m3)*L1*L2*w1*w1*Math.sin(t1-t2)-m3*L2*L3*w3*w3*Math.sin(t2-t3);
            let R3=-m3*g*L3*Math.sin(t3)+m3*L1*L3*w1*w1*Math.sin(t1-t3)+m3*L2*L3*w2*w2*Math.sin(t2-t3);

            let detM = M11*(M22*M33-M23*M23)-M12*(M12*M33-M23*M13)+M13*(M12*M23-M22*M13);
            if (Math.abs(detM) < 0.0001) detM = 0.0001;

            dst[0]=w1; dst[1]=w2; dst[2]=w3;

            // Rumore indipendente per DOF
            dst[3]=((R1*(M22*M33-M23*M23)-M12*(R2*M33-M23*R3)+M13*(R2*M23-M22*R3))/detM) - (appliedDamp*w1) + getNoise();
            dst[4]=((M11*(R2*M33-M23*R3)-R1*(M12*M33-M23*M13)+M13*(M12*R3-R2*M13))/detM) - (appliedDamp*w2) + getNoise();
            dst[5]=((M11*(M22*R3-M23*R2)-M12*(M12*R3-M13*R2)+R1*(M12*M23-M22*M13))/detM) - (appliedDamp*w3) + getNoise();

            if (perpetual > 0.5) {
                if(Math.abs(w1)>vc) dst[3]-=w1*0.1;
                if(Math.abs(w2)>vc) dst[4]-=w2*0.1;
                if(Math.abs(w3)>vc) dst[5]-=w3*0.1;
            }
            break;

        case 3: // 3 CORPI
            let px=[st[0],st[2],st[4]], py=[st[1],st[3],st[5]], pvx=[st[6],st[8],st[10]], pvy=[st[7],st[9],st[11]];
            let fX=[0,0,0], fY=[0,0,0], masses=[m1,m2,m3];
            for(let i=0; i<3; i++) {
                for(let j=0; j<3; j++) {
                    if(i!==j) {
                        let dx=px[j]-px[i], dy=py[j]-py[i], d2=dx*dx+dy*dy+0.5;
                        let f = (g*5.0*masses[i]*masses[j])/(d2*Math.sqrt(d2));
                        fX[i]+=f*dx; fY[i]+=f*dy;
                    }
                }
                // molla verso il punto di attrazione (attractX, attractY) + smorzamento
                fX[i] -= attractK*(px[i]-attractX)*masses[i] + (pvx[i]*appliedDamp);
                fY[i] -= attractK*(py[i]-attractY)*masses[i] + (pvy[i]*appliedDamp);

                // forza ~ massa => accelerazione del rumore indipendente dalla massa (robusto a masse estreme)
                fX[i] += getNoise() * masses[i] * 3.0;
                fY[i] += getNoise() * masses[i] * 3.0;

                if (perpetual > 0.5) {
                    if (Math.abs(pvx[i]) > vc) fX[i] -= pvx[i]*0.3;
                    if (Math.abs(pvy[i]) > vc) fY[i] -= pvy[i]*0.3;
                }
                dst[i*2]=pvx[i]; dst[i*2+1]=pvy[i];
                dst[6+i*2]=fX[i]/masses[i]; dst[7+i*2]=fY[i]/masses[i];
            }
            break;
    }
    return dst;
}

function stepRK4(sysType, st) {
    let k1 = getDerivatives(sysType, st);
    let k2 = getDerivatives(sysType, st.map((v, i) => v + 0.5 * dt * k1[i]));
    let k3 = getDerivatives(sysType, st.map((v, i) => v + 0.5 * dt * k2[i]));
    let k4 = getDerivatives(sysType, st.map((v, i) => v + dt * k3[i]));
    for (let i = 0; i < st.length; i++) {
        st[i] += (dt/6)*(k1[i] + 2*k2[i] + 2*k3[i] + k4[i]);
        if (Math.abs(st[i]) > MAX_VELOCITY) st[i] = Math.sign(st[i]) * MAX_VELOCITY;
    }
}

// Coordinate Interfaccia Grafica
function getUICoords(sysType, st) {
    let raw = [];
    if(sysType===0) {
        let px1=L1*Math.sin(st[0]), py1=-L1*Math.cos(st[0]);
        raw = [px1, py1, px1+L2*Math.sin(st[1]), py1-L2*Math.cos(st[1])];
    }
    else if(sysType===1) raw = [st[0], st[1], st[2], st[3]];
    else if(sysType===2) {
        let x1=L1*Math.sin(st[0]), y1=-L1*Math.cos(st[0]), x2=x1+L2*Math.sin(st[1]), y2=y1-L2*Math.cos(st[1]);
        raw = [x1, y1, x2, y2, x2+L3*Math.sin(st[2]), y2-L3*Math.cos(st[2])];
    }
    else raw = [st[0], st[1], st[2], st[3], st[4], st[5]];

    uiPeak *= 0.9995;
    for(let c of raw) if(Math.abs(c) > uiPeak) uiPeak = Math.abs(c);
    return raw.map(c => Math.max(-1.0, Math.min(1.0, c / Math.max(0.1, uiPeak))));
}

// Guadagni fissi per sistema: tarano quanto swing/velocita = fondo scala. Regolabili a orecchio.
// 0=Doppio(sin), 1=Elastico(sin), 2=Triplo(sin), 3=3-Corpi(vel)
let outGain = [1.6, 1.6, 1.6, 0.7];

function speed2(a, b) { return Math.sqrt(a*a + b*b); }
// Seno dell'angolo dalla verticale, ricavato dalle coordinate cartesiane (elastico).
function sinAngle(x, y) { return x / Math.max(1e-6, Math.sqrt(x*x + y*y)); }

// Uscita modulazione: SEMPRE 3 valori, range 0..1 (0.5 = riposo/centro), come richiede Abl.Map.
//  - Doppio ed Elastico: seno dei DUE puntatori; TERZO canale spento (0.5 = neutro).
//  - Triplo: seno dei tre puntatori.
//  - 3-Corpi: magnitudo di velocita dei tre corpi.
function getModOutput(sysType, st) {
    let raw;
    if(sysType===0)      raw = [Math.sin(st[0]), Math.sin(st[1]), null];
    else if(sysType===1) raw = [sinAngle(st[0], st[1]), sinAngle(st[2]-st[0], st[3]-st[1]), null];
    else if(sysType===2) raw = [Math.sin(st[0]), Math.sin(st[1]), Math.sin(st[2])];
    else                 raw = [speed2(st[6],st[7]), speed2(st[8],st[9]), speed2(st[10],st[11])];

    let out = [];
    for(let i=0; i<3; i++) {
        if(raw[i]===null) { out.push(0.5); continue; }   // canale spento = riposo/centro (con flag bipolare = 0 modulazione)
        // DC lento: 0.5 diventa la media (riposo), i picchi sono le accelerazioni.
        dcOffsets[i] = dcOffsets[i]*0.9995 + raw[i]*0.0005;
        let centered = raw[i] - dcOffsets[i];
        // soft-clip FISSO con tanh: bounded [-1,1] mantenendo le dinamiche (niente auto-gain che pompa).
        let bip = Math.tanh(outGain[sysType] * centered);
        out.push(0.5 + 0.5*bip);
    }
    return out;
}

function msg_int(val) {
    if (val>=0 && val<=3 && val!==currentSystem) {
        currentSystem=val;
        stateCurrent=initStateForSystem(val);
        uiPeak=0.1; lfoPeaks=[0.1,0.1,0.1]; dcOffsets=[0,0,0];
    }
}

function gravity(v) { g=Math.max(-20, Math.min(20, v)); } // g<0 ammessa: sistemi "al contrario" anche dopo il reset
function mass1(v) { m1=Math.max(0.5, v); }
function mass2(v) { m2=Math.max(0.5, v); }
function mass3(v) { m3=Math.max(0.5, v); }
function length1(v) { L1=Math.max(0.5, v); }
function length2(v) { L2=Math.max(0.5, v); }
function length3(v) { L3=Math.max(0.5, v); }
function damping(v) { damp=Math.max(0.0, Math.min(2.0, v)); }
function speed(v) { dt=Math.max(0.01, Math.min(0.1, v)); }
function perpetualmode(v) { perpetual=v>0.5?1:0; }
function attractx(v) { attractX = Math.max(-5, Math.min(5, v)); }       // punto attrazione X (3-corpi)
function attracty(v) { attractY = Math.max(-5, Math.min(5, v)); }       // punto attrazione Y (3-corpi)
function attraction(v) { attractK = Math.max(0.0, Math.min(10.0, v)); } // quantita di attrazione (3-corpi)
function resetmsg() { reset(); }

function bang() {
    if (isStateCorrupt(stateCurrent)) reset();
    stepRK4(currentSystem, stateCurrent);

    let uiData = getUICoords(currentSystem, stateCurrent);
    let modData = getModOutput(currentSystem, stateCurrent);

    outlet(0, "ui", currentSystem, ...uiData);
    outlet(0, ...modData);
}
