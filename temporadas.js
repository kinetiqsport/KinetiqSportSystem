/**
 * Kinetiq Sport — temporadas (decoración según el calendario colombiano)
 * Copyright (c) 2026 Esteban (@esteban0903). All rights reserved.
 *
 * Cada época del año tiene su propio look: guirnalda, partículas, saludo y eventos sorpresa.
 * Es solo decoración: no toca formularios, datos ni PDF. Fuera de una temporada no hace nada.
 *
 * Calendario (se calcula solo cada año, incluida la Semana Santa):
 *   Navidad .......... 1 dic → 1 ene   (con Velitas el 7-8 dic y fuegos artificiales 31 dic / 1 ene)
 *   Carnaval ......... sábado de Batalla de Flores → martes de Carnaval (Barranquilla)
 *   Día de la Mujer .. 8 mar
 *   Semana Santa ..... Domingo de Ramos → Domingo de Pascua (look sobrio)
 *   Día de la Madre .. semana del 2.º domingo de mayo
 *   Día del Padre .... semana del 3.er domingo de junio
 *   Fiestas patrias .. 15-20 jul y 3-7 ago
 *   Fisioterapeuta ... 8 sep (Día Mundial de la Fisioterapia)
 *   Amor y Amistad ... semana del 3.er sábado de septiembre
 *   Halloween ........ 20-31 oct
 *
 * Para probar: ?fecha=2026-10-25 simula esa fecha; ?temporada=halloween fuerza una; ?temporada=0 la apaga;
 *   ?movimiento=1 muestra las animaciones aunque el sistema pida reducir el movimiento.
 * Quien no quiera efectos los apaga con el botón de la esquina (se recuerda en ese navegador).
 */
(function () {
    'use strict';

    // ---------- Fechas ----------
    const params = new URLSearchParams(window.location.search);
    function ahora() {
        const f = params.get('fecha');
        const m = f && /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
        return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
    }
    const HOY = ahora();
    const T = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const suma = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const entre = (f, a, b) => T(f) >= T(a) && T(f) <= T(b);
    // n-ésimo día de la semana de un mes (diaSem: 0 = domingo … 6 = sábado)
    const enesimo = (y, m, diaSem, n) => {
        const off = (diaSem - new Date(y, m, 1).getDay() + 7) % 7;
        return new Date(y, m, 1 + off + 7 * (n - 1));
    };
    // Domingo de Pascua (algoritmo gregoriano)
    function pascua(y) {
        const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
        const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
        const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
        const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
        const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(y, mes - 1, dia);
    }

    // ---------- Temporadas (el orden es la prioridad) ----------
    const TEMPORADAS = [
        {
            id: 'fisio', emoji: '💙', chip: ['#0A94B0', '#19C3E0'],
            activa: f => f.getMonth() === 8 && f.getDate() === 8,
            saludo: () => '💙 ¡Feliz Día de la Fisioterapia, equipo Kinetiq!',
            colgantes: { tipo: 'luces', colores: ['#0A94B0', '#19C3E0', '#7FDBEA', '#FFFFFF'] },
            particulas: { tipo: 'confeti', colores: ['#0A94B0', '#19C3E0', '#7FDBEA', '#E6F6FA'], n: 46 },
            eventos: ['canon', 'fuegos']
        },
        {
            id: 'mujer', emoji: '💜', chip: ['#7B1FA2', '#C2185B'],
            activa: f => f.getMonth() === 2 && f.getDate() === 8,
            saludo: () => '💜 ¡Feliz Día de la Mujer!',
            colgantes: { tipo: 'emoji', emojis: ['💜', '🌷'] },
            particulas: { tipo: 'petalo', colores: ['#CE93D8', '#BA68C8', '#F48FB1', '#E1BEE7'], n: 40 },
            eventos: ['canon']
        },
        {
            id: 'navidad', emoji: '🎄', chip: ['#B3261E', '#1F7A4D'],
            activa: f => f.getMonth() === 11 || (f.getMonth() === 0 && f.getDate() === 1),
            saludo: f => {
                if (f.getMonth() === 0) return '🎆 ¡Feliz año nuevo, equipo Kinetiq!';
                if (f.getMonth() === 11 && (f.getDate() === 7 || f.getDate() === 8)) return '🕯️ ¡Feliz Día de las Velitas!';
                if (f.getMonth() === 11 && f.getDate() === 31) return '🎆 ¡Feliz año nuevo, equipo Kinetiq!';
                return '🎄 ¡Felices fiestas, equipo Kinetiq!';
            },
            colgantes: { tipo: 'luces', colores: ['#E5383B', '#F5B301', '#2E9E5B', '#2F8FDB'] },
            particulas: { tipo: 'copo', colores: ['#FFFFFF'], n: 60 },
            eventos: ['trineo'],
            especial: f => ((f.getMonth() === 11 && f.getDate() === 31) || f.getMonth() === 0)
                ? { eventos: ['fuegos'], cadencia: [3500, 8000] } : null
        },
        {
            id: 'halloween', emoji: '🎃', chip: ['#E65100', '#4A148C'],
            activa: f => f.getMonth() === 9 && f.getDate() >= 20,
            saludo: () => '🎃 ¡Feliz Halloween, equipo Kinetiq!',
            colgantes: { tipo: 'emoji', emojis: ['🎃', '🦇', '🕸️', '👻'] },
            particulas: { tipo: 'hoja', colores: ['#E65100', '#BF360C', '#8D6E63', '#F9A825'], n: 34, extra: 'brasa' },
            eventos: ['murcielagos']
        },
        {
            id: 'amor', emoji: '💖', chip: ['#D81B60', '#FF6F91'],
            activa: f => { const s = enesimo(f.getFullYear(), 8, 6, 3); return entre(f, suma(s, -5), s); },
            saludo: () => '💖 ¡Feliz Amor y Amistad, equipo Kinetiq!',
            colgantes: { tipo: 'emoji', emojis: ['💖', '💌', '💗'] },
            particulas: { tipo: 'corazon', colores: ['#E91E63', '#FF6F91', '#F8BBD0', '#FF4081'], n: 28 },
            eventos: ['canon']
        },
        {
            id: 'patria', emoji: '🎉', chip: ['#F9C80E', '#C8102E'],
            activa: f => (f.getMonth() === 6 && f.getDate() >= 15 && f.getDate() <= 20) || (f.getMonth() === 7 && f.getDate() >= 3 && f.getDate() <= 7),
            saludo: f => f.getMonth() === 6 ? '🟡🔵🔴 ¡Viva Colombia! Feliz 20 de Julio' : '🟡🔵🔴 ¡Viva Colombia! Feliz 7 de Agosto',
            colgantes: { tipo: 'banderines', colores: ['#F9C80E', '#003893', '#C8102E'] },
            particulas: { tipo: 'confeti', colores: ['#F9C80E', '#003893', '#C8102E'], n: 54 },
            eventos: ['fuegos', 'canon']
        },
        {
            id: 'padre', emoji: '👔', chip: ['#1565C0', '#455A64'],
            activa: f => { const s = enesimo(f.getFullYear(), 5, 0, 3); return entre(f, suma(s, -6), s); },
            saludo: () => '👔 ¡Feliz Día del Padre!',
            colgantes: { tipo: 'banderines', colores: ['#1565C0', '#90A4AE', '#0D47A1'] },
            particulas: { tipo: 'confeti', colores: ['#1565C0', '#90A4AE', '#B0BEC5', '#42A5F5'], n: 40 },
            eventos: ['canon']
        },
        {
            id: 'madre', emoji: '🌸', chip: ['#C2185B', '#F06292'],
            activa: f => { const s = enesimo(f.getFullYear(), 4, 0, 2); return entre(f, suma(s, -6), s); },
            saludo: () => '🌸 ¡Feliz Día de las Madres!',
            colgantes: { tipo: 'emoji', emojis: ['🌸', '🌷', '🌺'] },
            particulas: { tipo: 'petalo', colores: ['#F8BBD0', '#F48FB1', '#F06292', '#FFE0E9'], n: 46 },
            eventos: ['canon']
        },
        {
            id: 'semanasanta', emoji: '🕊️', chip: ['#4A148C', '#B8860B'],
            activa: f => { const p = pascua(f.getFullYear()); return entre(f, suma(p, -7), p); },
            saludo: () => '🕊️ Semana Santa: tiempo de pausa y esperanza',
            colgantes: { tipo: 'cinta', colores: ['#6A1B9A', '#D4AF37'] },
            particulas: { tipo: 'polvo', colores: ['#D4AF37', '#F1D77A', '#FFFFFF'], n: 34 },
            eventos: []
        },
        {
            id: 'carnaval', emoji: '🎭', chip: ['#E91E63', '#FF9800'],
            activa: f => { const p = pascua(f.getFullYear()); return entre(f, suma(p, -51), suma(p, -47)); },
            saludo: () => '🎭 ¡Que viva el Carnaval, equipo Kinetiq!',
            colgantes: { tipo: 'banderines', colores: ['#E91E63', '#FFC107', '#2E9E5B', '#2196F3', '#9C27B0'] },
            particulas: { tipo: 'confeti', colores: ['#E91E63', '#FFC107', '#2E9E5B', '#2196F3', '#9C27B0', '#FF5722'], n: 64 },
            eventos: ['canon', 'fuegos']
        }
    ];

    const forzada = params.get('temporada');
    let temporada = null;
    if (forzada === '0') temporada = null;
    else if (forzada) temporada = TEMPORADAS.find(t => t.id === forzada) || null;
    else temporada = TEMPORADAS.find(t => t.activa(HOY)) || null;
    if (!temporada) return;

    // Se respeta la opción del sistema "reducir movimiento" (solo se puede saltar a propósito con ?movimiento=1 para probar)
    const sinMovimiento = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) && params.get('movimiento') !== '1';
    const CLAVE = 'kinetiq_efectos_apagados';
    const leer = () => { try { return localStorage.getItem(CLAVE) === '1'; } catch (e) { return false; } };
    const guardar = v => { try { v ? localStorage.setItem(CLAVE, '1') : localStorage.removeItem(CLAVE); } catch (e) {} };
    const azar = (a, b) => a + Math.random() * (b - a);
    const elige = arr => arr[Math.floor(Math.random() * arr.length)];
    const FUENTE_EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

    // ---------- Estilos ----------
    const estilo = document.createElement('style');
    estilo.id = 'temporada-estilos';
    estilo.textContent = `
        .tmp-guirnalda, .tmp-lienzo, .tmp-boton { pointer-events: none; }
        .tmp-guirnalda { position: fixed; top: 0; left: 0; right: 0; height: 34px; z-index: 850; overflow: hidden; }
        .tmp-guirnalda svg { display: block; width: 100%; height: 34px; }
        .tmp-hilo { fill: none; stroke: #3b3b3b; stroke-width: 1.5; opacity: 0.75; }
        .tmp-cinta { fill: none; stroke-width: 3; opacity: 0.9; }
        .tmp-luz { transform-box: fill-box; transform-origin: center; }
        .tmp-luz.anima { animation: tmp-brillo 2.4s ease-in-out infinite; }
        .tmp-cuelga { transform-box: fill-box; transform-origin: 50% 0; }
        .tmp-cuelga.anima { animation: tmp-mece 3.2s ease-in-out infinite; }
        @keyframes tmp-brillo { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
        @keyframes tmp-mece { 0%, 100% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } }
        .tmp-lienzo { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 800; }
        .tmp-saludo {
            display: inline-flex; align-items: center; gap: 8px; margin-top: 14px; padding: 7px 14px;
            border-radius: 999px; font-size: 13px; font-weight: 700; letter-spacing: 0.1px; color: #fff;
            box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22); animation: tmp-entra 0.7s ease-out both;
        }
        @keyframes tmp-entra { from { opacity: 0; transform: translateY(6px) scale(0.96); } to { opacity: 1; transform: none; } }
        .tmp-boton {
            position: fixed; left: 12px; bottom: 12px; z-index: 860; pointer-events: auto;
            width: 32px; height: 32px; border-radius: 50%; border: 1px solid rgba(120, 130, 140, 0.45);
            background: rgba(255, 255, 255, 0.92); font-size: 15px; line-height: 1; cursor: pointer;
            opacity: 0.55; transition: opacity 0.2s; display: flex; align-items: center; justify-content: center;
        }
        .tmp-boton:hover, .tmp-boton:focus-visible { opacity: 1; }
        .tmp-boton.apagado { filter: grayscale(1); opacity: 0.4; }
        @media (max-width: 600px) { .tmp-boton { bottom: 76px; } }
        @media (prefers-reduced-motion: reduce) { .tmp-saludo { animation: none; } }
        @media print { .tmp-guirnalda, .tmp-lienzo, .tmp-boton, .tmp-saludo { display: none !important; } }
    `;
    document.head.appendChild(estilo);
    document.documentElement.setAttribute('data-temporada', temporada.id);

    // ---------- Guirnalda ----------
    let guirnalda = null;
    function dibujarGuirnalda() {
        const ancho = window.innerWidth;
        const cfg = temporada.colgantes;
        const tramo = ancho < 600 ? 60 : 84;
        const n = Math.ceil(ancho / tramo) + 1;
        const anima = sinMovimiento ? '' : ' anima';
        let svg = `<svg viewBox="0 0 ${ancho} 34" preserveAspectRatio="none" aria-hidden="true">`;
        const curva = (x0, x1, xm, clase) => `<path class="${clase}" d="M${x0} 1 Q${xm} 19 ${x1} 1"` +
            (cfg.tipo === 'cinta' ? ` stroke="${cfg.colores[0]}"` : '') + '/>';
        for (let i = 0; i < n; i++) {
            const x0 = i * tramo, x1 = x0 + tramo, xm = x0 + tramo / 2;
            const retraso = ((i * 0.37) % 3).toFixed(2);
            svg += curva(x0, x1, xm, cfg.tipo === 'cinta' ? 'tmp-cinta' : 'tmp-hilo');
            if (cfg.tipo === 'luces') {
                const color = cfg.colores[i % cfg.colores.length];
                svg += `<g class="tmp-luz${anima}" style="animation-delay:-${retraso}s">` +
                    `<rect x="${xm - 1.5}" y="9" width="3" height="5" rx="1" fill="#3b3b3b"/>` +
                    `<ellipse cx="${xm}" cy="19" rx="4.2" ry="5.4" fill="${color}"/>` +
                    `<ellipse cx="${xm - 1.3}" cy="17.3" rx="1.2" ry="1.7" fill="#fff" opacity="0.55"/></g>`;
            } else if (cfg.tipo === 'banderines') {
                for (let k = 1; k <= 3; k++) {
                    const t = k / 4, px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * xm + t * t * x1;
                    const py = (1 - t) * (1 - t) * 1 + 2 * (1 - t) * t * 19 + t * t * 1;
                    const color = cfg.colores[(i * 3 + k) % cfg.colores.length];
                    svg += `<polygon class="tmp-cuelga${anima}" style="animation-delay:-${((i + k) * 0.5 % 3).toFixed(2)}s" ` +
                        `points="${px - 6},${py} ${px + 6},${py} ${px},${py + 14}" fill="${color}"/>`;
                }
            } else if (cfg.tipo === 'emoji') {
                const e = cfg.emojis[i % cfg.emojis.length];
                svg += `<text class="tmp-cuelga${anima}" style="animation-delay:-${retraso}s" x="${xm}" y="23" font-size="17" ` +
                    `text-anchor="middle" font-family='${FUENTE_EMOJI}'>${e}</text>`;
            } else if (cfg.tipo === 'cinta' && i % 2 === 0) {
                svg += `<circle class="tmp-luz${anima}" style="animation-delay:-${retraso}s" cx="${xm}" cy="10" r="2.4" fill="${cfg.colores[1]}"/>`;
            }
        }
        svg += '</svg>';
        guirnalda.innerHTML = svg;
    }

    // ---------- Partículas ambientales ----------
    let lienzo = null, ctx = null, W = 0, H = 0, ambientales = [], fx = [], sprites = [];
    let corriendo = false, apagados = leer(), idAnim = 0, ultimo = 0, proximoEvento = 0, mx = -999, my = -999;
    const P = temporada.particulas;

    function nuevaParticula(tipo, inicial) {
        const c = elige(P.colores);
        const p = { tipo, c, x: azar(0, W), y: inicial ? azar(0, H) : -10, fase: azar(0, 6.28), rot: azar(0, 6.28), vr: azar(-0.04, 0.04), a: 1 };
        if (tipo === 'copo') { p.r = azar(1.2, 3.4); p.vy = azar(0.3, 1.0); p.v = azar(0.4, 1); }
        else if (tipo === 'confeti') { p.r = azar(2.5, 4.5); p.vy = azar(0.7, 1.5); p.v = azar(0.5, 1.2); p.vr = azar(-0.1, 0.1); }
        else if (tipo === 'petalo') { p.r = azar(3, 6); p.vy = azar(0.4, 0.9); p.v = azar(0.6, 1.4); p.vr = azar(-0.05, 0.05); }
        else if (tipo === 'hoja') { p.r = azar(4, 7); p.vy = azar(0.5, 1.1); p.v = azar(0.7, 1.5); p.vr = azar(-0.06, 0.06); }
        else if (tipo === 'corazon') { p.r = azar(5, 11); p.vy = -azar(0.35, 0.9); p.v = azar(0.3, 0.8); p.y = inicial ? azar(0, H) : H + 14; }
        else if (tipo === 'brasa') { p.r = azar(1, 2.6); p.vy = -azar(0.4, 1.1); p.v = azar(0.2, 0.6); p.c = elige(['#FF9800', '#FFC107', '#FF5722']); p.y = inicial ? azar(H * 0.3, H) : H + 6; }
        else if (tipo === 'polvo') { p.r = azar(1, 2.8); p.vy = -azar(0.15, 0.45); p.v = azar(0.2, 0.5); p.y = inicial ? azar(0, H) : H + 6; }
        return p;
    }
    function crearAmbientales() {
        const factor = Math.max(0.45, Math.min(1, W / 1200));
        ambientales = [];
        const n = Math.round(P.n * factor);
        for (let i = 0; i < n; i++) ambientales.push(nuevaParticula(P.tipo, true));
        if (P.extra) for (let i = 0; i < Math.round(n * 0.7); i++) ambientales.push(nuevaParticula(P.extra, true));
    }
    function moverAmbiental(p) {
        p.fase += 0.015 * p.v + 0.005;
        p.rot += p.vr;
        p.y += p.vy;
        p.x += Math.sin(p.fase) * p.v * 0.7;
        // el cursor empuja suavemente las partículas que caen
        if (p.tipo !== 'brasa' && p.tipo !== 'polvo') {
            const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
            if (d2 < 7000) { const d = Math.sqrt(d2) || 1; p.x += (dx / d) * (1 - d / 84) * 3; }
        }
        const sube = p.vy < 0;
        if (sube ? p.y < -14 : p.y > H + 14) { Object.assign(p, nuevaParticula(p.tipo, false), { x: azar(0, W) }); }
        if (p.x > W + 14) p.x = -14;
        if (p.x < -14) p.x = W + 14;
        if (p.tipo === 'corazon') p.a = Math.max(0, Math.min(1, p.y / (H * 0.35)));
        if (p.tipo === 'brasa' || p.tipo === 'polvo') p.a = 0.45 + Math.sin(p.fase * 3) * 0.4;
    }
    function dibujarCorazon(x, y, s) {
        ctx.beginPath();
        ctx.moveTo(x, y + s * 0.3);
        ctx.bezierCurveTo(x - s, y - s * 0.5, x - s * 0.5, y - s * 1.1, x, y - s * 0.45);
        ctx.bezierCurveTo(x + s * 0.5, y - s * 1.1, x + s, y - s * 0.5, x, y + s * 0.3);
        ctx.fill();
    }
    function dibujarAmbiental(p) {
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.c;
        if (p.tipo === 'copo') {
            ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = 'rgba(110,160,195,0.55)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); ctx.stroke();
        } else if (p.tipo === 'brasa' || p.tipo === 'polvo') {
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.6, 0, 6.283); ctx.globalAlpha = p.a * 0.18; ctx.fill();
            ctx.globalAlpha = p.a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        } else if (p.tipo === 'corazon') {
            dibujarCorazon(p.x, p.y, p.r);
        } else {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            if (p.tipo === 'confeti') ctx.scale(1, Math.cos(p.fase * 2.2) || 0.1);
            if (p.tipo === 'petalo' || p.tipo === 'hoja') {
                ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * (p.tipo === 'hoja' ? 0.5 : 0.62), 0, 0, 6.283); ctx.fill();
            } else {
                ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
            }
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    // ---------- Efectos sorpresa ----------
    function chispa(x, y, vx, vy, color, vida, forma, r, g) {
        if (fx.length < 320) fx.push({ x, y, vx, vy, color, vida, max: vida, forma: forma || 'punto', r: r || 2, g: g === undefined ? 0.05 : g, rot: azar(0, 6.28) });
    }
    const COLORES_FX = () => (P.colores.length > 1 ? P.colores : ['#FFFFFF', '#FFD54F', '#FF5252', '#4FC3F7']);
    const EVENTOS = {
        fuegos() {
            const x = azar(W * 0.15, W * 0.85), y = azar(H * 0.12, H * 0.5), color = elige(COLORES_FX());
            const n = 38;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * 6.283, v = azar(1.6, 3.4);
                chispa(x, y, Math.cos(a) * v, Math.sin(a) * v, i % 5 === 0 ? '#FFFFFF' : color, azar(46, 76), 'punto', azar(1.4, 2.4), 0.04);
            }
        },
        canon() {
            const colores = COLORES_FX();
            [0, 1].forEach(lado => {
                for (let i = 0; i < 34; i++) {
                    const a = (lado ? Math.PI - azar(0.9, 1.35) : azar(0.9, 1.35)) * 1;
                    const ang = lado ? -azar(1.8, 2.4) : -azar(0.75, 1.35);
                    const v = azar(6, 12);
                    chispa(lado ? W - 8 : 8, H - 8, Math.cos(ang) * v, Math.sin(ang) * v, elige(colores), azar(70, 120), 'papel', azar(2.5, 4.5), 0.18);
                }
            });
        },
        trineo() {
            sprites.push({ emoji: '🛷', x: -80, y: azar(H * 0.1, H * 0.3), vx: azar(2.4, 3.2), vy: azar(0.05, 0.25), size: 40, estela: true });
        },
        murcielagos() {
            const base = azar(H * 0.12, H * 0.4);
            for (let i = 0; i < 7; i++) {
                sprites.push({ emoji: '🦇', x: -60 - i * azar(34, 70), y: base + azar(-40, 40), vx: azar(2.2, 3.6), vy: 0, size: azar(20, 32), onda: azar(0, 6.28), amp: azar(0.6, 1.4) });
            }
        }
    };
    function cfgEventos() {
        const esp = temporada.especial && temporada.especial(HOY);
        return esp || { eventos: temporada.eventos, cadencia: [28000, 70000] };
    }
    function programarEvento(t, primero) {
        const c = cfgEventos();
        proximoEvento = t + (primero ? azar(6000, 11000) : azar(c.cadencia[0], c.cadencia[1]));
    }
    function lanzarEvento() {
        const lista = cfgEventos().eventos;
        if (lista.length) EVENTOS[elige(lista)]();
    }
    function explosionClick(x, y) {
        const colores = COLORES_FX();
        for (let i = 0; i < 12; i++) {
            const a = azar(0, 6.283), v = azar(1.2, 3.4);
            const forma = P.tipo === 'copo' ? 'punto' : P.tipo === 'corazon' ? 'corazon' : 'papel';
            chispa(x, y, Math.cos(a) * v, Math.sin(a) * v - 1, P.tipo === 'copo' ? '#FFFFFF' : elige(colores), azar(30, 55), forma, azar(2.4, 4.6), 0.07);
        }
    }

    function actualizarFx() {
        for (let i = fx.length - 1; i >= 0; i--) {
            const p = fx[i];
            p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.rot += 0.12; p.vida--;
            if (p.vida <= 0 || p.y > H + 20) { fx.splice(i, 1); continue; }
            const a = Math.min(1, p.vida / (p.max * 0.5));
            ctx.globalAlpha = a;
            ctx.fillStyle = p.color;
            if (p.forma === 'papel') {
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 1.7) || 0.1);
                ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); ctx.restore();
            } else if (p.forma === 'corazon') {
                dibujarCorazon(p.x, p.y, p.r);
            } else {
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
    }
    function actualizarSprites() {
        for (let i = sprites.length - 1; i >= 0; i--) {
            const s = sprites[i];
            s.x += s.vx; s.y += s.vy;
            if (s.onda !== undefined) { s.onda += 0.09; s.y += Math.sin(s.onda) * s.amp * 1.6; }
            if (s.estela && Math.random() < 0.7) chispa(s.x - s.size * 0.4, s.y + s.size * 0.2, azar(-0.6, 0), azar(-0.2, 0.5), elige(['#FFFFFF', '#FFD54F', '#FF8A80']), azar(26, 44), 'punto', azar(1.2, 2.4), 0.02);
            if (s.x > W + 100) { sprites.splice(i, 1); continue; }
            ctx.font = `${Math.round(s.size)}px ${FUENTE_EMOJI}`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(s.emoji, s.x, s.y);
        }
    }

    function cuadro(t) {
        if (!corriendo) return;
        ctx.clearRect(0, 0, W, H);
        for (const p of ambientales) { moverAmbiental(p); dibujarAmbiental(p); }
        actualizarFx();
        actualizarSprites();
        if (t > proximoEvento) { lanzarEvento(); programarEvento(t, false); }
        ultimo = t;
        idAnim = requestAnimationFrame(cuadro);
    }
    function arrancar() {
        if (corriendo || apagados || sinMovimiento || document.hidden) return;
        corriendo = true;
        programarEvento(performance.now(), true);
        idAnim = requestAnimationFrame(cuadro);
    }
    function parar() {
        corriendo = false;
        cancelAnimationFrame(idAnim);
        fx = []; sprites = [];
        if (ctx) ctx.clearRect(0, 0, W, H);
    }
    function ajustar() {
        W = lienzo.width = window.innerWidth;
        H = lienzo.height = window.innerHeight;
        crearAmbientales();
    }

    // ---------- Saludo ----------
    function agregarSaludo() {
        const ancla = document.querySelector('.login-header p, .hero p');
        if (!ancla || document.querySelector('.tmp-saludo')) return;
        const saludo = document.createElement('div');
        saludo.className = 'tmp-saludo';
        saludo.style.background = `linear-gradient(90deg, ${temporada.chip[0]}, ${temporada.chip[1]})`;
        saludo.textContent = temporada.saludo(HOY);
        ancla.insertAdjacentElement('afterend', saludo);
    }

    function iniciar() {
        guirnalda = document.createElement('div');
        guirnalda.className = 'tmp-guirnalda';
        document.body.appendChild(guirnalda);
        dibujarGuirnalda();

        lienzo = document.createElement('canvas');
        lienzo.className = 'tmp-lienzo';
        lienzo.setAttribute('aria-hidden', 'true');
        document.body.appendChild(lienzo);
        ctx = lienzo.getContext('2d');
        ajustar();

        if (!sinMovimiento) {
            const titulo = () => (apagados ? 'Encender los efectos de temporada' : 'Apagar los efectos de temporada');
            const boton = document.createElement('button');
            boton.type = 'button';
            boton.className = 'tmp-boton' + (apagados ? ' apagado' : '');
            boton.textContent = temporada.emoji;
            boton.title = titulo();
            boton.setAttribute('aria-label', boton.title);
            boton.addEventListener('click', () => {
                apagados = !apagados;
                guardar(apagados);
                boton.classList.toggle('apagado', apagados);
                boton.title = titulo();
                boton.setAttribute('aria-label', boton.title);
                apagados ? parar() : arrancar();
            });
            document.body.appendChild(boton);

            window.addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
            window.addEventListener('mouseleave', () => { mx = my = -999; });
            // Un toque de juego: al hacer clic en una zona libre salen chispas de la temporada
            window.addEventListener('click', e => {
                if (!corriendo || e.target.closest('input, select, textarea, button, a, label, [role="button"]')) return;
                explosionClick(e.clientX, e.clientY);
            }, { passive: true });
        }

        agregarSaludo();
        arrancar();

        let espera;
        window.addEventListener('resize', () => {
            clearTimeout(espera);
            espera = setTimeout(() => { dibujarGuirnalda(); ajustar(); }, 150);
        });
        document.addEventListener('visibilitychange', () => (document.hidden ? parar() : arrancar()));
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
