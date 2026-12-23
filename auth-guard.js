/**
 * Kinetiq Sport — Clinical Management & Biomechanical Evaluation System
 * Copyright (c) 2026 Esteban (@esteban0903). All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is strictly prohibited.
 */

// auth-guard.js - Verificación y protección centralizada de sesión con Supabase

(function() {
    // Limpiar caché clínica antigua: antes se guardaba en localStorage y sobrevivía al cerrar el navegador
    try { localStorage.removeItem('preloadedReportes'); } catch (e) {}

    // Borradores de formularios: se borran los vencidos (más de 48 h) y los de otra persona,
    // para que no queden datos de pacientes olvidados en el navegador.
    try {
        const yo = sessionStorage.getItem('userEmail') || '';
        Object.keys(localStorage).filter(k => k.startsWith('kinetiq_borrador_')).forEach(k => {
            let b = null;
            try { b = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) {}
            const vencido = !b || !b.fecha || Date.now() - b.fecha > 48 * 3600000;
            const ajeno = b && b.usuario && yo && b.usuario !== yo;
            if (vencido || ajeno) localStorage.removeItem(k);
        });
    } catch (e) {}

    // Si estamos en modo demostración/portafolio, permitir navegación para el showcase de LinkedIn
    if (sessionStorage.getItem('demoMode') === 'true') {
        window.logout = function() {
            sessionStorage.clear();
            window.location.href = 'demo.html';
        };
        window.secureLogout = window.logout;
        return;
    }

    // 1. Verificación inmediata en sessionStorage para evitar parpadeos de UI
    const isLocalLoggedIn = sessionStorage.getItem('isLoggedIn');
    if (!isLocalLoggedIn) {
        window.location.href = 'login.html';
        return;
    }

    // 2. Verificación criptográfica con Supabase
    async function verifySupabaseSession() {
        let attempts = 0;
        while ((!window.supabaseClient || !window.supabaseClient.supabase) && attempts < 30) {
            await new Promise(resolve => setTimeout(resolve, 150));
            attempts++;
        }

        if (!window.supabaseClient || !window.supabaseClient.supabase) {
            console.warn('AuthGuard: Cliente Supabase no disponible para verificación');
            return;
        }

        try {
            // Un fallo de red no debe expulsar a nadie: se reintenta antes de cerrar la sesión
            let session = null, error = null;
            for (let intento = 0; intento < 3; intento++) {
                try {
                    ({ data: { session }, error } = await window.supabaseClient.supabase.auth.getSession());
                } catch (e) { session = null; error = e; }
                if (session) break;
                if (intento < 2) await new Promise(r => setTimeout(r, 1500));
            }
            if (!session) {
                if (navigator.onLine === false) {
                    console.warn('AuthGuard: sin conexión; no se cierra la sesión');
                    return;
                }
                console.warn('AuthGuard: Sesión inválida o expirada', error || '');
                await secureLogout();
                return;
            }

            // Escuchar cambios de estado de autenticación (ej. cierre de sesión o token revocado).
            // Aquí sólo se limpia y se sale: volver a llamar a signOut dentro de este aviso deja a
            // Supabase esperándose a sí mismo y la página se queda trabada.
            window.supabaseClient.supabase.auth.onAuthStateChange((event) => {
                if (event === 'SIGNED_OUT') {
                    setTimeout(() => salir(), 0);
                }
            });
        } catch (err) {
            console.error('AuthGuard: Error validando sesión:', err);
        }
    }

    // 3. Logout seguro: revoca sesión en Supabase y limpia almacenamiento sensible
    let cerrandoSesion = false;
    let motivoSalida = null;

    function salir(motivo) {
        const m = motivo || motivoSalida;
        sessionStorage.clear();
        localStorage.removeItem('preloadedReportes');
        localStorage.removeItem('kinetiq_ultima_actividad');
        window.location.replace(m === 'inactividad' ? 'login.html?motivo=inactividad' : 'login.html');
    }

    async function secureLogout(motivo) {
        if (cerrandoSesion) return;
        cerrandoSesion = true;
        motivoSalida = typeof motivo === 'string' ? motivo : null;
        try {
            if (window.supabaseClient?.supabase) {
                // scope 'local': cierra la sesión de este equipo sin sacar a los demás.
                // Como máximo se esperan 3 s para no dejar al usuario bloqueado si no hay red.
                await Promise.race([
                    window.supabaseClient.supabase.auth.signOut({ scope: 'local' }),
                    new Promise(resolve => setTimeout(resolve, 3000))
                ]);
            }
        } catch (e) {
            console.warn('Error al hacer signOut en Supabase:', e);
        }
        salir(motivoSalida);
    }

    // 4. Temporizador de inactividad (45 minutos) para proteger equipos y tablets compartidas
    let inactivityTimer;
    const INACTIVITY_LIMIT_MS = 45 * 60 * 1000;

    // La última actividad se comparte entre pestañas: una pestaña olvidada no cierra la sesión
    // de la que se está usando.
    const CLAVE_ACTIVIDAD = 'kinetiq_ultima_actividad';
    let ultimoRegistro = 0;
    function registrarActividad() {
        const ahora = Date.now();
        if (ahora - ultimoRegistro < 5000) return;
        ultimoRegistro = ahora;
        try { localStorage.setItem(CLAVE_ACTIVIDAD, String(ahora)); } catch (e) {}
    }
    function resetInactivityTimer() {
        clearTimeout(inactivityTimer);
        registrarActividad();
        inactivityTimer = setTimeout(revisarInactividad, INACTIVITY_LIMIT_MS);
    }
    function revisarInactividad() {
        let ultima = 0;
        try { ultima = Number(localStorage.getItem(CLAVE_ACTIVIDAD)) || 0; } catch (e) {}
        const faltan = INACTIVITY_LIMIT_MS - (Date.now() - ultima);
        if (faltan > 1000) {
            // Otra pestaña tuvo actividad: esperar lo que falte
            inactivityTimer = setTimeout(revisarInactividad, faltan);
            return;
        }
        console.warn('AuthGuard: Sesión cerrada por inactividad prolongada (45 min)');
        secureLogout('inactividad');
    }

    ['mousedown', 'keydown', 'touchstart', 'scroll'].forEach(evt => {
        window.addEventListener(evt, resetInactivityTimer, { passive: true });
    });
    resetInactivityTimer();

    // Exponer funciones globalmente
    // Cerrar sesión a propósito borra los borradores de formularios de este navegador.
    // (Si la sesión vence o se cierra por inactividad, el borrador se conserva para recuperarlo.)
    function cerrarSesionManual() {
        try {
            Object.keys(localStorage)
                .filter(k => k.startsWith('kinetiq_borrador_'))
                .forEach(k => localStorage.removeItem(k));
        } catch (e) {}
        return secureLogout();
    }
    window.logout = cerrarSesionManual;
    window.secureLogout = cerrarSesionManual;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', verifySupabaseSession);
    } else {
        verifySupabaseSession();
    }
})();

