/* Kinetiq · mejoras de interfaz 2027
   - Barra de estado en los formularios (paciente, nueva/edición, borrador)
   - Números de Inicio con animación y brillo de carga
   - Paleta de comandos Ctrl + K (navegación rápida)
   No toca datos clínicos: solo lee lo que ya está en pantalla. */
(function () {
    'use strict';
    const sinMovimiento = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------- 1) Barra de estado en formularios ----------
    function barraEstado() {
        const form = document.getElementById('reportForm');
        if (!form) return;
        const barra = document.createElement('div');
        barra.className = 'kq-estado';
        barra.setAttribute('role', 'status');
        barra.setAttribute('aria-live', 'polite');
        document.body.appendChild(barra);

        const modulo = /pelvico/i.test(location.pathname) ? 'piso_pelvico' : 'pisada';
        const claveBorrador = 'kinetiq_borrador_' + modulo;
        let ultimoTexto = '';

        function pintar() {
            const nombre = [document.getElementById('nombre')?.value, document.getElementById('apellido')?.value].map(v => (v || '').trim()).filter(Boolean).join(' ');
            const r = window.reporte;
            const editando = !!(r && r.reporteId);
            let borrador = '';
            try {
                const b = JSON.parse(localStorage.getItem(claveBorrador) || 'null');
                if (b && b.fecha) {
                    const s = Math.max(1, Math.round((Date.now() - b.fecha) / 1000));
                    borrador = s < 60 ? `Borrador guardado hace ${s} s` : s < 3600 ? `Borrador guardado hace ${Math.round(s / 60)} min` : '';
                }
            } catch (e) { /* sin borrador */ }
            const html = `<span class="kq-modo ${editando ? 'edicion' : ''}">${editando ? 'Editando' : 'Nueva'}</span>` +
                `<span class="kq-nombre">${nombre ? esc(nombre) : 'Paciente sin nombre'}</span>` +
                (borrador ? `<span class="kq-borrador">· ${borrador}</span>` : '');
            if (html !== ultimoTexto) { barra.innerHTML = html; ultimoTexto = html; }
            // Aparece cuando el encabezado de la página ya salió de la vista
            barra.classList.toggle('visible', window.scrollY > 220);
        }
        window.addEventListener('scroll', pintar, { passive: true });
        form.addEventListener('input', pintar);
        form.addEventListener('change', pintar);
        setInterval(pintar, 5000);
        pintar();
    }

    // ---------- 2) Números animados en Inicio ----------
    function numerosInicio() {
        const ids = ['kpiMes', 'kpiMesAnterior', 'kpiPacientes', 'kpiAnio'];
        const els = ids.map(id => document.getElementById(id)).filter(Boolean);
        if (!els.length) return;
        els.forEach(el => { if (el.textContent.trim() === '—') el.classList.add('kq-cargando'); });
        els.forEach(el => {
            let animando = false;
            new MutationObserver(() => {
                if (animando) return;
                const txt = el.textContent.trim();
                if (txt === '—' || txt === '') return;
                el.classList.remove('kq-cargando');
                const m = /^\d+$/.exec(txt);
                if (!m || sinMovimiento) return;
                const meta = parseInt(txt, 10);
                if (meta === 0) return;
                animando = true;
                const t0 = performance.now(), dur = 700;
                (function paso(t) {
                    const p = Math.min(1, (t - t0) / dur);
                    el.textContent = String(Math.round(meta * (1 - Math.pow(1 - p, 3))));
                    if (p < 1) requestAnimationFrame(paso); else { el.textContent = String(meta); animando = false; }
                })(t0);
            }).observe(el, { childList: true, characterData: true, subtree: true });
        });
    }

    // ---------- 3) Paleta de comandos y navegación (Ctrl + K) ----------
    const ICONOS = {
        buscar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
        pacientes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        ir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 14 0"/><path d="m13 6 6 6-6 6"/></svg>'
    };
    const enFormulario = () => !!document.getElementById('reportForm');
    function salirSeguro(destino) {
        // En un formulario con datos escritos, avisar antes de irse (se perdería lo no guardado)
        if (enFormulario() && window.Kinetiq?.formularioTieneDatos?.() &&
            !window.confirm('Tienes datos escritos sin guardar en este formulario.\n\n¿Salir de todos modos? (queda un borrador por 48 horas en este equipo)')) return false;
        location.href = destino;
        return true;
    }

    let pacientesCache = null, pacientesCargando = null;
    function pacientesLocales() {
        for (const k of ['resumenInicio', 'preloadedReportes']) {
            try { const c = JSON.parse(sessionStorage.getItem(k) || 'null'); if (c && Array.isArray(c.data)) return c.data; } catch (e) { /* siguiente */ }
        }
        return null;
    }
    async function cargarPacientes() {
        if (pacientesCache) return pacientesCache;
        const local = pacientesLocales();
        if (local) return (pacientesCache = local);
        if (pacientesCargando) return pacientesCargando;
        pacientesCargando = (async () => {
            try {
                for (let i = 0; i < 30 && !window.supabaseClient?.supabase; i++) await new Promise(r => setTimeout(r, 150));
                const c = window.supabaseClient;
                if (!c || sessionStorage.getItem('demoMode') === 'true') return [];
                const data = await (c.getResumenReportes ? c.getResumenReportes() : c.getAllReportes());
                try { sessionStorage.setItem('resumenInicio', JSON.stringify({ data, timestamp: Date.now() })); } catch (e) { /* cuota */ }
                return (pacientesCache = data || []);
            } catch (e) { return []; } finally { pacientesCargando = null; }
        })();
        return pacientesCargando;
    }

    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    function paleta() {
        if (/login\.html/i.test(location.pathname) || document.querySelector('.kq-paleta')) return;
        const esAdmin = sessionStorage.getItem('isAdmin') === '1' || (document.getElementById('adminLink') && !document.getElementById('adminLink').hidden);
        const acciones = [
            { g: 'Ir a', t: 'Inicio', k: 'inicio home', go: 'bienvenida.html', ic: '🏠' },
            { g: 'Ir a', t: 'Pacientes', k: 'pacientes buscar registro', go: 'ver-reportes.html', ic: '👥' },
            { g: 'Ir a', t: 'Analítica', k: 'analitica graficas estadisticas', go: 'ver-reportes.html#analitica', ic: '📊' },
            ...(esAdmin ? [{ g: 'Ir a', t: 'Accesos (quién puede ingresar)', k: 'admin accesos correos personal', go: 'admin.html', ic: '🔑' }] : []),
            { g: 'Crear', t: 'Nueva valoración · Fisioterapia deportiva', k: 'nueva deportiva pisada valoracion', go: 'index.html', ic: '🏃' },
            { g: 'Crear', t: 'Nueva valoración · Piso pélvico', k: 'nueva pelvico valoracion', go: 'reporte-piso-pelvico.html', ic: '🪷' }
        ];
        acciones.push({ g: 'Más', t: 'Encender / apagar efectos de temporada', k: 'efectos decoracion temporada navidad', fn: () => document.querySelector('.tmp-boton')?.click(), ic: '✨' });
        if (typeof window.secureLogout === 'function') acciones.push({ g: 'Más', t: 'Cerrar sesión', k: 'salir logout', fn: () => window.secureLogout(), ic: '🚪' });

        const raiz = document.createElement('div');
        raiz.className = 'kq-paleta';
        raiz.innerHTML = `<div class="kq-paleta-caja" role="dialog" aria-modal="true" aria-label="Buscar o ir a…">
            <div class="kq-paleta-campo">${ICONOS.buscar}<input type="text" placeholder="Busca un paciente (nombre o cédula) o escribe a dónde ir…" aria-label="Buscar" autocomplete="off" spellcheck="false"></div>
            <ul role="listbox"></ul>
            <div class="kq-paleta-pie"><span><kbd>↑</kbd> <kbd>↓</kbd> moverse</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span></div></div>`;
        document.body.appendChild(raiz);
        const entrada = raiz.querySelector('input'), lista = raiz.querySelector('ul');
        let visibles = [], sel = 0, previo = null, tokenBusqueda = 0;

        function iniciales(n) { return n.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || '?'; }
        function pintar(pacientes) {
            const q = norm(entrada.value.trim());
            const acc = acciones.filter(a => !q || norm(a.t + ' ' + a.k).includes(q));
            visibles = [...pacientes.map(p => ({ ...p, tipo: 'p' })), ...acc];
            sel = Math.min(sel, Math.max(0, visibles.length - 1));
            let html = '', grupoActual = '';
            visibles.forEach((a, i) => {
                const grupo = a.tipo === 'p' ? 'Pacientes' : a.g;
                if (grupo !== grupoActual) { grupoActual = grupo; html += `<li class="kq-grupo" role="presentation">${esc(grupo)}</li>`; }
                if (a.tipo === 'p') {
                    const pel = a.tipo_reporte === 'piso_pelvico';
                    html += `<li role="option" data-i="${i}" aria-selected="${i === sel}"><span class="kq-av ${pel ? 'pel' : ''}" aria-hidden="true">${esc(iniciales(a.nombreCompleto))}</span><span class="kq-t">${esc(a.nombreCompleto)}<small>CC ${esc(a.cedula || '-')}</small></span><small>${pel ? 'Piso pélvico' : 'Fisio deportiva'}</small></li>`;
                } else {
                    html += `<li role="option" data-i="${i}" aria-selected="${i === sel}"><span class="kq-ic" aria-hidden="true">${a.ic}</span><span class="kq-t">${esc(a.t)}</span></li>`;
                }
            });
            lista.innerHTML = html || '<li class="kq-vacio" aria-disabled="true">Sin resultados</li>';
            lista.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
        }
        async function render() {
            const q = norm(entrada.value.trim());
            const yo = ++tokenBusqueda;
            pintar([]);
            if (q.length < 2) return;
            const todos = await cargarPacientes();
            if (yo !== tokenBusqueda) return;
            const vistos = new Set(), res = [];
            for (const r of todos) {
                const nombreCompleto = `${r.nombre || ''} ${r.apellido || ''}`.trim() || 'Paciente sin nombre';
                if (!(norm(nombreCompleto).includes(q) || String(r.cedula || '').includes(q))) continue;
                const clave = String(r.cedula || r.id) + '|' + (r.tipo_reporte || '');
                if (vistos.has(clave)) continue;
                vistos.add(clave);
                res.push({ ...r, nombreCompleto });
                if (res.length >= 6) break;
            }
            pintar(res);
        }
        function abrir() { previo = document.activeElement; raiz.classList.add('abierta'); entrada.value = ''; sel = 0; render(); entrada.focus(); cargarPacientes(); }
        function cerrar() { raiz.classList.remove('abierta'); previo?.focus?.(); }
        async function ejecutar(a) {
            if (!a) return;
            if (a.tipo === 'p') {
                cerrar();
                let completo = a;
                try { if (!a.reporte_json && window.supabaseClient?.getReporteById) completo = (await window.supabaseClient.getReporteById(a.id)) || a; } catch (e) { return; }
                if (enFormulario() && window.Kinetiq?.formularioTieneDatos?.() && !window.confirm('Tienes datos escritos sin guardar. ¿Abrir otro paciente de todos modos?')) return;
                window.Kinetiq?.abrirValoracion(completo);
                return;
            }
            cerrar();
            if (a.fn) a.fn(); else salirSeguro(a.go);
        }
        window.kqPaleta = { abrir, cerrar };

        document.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); raiz.classList.contains('abierta') ? cerrar() : abrir(); return; }
            if (!raiz.classList.contains('abierta')) return;
            const n = Math.max(1, visibles.length);
            if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % n; pintar(visibles.filter(v => v.tipo === 'p')); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % n; pintar(visibles.filter(v => v.tipo === 'p')); }
            else if (e.key === 'Enter') { e.preventDefault(); ejecutar(visibles[sel]); }
        });
        entrada.addEventListener('input', () => { sel = 0; render(); });
        lista.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) ejecutar(visibles[+li.dataset.i]); });
        raiz.addEventListener('mousedown', e => { if (e.target === raiz) cerrar(); });

        // Entrada visible a la búsqueda: dentro de la barra superior (nunca flotando sobre la decoración)
        const barra = document.querySelector('.topbar-inner');
        if (barra) {
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'kq-ir';
            pill.title = 'Buscar un paciente o ir a cualquier parte (Ctrl + K)';
            pill.innerHTML = `${ICONOS.buscar}<span class="kq-ir-txt">Buscar o ir a…</span><kbd>Ctrl K</kbd>`;
            pill.addEventListener('click', abrir);
            const derecha = barra.querySelector('.user-box, .top-actions, .home-link');
            barra.insertBefore(pill, derecha || null);
        }
    }

    // ---------- 4) Barra lateral de los formularios: acciones + navegación ----------
    function barraLateral() {
        const rail = document.querySelector('.floating-sidebar');
        if (!rail) return;
        const acciones = [...rail.children];
        const sep = document.createElement('div'); sep.className = 'kq-rail-sep'; sep.setAttribute('role', 'separator');
        const pac = document.createElement('a');
        pac.className = 'action-button kq-nav'; pac.href = 'ver-reportes.html'; pac.title = 'Pacientes y analítica';
        pac.innerHTML = `${ICONOS.pacientes.replace('<svg ', '<svg class="ui-icon" ')}<div class="action-button-label">Pacientes</div>`;
        pac.addEventListener('click', e => { e.preventDefault(); salirSeguro('ver-reportes.html'); });
        const ir = document.createElement('button');
        ir.type = 'button'; ir.className = 'action-button kq-nav'; ir.title = 'Buscar un paciente o ir a cualquier parte (Ctrl + K)';
        ir.innerHTML = `${ICONOS.buscar.replace('<svg ', '<svg class="ui-icon" ')}<div class="action-button-label">Ir a… <kbd>Ctrl K</kbd></div>`;
        ir.addEventListener('click', () => window.kqPaleta?.abrir());
        rail.append(sep, pac, ir);
        // El botón "Inicio" ya existe: avisa si hay datos sin guardar
        acciones.filter(a => a.tagName === 'A' && /bienvenida/.test(a.getAttribute('href') || '')).forEach(a => {
            a.classList.add('kq-nav');
            a.addEventListener('click', e => { e.preventDefault(); salirSeguro('bienvenida.html'); });
        });
        rail.setAttribute('role', 'toolbar');
        rail.setAttribute('aria-label', 'Acciones y navegación');
    }

    function iniciar() {
        barraEstado(); numerosInicio(); paleta(); barraLateral();
        if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
