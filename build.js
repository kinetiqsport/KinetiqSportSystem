const fs = require('fs');

// Variables de entorno de Vercel (todas son públicas: llegan al navegador).
//   NEON_URL            → URL del proyecto de Neon (sin usuario ni contraseña), p. ej.
//                         https://ep-xxx.c-15.us-east-1.aws.neon.tech/neondb
//   KINETIQ_FUNCION_URL → URL de la función "kinetiq" de Neon (adjuntos)
//   GOOGLE_CLIENT_ID    → (opcional, ya no lo usa la página: el login de Google lo maneja Neon Auth)
const neonUrl = process.env.NEON_URL || '';
const funcionUrl = process.env.KINETIQ_FUNCION_URL || '';
const googleClientId = process.env.GOOGLE_CLIENT_ID || '';

if (!neonUrl) console.warn('⚠️  NEON_URL no está definida: se usa la del proyecto por defecto');
if (!funcionUrl) console.warn('⚠️  KINETIQ_FUNCION_URL no está definida: se usa la del proyecto por defecto');

const content = `// Generado dinámicamente en build
window.NEON_URL = ${JSON.stringify(neonUrl)};
window.KINETIQ_FUNCION_URL = ${JSON.stringify(funcionUrl)};
window.GOOGLE_CLIENT_ID = ${JSON.stringify(googleClientId)};
`;

fs.writeFileSync('env-config.js', content, 'utf8');
console.log('✓ env-config.js generado exitosamente en build');

// En Vercel se retiran del sitio publicado los archivos internos (el código del servidor, los flujos de
// GitHub, los scripts de construcción y los datos de ejemplo). En el repositorio siguen, pero la web no
// los sirve. Solo ocurre en Vercel, nunca en el equipo local.
if (process.env.VERCEL) {
    ['neon', '.github', 'refresh-env.js', 'ejemplo-paciente.json', 'README.md', 'LICENSE', 'package-lock.json', 'muestras-pdf', '.claude']
        .forEach(ruta => {
            try { fs.rmSync(ruta, { recursive: true, force: true }); } catch (e) { console.warn('No se pudo retirar', ruta); }
        });
    console.log('✓ Archivos internos retirados del sitio publicado');
}
