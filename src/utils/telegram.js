// Reenvía los anuncios de /publicar al canal de Telegram (mismo formato que usaban los bots anteriores).
// Necesita TELEGRAM_TOKEN y TELEGRAM_CHAT_ID en el .env; si faltan, no hace nada.

const PIE_REDES =
  '\n\n━━━━━━━━━━━━━━━\n' +
  '🌐 <b>Link de la web:</b> <a href="https://nexusscanlation.com/">nexusscanlation.com</a>\n' +
  '💬 <b>Servidor de Discord:</b> <a href="https://discord.gg/8EP5m5XtXB">discord.gg/8EP5m5XtXB</a>\n' +
  '📘 <b>Página de Facebook:</b> <a href="https://www.facebook.com/profile.php?id=61576378426204">Facebook</a>\n' +
  '📢 <b>Telegram:</b> <a href="https://t.me/nexusscanlation">t.me/nexusscanlation</a>';

const MAX_CAPTION = 1024;

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const telegramActivo = () => Boolean(process.env.TELEGRAM_TOKEN && process.env.TELEGRAM_CHAT_ID);

function texto({ serie, textoCaps, plural, acceso }, conSinopsis) {
  const caps = `${plural ? 'Capítulos' : 'Capítulo'} ${esc(textoCaps)}`;
  const leer = serie.link ? `\n📖 <a href="${esc(serie.link)}">Leer en Nexus</a>\n` : '';
  const sinopsis = conSinopsis && serie.sinopsis ? `\n<i>${esc(serie.sinopsis)}</i>\n` : '';

  if (acceso === 'premium') {
    return '⭐ <b>CAPÍTULO PREMIUM DE ' + esc(serie.nombre.toUpperCase()) + '</b>\n' +
      '📌 <b>' + caps + '</b>\n' + sinopsis + '\n' +
      '💎 <b>Contenido exclusivo y anticipado</b> para la comunidad.\n' +
      '📖 Accede antes que nadie a este capítulo premium.' + leer;
  }
  return (serie.clasificacion === '+18' ? '🔥 <b>CONTENIDO +18</b>\n\n' : '') +
    '📖 <b>' + esc(serie.nombre.toUpperCase()) + '</b>\n' +
    '📌 <b>' + caps + '</b>\n' + sinopsis + '\n' +
    '🆓 <i>¡Contenido gratuito para todos!</i>\n\n' +
    '<b>GRACIAS AL STAFF POR EL TRABAJO REALIZADO</b>' + leer;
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

// Devuelve true si se envió. Nunca lanza error: Telegram no debe frenar /publicar.
export async function enviarTelegram({ serie, textoCaps, plural, acceso, imagenUrl }) {
  if (!telegramActivo()) return false;
  const chat = process.env.TELEGRAM_CHAT_ID;
  try {
    // Con sinopsis si entra en el pie de foto; si no, sin ella
    let caption = texto({ serie, textoCaps, plural, acceso }, true) + PIE_REDES;
    if (caption.length > MAX_CAPTION) caption = texto({ serie, textoCaps, plural, acceso }, false) + PIE_REDES;

    let imagen = null;
    if (imagenUrl) {
      const res = await fetch(imagenUrl, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) imagen = new Blob([await res.arrayBuffer()], { type: res.headers.get('content-type') ?? 'image/jpeg' });
    }

    if (imagen && caption.length <= MAX_CAPTION) {
      const form = new FormData();
      form.append('chat_id', chat);
      form.append('parse_mode', 'HTML');
      form.append('caption', caption);
      form.append('photo', imagen, 'anuncio.jpg');
      await llamar('sendPhoto', form);
    } else {
      if (imagen) {
        const form = new FormData();
        form.append('chat_id', chat);
        form.append('photo', imagen, 'anuncio.jpg');
        await llamar('sendPhoto', form);
      }
      await llamar('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: caption, disable_web_page_preview: true });
    }
    console.log(`📨 Telegram: ${serie.nombre} · ${textoCaps} (${acceso})`);
    return true;
  } catch (err) {
    console.error('❌ Telegram:', err.message);
    return false;
  }
}
