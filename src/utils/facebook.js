// Réplica de los anuncios de /publicar en la página de Facebook.
// Solo texto (serie, capítulo, agradecimiento y "Léelo desde la web"). Sin imágenes ni links.
// Necesita FACEBOOK_PAGE_ID y FACEBOOK_PAGE_TOKEN en el .env; si faltan, no hace nada.

const GRAPH = 'https://graph.facebook.com/v21.0';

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

function texto({ serie, textoCaps, plural, acceso }) {
  return [
    `Serie: ${serie.nombre}`,
    `${plural ? 'Capítulos' : 'Capítulo'}: ${textoCaps}`,
    acceso === 'premium' ? 'Contenido premium, exclusivo y anticipado' : 'Contenido gratuito para todos',
    'Gracias al staff por su chamba',
    'Léelo desde la web de Nexus Scanlation.',
  ].join('\n');
}

// Devuelve true si se publicó. Nunca lanza error: Facebook no debe frenar /publicar.
export async function enviarFacebook(datos) {
  if (!facebookActivo()) return false;
  try {
    await graph(`/${process.env.FACEBOOK_PAGE_ID}/feed`, {
      method: 'POST',
      params: { message: texto(datos) },
    });
    console.log(`📘 Facebook: ${datos.serie.nombre} · ${datos.textoCaps} (${datos.acceso})`);
    return true;
  } catch (err) {
    console.error('❌ Facebook:', err.message);
    return false;
  }
}
