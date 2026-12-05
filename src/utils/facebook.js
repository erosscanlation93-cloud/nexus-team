// Réplica de los anuncios de /publicar en la página de Facebook.
// Solo publica el logo del scan + nombre de la serie, capítulo y el link de Telegram.
// Nunca usa la imagen del capítulo ni la portada (Meta no permite contenido +18).
// Necesita FACEBOOK_PAGE_ID y FACEBOOK_PAGE_TOKEN en el .env; si faltan, no hace nada.
// FACEBOOK_LOGO_URL es opcional: si no está, usa la foto de perfil de la página.

const GRAPH = 'https://graph.facebook.com/v21.0';
const TELEGRAM = 'https://t.me/nexusscanlation';

export const facebookActivo = () => Boolean(process.env.FACEBOOK_PAGE_ID && process.env.FACEBOOK_PAGE_TOKEN);

async function graph(ruta, { method = 'GET', params = {} } = {}) {
  const cuerpo = new URLSearchParams({ ...params, access_token: process.env.FACEBOOK_PAGE_TOKEN });
  const res = await fetch(GRAPH + ruta + (method === 'GET' ? '?' + cuerpo : ''), {
    method,
    ...(method !== 'GET' && { body: cuerpo }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (json.error) throw new Error(`Facebook: ${json.error.message}`);
  return json;
}

async function urlLogo() {
  if (process.env.FACEBOOK_LOGO_URL) return process.env.FACEBOOK_LOGO_URL;
  const pic = await graph(`/${process.env.FACEBOOK_PAGE_ID}/picture`, { params: { redirect: 'false', width: '960', height: '960' } });
  return pic.data.url;
}

function texto({ serie, textoCaps, plural, acceso }) {
  return `📖 ${serie.nombre}\n` +
    `📌 ${plural ? 'Capítulos' : 'Capítulo'} ${textoCaps}${acceso === 'premium' ? ' (premium)' : ''}\n\n` +
    `📢 Síguenos en Telegram y lee el capítulo aquí 👇
${TELEGRAM}`;
}

// Devuelve true si se publicó. Nunca lanza error: Facebook no debe frenar /publicar.
export async function enviarFacebook(datos) {
  if (!facebookActivo()) return false;
  try {
    await graph(`/${process.env.FACEBOOK_PAGE_ID}/photos`, {
      method: 'POST',
      params: { url: await urlLogo(), message: texto(datos), published: 'true' },
    });
    console.log(`📘 Facebook: ${datos.serie.nombre} · ${datos.textoCaps} (${datos.acceso})`);
    return true;
  } catch (err) {
    console.error('❌ Facebook:', err.message);
    return false;
  }
}
