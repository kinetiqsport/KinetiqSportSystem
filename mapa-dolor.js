/**
 * Kinetiq Sport — mapa corporal del dolor (fisioterapia deportiva)
 * Copyright (c) 2026 Esteban (@esteban0903). All rights reserved.
 *
 * Dos pasos, como se escribe en la clínica: 1) tocas la región (frente o espalda) y 2) eliges la estructura
 * concreta (menisco medial, ligamento peroneoastragalino anterior, fascia plantar…). El resultado se escribe en
 * "Localización del dolor" con lado incluido ("Menisco medial rodilla derecha").
 * También funciona al revés: lo que escribas a mano ilumina la región en el mapa.
 * No agrega datos nuevos: el campo de texto sigue siendo la fuente de verdad (PDF, filtros y analítica no cambian).
 */
(function () {
    'use strict';

    const campo = document.getElementById('localizacionDolor');
    if (!campo) return;
    const grupo = campo.closest('.form-group');
    if (!grupo) return;

    const NS = 'http://www.w3.org/2000/svg';
    const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

    // ---------- Regiones: patrones para reconocer texto y estructuras concretas ----------
    // [frase, género del lado: 'o' | 'a' | '' (sin lado)]. La frase incluye la región cuando hace falta.
    const REGIONES = {
        cuello: { nombre: 'Cuello', patrones: [/cervic/, /\bcuello\b(?! del? pie)/, /trapecio/], est: [['Musculatura cervical', 'a'], ['Trapecio superior', 'o'], ['Cervical C5-C6', ''], ['Cervical C6-C7', ''], ['Articulación facetaria cervical', 'a']] },
        hombro: { nombre: 'Hombro', patrones: [/hombro/, /manguito/, /supra ?espin/, /infra ?espin/, /glenohumer/, /labrum/, /deltoid/, /clavicul/, /acromi/], est: [['Manguito rotador', 'o'], ['Supraespinoso', 'o'], ['Articulación acromioclavicular', 'a'], ['Labrum glenoideo', 'o'], ['Bursa subacromial', 'a'], ['Cara anterior hombro', 'o'], ['Cara posterior hombro', 'o'], ['Tendón del bíceps (hombro)', 'o']] },
        pecho: { nombre: 'Pecho / tórax', patrones: [/pecho/, /costill/, /torac/, /pectoral/, /esternon/], est: [['Pectoral', 'o'], ['Costillas', 'a'], ['Articulación esternocostal', 'a']] },
        abdomen: { nombre: 'Abdomen', patrones: [/abdom/, /oblicu/, /recto abdominal/], est: [['Recto abdominal', 'o'], ['Oblicuos', 'a']] },
        brazo: { nombre: 'Brazo', patrones: [/\bbrazo/, /biceps/, /triceps/], est: [['Bíceps', 'o'], ['Tríceps', 'o'], ['Brazo', 'o']] },
        codo: { nombre: 'Codo', patrones: [/\bcodo/, /epicond/, /epitrocl/, /olecran/], est: [['Epicóndilo lateral (codo)', 'o'], ['Epitróclea (codo)', 'a'], ['Tendón del tríceps (codo)', 'o'], ['Olécranon', 'o'], ['Codo', 'o']] },
        antebrazo: { nombre: 'Antebrazo', patrones: [/antebrazo/, /\bradio\b/, /\bcubito/], est: [['Flexores del antebrazo', 'o'], ['Extensores del antebrazo', 'o'], ['Antebrazo', 'o']] },
        mano: { nombre: 'Mano / muñeca', patrones: [/muneca/, /\bmanos?\b/, /pulgar/, /carpo/, /falange/, /escafoid/], est: [['Muñeca (túnel carpiano)', 'a'], ['Muñeca', 'a'], ['Escafoides', 'o'], ['Pulgar', 'o'], ['Dedos de la mano', 'a']] },
        cadera: { nombre: 'Cadera / ingle', patrones: [/cadera/, /ingle/, /inguinal/, /pubi/, /pubalg/, /psoas/, /trocant/, /iliac/, /pelvi/], est: [['Articulación coxofemoral (cadera)', 'a'], ['Aductores (ingle)', 'o'], ['Pubis (pubalgia)', 'o'], ['Psoas ilíaco', 'o'], ['Trocánter mayor (cadera)', 'o'], ['Cresta ilíaca', 'a']] },
        muslo: { nombre: 'Muslo', patrones: [/muslo/, /isquio/, /cuadricep/, /aductor/, /\bfemoral/, /\bfemur/, /recto anterior/], est: [['Cuádriceps', 'o'], ['Recto anterior', 'o'], ['Isquiotibiales', 'o'], ['Aductores del muslo', 'o'], ['Banda iliotibial (muslo)', 'a'], ['Muslo', 'o']] },
        rodilla: { nombre: 'Rodilla', patrones: [/rod[io]ll/, /rotul/, /patel/, /menisc/, /cruzado/, /\blc[aplm]\b/, /poplite/, /condromalac/, /pata de ganso/, /cintilla/, /iliotibial/, /colateral/], est: [['Menisco medial rodilla', 'a'], ['Menisco lateral rodilla', 'a'], ['Ligamento cruzado anterior rodilla', 'a'], ['Ligamento cruzado posterior rodilla', 'a'], ['Ligamento colateral medial rodilla', 'a'], ['Ligamento colateral lateral rodilla', 'a'], ['Tendón rotuliano', 'o'], ['Rótula (condromalacia)', 'a'], ['Pata de ganso rodilla', 'a'], ['Banda iliotibial rodilla', 'a'], ['Compartimento medial rodilla', 'a'], ['Hueco poplíteo rodilla', 'a']] },
        pierna: { nombre: 'Pierna', patrones: [/pierna/, /gemel/, /gastrocnem/, /soleo/, /pantorrill/, /\btibia/, /tibial/, /perone/, /periostit/, /canilla/, /compartimental/], est: [['Borde medial de la tibia', 'a'], ['Periostitis tibial', 'a'], ['Gemelo', 'o'], ['Sóleo', 'o'], ['Compartimento anterior de la pierna', 'a'], ['Tibial anterior', 'o'], ['Peroné', 'o']] },
        tobillo: { nombre: 'Tobillo', patrones: [/tobill/, /aquil/, /maleol/, /peroneo/, /deltoideo/, /sindesmos/, /astrag/, /calcane/], est: [['Ligamento peroneoastragalino anterior (tobillo)', 'o'], ['Ligamento peroneocalcáneo (tobillo)', 'o'], ['Ligamento deltoideo (tobillo)', 'o'], ['Sindesmosis (tobillo)', 'a'], ['Tendón de Aquiles', 'o'], ['Maléolo lateral (tobillo)', 'o'], ['Maléolo medial (tobillo)', 'o'], ['Tendones peroneos (tobillo)', 'o']] },
        pie: { nombre: 'Pie', patrones: [/(?<!cuello del? )\bpies?\b/, /plantar/, /fasci/, /talon/, /metatar/, /hall?ux/, /juanete/, /empeine/, /\bdedos? del pie/, /primer dedo/, /navicular/], est: [['Inserción proximal fascia plantar', 'a'], ['Fascia plantar', 'a'], ['Talón', 'o'], ['Metatarsianos', 'o'], ['Primer dedo (hallux) del pie', 'o'], ['Empeine', 'o'], ['Navicular (mediopié)', 'o'], ['Dedos del pie', 'o']] },
        dorsal: { nombre: 'Espalda alta (dorsal)', patrones: [/dorsal/, /espalda media/, /espalda alta/, /escapul/, /omoplato/, /romboid/], est: [['Musculatura paravertebral dorsal', 'a'], ['Escápula', 'a'], ['Romboides', 'o'], ['Costillas (parte posterior)', 'a']] },
        lumbar: { nombre: 'Zona lumbar', patrones: [/lumba/, /espalda baja/, /cintura/, /\bl[1-5]\b/, /\bs1\b/, /sacr/, /ciati/, /coxis/, /paravertebral lumbar/], est: [['Musculatura paravertebral lumbar', 'a'], ['Cuadrado lumbar', 'o'], ['Lumbar L4-L5', ''], ['Lumbar L5-S1', ''], ['Articulación sacroilíaca', 'a'], ['Nervio ciático (ciatalgia)', 'o']] },
        gluteo: { nombre: 'Glúteo', patrones: [/glute/, /nalga/, /piriforme/, /isquion/], est: [['Glúteo medio', 'o'], ['Glúteo mayor', 'o'], ['Piriforme', 'o'], ['Tuberosidad isquiática', 'a']] }
    };

    // x < 100 = mitad izquierda de la imagen: de frente es el lado DERECHO de la persona; de espalda, el izquierdo.
    const FRENTE = [
        { k: 'cuello', c: [100, 64, 11, 10], centro: true },
        { k: 'hombro', c: [62, 86, 15, 12] },
        { k: 'pecho', r: [74, 76, 52, 42, 12], centro: true },
        { k: 'abdomen', r: [76, 120, 48, 38, 12], centro: true },
        { k: 'brazo', c: [47, 120, 10, 24] },
        { k: 'codo', c: [42, 152, 9, 9] },
        { k: 'antebrazo', c: [38, 183, 8, 24] },
        { k: 'mano', c: [33, 222, 9, 13] },
        { k: 'cadera', c: [83, 176, 17, 15] },
        { k: 'muslo', c: [80, 232, 17, 38] },
        { k: 'rodilla', c: [79, 285, 14, 13] },
        { k: 'pierna', c: [77, 337, 11, 36] },
        { k: 'tobillo', c: [75, 383, 8, 8] },
        { k: 'pie', c: [73, 405, 11, 9] }
    ];
    const ESPALDA = [
        { k: 'cuello', c: [100, 64, 11, 10], centro: true },
        { k: 'hombro', c: [62, 86, 15, 12] },
        { k: 'dorsal', r: [74, 76, 52, 36, 12], centro: true },
        { k: 'lumbar', r: [76, 114, 48, 32, 12], centro: true },
        { k: 'brazo', c: [47, 120, 10, 24] },
        { k: 'codo', c: [42, 152, 9, 9] },
        { k: 'antebrazo', c: [38, 183, 8, 24] },
        { k: 'mano', c: [33, 222, 9, 13] },
        { k: 'gluteo', c: [84, 168, 17, 17] },
        { k: 'muslo', c: [80, 236, 17, 37] },
        { k: 'rodilla', c: [79, 285, 14, 12] },
        { k: 'pierna', c: [77, 337, 11, 34] },
        { k: 'tobillo', c: [75, 388, 9, 14] }
    ];

    const lados = (vista, mitad) => (vista === 'frente') === (mitad === 'i') ? 'derecho' : 'izquierdo';
    function crearZonas(lista, vista) {
        const zs = [];
        lista.forEach(z => {
            if (z.centro) { zs.push({ ...z, id: `${vista}_${z.k}`, lado: null, vista }); return; }
            const a = { ...z, id: `${vista}_${z.k}_i`, lado: lados(vista, 'i'), vista };
            const b = { ...z, id: `${vista}_${z.k}_d`, lado: lados(vista, 'd'), vista };
            if (z.c) b.c = [200 - z.c[0], z.c[1], z.c[2], z.c[3]];
            zs.push(a, b);
        });
        return zs;
    }
    const ZONAS = [...crearZonas(FRENTE, 'frente'), ...crearZonas(ESPALDA, 'espalda')];
    const nombreZona = z => z.lado ? `${REGIONES[z.k].nombre} ${z.lado === 'derecho' ? 'derecho' : 'izquierdo'}`.replace(/(Mano \/ muñeca|Cadera \/ ingle|Rodilla|Pierna|Espalda|Zona) (derecho|izquierdo)/, (m, a, l) => `${a} ${l === 'derecho' ? 'derecha' : 'izquierda'}`) : REGIONES[z.k].nombre;

    function frase(est, lado) { // est = [texto, género]
        const [t, g] = est;
        if (!g || !lado) return t;
        return `${t} ${g === 'a' ? (lado === 'derecho' ? 'derecha' : 'izquierda') : lado}`;
    }
    function ladoDe(token) {
        const n = norm(token);
        if (/bilateral|ambos|ambas/.test(n)) return 'ambos';
        if (/derech/.test(n)) return 'derecho';
        if (/izquierd/.test(n)) return 'izquierdo';
        return null;
    }
    function tokenEnRegion(token, k) { const n = norm(token); return REGIONES[k].patrones.some(p => p.test(n)); }
    function tokenEnZona(token, z) {
        if (!tokenEnRegion(token, z.k)) return false;
        if (!z.lado) return true;
        const l = ladoDe(token);
        return !l || l === 'ambos' || l === z.lado;
    }

    // ---------- Interfaz ----------
    const panel = document.createElement('div');
    panel.className = 'kq-mapa';
    panel.innerHTML = `
        <button type="button" class="kq-mapa-abrir" aria-expanded="false" aria-controls="kqMapaCuerpo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.4"/><path d="M12 8v6m-4-4 4-2 4 2M9 22l3-8 3 8"/></svg>
            <span>Marcar en el mapa corporal</span><b class="kq-mapa-n" hidden></b>
        </button>
        <div class="kq-mapa-cuerpo" id="kqMapaCuerpo" hidden>
            <p class="kq-mapa-ayuda"><b>1.</b> Toca la región en el cuerpo. <b>2.</b> Elige lado, tipo, cara y estructura. Se escribe sola en el campo de arriba (con el lado) y puedes seguir agregando detalles.</p>
            <div class="kq-mapa-cols">
                <div class="kq-mapa-figuras"></div>
                <div class="kq-mapa-det" aria-live="polite"><p class="kq-mapa-vacio">Toca una región del cuerpo para ver las estructuras.</p></div>
            </div>
            <div class="kq-mapa-sel"></div>
        </div>`;
    grupo.appendChild(panel);
    const btnAbrir = panel.querySelector('.kq-mapa-abrir');
    const cuerpo = panel.querySelector('.kq-mapa-cuerpo');
    const contenedor = panel.querySelector('.kq-mapa-figuras');
    const detalle = panel.querySelector('.kq-mapa-det');
    const resumen = panel.querySelector('.kq-mapa-sel');
    const contador = panel.querySelector('.kq-mapa-n');
    const nodos = new Map();
    let zonaAbierta = null;

    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };

    function figura(vista) {
        const fig = document.createElement('figure');
        fig.className = 'kq-fig';
        const svg = el('svg', { viewBox: '0 0 200 430', role: 'group', 'aria-label': vista === 'frente' ? 'Cuerpo visto de frente' : 'Cuerpo visto de espalda' });
        const fondo = el('g', { class: 'kq-fondo', 'aria-hidden': 'true' });
        fondo.append(el('ellipse', { cx: 100, cy: 32, rx: 20, ry: 24 }), el('rect', { x: 66, y: 74, width: 68, height: 104, rx: 20 }), el('rect', { x: 70, y: 150, width: 60, height: 36, rx: 16 }));
        svg.append(fondo);
        ZONAS.filter(z => z.vista === vista).forEach(z => {
            const forma = z.c ? el('ellipse', { cx: z.c[0], cy: z.c[1], rx: z.c[2], ry: z.c[3] }) : el('rect', { x: z.r[0], y: z.r[1], width: z.r[2], height: z.r[3], rx: z.r[4] });
            forma.setAttribute('class', 'kq-zona');
            forma.setAttribute('tabindex', '0');
            forma.setAttribute('role', 'button');
            forma.setAttribute('aria-label', nombreZona(z) + ': elegir estructura');
            const t = el('title'); t.textContent = nombreZona(z); forma.append(t);
            const abrir = () => abrirZona(z);
            forma.addEventListener('click', abrir);
            forma.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); abrir(); } });
            svg.append(forma); nodos.set(z.id, forma);
        });
        fig.append(svg);
        const cap = document.createElement('figcaption'); cap.textContent = vista === 'frente' ? 'Frente' : 'Espalda'; fig.append(cap);
        return fig;
    }
    contenedor.append(figura('frente'), figura('espalda'));

    // ---------- Texto <-> mapa ----------
    const fichas = () => campo.value.split(',').map(s => s.trim()).filter(Boolean);
    function escribir(lista) {
        campo.value = lista.join(', ');
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        campo.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function alternar(texto) {
        const n = norm(texto), lista = fichas(), i = lista.findIndex(f => norm(f) === n);
        if (i >= 0) lista.splice(i, 1); else lista.push(texto);
        escribir(lista); pintar();
    }
    // ---------- Paso 2: armar la frase como la escribe el fisio ----------
    const TIPOS = ['Dolor', 'Desgarro', 'Esguince', 'Ruptura', 'Tendinopatía', 'Contractura', 'Inflamación', 'Dolor neuropático', 'Limitación de movilidad'];
    const ASPECTOS = ['anterior', 'posterior', 'medial', 'lateral', 'superior', 'inferior'];
    let sel = null;
    function opcionesGrupo(titulo, items, valorActual, alElegir, clase) {
        const caja = document.createElement('div'); caja.className = 'kq-mapa-gr';
        const t = document.createElement('div'); t.className = 'kq-mapa-gt'; t.textContent = titulo; caja.append(t);
        const fila = document.createElement('div'); fila.className = 'kq-mapa-op ' + (clase || '');
        items.forEach(it => {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'kq-mapa-op-b'; b.textContent = it.et; b.dataset.v = it.v;
            b.setAttribute('aria-pressed', String(valorActual === it.v)); if (valorActual === it.v) b.classList.add('on');
            b.addEventListener('click', () => { alElegir(valorActual === it.v ? null : it.v); });
            fila.append(b);
        });
        caja.append(fila); return caja;
    }
    function componer() {
        const reg = REGIONES[sel.z.k];
        const fem = generoRegion(sel.z) === 'a';
        const obj = sel.est ? sel.est[0].toLowerCase() : reg.nombre.toLowerCase();
        const fe = sel.est ? sel.est[1] === 'a' : fem;
        let lado = '';
        if (sel.lado === 'ambos') lado = ' bilateral';
        else if (sel.lado) lado = ' ' + (fe ? (sel.lado === 'derecho' ? 'derecha' : 'izquierda') : sel.lado);
        const aspecto = sel.aspecto ? `parte ${sel.aspecto} de ` : '';
        const tipoTxt = sel.tipo || 'Dolor';
        return `${tipoTxt} en ${aspecto}${obj}${lado}`;
    }
    function abrirZona(z) {
        zonaAbierta = z;
        sel = { z, lado: z.lado || null, aspecto: null, est: null, tipo: 'Dolor' };
        dibujarDetalle();
        pintar();
        if (window.matchMedia('(max-width: 768px)').matches) detalle.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    function dibujarDetalle() {
        const z = sel.z, reg = REGIONES[z.k];
        detalle.innerHTML = '';
        const h = document.createElement('h4'); h.textContent = reg.nombre; detalle.append(h);
        detalle.append(opcionesGrupo('Lado', [{ et: 'Derecho', v: 'derecho' }, { et: 'Izquierdo', v: 'izquierdo' }, { et: 'Ambos (bilateral)', v: 'ambos' }], sel.lado, v => { sel.lado = v; dibujarDetalle(); }));
        detalle.append(opcionesGrupo('Qué tipo', TIPOS.map(t => ({ et: t, v: t })), sel.tipo, v => { sel.tipo = v || 'Dolor'; dibujarDetalle(); }));
        detalle.append(opcionesGrupo('Qué cara (opcional)', ASPECTOS.map(a => ({ et: a[0].toUpperCase() + a.slice(1), v: a })), sel.aspecto, v => { sel.aspecto = v; dibujarDetalle(); }));
        detalle.append(opcionesGrupo('Estructura (opcional)', reg.est.map(e => ({ et: e[0], v: e[0] })), sel.est && sel.est[0], v => { sel.est = v ? reg.est.find(e => e[0] === v) : null; dibujarDetalle(); }));
        const prev = document.createElement('div'); prev.className = 'kq-mapa-prev';
        prev.innerHTML = '<span>Se escribirá:</span> <b></b>'; prev.querySelector('b').textContent = componer(); detalle.append(prev);
        const add = document.createElement('button'); add.type = 'button'; add.className = 'kq-mapa-add'; add.textContent = 'Agregar al campo';
        add.addEventListener('click', () => {
            const t = componer(), lista = fichas();
            if (!lista.some(f => norm(f) === norm(t))) lista.push(t);
            escribir(lista); pintar();
            detalle.innerHTML = '<p class="kq-mapa-vacio">Agregado. Toca otra región para seguir, o escribe más detalle en el campo de arriba.</p>';
            zonaAbierta = null; sel = null; pintar();
        });
        detalle.append(add);
    }
    function regionGenerica(z) { return REGIONES[z.k].nombre; }
    function generoRegion(z) { return /^(Mano|Cadera|Rodilla|Pierna|Zona|Espalda)/.test(REGIONES[z.k].nombre) ? 'a' : 'o'; }

    let ultimo = null;
    function pintar() {
        const tokens = fichas();
        const marcadas = new Set();
        ZONAS.forEach(z => {
            const on = tokens.some(t => tokenEnZona(t, z));
            const nodo = nodos.get(z.id);
            nodo.classList.toggle('activa', on);
            nodo.classList.toggle('abierta', !!zonaAbierta && zonaAbierta.id === z.id);
            if (on) marcadas.add(z.k + '|' + (z.lado || ''));
        });
        contador.hidden = !tokens.length; contador.textContent = tokens.length;
        // estado de los botones de estructuras
        const hay = new Set(tokens.map(norm));
        detalle.querySelectorAll('.kq-mapa-op-b').forEach(b => { const on = hay.has(norm(b.dataset.texto)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        resumen.innerHTML = '';
        tokens.forEach(t => {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'kq-mapa-chip'; b.title = 'Quitar: ' + t;
            b.innerHTML = '<span></span><i aria-hidden="true">×</i>'; b.firstChild.textContent = t;
            b.addEventListener('click', () => alternar(t));
            resumen.append(b);
        });
        ultimo = campo.value;
    }
    campo.addEventListener('input', pintar);
    setInterval(() => { if (campo.value !== ultimo) pintar(); }, 600);

    btnAbrir.addEventListener('click', () => {
        const abre = cuerpo.hidden;
        cuerpo.hidden = !abre;
        btnAbrir.setAttribute('aria-expanded', String(abre));
        if (abre) pintar();
    });
    pintar();
})();
