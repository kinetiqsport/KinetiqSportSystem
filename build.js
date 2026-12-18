const fs = require('fs');

// Variables de entorno de Vercel (todas son públicas: llegan al navegador).
//   NEON_URL            → URL del proyecto de Neon (sin usuario ni contraseña), p. ej.
//                         https://ep-xxx.c-15.us-east-1.aws.neon.tech/neondb
//   KINETIQ_FUNCION_URL → URL de la función "kinetiq" de Neon (adjuntos)
//   GOOGLE_CLIENT_ID    → Client ID de Google para el botón de inicio de sesión
const neonUrl = process.env.NEON_URL || '';
const funcionUrl = process.env.KINETIQ_FUNCION_URL || '';
const googleClientId = process.env.GOOGLE_CLIENT_ID || '';

if (!neonUrl) console.warn('⚠️  NEON_URL no está definida: se usa la del proyecto por defecto');
if (!funcionUrl) console.warn('⚠️  KINETIQ_FUNCION_URL no está definida: se usa la del proyecto por defecto');
if (!googleClientId) console.warn('⚠️  GOOGLE_CLIENT_ID no está definida: el botón de Google no funcionará');

const content = `// Generado dinámicamente en build
window.NEON_URL = ${JSON.stringify(neonUrl)};
window.KINETIQ_FUNCION_URL = ${JSON.stringify(funcionUrl)};
window.GOOGLE_CLIENT_ID = ${JSON.stringify(googleClientId)};
`;

fs.writeFileSync('env-config.js', content, 'utf8');
console.log('✓ env-config.js generado exitosamente en build');
