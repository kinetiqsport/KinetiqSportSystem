/**
 * Kinetiq Sport — Clinical Management & Biomechanical Evaluation System
 * Copyright (c) 2026 Esteban (@esteban0903). All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is strictly prohibited.
 */

// kinetiq-common.js - Configuración y utilidades compartidas por formularios y dashboard

(function() {
    // Profesionales por módulo (única fuente de verdad para formularios y estadísticas)
    const PROFESIONALES = {
        pisada: ['Jorge', 'Santiago', 'Mariana'],
        piso_pelvico: ['Nataly']
    };
    // Ícono de cada profesional en los botones de "Atendido por"
    const ICONO_PROFESIONAL = { Jorge: '👨‍⚕️', Santiago: '👨‍⚕️', Mariana: '👩‍⚕️', Nataly: '👩‍⚕️' };

    // Límites de archivos
    const MAX_ADJUNTO_MB = 10; // Cada adjunto se guarda en Supabase Storage (bucket "adjuntos", límite 10 MB)
    const MAX_CARGA_MB = 15;   // Reporte PDF/JSON cargado (puede incluir adjuntos unidos)

    function todosLosProfesionales() {
        return [...new Set(Object.values(PROFESIONALES).flat())];
    }

    function escapeHtml(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Quita caracteres reservados de los filtros PostgREST (.or / .ilike) para que el texto
    // buscado no pueda alterar la consulta
    function sanitizeSearch(query) {
        return String(query ?? '').replace(/[,()"'\\*%:.]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    // Convierte valores antiguos como "5 días" al número que espera el select 0-7
    function normalizarDias(valor) {
        if (valor === null || valor === undefined || valor === '') return '';
        const n = parseInt(String(valor).replace(/\D/g, ''), 10);
        return Number.isFinite(n) && n >= 0 && n <= 7 ? String(n) : '';
    }

    function descargarArchivo(contenido, filename, mime) {
        const blob = new Blob([contenido], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Respaldo local para el profesional cuando falla la base de datos (se recarga con "Cargar")
    function descargarRespaldoJSON(data, nombreBase) {
        const limpio = String(nombreBase || 'Reporte').replace(/[^\wáéíóúñÁÉÍÓÚÑ -]/g, '').trim() || 'Reporte';
        descargarArchivo(JSON.stringify(data, null, 2), `Respaldo_${limpio}_${Date.now()}.json`, 'application/json');
    }

    // Llena los <select data-profesionales="modulo"> conservando la opción vacía inicial
    function poblarProfesionales() {
        document.querySelectorAll('select[data-profesionales]').forEach(select => {
            const lista = PROFESIONALES[select.dataset.profesionales] || [];
            const actual = select.value;
            select.querySelectorAll('option:not([value=""])').forEach(o => o.remove());
            lista.forEach(nombre => {
                const option = document.createElement('option');
                option.value = nombre;
                option.textContent = nombre;
                select.appendChild(option);
            });
            if (lista.includes(actual)) select.value = actual;
            else if (!select.querySelector('option[value=""]') && lista.length) select.value = lista[0];
        });
    }

    // Llena los <select data-dias> con las opciones 0 a 7
    function poblarSelectsDias() {
        document.querySelectorAll('select[data-dias]').forEach(select => {
            if (select.options.length > 1) return;
            for (let i = 0; i <= 7; i++) {
                const option = document.createElement('option');
                option.value = String(i);
                option.textContent = i === 1 ? '1 día' : `${i} días`;
                select.appendChild(option);
            }
        });
    }

    // ---------- Índice de secciones con progreso (formularios) ----------
    function camposDeSeccion(section) {
        const grupos = new Map();
        section.querySelectorAll('input, select, textarea').forEach(el => {
            if (el.type === 'file' || el.type === 'hidden' || el.readOnly || el.disabled) return;
            if (el.closest('[data-progreso-ignorar]')) return;
            if (el.type === 'checkbox' && !el.name) return; // Casillas sueltas: "no marcado" también es una respuesta
            const clave = (el.type === 'radio' || el.type === 'checkbox') ? `${el.type}:${el.name}` : `id:${el.id || el.name}`;
            if (!grupos.has(clave)) grupos.set(clave, []);
            grupos.get(clave).push(el);
        });
        let llenos = 0;
        grupos.forEach(els => {
            const lleno = els.some(el => (el.type === 'radio' || el.type === 'checkbox') ? el.checked : String(el.value || '').trim() !== '');
            if (lleno) llenos++;
        });
        return { total: grupos.size, llenos };
    }

    let irAPaso = null; // lo define initGuiado (celular)

    // ---------- Formulario guiado (solo celular): una sección a la vez ----------
    function initGuiado() {
        const form = document.getElementById('reportForm');
        if (!form || form.dataset.guiado) return;
        const pasos = [...form.querySelectorAll(':scope > section.section')].filter(s => s.querySelector('.section-header h2'));
        if (pasos.length < 2) return;
        form.dataset.guiado = '1';
        const titulo = s => { const t = s.querySelector('.section-header h2').textContent.trim(); return t.charAt(0) + t.slice(1).toLowerCase(); };
        const info = document.createElement('div'); info.className = 'kq-paso-info';
        info.innerHTML = '<span class="kq-paso-txt" aria-live="polite"></span><button type="button" class="kq-paso-todo"></button>';
        const nav = document.createElement('div'); nav.className = 'kq-pasos';
        nav.innerHTML = '<button type="button" class="kq-paso-ant">‹ Anterior</button><button type="button" class="kq-paso-sig">Siguiente ›</button>';
        const progreso = form.querySelector('.form-progress');
        if (progreso) progreso.after(info); else form.insertBefore(info, form.firstElementChild);
        form.appendChild(nav);
        const mq = window.matchMedia('(max-width: 768px)');
        let actual = 0, verTodo = false;

        const activo = () => mq.matches && !verTodo;
        function pintar() {
            const on = activo();
            form.classList.toggle('kq-guiado', on);
            pasos.forEach((s, i) => s.classList.toggle('kq-paso-oculto', on && i !== actual));
            info.querySelector('.kq-paso-txt').textContent = `Paso ${actual + 1} de ${pasos.length} · ${titulo(pasos[actual])}`;
            info.querySelector('.kq-paso-todo').textContent = verTodo ? 'Ver por pasos' : 'Ver todo';
            info.hidden = !mq.matches;
            nav.querySelector('.kq-paso-ant').disabled = actual === 0;
            const sig = nav.querySelector('.kq-paso-sig');
            sig.disabled = actual === pasos.length - 1;
            sig.textContent = actual === pasos.length - 1 ? 'Último paso: usa Guardar' : 'Siguiente ›';
        }
        function ir(i, subir = true) {
            actual = Math.max(0, Math.min(pasos.length - 1, i));
            pintar();
            if (subir) { const y = (progreso ? progreso.getBoundingClientRect().bottom : info.getBoundingClientRect().top) + window.scrollY - (progreso ? progreso.offsetHeight : 0) - 8; window.scrollTo({ top: Math.max(0, y), behavior: 'auto' }); }
        }
        nav.querySelector('.kq-paso-ant').addEventListener('click', () => ir(actual - 1));
        nav.querySelector('.kq-paso-sig').addEventListener('click', () => ir(actual + 1));
        info.querySelector('.kq-paso-todo').addEventListener('click', () => { verTodo = !verTodo; pintar(); });
        // Si un campo oculto recibe el foco (p. ej. un campo obligatorio vacío), se muestra su paso
        form.addEventListener('focusin', e => { const i = pasos.findIndex(s => s.contains(e.target)); if (i >= 0 && i !== actual && activo()) ir(i, false); });
        // Al marcar campos obligatorios vacíos, llevar al paso del primero (si no, el error quedaría oculto)
        let pend = null;
        new MutationObserver(() => {
            if (!activo()) return;
            clearTimeout(pend);
            pend = setTimeout(() => {
                const malo = form.querySelector('.field-missing, .field-error, .is-invalid');
                if (!malo) return;
                const i = pasos.findIndex(p => p.contains(malo));
                if (i >= 0 && i !== actual) ir(i, false);
            }, 60);
        }).observe(form, { attributes: true, attributeFilter: ['class'], subtree: true });
        irAPaso = sec => { const i = pasos.indexOf(sec); if (i < 0 || !activo()) return false; ir(i); return true; };
        mq.addEventListener('change', pintar);
        pintar();
    }
    function initProgresoFormulario() {
        const form = document.getElementById('reportForm');
        if (!form || form.querySelector('.form-progress')) return;
        const secciones = [...form.querySelectorAll(':scope > section.section')]
            .filter(s => s.querySelector('.section-header h2') && camposDeSeccion(s).total > 0);
        if (secciones.length < 2) return;

        const nav = document.createElement('nav');
        nav.className = 'form-progress';
        nav.setAttribute('aria-label', 'Secciones del formulario');
        nav.innerHTML = `
            <div class="form-progress-top">
                <span class="form-progress-label">Progreso del formulario</span>
                <span class="form-progress-pct">0%</span>
            </div>
            <div class="form-progress-bar"><span></span></div>
            <div class="form-progress-pills"></div>
        `;
        const pillsCont = nav.querySelector('.form-progress-pills');
        const pills = secciones.map((sec, i) => {
            if (!sec.id) sec.id = `seccion-${i + 1}`;
            const titulo = sec.querySelector('.section-header h2').textContent.trim();
            const corto = titulo.charAt(0) + titulo.slice(1).toLowerCase();
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'form-progress-pill';
            pill.innerHTML = `<span class="pill-check" aria-hidden="true"></span><span class="pill-text">${escapeHtml(corto)}</span>`;
            pill.addEventListener('click', () => {
                if (irAPaso && irAPaso(sec)) return;
                const y = sec.getBoundingClientRect().top + window.scrollY - nav.offsetHeight - 12;
                window.scrollTo({ top: y, behavior: 'smooth' });
            });
            pillsCont.appendChild(pill);
            return pill;
        });
        form.insertBefore(nav, form.firstElementChild);

        const actualizar = () => {
            let total = 0, llenos = 0;
            secciones.forEach((sec, i) => {
                const c = camposDeSeccion(sec);
                total += c.total;
                llenos += c.llenos;
                pills[i].classList.toggle('partial', c.llenos > 0 && c.llenos < c.total);
                pills[i].classList.toggle('done', c.total > 0 && c.llenos === c.total);
                pills[i].title = `${c.llenos} de ${c.total} campos completos`;
            });
            const pct = total ? Math.round((llenos / total) * 100) : 0;
            nav.querySelector('.form-progress-pct').textContent = `${pct}%`;
            nav.querySelector('.form-progress-bar span').style.width = `${pct}%`;
        };
        form.addEventListener('input', actualizar);
        form.addEventListener('change', actualizar);
        form.addEventListener('reset', () => setTimeout(actualizar, 0));
        // Los datos cargados por código (paciente, PDF, JSON) no disparan eventos
        setInterval(actualizar, 1500);
        actualizar();

        if ('IntersectionObserver' in window) {
            const obs = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (!entry.isIntersecting) return;
                    const i = secciones.indexOf(entry.target);
                    pills.forEach((p, j) => p.classList.toggle('active', j === i));
                    pills[i].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
                });
            }, { rootMargin: '-35% 0px -55% 0px' });
            secciones.forEach(s => obs.observe(s));
        }
    }

    // ---------- Escala de dolor (EVA) como botones 1-10 ----------
    const COLORES_EVA = ['#2E9E5B', '#4CAF50', '#7CB342', '#C0CA33', '#F4B400', '#F59E0B', '#F57C00', '#EF6C00', '#E64A19', '#C62828'];

    function initEscalaDolor() {
        const select = document.getElementById('escalaDolor');
        if (!select || select.dataset.mejorado) return;
        select.dataset.mejorado = '1';

        const cont = document.createElement('div');
        cont.className = 'eva-scale';
        cont.setAttribute('role', 'radiogroup');
        cont.setAttribute('aria-label', 'Escala del dolor de 1 a 10');
        const botones = [];
        for (let i = 1; i <= 10; i++) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'eva-btn';
            b.textContent = i;
            b.style.setProperty('--eva-color', COLORES_EVA[i - 1]);
            b.setAttribute('role', 'radio');
            b.addEventListener('click', () => {
                select.value = select.value === String(i) ? '' : String(i);
                select.dispatchEvent(new Event('change', { bubbles: true }));
                sincronizar();
            });
            botones.push(b);
            cont.appendChild(b);
        }
        const leyenda = document.createElement('div');
        leyenda.className = 'eva-legend';

        const sincronizar = () => {
            const v = parseInt(select.value, 10);
            botones.forEach((b, i) => {
                const activo = v === i + 1;
                b.classList.toggle('selected', activo);
                b.setAttribute('aria-checked', activo ? 'true' : 'false');
            });
            const opt = select.selectedOptions[0];
            leyenda.textContent = v ? (opt ? opt.textContent : String(v)) : 'Sin seleccionar · 1 = muy leve, 10 = máximo';
            leyenda.style.color = v ? COLORES_EVA[v - 1] : '';
        };

        select.classList.add('eva-select-oculto');
        select.setAttribute('tabindex', '-1');
        select.setAttribute('aria-hidden', 'true');
        select.insertAdjacentElement('afterend', cont);
        cont.insertAdjacentElement('afterend', leyenda);
        select.addEventListener('change', sincronizar);
        select.form?.addEventListener('reset', () => setTimeout(sincronizar, 0));
        setInterval(sincronizar, 1500);
        sincronizar();
    }

    // ---------- Zonas de dolor ----------
    // Clasifica texto libre ("inserción del gastrocnemio bilateral", "parte medial del muslo derecho"…)
    // en regiones anatómicas. Tolera tildes, mayúsculas y errores de digitación frecuentes.
    const ZONAS_DOLOR = [
        { zona: 'Rodilla', patrones: [/rod[io]ll/, /rotul/, /patel/, /menisc/, /cruzado/, /\blca\b/, /poplite/, /condromalac/, /pata de ganso/, /cintilla/, /iliotibial/] },
        { zona: 'Tobillo / Aquiles', patrones: [/tobill/, /aquil/, /maleol/, /cuello del? pie/, /peroneo/, /inversion forzada/] },
        { zona: 'Pie', patrones: [/(?<!cuello del? )\bpies?\b/, /plantar/, /fasci/, /talon/, /metatar/, /metatrac/, /hall?ux/, /juanete/, /empeine/, /\bdedos? del pie/, /primer dedo/] },
        { zona: 'Pierna (gemelo / tibia)', patrones: [/pierna/, /peirna/, /gemel/, /gastrocnem/, /soleo/, /pantorrill/, /\btibia/, /tibial/, /perone/, /periostit/, /canilla/, /compartimental/] },
        { zona: 'Muslo', patrones: [/muslo/, /isquio/, /cuadricep/, /aductor/, /\bfemoral/, /\bfemur/, /recto anterior/] },
        // Incluye errores frecuentes al escribir "cadera" (cedar, cedra, cedera)
        { zona: 'Cadera / ingle / glúteo', patrones: [/cadera/, /\bced(ar|ra|era)\b/, /ingle/, /inguinal/, /pubi/, /pubalg/, /glute/, /nalga/, /piriforme/, /psoas/, /pelvi/, /trocant/, /iliac/] },
        { zona: 'Zona lumbar', patrones: [/lumba/, /espalda baja/, /baja de la espalda/, /cintura/, /\bl[1-5]\b/, /\bs1\b/, /sacr/, /ciati/, /coxis/] },
        { zona: 'Espalda media / tórax', patrones: [/dorsal/, /espalda media/, /espalda alta/, /alta de la espalda/, /pecho/, /costill/, /torac/, /escapul/, /omoplato/] },
        { zona: 'Cuello / cervical', patrones: [/cervic/, /\bcuello\b(?! del? pie)/, /trapecio/] },
        { zona: 'Hombro / brazo', patrones: [/hombro/, /manguito/, /supra ?espin/, /infra ?espin/, /glenohumer/, /labrum/, /deltoid/, /clavicul/, /acromi/, /\bbrazo/] },
        { zona: 'Codo / antebrazo', patrones: [/\bcodo/, /epicond/, /epitrocl/, /antebrazo/, /\bradio\b/, /\bcubito/] },
        { zona: 'Muñeca / mano', patrones: [/muneca/, /\bmanos?\b/, /pulgar/, /agarre/, /carpo/, /falange/] },
        { zona: 'Miembros inferiores (general)', patrones: [/miembros? inferior/, /\bpiernas\b/] }
    ];
    // Espalda sin zona precisa: sólo cuenta si no se detectó lumbar ni espalda media
    const ESPALDA_GENERAL = { zona: 'Espalda (sin especificar)', patrones: [/\bespalda\b/, /columna/, /escoliosis/] };
    const SIN_DOLOR = /^(no|ninguno|ninguna|n\/a|na|-|no refiere( dolor)?|sin dolor|no presenta( dolor)?)\.?$/;

    // Consultas sin zona de dolor: o no hay molestias, o es un chequeo / valoración de rendimiento
    const SIN_MOLESTIAS = [/sin (molestias|dolor|alteraciones)/, /no refiere (dolor|molestias)/, /no presenta (dolor|molestias)/, /asintomatic/, /^no\.?$/];
    const CHEQUEO = [/valoraci/, /evalua/, /evalci/, /chequeo/, /preparaci/, /rendi?e?mi?ento/, /fuerza/, /potencia/, /estado fisico/, /fo?r?talecimiento/, /record/, /maraton/, /running/, /perfil/, /movilidad/];

    function normalizar(texto) {
        return String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
    }

    // 'sin_molestias' | 'chequeo' | null. Usar sólo cuando zonasDolor() no encontró ninguna zona.
    function tipoConsultaSinZona(texto) {
        const t = normalizar(texto);
        if (!t) return null;
        if (SIN_MOLESTIAS.some(p => p.test(t))) return 'sin_molestias';
        if (CHEQUEO.some(p => p.test(t))) return 'chequeo';
        return null;
    }

    function zonasDolor(texto) {
        const t = normalizar(texto);
        if (!t || SIN_DOLOR.test(t)) return [];
        const zonas = ZONAS_DOLOR.filter(z => z.patrones.some(p => p.test(t))).map(z => z.zona);
        const espaldaPrecisa = zonas.includes('Zona lumbar') || zonas.includes('Espalda media / tórax');
        if (!espaldaPrecisa && ESPALDA_GENERAL.patrones.some(p => p.test(t))) zonas.push(ESPALDA_GENERAL.zona);
        return zonas;
    }

    // ---------- Dolor (EVA) ----------
    // Usa el campo "escala del dolor"; si está vacío, busca "N/10" en el texto ("dolor 7/10 EVA").
    function evaDe(json) {
        const j = json || {};
        const campo = parseInt(j.escalaDolor, 10);
        if (campo >= 0 && campo <= 10 && String(j.escalaDolor).trim() !== '') return campo;
        const texto = `${j.refiereDolor || ''} ${j.motivoConsulta || ''} ${j.localizacionDolor || ''}`;
        const m = texto.match(/(?:^|[^\d\/])(10|[0-9])\s*\/\s*10\b(?!\s*\/\s*\d)/);
        return m ? parseInt(m[1], 10) : null;
    }

    // ---------- Deportes ----------
    // Agrupa el texto libre ("runnin g", "gym y running", "crossfir"…) en deportes.
    const DEPORTES = [
        { deporte: 'Running', patrones: [/\bru+n+i*n?g?\b/, /runn?i?n ?g/, /runnign/, /runing/, /corre/, /trot/, /atletismo/, /maraton/, /trail/] },
        { deporte: 'Gimnasio / fuerza', patrones: [/\bgym\b/, /gimnasi/, /gimansi/, /pesas/, /fuerza/, /fortalec/, /funcional/, /funsional/, /calis?tenia/, /calsitenia/, /hyrox/, /action black/, /ejercicio en casa/] },
        { deporte: 'CrossFit', patrones: [/cr[io]+ss? ?fi[tr]/] },
        { deporte: 'Ciclismo / BMX', patrones: [/cicli/, /ciclying/, /cicling/, /bici/, /bcicleta/, /spinning/, /\bbmx\b/] },
        { deporte: 'Triatlón', patrones: [/triatl/] },
        { deporte: 'Natación', patrones: [/natac/, /nadar/] },
        { deporte: 'Fútbol', patrones: [/futbol/] },
        { deporte: 'Hockey', patrones: [/ho[cg]?h?key/, /hochey/] },
        { deporte: 'Patinaje', patrones: [/patinaje/] },
        { deporte: 'Pilates / barre', patrones: [/pilates/, /\bbarre\b/, /yoga/] },
        { deporte: 'Baile / danza', patrones: [/bail/, /ballet/, /dan[sz]a/, /rumba/, /acrobacia/] },
        { deporte: 'Tenis', patrones: [/tenn?is/] },
        { deporte: 'Artes marciales / combate', patrones: [/jiu ?jitsu/, /mu[h]?ay ?tha[iy]/, /boxeo/, /kick ?boxing/, /karate/, /judo/] },
        { deporte: 'Baloncesto', patrones: [/baloncesto/, /basquet/] },
        { deporte: 'Voleibol', patrones: [/vol+e?y/, /voleibol/] },
        { deporte: 'Rugby', patrones: [/rugb/] },
        { deporte: 'Caminar / senderismo', patrones: [/camina/, /senderismo/] }
    ];
    const SIN_DEPORTE = /^(no|niega|ninguno|na|ko|sedentari[oa]|sedentarismo|no realiza( deporte)?|no,? iba al gym)\b/;

    // Devuelve { sinDeporte: true } o { deportes: [...] } (vacío si no se reconoce)
    function clasificarDeporte(texto) {
        const t = normalizar(texto).replace(/[,.;]+$/, '');
        if (!t) return { deportes: [] };
        if (SIN_DEPORTE.test(t) || /^sedentari/.test(t)) return { sinDeporte: true, deportes: [] };
        return { deportes: DEPORTES.filter(d => d.patrones.some(p => p.test(t))).map(d => d.deporte) };
    }

    // ---------- Piso pélvico ----------
    const MOTIVOS_PELVICOS = [
        { motivo: 'Embarazo', patrones: [/gestante/, /embaraz/, /gestacion/, /\bsemana \d/, /\d+ ?\+ ?\d/] },
        { motivo: 'Posparto', patrones: [/post ?parto/, /posparto/, /puerper/, /cesarea/] },
        { motivo: 'Incontinencia urinaria', patrones: [/incontinencia/, /escapes? (urinari|de orina)/, /goteo/, /perdida de orina/] },
        { motivo: 'Prolapso', patrones: [/prolapso/] },
        { motivo: 'Dolor sexual', patrones: [/dispareunia/, /vaginismo/, /dolor (a|en) la penetracion/] },
        { motivo: 'Estreñimiento / defecatorio', patrones: [/estren/, /hemorroid/, /incontinencia fecal/] },
        { motivo: 'Dolor pélvico / perineal', patrones: [/pelvic/, /perine/, /pubic/, /pubis/, /cocc?ix/, /coxis/, /vulv/] }
    ];

    // Motivo de una consulta del módulo de piso pélvico: categorías pélvicas o, si no hay,
    // 'Musculoesquelético' (Nataly también atiende cervicalgias, hombros, tobillos… con este formulario)
    function motivoPelvico(json) {
        const j = json || {};
        const pelvicos = t => MOTIVOS_PELVICOS.filter(m => m.patrones.some(p => p.test(t))).map(m => m.motivo);
        const dx = normalizar(j.dxMedico);
        const refiere = normalizar(j.refiereDolor);
        // Manda el Dx médico: el relato puede mencionar antecedentes (p. ej. un parto anterior)
        // que no son el motivo de la consulta
        const dxPelvico = pelvicos(dx);
        if (dxPelvico.length) {
            const extra = pelvicos(refiere).filter(m => !dxPelvico.includes(m));
            return { motivos: [...dxPelvico, ...extra], zonas: [] };
        }
        const dxZonas = zonasDolor(dx);
        if (dxZonas.length) return { motivos: ['Musculoesquelético'], zonas: dxZonas };
        const refPelvico = pelvicos(refiere);
        if (refPelvico.length) return { motivos: refPelvico, zonas: [] };
        const refZonas = zonasDolor(refiere);
        return { motivos: refZonas.length ? ['Musculoesquelético'] : [], zonas: refZonas };
    }

    function especialidadQueRemite(texto) {
        const t = normalizar(texto);
        if (!t || /^(no|ninguno|na|-)$/.test(t)) return null;
        if (/ginec/.test(t)) return 'Ginecología';
        if (/fisiatr/.test(t)) return 'Fisiatría';
        if (/urolog/.test(t)) return 'Urología';
        if (/ortoped/.test(t)) return 'Ortopedia';
        if (/coloproct|proctolog/.test(t)) return 'Coloproctología';
        if (/obstet/.test(t)) return 'Obstetricia';
        return 'Otro médico';
    }

    // ---------- Estilo de los reportes PDF (jsPDF + AutoTable) ----------
    const TEMAS_PDF = {
        pisada: {
            acento: [10, 148, 176], acentoClaro: [127, 227, 242], acentoSuave: [230, 246, 250],
            oscuro: [11, 20, 23], oscuro2: [15, 42, 49]
        },
        piso_pelvico: {
            acento: [142, 36, 170], acentoClaro: [240, 196, 247], acentoSuave: [245, 233, 248],
            oscuro: [20, 11, 23], oscuro2: [42, 15, 49]
        }
    };
    const PDF_BASE = {
        tinta: [15, 26, 31], tintaSuave: [91, 107, 115], tintaTenue: [138, 152, 159],
        linea: [227, 233, 236], etiqueta: [246, 248, 249]
    };

    const pdf = {
        // Logo ya preparado para el PDF: JPEG de 260 px sobre blanco (~10 KB).
        // El PNG original con transparencia ocupaba ~1 MB dentro del PDF porque jsPDF lo guarda sin comprimir.
        logoJpeg: null,

        cargarLogo() {
            if (pdf.logoJpeg || pdf._cargandoLogo) return pdf._cargandoLogo;
            pdf._cargandoLogo = new Promise(resolve => {
                const img = new Image();
                img.onload = () => {
                    const lado = 260;
                    const canvas = document.createElement('canvas');
                    canvas.width = lado;
                    canvas.height = lado;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, lado, lado);
                    ctx.drawImage(img, 0, 0, lado, lado);
                    pdf.logoJpeg = canvas.toDataURL('image/jpeg', 0.9);
                    resolve(pdf.logoJpeg);
                };
                img.onerror = () => resolve(null);
                img.src = 'kinetiq_logo.png';
            });
            return pdf._cargandoLogo;
        },

        tema(modulo) {
            return { ...PDF_BASE, ...(TEMAS_PDF[modulo] || TEMAS_PDF.pisada) };
        },

        // Prepara el documento: guarda el tema y aplica el estilo a todas las tablas
        preparar(doc, modulo) {
            const tema = pdf.tema(modulo);
            doc.__tema = tema;
            doc.__seccion = 0;
            const autoTableOriginal = doc.autoTable.bind(doc);
            doc.autoTable = (opts) => autoTableOriginal(pdf.estiloTabla(tema, opts));
            return tema;
        },

        estiloTabla(tema, opts) {
            const columnStyles = {};
            Object.entries(opts.columnStyles || {}).forEach(([k, st]) => {
                const esEtiqueta = st.fontStyle === 'bold';
                columnStyles[k] = {
                    ...st,
                    fillColor: esEtiqueta ? tema.etiqueta : [255, 255, 255],
                    textColor: esEtiqueta ? tema.tintaSuave : tema.tinta
                };
                if (esEtiqueta) columnStyles[k].fontSize = 8;
            });
            // Todas las tablas al ancho completo de la página (186 mm entre márgenes)
            const anchos = Object.values(columnStyles).map(c => c.cellWidth);
            if (anchos.length && anchos.every(w => typeof w === 'number')) {
                const total = anchos.reduce((a, b) => a + b, 0);
                if (total > 0 && Math.abs(total - 186) > 0.5) {
                    Object.values(columnStyles).forEach(c => { c.cellWidth = c.cellWidth * 186 / total; });
                }
            }
            const base = opts.styles || {};
            return {
                ...opts,
                theme: 'grid',
                styles: {
                    ...base,
                    font: 'helvetica',
                    fontSize: Math.min(base.fontSize || 9, 9),
                    textColor: tema.tinta,
                    lineColor: tema.linea,
                    lineWidth: 0.25,
                    cellPadding: { top: 3.4, bottom: 3.4, left: 3.6, right: 3.6 }
                },
                headStyles: undefined,
                alternateRowStyles: {},
                columnStyles
            };
        },

        // Encabezado oscuro de la primera página. Devuelve la Y donde empieza el contenido.
        encabezado(doc, { etiqueta, titulo, paciente, cedula }) {
            const t = doc.__tema;
            doc.setFillColor(...t.oscuro);
            doc.rect(0, 0, 210, 40, 'F');
            // Brillos de color (como en la app)
            try {
                doc.setGState(new doc.GState({ opacity: 0.22 }));
                doc.setFillColor(...t.acento);
                doc.circle(18, 2, 34, 'F');
                doc.setGState(new doc.GState({ opacity: 0.12 }));
                doc.setFillColor(...t.acentoClaro);
                doc.circle(200, 6, 24, 'F'); // dentro de la franja oscura (0-40 mm)
                doc.setGState(new doc.GState({ opacity: 1 }));
            } catch (e) {}
            doc.setFillColor(...t.acento);
            doc.rect(0, 39, 210, 1.2, 'F');

            doc.setFillColor(255, 255, 255);
            doc.roundedRect(12, 8, 24, 24, 3.5, 3.5, 'F');
            try {
                if (pdf.logoJpeg) doc.addImage(pdf.logoJpeg, 'JPEG', 13.5, 9.5, 21, 21);
                else doc.addImage('kinetiq_logo.png', 'PNG', 13.5, 9.5, 21, 21, undefined, 'FAST');
            } catch (e) {
                doc.setTextColor(...t.acento);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(14);
                doc.text('KS', 24, 22.5, { align: 'center' });
            }

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(...t.acentoClaro);
            doc.text(etiqueta.toUpperCase(), 42, 16.5);
            doc.setFontSize(17);
            doc.setTextColor(255, 255, 255);
            doc.text(titulo, 42, 25);

            const fecha = new Date().toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
            doc.setFontSize(7);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(160, 175, 182);
            doc.text('PACIENTE', 198, 14, { align: 'right' });
            doc.setFontSize(10.5);
            doc.setTextColor(255, 255, 255);
            doc.text(doc.splitTextToSize(paciente || 'Paciente', 70)[0], 198, 20.5, { align: 'right' });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(190, 202, 207);
            doc.text([cedula ? `CC ${cedula}` : '', fecha].filter(Boolean).join('  ·  '), 198, 26.5, { align: 'right' });
            return 52;
        },

        // Título de sección con número en insignia, como las tarjetas de los formularios
        seccion(doc, titulo, y) {
            const t = doc.__tema;
            doc.__seccion = (doc.__seccion || 0) + 1;
            const numero = String(doc.__seccion).padStart(2, '0');
            doc.setFillColor(...t.acentoSuave);
            doc.roundedRect(12, y, 8.5, 8, 2, 2, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(...t.acento);
            doc.text(numero, 16.25, y + 5.5, { align: 'center' });

            const texto = titulo.charAt(0) + titulo.slice(1).toLowerCase();
            doc.setFontSize(11);
            doc.setTextColor(...t.tinta);
            doc.text(texto, 24, y + 5.7);
            const fin = 24 + doc.getTextWidth(texto) + 4;
            doc.setDrawColor(...t.linea);
            doc.setLineWidth(0.3);
            if (fin < 198) doc.line(fin, y + 4, 198, y + 4);
        },

        // Encabezado de página de anexo (imágenes adjuntas)
        anexo(doc, nombre) {
            const t = doc.__tema;
            doc.__paginasAnexo = doc.__paginasAnexo || new Set();
            doc.__paginasAnexo.add(doc.getNumberOfPages());
            doc.setFillColor(...t.oscuro);
            doc.rect(0, 0, 210, 24, 'F');
            doc.setFillColor(...t.acento);
            doc.rect(0, 23, 210, 1, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(...t.acentoClaro);
            doc.text('ANEXO ADJUNTO', 14, 11);
            doc.setFontSize(11);
            doc.setTextColor(255, 255, 255);
            doc.text(doc.splitTextToSize(nombre || 'Archivo adjunto', 180)[0], 14, 17.5);
        },

        // Pie en todas las páginas (con profesional y fecha, por si se imprime una sola hoja)
        // y encabezado mínimo a partir de la segunda
        pie(doc, subtitulo, paciente, profesional) {
            const t = doc.__tema;
            const total = doc.getNumberOfPages();
            const fecha = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const detalle = [subtitulo, profesional ? `Atendido por ${profesional}` : '', fecha, 'Confidencial'].filter(Boolean).join('  ·  ');
            for (let i = 1; i <= total; i++) {
                doc.setPage(i);
                if (i > 1 && !doc.__paginasAnexo?.has(i)) {
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(7.5);
                    doc.setTextColor(...t.acento);
                    doc.text('KINETIQ SPORTS', 12, 10);
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(...t.tintaTenue);
                    doc.text(paciente || '', 198, 10, { align: 'right' });
                    doc.setDrawColor(...t.linea);
                    doc.setLineWidth(0.3);
                    doc.line(12, 12.5, 198, 12.5);
                }
                doc.setDrawColor(...t.linea);
                doc.setLineWidth(0.3);
                doc.line(12, 281, 198, 281);
                doc.setFillColor(...t.acento);
                doc.roundedRect(12, 284.2, 2.2, 2.2, 0.6, 0.6, 'F');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.5);
                doc.setTextColor(...t.tinta);
                doc.text('Kinetiq Sports', 16, 286);
                const ancho = doc.getTextWidth('Kinetiq Sports');
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(...t.tintaTenue);
                doc.text(`·  ${detalle}`, 16 + ancho + 1.5, 286);
                doc.text(`Página ${i} de ${total}`, 198, 286, { align: 'right' });
            }
        }
    };

    // ---------- Botones de opciones (reemplazan desplegables cortos) ----------
    // <select data-botones> se muestra como botones; data-botones="compacto" para filas de números.
    // El <select> sigue existiendo (oculto), así que guardar, cargar y el PDF no cambian.
    // Íconos dibujados (SVG) en vez de caracteres como ♂ ♀: esos símbolos no están en la fuente
    // de la clínica y cada navegador los dibujaba distinto (diminutos, cortados o como emoji de color).
    const svgIcono = trazo => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${trazo}</svg>`;
    const ICONOS_OPCION = {
        si: svgIcono('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
        no: svgIcono('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
        masculino: svgIcono('<circle cx="10" cy="14" r="5.5"/><path d="M14 10l6-6M15 4h5v5"/>'),
        femenino: svgIcono('<circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V22M8.5 18.5h7"/>'),
        parcialmente: svgIcono('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>')
    };

    // Sexo: "♂ M", "♀ F" y "Otro ▾" con el resto de opciones (No binario, Intersexual…).
    // Al elegir una del menú, el tercer botón muestra su abreviatura (NB, IS, PND, N/E).
    const ABREVIATURAS_SEXO = { 'no binario': 'NB', intersexual: 'IS', 'prefiere no decir': 'PND', 'no especificado': 'N/E' };

    function initSelectorSexo(select) {
        const opciones = [...select.options].filter(o => o.value !== '');
        const principales = opciones.filter(o => ['masculino', 'femenino'].includes(normalizar(o.value)));
        const otras = opciones.filter(o => !principales.includes(o));
        select.dataset.mejorado = '1';

        const cont = document.createElement('div');
        cont.className = 'opt-botones sexo';
        cont.setAttribute('role', 'radiogroup');
        cont.setAttribute('aria-label', 'Sexo');

        const elegir = valor => {
            select.value = valor;
            select.dispatchEvent(new Event('input', { bubbles: true }));
            select.dispatchEvent(new Event('change', { bubbles: true }));
            sincronizar();
        };

        const botones = principales.map(o => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'opt-btn';
            b.setAttribute('role', 'radio');
            b.title = o.textContent.trim();
            const clave = normalizar(o.value);
            b.innerHTML = `<span class="opt-icono" aria-hidden="true">${ICONOS_OPCION[clave]}</span>${clave === 'masculino' ? 'M' : 'F'}`;
            b.addEventListener('click', () => elegir(select.value === o.value ? '' : o.value));
            cont.appendChild(b);
            return { b, valor: o.value };
        });

        // Botón "Otro" con su menú
        const envoltura = document.createElement('div');
        envoltura.className = 'opt-otro';
        const otro = document.createElement('button');
        otro.type = 'button';
        otro.className = 'opt-btn';
        otro.setAttribute('aria-haspopup', 'listbox');
        otro.setAttribute('aria-expanded', 'false');
        const menu = document.createElement('div');
        menu.className = 'opt-menu';
        menu.setAttribute('role', 'listbox');
        menu.hidden = true;
        otras.forEach(o => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'opt-menu-item';
            item.setAttribute('role', 'option');
            item.dataset.valor = o.value;
            const abrev = ABREVIATURAS_SEXO[normalizar(o.value)];
            item.innerHTML = `${escapeHtml(o.textContent.trim())}${abrev ? `<span>${abrev}</span>` : ''}`;
            item.addEventListener('click', () => {
                elegir(select.value === o.value ? '' : o.value);
                cerrarMenu();
                otro.focus();
            });
            menu.appendChild(item);
        });
        const abrirMenu = () => { menu.hidden = false; otro.setAttribute('aria-expanded', 'true'); };
        const cerrarMenu = () => { menu.hidden = true; otro.setAttribute('aria-expanded', 'false'); };
        otro.addEventListener('click', () => (menu.hidden ? abrirMenu() : cerrarMenu()));
        document.addEventListener('click', e => { if (!envoltura.contains(e.target)) cerrarMenu(); });
        envoltura.addEventListener('keydown', e => { if (e.key === 'Escape') { cerrarMenu(); otro.focus(); } });
        envoltura.appendChild(otro);
        envoltura.appendChild(menu);
        cont.appendChild(envoltura);

        const sincronizar = () => {
            botones.forEach(({ b, valor }) => {
                const activo = select.value === valor;
                b.classList.toggle('selected', activo);
                b.setAttribute('aria-checked', activo ? 'true' : 'false');
            });
            const elegidaOtra = otras.find(o => o.value === select.value);
            otro.classList.toggle('selected', !!elegidaOtra);
            otro.innerHTML = elegidaOtra
                ? `${escapeHtml(ABREVIATURAS_SEXO[normalizar(elegidaOtra.value)] || elegidaOtra.textContent.trim())}<span class="opt-flecha" aria-hidden="true">▾</span>`
                : `Otro<span class="opt-flecha" aria-hidden="true">▾</span>`;
            otro.title = elegidaOtra ? elegidaOtra.textContent.trim() : 'Otras opciones';
            menu.querySelectorAll('.opt-menu-item').forEach(i => i.classList.toggle('selected', i.dataset.valor === select.value));
        };

        select.classList.add('eva-select-oculto');
        select.setAttribute('tabindex', '-1');
        select.setAttribute('aria-hidden', 'true');
        select.insertAdjacentElement('afterend', cont);
        select.addEventListener('change', sincronizar);
        select.form?.addEventListener('reset', () => setTimeout(sincronizar, 0));
        setInterval(sincronizar, 1500);
        sincronizar();
    }

    function initBotonesOpciones() {
        document.querySelectorAll('select[data-botones]').forEach(select => {
            if (select.dataset.mejorado) return;
            if (select.dataset.botones === 'sexo') return initSelectorSexo(select);
            const opciones = [...select.options].filter(o => o.value !== '');
            if (!opciones.length) return;
            select.dataset.mejorado = '1';

            const cont = document.createElement('div');
            cont.className = 'opt-botones' + (select.dataset.botones === 'compacto' ? ' compacto' : '');
            // Piso pélvico: mismo formato que sus opciones de círculo (p. ej. "Deseo miccional")
            const estiloRadio = select.dataset.botones === 'si' && document.body.classList.contains('modulo-pelvico');
            if (estiloRadio) cont.classList.add('estilo-radio');
            cont.setAttribute('role', 'radiogroup');
            const label = select.id ? document.querySelector(`label[for="${select.id}"]`) : null;
            if (label) cont.setAttribute('aria-label', label.textContent.replace(/[:*]/g, '').trim());

            const botones = opciones.map(o => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'opt-btn';
                b.setAttribute('role', 'radio');
                const clave = normalizar(o.value);
                // Profesionales: ícono de profesional de la salud junto al nombre
                const icono = select.dataset.botones === 'profesional' ? (ICONO_PROFESIONAL[o.value] || '🧑‍⚕️') : ICONOS_OPCION[clave];
                // "-" del Lunge se muestra como signo menos tipográfico
                const compacto = select.dataset.botones === 'compacto';
                // data-corto: etiqueta abreviada en el botón; el valor guardado no cambia
                const texto = o.value === '-' ? '−' : (o.dataset.corto || (compacto ? o.value : o.textContent.trim()));
                if (compacto || o.dataset.corto) b.title = o.textContent.trim();
                if (estiloRadio) b.innerHTML = `<span class="opt-circulo" aria-hidden="true"></span>${escapeHtml(texto)}`;
                else b.innerHTML = icono ? `<span class="opt-icono" aria-hidden="true">${icono}</span>${escapeHtml(texto)}` : escapeHtml(texto);
                b.dataset.valor = o.value;
                if (clave === 'si') b.classList.add('opt-si');
                if (clave === 'no') b.classList.add('opt-no');
                b.addEventListener('click', () => {
                    // Volver a pulsar la opción marcada la desmarca (salvo si el select no admite vacío, p. ej. Nataly)
                    const admiteVacio = !!select.querySelector('option[value=""]');
                    select.value = select.value === o.value && admiteVacio ? '' : o.value;
                    select.dispatchEvent(new Event('input', { bubbles: true }));
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                    sincronizar();
                });
                cont.appendChild(b);
                return b;
            });

            const sincronizar = () => {
                botones.forEach(b => {
                    const activo = b.dataset.valor === select.value;
                    b.classList.toggle('selected', activo);
                    b.setAttribute('aria-checked', activo ? 'true' : 'false');
                });
            };

            // Si la validación marca el campo como faltante (rojo), los botones también lo muestran
            new MutationObserver(() => cont.classList.toggle('field-missing', select.classList.contains('field-missing')))
                .observe(select, { attributes: true, attributeFilter: ['class'] });

            select.classList.add('eva-select-oculto');
            select.setAttribute('tabindex', '-1');
            select.setAttribute('aria-hidden', 'true');
            select.insertAdjacentElement('afterend', cont);
            select.addEventListener('change', sincronizar);
            select.form?.addEventListener('reset', () => setTimeout(sincronizar, 0));
            // Los datos cargados por código (paciente, PDF, JSON) no disparan eventos
            setInterval(sincronizar, 1500);
            sincronizar();
        });
    }

    // ---------- Texto del formulario siempre en MAYÚSCULAS ----------
    // Unifica cómo se ve lo escrito (en pantalla, en la base y en el PDF).
    const SELECTOR_TEXTO = '#reportForm input[type="text"], #reportForm input:not([type]), #reportForm textarea';

    function aMayusculas(el) {
        const mayus = el.value.toLocaleUpperCase('es');
        if (mayus === el.value) return;
        // Conservar la posición del cursor (la longitud no cambia)
        const inicio = el.selectionStart, fin = el.selectionEnd;
        el.value = mayus;
        if (document.activeElement === el && inicio != null) el.setSelectionRange(inicio, fin);
    }

    // También pasa a mayúsculas lo cargado de reportes anteriores antes de guardar o exportar
    function textoAMayusculas() {
        document.querySelectorAll(SELECTOR_TEXTO).forEach(aMayusculas);
    }

    function initMayusculas() {
        document.querySelectorAll(SELECTOR_TEXTO).forEach(el => el.setAttribute('autocapitalize', 'characters'));
        document.addEventListener('input', e => {
            if (e.target.matches && e.target.matches(SELECTOR_TEXTO)) aMayusculas(e.target);
        });
    }

    // ---------- Avisos dentro del formulario ----------
    function crearAviso(id, ancla, posicion, html) {
        document.getElementById(id)?.remove();
        const aviso = document.createElement('div');
        aviso.id = id;
        aviso.className = 'aviso-kinetiq';
        aviso.setAttribute('role', 'status');
        aviso.innerHTML = html;
        ancla.insertAdjacentElement(posicion, aviso);
        return aviso;
    }

    const fechaCorta = d => (d ? new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

    // ---------- Paciente existente (al salir del campo cédula) ----------
    const NOMBRE_MODULO = { pisada: 'valoración deportiva', piso_pelvico: 'valoración de piso pélvico' };
    const PAGINA_MODULO = { pisada: 'index.html', piso_pelvico: 'reporte-piso-pelvico.html' };
    let ultimaCedulaRevisada = '';

    async function revisarPacienteExistente(cedula, modulo, alCargarDatos) {
        cedula = String(cedula || '').trim();
        if (cedula.length < 6 || cedula === ultimaCedulaRevisada || !window.supabaseClient?.supabase) return;
        // Reporte abierto desde la base, un archivo o un borrador: no avisar de sí mismo
        if (document.body.dataset.cedulaCargada === cedula) return;
        ultimaCedulaRevisada = cedula;

        const { data, error } = await window.supabaseClient.supabase
            .from('reportes')
            .select('id, cedula, nombre, apellido, tipo_reporte, reporte_json, fecha_creacion, fecha_modificacion')
            .eq('cedula', cedula)
            .order('fecha_creacion', { ascending: false });
        const campo = document.getElementById('cc');
        if (error || !data?.length || !campo || campo.value.trim() !== cedula) return;

        const mismos = ordenarValoraciones(data.filter(r => (r.tipo_reporte || 'pisada') === modulo));
        const mismo = mismos[0];
        const ref = mismo || ordenarValoraciones(data)[0];
        const nombre = escapeHtml(`${ref.reporte_json?.nombre || ref.nombre || ''} ${ref.reporte_json?.apellido || ref.apellido || ''}`.trim() || 'Este paciente');
        const n = mismos.length;
        const texto = mismo
            ? `<strong>${nombre}</strong> ya tiene ${n === 1 ? 'una' : n} ${NOMBRE_MODULO[modulo]}${n === 1 ? '' : 'es'} (la última del ${fechaCorta(fechaValoracion(mismo))}). Si guardas este formulario se crea una <strong>valoración nueva</strong>; las anteriores se conservan.`
            : `<strong>${nombre}</strong> ya está registrado (${NOMBRE_MODULO[ref.tipo_reporte || 'pisada']}, ${fechaCorta(fechaValoracion(ref))}).`;

        const ancla = campo.closest('.form-grid-4, .form-grid-2') || campo;
        const aviso = crearAviso('avisoPaciente', ancla, 'afterend', `
            <span class="aviso-icono" aria-hidden="true">👤</span>
            <div class="aviso-texto">${texto}</div>
            <div class="aviso-acciones">
                ${mismo ? '<button type="button" class="aviso-btn" data-accion="abrir">Editar la última</button>' : ''}
                <button type="button" class="aviso-btn principal" data-accion="cargar">Cargar datos generales</button>
                <button type="button" class="aviso-cerrar" data-accion="cerrar" aria-label="Cerrar aviso">✕</button>
            </div>`);

        aviso.addEventListener('click', e => {
            const accion = e.target.closest('[data-accion]')?.dataset.accion;
            if (!accion) return;
            if (accion === 'abrir') {
                abrirValoracion(mismo);
                return;
            }
            if (accion === 'cargar') alCargarDatos(ref);
            aviso.remove();
        });
    }

    // ---------- Historial de valoraciones ----------
    // Un paciente puede tener varias valoraciones del mismo tipo (una por cada vez que viene).
    // Su fecha es la de creación: editar una valoración vieja no la vuelve "la actual".
    function fechaValoracion(r) {
        return r?.fecha_creacion || r?.fecha_modificacion || null;
    }

    function ordenarValoraciones(lista) {
        return [...(lista || [])].sort((a, b) =>
            (new Date(fechaValoracion(b)) - new Date(fechaValoracion(a))) || ((b.id || 0) - (a.id || 0)));
    }

    // Abre una valoración concreta en su formulario para editarla
    function abrirValoracion(r, extra) {
        if (!r) return;
        const modulo = r.tipo_reporte || 'pisada';
        sessionStorage.setItem('reportToLoad', JSON.stringify({
            ...(r.reporte_json || {}),
            ...(extra || {}),
            __reporteId: r.id ?? null,
            __fechaValoracion: fechaValoracion(r),
            __modificado: r.fecha_modificacion || null
        }));
        window.location.href = PAGINA_MODULO[modulo] || 'index.html';
    }

    // Marca en el formulario qué valoración se está editando (o si al guardar se crea una nueva)
    function marcarEdicion(reporte, id, fecha, info) {
        if (!reporte) return;
        reporte.modificadoBase = (info && info.modificado) || null;
        reporte.adjuntosGuardados = [];
        reporte.adjuntosCargaFallo = false;
        reporte.reporteId = id || null;
        reporte.fechaValoracionBase = fecha || null;
        reporte.pacienteBase = (info && info.paciente) || '';
        reporte.cedulaBase = (info && info.cedula ? String(info.cedula).trim() : '') || null;
        pintarAvisoEdicion(reporte, false);
    }

    // Suelta la valoración que se estaba editando: lo que venga después se guardará como una NUEVA.
    // Evita guardar los datos de un paciente encima de la valoración de otro.
    function soltarEdicion(reporte) {
        if (!reporte) return;
        reporte.reporteId = null;
        reporte.fechaValoracionBase = null;
        reporte.cedulaBase = null;
        reporte.pacienteBase = '';
        reporte.jsonBase = null;
        reporte.modificadoBase = null;
        reporte.adjuntosGuardados = [];
        reporte.adjuntosCargaFallo = false;
        // Los adjuntos eran de la otra valoración: no se copian
        if (Array.isArray(reporte.adjuntos) && reporte.adjuntos.length) reporte.adjuntos = [];
        reporte.mostrarAdjuntosCargados?.();
        document.getElementById('avisoEdicion')?.remove();
    }


    // ---------- Avisos y diálogos accesibles (reemplazan alert/confirm del navegador) ----------
    const ui = (function () {
        let zona = null;
        function zonaAvisos() {
            if (zona) return zona;
            zona = document.createElement('div');
            zona.className = 'kq-avisos'; zona.setAttribute('role', 'status'); zona.setAttribute('aria-live', 'polite'); zona.setAttribute('aria-atomic', 'false');
            document.body.appendChild(zona);
            return zona;
        }
        // aviso(texto, { tipo: success|error|warning|info, accion: { texto, fn }, ms })
        function aviso(texto, opts = {}) {
            const tipo = opts.tipo || 'info';
            const z = zonaAvisos();
            z.querySelectorAll('.kq-aviso:not(.con-accion)').forEach(n => n.remove());
            const el = document.createElement('div');
            el.className = `kq-aviso kq-aviso-${tipo}` + (opts.accion ? ' con-accion' : '');
            if (tipo === 'error') el.setAttribute('role', 'alert');
            const t = document.createElement('span'); t.className = 'kq-aviso-txt'; t.textContent = texto; el.appendChild(t);
            let cerrado = false;
            const quitar = () => { if (cerrado) return; cerrado = true; el.classList.add('saliendo'); setTimeout(() => el.remove(), 250); };
            if (opts.accion) {
                const b = document.createElement('button'); b.type = 'button'; b.className = 'kq-aviso-accion'; b.textContent = opts.accion.texto || 'Deshacer';
                b.addEventListener('click', () => { quitar(); try { opts.accion.fn(); } catch (e) { console.error(e); } });
                el.appendChild(b);
            }
            const x = document.createElement('button'); x.type = 'button'; x.className = 'kq-aviso-x'; x.setAttribute('aria-label', 'Cerrar aviso'); x.textContent = '×';
            x.addEventListener('click', quitar); el.appendChild(x);
            z.appendChild(el);
            const ms = opts.ms || (opts.accion ? 9000 : (tipo === 'error' || tipo === 'warning' ? 8000 : 3500));
            setTimeout(quitar, ms);
            return { cerrar: quitar };
        }
        // confirmar({ titulo, texto, ok, cancelar, peligro }) -> Promise<boolean>. Esc o fuera = cancelar.
        function confirmar(o = {}) {
            return new Promise(resolve => {
                const previo = document.activeElement;
                const fondo = document.createElement('div'); fondo.className = 'kq-dlg-fondo';
                const id = 'kqdlg' + Date.now();
                fondo.innerHTML = `<div class="kq-dlg" role="alertdialog" aria-modal="true" aria-labelledby="${id}t" aria-describedby="${id}d">
                    <h2 id="${id}t"></h2><p id="${id}d"></p>
                    <div class="kq-dlg-btns"><button type="button" class="kq-dlg-no"></button><button type="button" class="kq-dlg-si"></button></div></div>`;
                const caja = fondo.firstElementChild;
                fondo.querySelector('h2').textContent = o.titulo || '¿Continuar?';
                fondo.querySelector('p').textContent = o.texto || '';
                const no = fondo.querySelector('.kq-dlg-no'), si = fondo.querySelector('.kq-dlg-si');
                no.textContent = o.cancelar || 'Cancelar'; si.textContent = o.ok || 'Aceptar';
                if (o.peligro) si.classList.add('peligro');
                const cerrar = (v) => { document.removeEventListener('keydown', tecla, true); fondo.remove(); document.body.classList.remove('kq-dlg-abierto'); try { previo?.focus?.(); } catch (e) {} resolve(v); };
                const tecla = (e) => {
                    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(false); }
                    else if (e.key === 'Tab') {
                        const f = [no, si]; const i = f.indexOf(document.activeElement);
                        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
                    }
                };
                no.addEventListener('click', () => cerrar(false)); si.addEventListener('click', () => cerrar(true));
                fondo.addEventListener('mousedown', e => { if (e.target === fondo) cerrar(false); });
                document.addEventListener('keydown', tecla, true);
                document.body.appendChild(fondo); document.body.classList.add('kq-dlg-abierto');
                (o.peligro || o.enfocarCancelar ? no : si).focus();
            });
        }
        return { aviso, confirmar };
    })();

    // Si se cambió la cédula de una valoración que ya existía, preguntar antes de pisarla
    async function verificarCedulaAntesDeGuardar(reporte) {
        if (!reporte?.reporteId || !reporte.cedulaBase) return;
        const actual = (document.getElementById('cc')?.value || '').trim();
        if (!actual || actual === reporte.cedulaBase) return;
        const esCorreccion = await ui.confirmar({
            titulo: 'Cambiaste la cédula',
            texto: `Esta valoración ya estaba guardada con la cédula ${reporte.cedulaBase} y ahora dice ${actual}. ` +
                `¿Es una corrección del mismo paciente (se actualiza la misma valoración) o es otro paciente (se guarda como valoración nueva y la anterior no se toca)?`,
            ok: 'Es una corrección', cancelar: 'Es otro paciente' });
        if (esCorreccion) { reporte.cedulaBase = actual; return; }
        soltarEdicion(reporte);
        pintarAvisoEdicion(reporte, true);
    }

    // Antes de actualizar una valoración: ¿alguien más la guardó mientras la tenías abierta?
    // Devuelve false si la persona decide NO sobrescribir.
    async function verificarConcurrencia(reporte) {
        if (!reporte?.reporteId || !reporte.modificadoBase) return true;
        try {
            const { data } = await window.supabaseClient.supabase.from('reportes')
                .select('fecha_modificacion, modificado_por').eq('id', reporte.reporteId).maybeSingle();
            if (!data?.fecha_modificacion) return true;
            if (new Date(data.fecha_modificacion).getTime() === new Date(reporte.modificadoBase).getTime()) return true;
            const cuando = new Date(data.fecha_modificacion).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
            return ui.confirmar({
                titulo: 'Alguien más la modificó',
                texto: `Esta valoración fue modificada por ${data.modificado_por || 'otra persona'} el ${cuando}, después de que tú la abrieras. ` +
                    `Si guardas de todos modos, se sobrescriben sus cambios. Si no guardas, vuelve a abrir la valoración para ver lo último.`,
                ok: 'Guardar de todos modos', cancelar: 'No guardar', peligro: true });
        } catch (e) { return true; /* si no se puede comprobar, no se bloquea el guardado */ }
    }
    async function anotarModificacion(reporte) {
        try {
            const { data } = await window.supabaseClient.supabase.from('reportes').select('fecha_modificacion').eq('id', reporte.reporteId).maybeSingle();
            if (data?.fecha_modificacion) reporte.modificadoBase = data.fecha_modificacion;
        } catch (e) { /* no crítico */ }
    }
    // Borra del almacenamiento los adjuntos que se quitaron de la valoración (después de guardar)
    async function limpiarAdjuntosQuitados(reporte) {
        const vigentes = new Set((reporte.adjuntos || []).map(a => a.path).filter(Boolean));
        const quitados = (reporte.adjuntosGuardados || []).filter(p => !vigentes.has(p));
        for (const path of quitados) {
            try { await window.supabaseClient.llamarFuncion('borrar', { path }); } catch (e) { console.warn('No se pudo borrar el adjunto huérfano', path, e); }
        }
        reporte.adjuntosGuardados = [...vigentes];
    }

    // true si hay algo escrito en el formulario
    function formularioTieneDatos() {
        return [...document.querySelectorAll('#reportForm input, #reportForm select, #reportForm textarea')].some(el => {
            if (!el.id || el.type === 'file' || el.type === 'hidden' || el.readOnly || el.disabled) return false;
            if (el.type === 'checkbox' || el.type === 'radio') return el.checked;
            if (/fecha/i.test(el.id) && el.type === 'date') return false;
            // Un desplegable en su opción inicial no cuenta como "algo escrito"
            if (el.tagName === 'SELECT') return el.selectedIndex > 0 && el.options[0] && el.value !== el.options[0].value;
            return String(el.value || '').trim() !== '';
        });
    }

    // Pregunta antes de borrar todo lo escrito (solo si hay algo escrito)
    async function confirmarLimpiar() {
        if (!formularioTieneDatos()) return true;
        return ui.confirmar({ titulo: '¿Limpiar todo el formulario?', texto: 'Se borrará lo que escribiste y el borrador guardado. Esta acción no se puede deshacer.', ok: 'Sí, limpiar', cancelar: 'Cancelar', peligro: true });
    }

    function pintarAvisoEdicion(reporte, comoNueva) {
        document.getElementById('avisoEdicion')?.remove();
        const form = document.getElementById('reportForm');
        if (!form) return;
        const fecha = reporte.fechaValoracionBase ? fechaCorta(reporte.fechaValoracionBase) : '';
        if (reporte.reporteId) {
            const aviso = crearAviso('avisoEdicion', form, 'afterbegin', `
                <span class="aviso-icono" aria-hidden="true">✏️</span>
                <div class="aviso-texto">Estás <strong>editando la valoración${reporte.pacienteBase ? ` de ${escapeHtml(reporte.pacienteBase)}` : ''}${fecha ? ` del ${fecha}` : ''}</strong>. Al guardar se actualiza esa misma valoración.</div>
                <div class="aviso-acciones">
                    <button type="button" class="aviso-btn principal" data-accion="nueva" title="El paciente volvió: guarda esto como otra valoración y conserva la anterior">Guardar como valoración nueva</button>
                </div>`);
            aviso.addEventListener('click', e => {
                if (e.target.closest('[data-accion]')?.dataset.accion !== 'nueva') return;
                reporte.reporteId = null;
                // Los adjuntos eran de la valoración anterior: no se copian a la nueva
                if (Array.isArray(reporte.adjuntos) && reporte.adjuntos.length) {
                    reporte.adjuntos = [];
                    reporte.mostrarAdjuntosCargados?.();
                }
                pintarAvisoEdicion(reporte, true);
            });
        } else if (comoNueva) {
            crearAviso('avisoEdicion', form, 'afterbegin', `
                <span class="aviso-icono" aria-hidden="true">🆕</span>
                <div class="aviso-texto"><strong>Valoración nueva</strong>${fecha ? `, con los datos de la del ${fecha} como base` : ''}. Al guardar se crea otra valoración y la anterior se conserva.</div>`);
        }
    }

    const ETIQUETA_MODULO = { pisada: '👣 Pisada', piso_pelvico: '🪷 Pélvico' };

    // Botones para el buscador de pacientes: la valoración más reciente bien visible y,
    // si hay más, un desplegable con las anteriores. Devuelve { acciones, lista }.
    function botonesValoraciones(records) {
        const acciones = document.createDocumentFragment();
        const lista = document.createElement('div');
        lista.className = 'val-anteriores';
        lista.hidden = true;
        const tipos = [...new Set(records.map(r => r.tipo_reporte || 'pisada'))];
        tipos.forEach(tipo => {
            const vals = ordenarValoraciones(records.filter(r => (r.tipo_reporte || 'pisada') === tipo));
            const ultima = vals[0];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'val-btn' + (tipo === 'piso_pelvico' ? ' pelvic' : '');
            btn.innerHTML = `${ETIQUETA_MODULO[tipo] || tipo}<small>${vals.length > 1 ? 'Actual · ' : ''}${escapeHtml(fechaCorta(fechaValoracion(ultima)))}</small>`;
            btn.title = 'Abrir la valoración más reciente';
            btn.addEventListener('click', e => { e.stopPropagation(); abrirValoracion(ultima); });
            acciones.appendChild(btn);

            if (vals.length > 1) {
                const toggle = document.createElement('button');
                toggle.type = 'button';
                toggle.className = 'val-toggle';
                toggle.textContent = `Anteriores (${vals.length - 1}) ▾`;
                toggle.setAttribute('aria-expanded', 'false');
                toggle.addEventListener('click', e => {
                    e.stopPropagation();
                    lista.hidden = !lista.hidden;
                    toggle.setAttribute('aria-expanded', String(!lista.hidden));
                });
                acciones.appendChild(toggle);

                vals.slice(1).forEach(v => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'val-item';
                    const quien = v.reporte_json?.atendidoPor || v.reporte_json?.atendido_por || '';
                    b.innerHTML = `<span>${ETIQUETA_MODULO[tipo] || tipo} · ${escapeHtml(fechaCorta(fechaValoracion(v)))}</span>${quien ? `<small>${escapeHtml(quien)}</small>` : ''}<em>Abrir</em>`;
                    b.addEventListener('click', e => { e.stopPropagation(); abrirValoracion(v); });
                    lista.appendChild(b);
                });
            }
        });
        return { acciones, lista: lista.childElementCount ? lista : null };
    }

    // ---------- Borrador automático ----------
    // Se guarda solo en este navegador (localStorage): no hace peticiones a Vercel ni a Supabase.
    const BORRADOR_HORAS = 48;
    const PREFIJO_BORRADOR = 'kinetiq_borrador_';
    let claveBorradorActiva = null;

    function descartarBorrador() {
        if (!claveBorradorActiva) return;
        try { localStorage.removeItem(claveBorradorActiva); } catch (e) {}
    }

    function haceCuanto(ms) {
        const min = Math.max(1, Math.round((Date.now() - ms) / 60000));
        if (min < 60) return `hace ${min} min`;
        const h = Math.round(min / 60);
        return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} día(s)`;
    }

    function initBorrador(reporte, modulo, abriendoReporte) {
        const form = document.getElementById('reportForm');
        if (!form || !reporte?.collectFormData) return;
        const clave = PREFIJO_BORRADOR + modulo;
        claveBorradorActiva = clave;
        const usuario = sessionStorage.getItem('userEmail') || '';
        let editado = false;  // solo lo que escribe o marca la persona; cargar un reporte no cuenta
        let pausado = false;  // mientras se ofrece recuperar uno anterior, no sobrescribirlo
        let timer = null;

        const guardar = () => {
            if (pausado || !editado) return;
            try {
                localStorage.setItem(clave, JSON.stringify({
                    fecha: Date.now(), usuario, datos: reporte.collectFormData(),
                    reporteId: reporte.reporteId || null, fechaBase: reporte.fechaValoracionBase || null
                }));
            } catch (e) {}
        };
        const programar = e => {
            if (!e.isTrusted) return;
            editado = true;
            clearTimeout(timer);
            timer = setTimeout(guardar, 1000);
        };
        form.addEventListener('input', programar);
        form.addEventListener('change', programar);
        // Los botones de opción cambian el select oculto por código: contar el clic de la persona
        form.addEventListener('click', e => { if (e.target.closest('.opt-btn, .opt-menu-item, .eva-btn')) programar(e); });
        // En el celular la pestaña puede cerrarse sin aviso: guardar al salir de ella
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardar(); });
        form.addEventListener('reset', () => {
            // Limpiar = empezar una valoración nueva
            soltarEdicion(reporte);
            descartarBorrador();
            document.getElementById('avisoBorrador')?.remove();
            pausado = false;
            editado = false;
        });

        let previo = null;
        try { previo = JSON.parse(localStorage.getItem(clave) || 'null'); } catch (e) {}
        if (!previo?.datos) return;
        if (Date.now() - previo.fecha > BORRADOR_HORAS * 3600000) { descartarBorrador(); return; }
        // Abrir un reporte guardado no debe pisar el borrador; tampoco ofrecerlo a otro usuario
        if (abriendoReporte || (previo.usuario && usuario && previo.usuario !== usuario)) return;

        pausado = true;
        const nombre = escapeHtml(`${previo.datos.nombre || ''} ${previo.datos.apellido || ''}`.trim() || 'un paciente sin nombre');
        const aviso = crearAviso('avisoBorrador', form, 'afterbegin', `
            <span class="aviso-icono" aria-hidden="true">📝</span>
            <div class="aviso-texto">Tienes una valoración sin guardar de <strong>${nombre}</strong> (${haceCuanto(previo.fecha)}).</div>
            <div class="aviso-acciones">
                <button type="button" class="aviso-btn principal" data-accion="recuperar">Recuperar</button>
                <button type="button" class="aviso-btn" data-accion="descartar">Descartar</button>
            </div>`);
        aviso.addEventListener('click', e => {
            const accion = e.target.closest('[data-accion]')?.dataset.accion;
            if (!accion) return;
            if (accion === 'recuperar') {
                reporte.loadDataFromObject(previo.datos);
                if (previo.reporteId) marcarEdicion(reporte, previo.reporteId, previo.fechaBase, { paciente: `${previo.datos.nombre || ''} ${previo.datos.apellido || ''}`.trim(), cedula: previo.datos.cc });
                reporte.updateHeaderPatient?.();
                reporte.calculateIMC?.();
            } else {
                descartarBorrador();
            }
            pausado = false;
            aviso.remove();
        });
    }

    // ---------- Guardado sin conexión ----------
    // Solo para valoraciones NUEVAS sin adjuntos: si no hay internet al guardar, quedan en este equipo (localStorage,
    // separadas por usuario, igual que el borrador) y se envían solas al volver la conexión. Se borran al enviarse.
    const sinConexion = (() => {
        const PREFIJO = 'kinetiq_cola_';
        const correo = () => (sessionStorage.getItem('userEmail') || '').toLowerCase();
        const clave = () => PREFIJO + correo();
        const leer = () => { try { return JSON.parse(localStorage.getItem(clave()) || '[]'); } catch (e) { return []; } };
        const escribir = lista => {
            try { if (lista.length) localStorage.setItem(clave(), JSON.stringify(lista)); else localStorage.removeItem(clave()); return true; }
            catch (e) { return false; }
        };
        let sincronizando = false, avisadoError = false;

        function esErrorDeRed(e) {
            return !navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|conexi[oó]n|timeout/i.test(String((e && e.message) || e));
        }
        function pendientes() { return correo() ? leer().length : 0; }
        // registro: la fila lista para la tabla "reportes" (sin id)
        function encolar(registro) {
            if (!correo()) return false;
            const lista = leer();
            lista.push({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, registro });
            return escribir(lista);
        }
        async function sincronizar() {
            if (sincronizando || !navigator.onLine || !correo()) return 0;
            const cliente = window.supabaseClient;
            if (!cliente || !cliente.supabase) return 0;
            let lista = leer();
            if (!lista.length) return 0;
            sincronizando = true;
            let enviados = 0;
            try {
                for (const item of lista.slice()) {
                    try {
                        const r = item.registro;
                        // Idempotente: si ya llegó (misma cédula y fecha de creación), no se duplica
                        const { data: ya } = await cliente.supabase.from('reportes').select('id').eq('cedula', r.cedula).eq('fecha_creacion', r.fecha_creacion).limit(1);
                        if (!(ya && ya.length)) await cliente.saveReporte(JSON.parse(JSON.stringify(r)));
                        lista = leer().filter(x => x.id !== item.id); escribir(lista); enviados++;
                    } catch (e) {
                        if (esErrorDeRed(e)) break;
                        console.error('Valoración pendiente rechazada:', e);
                        if (!avisadoError) { avisadoError = true; ui.aviso('Una valoración guardada sin conexión no pudo enviarse. Sigue en este equipo; avisa a soporte.', { tipo: 'error', ms: 10000 }); }
                    }
                }
            } finally { sincronizando = false; }
            if (enviados) ui.aviso(`Se enviaron ${enviados} valoración${enviados === 1 ? '' : 'es'} guardada${enviados === 1 ? '' : 's'} sin conexión.`, { tipo: 'success' });
            return enviados;
        }
        function iniciar() {
            window.addEventListener('online', () => { setTimeout(sincronizar, 800); });
            setInterval(() => { if (pendientes()) sincronizar(); }, 60000);
            setTimeout(() => {
                const n = pendientes();
                if (!n) return;
                if (navigator.onLine) sincronizar();
                else ui.aviso(`Tienes ${n} valoración${n === 1 ? '' : 'es'} sin enviar. Se enviarán al volver internet.`, { tipo: 'warning' });
            }, 3500);
        }
        return { esErrorDeRed, encolar, pendientes, sincronizar, iniciar };
    })();

    // Guarda en cola la valoración nueva que está en pantalla. Devuelve true si quedó guardada en este equipo.
    function guardarSinConexion(app, { tipo }) {
        if (app.reporteId || (app.adjuntos && app.adjuntos.length)) return false; // ediciones y adjuntos requieren conexión
        const nombre = document.getElementById('nombre')?.value.trim() || '';
        const apellido = document.getElementById('apellido')?.value.trim() || '';
        const cedula = document.getElementById('cc')?.value.trim() || '';
        if (!cedula) return false;
        const correo = sessionStorage.getItem('userEmail') || null;
        const atendidoPor = document.getElementById('atendidoPor')?.value?.trim() || null;
        const ahora = new Date().toISOString();
        const datos = app.collectFormData();
        return sinConexion.encolar({
            cedula, nombre, apellido, atendido_por: atendidoPor, modificado_por: correo, creado_por: correo, tipo_reporte: tipo,
            reporte_json: { ...datos, atendidoPor, atendido_por: atendidoPor, modificado_por: correo, creado_por: correo },
            fecha_creacion: ahora, fecha_modificacion: ahora
        });
    }

    window.Kinetiq = {
        sinConexion,
        guardarSinConexion,
        PROFESIONALES,
        MAX_ADJUNTO_MB,
        MAX_CARGA_MB,
        todosLosProfesionales,
        escapeHtml,
        sanitizeSearch,
        normalizarDias,
        descargarArchivo,
        descargarRespaldoJSON,
        normalizar,
        zonasDolor,
        tipoConsultaSinZona,
        evaDe,
        clasificarDeporte,
        motivoPelvico,
        especialidadQueRemite,
        textoAMayusculas,
        revisarPacienteExistente,
        fechaValoracion,
        fechaCorta,
        ordenarValoraciones,
        abrirValoracion,
        marcarEdicion,
        soltarEdicion,
        verificarCedulaAntesDeGuardar,
        verificarConcurrencia,
        anotarModificacion,
        limpiarAdjuntosQuitados,
        confirmarLimpiar,
        ui,
        formularioTieneDatos,
        botonesValoraciones,
        initBorrador,
        descartarBorrador,
        PREFIJO_BORRADOR,
        pdf
    };

    function initUI() {
        poblarProfesionales();
        poblarSelectsDias();
        initBotonesOpciones();
        initEscalaDolor();
        initProgresoFormulario();
        initGuiado();
        initMayusculas();
        sinConexion.iniciar();
        // En los formularios, dejar listo el logo liviano para el PDF
        if (document.getElementById('reportForm')) pdf.cargarLogo();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initUI);
    } else {
        initUI();
    }
})();
