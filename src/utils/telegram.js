// Reenvía los anuncios de /publicar al canal de Telegram.
// Los links van como botones debajo del mensaje: "Leer en Nexus" (link de la serie) y las redes.
// Necesita TELEGRAM_TOKEN y TELEGRAM_CHAT_ID en el .env; si faltan, no hace nada.

const REDES = [
  [
    { text: '🌐 Web', url: 'https://nexusscanlation.com/' },
    { text: '💬 Discord', url: 'https://discord.gg/8EP5m5XtXB' },
  ],
  [
    { text: '📘 Facebook', url: 'https://www.facebook.com/profile.php?id=61576378426204' },
    { text: '📢 Telegram', url: 'https://t.me/nexusscanlation' },
  ],
];

const MAX_CAPTION = 1024;

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const telegramActivo = () => Boolean(process.env.TELEGRAM_TOKEN && process.env.TELEGRAM_CHAT_ID);

// Botones: primero "Leer en Nexus" con el link de la serie (si tiene), después las redes
function botones(serie) {
  const filas = [];
  if (/^https?:\/\//.test(serie.link || '')) filas.push([{ text: '📖 Leer en Nexus', url: serie.link }]);
  return { inline_keyboard: [...filas, ...REDES] };
}

function texto({ serie, textoCaps, plural, acceso }, conSinopsis) {
  const caps = `${plural ? 'Capítulos' : 'Capítulo'} ${esc(textoCaps)}`;
  const sinopsis = conSinopsis && serie.sinopsis ? `\n<i>${esc(serie.sinopsis)}</i>\n` : '';

  if (acceso === 'premium') {
    return '⭐ <b>CAPÍTULO PREMIUM DE ' + esc(serie.nombre.toUpperCase()) + '</b>\n' +
      '📌 <b>' + caps + '</b>\n' + sinopsis + '\n' +
      '💎 <b>Contenido exclusivo y anticipado</b> para la comunidad.\n' +
      '📖 Accede antes que nadie a este capítulo premium.';
  }
  return (serie.clasificacion === '+18' ? '🔥 <b>CONTENIDO +18</b>\n\n' : '') +
    '📖 <b>' + esc(serie.nombre.toUpperCase()) + '</b>\n' +
    '📌 <b>' + caps + '</b>\n' + sinopsis + '\n' +
    '🆓 <i>¡Contenido gratuito para todos!</i>\n\n' +
    '<b>GRACIAS AL STAFF POR EL TRABAJO REALIZADO</b>';
}

async function llamar(metodo, cuerpo) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/${metodo}`, {
    method: 'POST',
    ...(cuerpo instanceof FormData
      ? { body: cuerpo }
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(`Telegram ${metodo}: ${json.description || res.status}`);
  return json;
}

// Texto del error con su causa de red (ej. "fetch failed (ETIMEDOUT)")
const detalle = (e) => e.message + (e.cause?.code || e.cause?.message ? ` (${e.cause.code || e.cause.message})` : '');

// Reintenta solo los cortes de red (no los errores que responde Telegram), hasta 3 veces
async function reintentar(etiqueta, fn) {
  for (let intento = 1; ; intento++) {
    try {
      return await fn();
    } catch (e) {
      const deRed = e.name === 'TimeoutError' || e.message === 'fetch failed';
      if (!deRed || intento >= 3) throw e;
      console.warn(`⚠️ Telegram (${etiqueta}): ${detalle(e)}, reintento ${intento}/2`);
      await new Promise((r) => setTimeout(r, 2000 * intento));
    }
  }
}

// Devuelve true si se envió. Nunca lanza error: Telegram no debe frenar /publicar.
export async function enviarTelegram({ serie, textoCaps, plural, acceso, imagenUrl }) {
  if (!telegramActivo()) return false;
  const chat = process.env.TELEGRAM_CHAT_ID;
  const teclado = botones(serie);
  try {
    // Con sinopsis si entra en el pie de foto; si no, sin ella
    let caption = texto({ serie, textoCaps, plural, acceso }, true);
    if (caption.length > MAX_CAPTION) caption = texto({ serie, textoCaps, plural, acceso }, false);

    // Si la imagen no se puede descargar, el anuncio sale igual (solo texto y botones)
    let imagen = null;
    if (imagenUrl) {
      try {
        imagen = await reintentar('imagen', async () => {
          const res = await fetch(imagenUrl, { signal: AbortSignal.timeout(30_000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return new Blob([await res.arrayBuffer()], { type: res.headers.get('content-type') ?? 'image/jpeg' });
        });
      } catch (e) {
        console.warn('⚠️ Telegram: no se pudo descargar la imagen, se envía sin ella:', detalle(e));
      }
    }

    if (imagen && caption.length <= MAX_CAPTION) {
      const form = new FormData();
      form.append('chat_id', chat);
      form.append('parse_mode', 'HTML');
      form.append('caption', caption);
      form.append('reply_markup', JSON.stringify(teclado));
      form.append('photo', imagen, 'anuncio.jpg');
      await reintentar('sendPhoto', () => llamar('sendPhoto', form));
    } else {
      if (imagen) {
        const form = new FormData();
        form.append('chat_id', chat);
        form.append('photo', imagen, 'anuncio.jpg');
        await reintentar('sendPhoto', () => llamar('sendPhoto', form));
      }
      await reintentar('sendMessage', () => llamar('sendMessage', {
        chat_id: chat, parse_mode: 'HTML', text: caption,
        disable_web_page_preview: true, reply_markup: teclado,
      }));
    }
    console.log(`📨 Telegram: ${serie.nombre} · ${textoCaps} (${acceso})`);
    return true;
  } catch (err) {
    console.error('❌ Telegram:', detalle(err));
    return false;
  }
}
