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

    // ---------- 3) Paleta de comandos ----------
    function paleta() {
        if (/login\.html/i.test(location.pathname) || document.querySelector('.kq-paleta')) return;
        const acciones = [
            { t: 'Ir a Inicio', k: 'inicio home', go: 'bienvenida.html', ic: '🏠' },
            { t: 'Pacientes y analítica', k: 'pacientes buscar analitica graficas', go: 'ver-reportes.html', ic: '👥' },
            { t: 'Nueva valoración · Fisioterapia deportiva', k: 'nueva deportiva pisada valoracion', go: 'index.html', ic: '🏃' },
            { t: 'Nueva valoración · Piso pélvico', k: 'nueva pelvico valoracion', go: 'reporte-piso-pelvico.html', ic: '🪷' }
        ];
        const admin = document.getElementById('adminLink');
        if (admin && !admin.hidden) acciones.push({ t: 'Accesos (administración)', k: 'admin accesos correos', go: 'admin.html', ic: '🔑' });
        const efectos = document.querySelector('.tmp-boton');
        if (efectos) acciones.push({ t: 'Encender / apagar efectos de temporada', k: 'efectos decoracion temporada', fn: () => document.querySelector('.tmp-boton')?.click(), ic: '✨' });
        if (typeof window.secureLogout === 'function') acciones.push({ t: 'Cerrar sesión', k: 'salir logout', fn: () => window.secureLogout(), ic: '🚪' });

        const raiz = document.createElement('div');
        raiz.className = 'kq-paleta';
        raiz.innerHTML = `<div class="kq-paleta-caja" role="dialog" aria-modal="true" aria-label="Ir a…">
            <input type="text" placeholder="Escribe para ir a…" aria-label="Buscar acción" autocomplete="off" spellcheck="false">
            <ul role="listbox"></ul>
            <div class="kq-paleta-pie"><span><kbd>↑</kbd> <kbd>↓</kbd> moverse</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span></div></div>`;
        document.body.appendChild(raiz);
        const entrada = raiz.querySelector('input'), lista = raiz.querySelector('ul');
        let visibles = [], sel = 0, previo = null;

        const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        function render() {
            const q = norm(entrada.value.trim());
            visibles = acciones.filter(a => !q || norm(a.t + ' ' + a.k).includes(q));
            sel = Math.min(sel, Math.max(0, visibles.length - 1));
            lista.innerHTML = visibles.length
                ? visibles.map((a, i) => `<li role="option" data-i="${i}" aria-selected="${i === sel}"><span aria-hidden="true">${a.ic}</span>${esc(a.t)}</li>`).join('')
                : '<li aria-disabled="true">Sin resultados</li>';
        }
        function abrir() { previo = document.activeElement; raiz.classList.add('abierta'); entrada.value = ''; sel = 0; render(); entrada.focus(); }
        function cerrar() { raiz.classList.remove('abierta'); previo?.focus?.(); }
        function ejecutar(a) { if (!a) return; cerrar(); if (a.fn) a.fn(); else location.href = a.go; }

        document.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); raiz.classList.contains('abierta') ? cerrar() : abrir(); return; }
            if (!raiz.classList.contains('abierta')) return;
            if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, visibles.length); render(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + visibles.length) % Math.max(1, visibles.length); render(); }
            else if (e.key === 'Enter') { e.preventDefault(); ejecutar(visibles[sel]); }
        });
        entrada.addEventListener('input', () => { sel = 0; render(); });
        lista.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) ejecutar(visibles[+li.dataset.i]); });
        raiz.addEventListener('mousedown', e => { if (e.target === raiz) cerrar(); });

        const atajo = document.createElement('div');
        atajo.className = 'kq-atajo';
        atajo.innerHTML = '<button type="button" title="Ir rápido a cualquier parte">Ctrl K · Ir a…</button>';
        atajo.firstChild.addEventListener('click', abrir);
        document.body.appendChild(atajo);
    }

    function iniciar() {
        barraEstado(); numerosInicio(); paleta();
        if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
