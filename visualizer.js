mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

var sys = 0; 
var coords = [];
var trails = [[], [], []];

var cRed = [1.0, 0.1, 0.1], cGreen = [0.1, 1.0, 0.1], cBlue = [0.1, 0.4, 1.0];
var colorAsta = [0.9, 0.95, 1.0, 0.6];

function list() {
    var args = arrayfromargs(arguments);
    var newSys = args[0];
    
    if (newSys !== sys) { 
        trails = [[], [], []]; 
    }
    sys = newSys;
    coords = args.slice(1);
    mgraphics.redraw();
}

function paint() {
    var w = this.box.rect[2] - this.box.rect[0], h = this.box.rect[3] - this.box.rect[1];
    var cx = w/2, cy = h/2;

    var zoom = (Math.min(w, h) / 2.0) * 0.75; 

    with (mgraphics) {
        set_source_rgba(0.04, 0.05, 0.07, 1.0);
        rectangle(0, 0, w, h);
        fill();
    }

    drawHUD(w, h);
    
    if (coords.length === 0) return;
    updateTrails(cx, cy, zoom);

    if (sys === 0) { 
        var dp1x=cx+coords[0]*zoom, dp1y=cy-coords[1]*zoom;
        var dp2x=cx+coords[2]*zoom, dp2y=cy-coords[3]*zoom;
        drawLine(cx, cy, dp1x, dp1y, colorAsta); drawLine(dp1x, dp1y, dp2x, dp2y, colorAsta);
        drawNeonTrail(trails[0], cRed); drawNeonTrail(trails[1], cGreen);
        drawNeonNode(dp1x, dp1y, 4, cRed); drawNeonNode(dp2x, dp2y, 4, cGreen);
        drawNeonNode(cx, cy, 2, [1,1,1]); 
        
    } else if (sys === 1) { 
        var ex1=cx+coords[0]*zoom, ey1=cy-coords[1]*zoom;
        var ex2=cx+coords[2]*zoom, ey2=cy-coords[3]*zoom;
        drawLine(cx, cy, ex1, ey1, colorAsta); drawLine(ex1, ey1, ex2, ey2, colorAsta);
        drawNeonTrail(trails[0], cRed); drawNeonTrail(trails[1], cGreen);
        drawNeonNode(ex1, ey1, 4, cRed); drawNeonNode(ex2, ey2, 5, cGreen);
        drawNeonNode(cx, cy, 2, [1,1,1]); 
        
    } else if (sys === 2) { 
        var p1x=cx+coords[0]*zoom, p1y=cy-coords[1]*zoom;
        var p2x=cx+coords[2]*zoom, p2y=cy-coords[3]*zoom;
        var p3x=cx+coords[4]*zoom, p3y=cy-coords[5]*zoom;
        drawLine(cx, cy, p1x, p1y, colorAsta); drawLine(p1x, p1y, p2x, p2y, colorAsta); drawLine(p2x, p2y, p3x, p3y, colorAsta);
        drawNeonTrail(trails[0], cRed); drawNeonTrail(trails[1], cGreen); drawNeonTrail(trails[2], cBlue);
        drawNeonNode(p1x, p1y, 3, cRed); drawNeonNode(p2x, p2y, 3, cGreen); drawNeonNode(p3x, p3y, 3, cBlue);
        drawNeonNode(cx, cy, 2, [1,1,1]); 
        
    } else if (sys === 3) { 
        drawNeonTrail(trails[0], cRed); drawNeonTrail(trails[1], cGreen); drawNeonTrail(trails[2], cBlue);
        drawNeonNode(cx+coords[0]*zoom, cy-coords[1]*zoom, 4, cRed);
        drawNeonNode(cx+coords[2]*zoom, cy-coords[3]*zoom, 4, cGreen);
        drawNeonNode(cx+coords[4]*zoom, cy-coords[5]*zoom, 4, cBlue);
        
        // --- CROCE BIANCA SOTTILE CON GLOW ---
        
        // 1. Passaggio Glow (Spesso e trasparente)
        mgraphics.set_source_rgba(1.0, 1.0, 1.0, 0.12); // Bianco al 12% di opacità
        mgraphics.set_line_width(3.5); // Più largo per fare l'alone
        mgraphics.move_to(cx - 6, cy); mgraphics.line_to(cx + 6, cy);
        mgraphics.move_to(cx, cy - 6); mgraphics.line_to(cx, cy + 6);
        mgraphics.stroke();

        // 2. Passaggio Nucleo (Sottilissimo e brillante)
        mgraphics.set_source_rgba(1.0, 1.0, 1.0, 0.85); // Bianco all'85%
        mgraphics.set_line_width(0.8); // Spessore molto fine
        mgraphics.move_to(cx - 5, cy); mgraphics.line_to(cx + 5, cy);
        mgraphics.move_to(cx, cy - 5); mgraphics.line_to(cx, cy + 5);
        mgraphics.stroke();
    }
}

function drawHUD(w, h) {
    var m = 10, s = 12;
    mgraphics.set_line_width(1); mgraphics.set_source_rgba(1, 1, 1, 0.2);
    mgraphics.move_to(m, m+s); mgraphics.line_to(m, m); mgraphics.line_to(m+s, m);
    mgraphics.move_to(w-m, m+s); mgraphics.line_to(w-m, m); mgraphics.line_to(w-m-s, m);
    mgraphics.move_to(m, h-m-s); mgraphics.line_to(m, h-m); mgraphics.line_to(m+s, h-m);
    mgraphics.move_to(w-m, h-m-s); mgraphics.line_to(w-m, h-m); mgraphics.line_to(w-m-s, h-m);
    mgraphics.stroke();

    mgraphics.select_font_face("sans-serif", "normal", "normal"); mgraphics.set_font_size(11);
    mgraphics.set_source_rgba(1, 1, 1, 0.3); mgraphics.move_to(w-m-22, m+14); mgraphics.show_text("EG");
}

function updateTrails(cx, cy, z) {
    for (var i=0; i<coords.length/2; i++) {
        if(!trails[i]) trails[i] = [];
        trails[i].push({x: cx + coords[i*2]*z, y: cy - coords[i*2+1]*z});
        if (trails[i].length > 40) trails[i].shift();
    }
}

function drawLine(x1, y1, x2, y2, c) {
    mgraphics.set_source_rgba(c); mgraphics.set_line_width(2.0);
    mgraphics.move_to(x1, y1); mgraphics.line_to(x2, y2); mgraphics.stroke();
}

function drawNeonNode(x, y, r, c) {
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.15); mgraphics.ellipse(x-r*3, y-r*3, r*6, r*6); mgraphics.fill();
    mgraphics.set_source_rgba(c[0], c[1], c[2], 0.5); mgraphics.ellipse(x-r, y-r, r*2, r*2); mgraphics.fill();
    mgraphics.set_source_rgba(1, 1, 1, 0.9); mgraphics.ellipse(x-r*0.3, y-r*0.3, r*0.6, r*0.6); mgraphics.fill();
}

function drawNeonTrail(t, c) {
    if(!t) return;
    for (var i=1; i<t.length; i++) {
        var alpha = (i/t.length)*0.6;
        mgraphics.set_source_rgba(c[0], c[1], c[2], alpha);
        mgraphics.set_line_width((i/t.length)*3.5); mgraphics.move_to(t[i-1].x, t[i-1].y); mgraphics.line_to(t[i].x, t[i].y); mgraphics.stroke();
    }
}