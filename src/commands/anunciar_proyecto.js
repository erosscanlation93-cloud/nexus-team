import {
  SlashCommandBuilder, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, FileUploadBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, PermissionFlagsBits, TextDisplayBuilder,
} from 'discord.js';

// Anuncia un proyecto nuevo en la comunidad. Solo publica el mensaje: no guarda nada en la base.
const CANAL = process.env.CANAL_NUEVO_PROYECTO_ID || '1585735801944277013';
const MAX_IMAGENES = 4;
const MAX_TEXTO = 3700; // Discord admite 4000 por mensaje, contando la línea de la vista previa
const MAX_BYTES = 10 * 1024 * 1024; // límite de subida de Discord sin boosts

const PERMISOS = {
  ViewChannel: 'Ver canal',
  SendMessages: 'Enviar mensajes',
  AttachFiles: 'Adjuntar archivos',
  MentionEveryone: 'Mencionar @everyone y todos los roles',
};

export const permiso = 'admin';

export const data = new SlashCommandBuilder()
  .setName('anunciar_proyecto')
  .setDescription('Anuncia un proyecto nuevo en la comunidad (con vista previa antes de publicar)');

const campo = (id, etiqueta, { estilo = TextInputStyle.Short, max, requerido = false, ejemplo }) => {
  const input = new TextInputBuilder().setCustomId(id).setStyle(estilo).setMaxLength(max).setRequired(requerido);
  if (ejemplo) input.setPlaceholder(ejemplo);
  return new LabelBuilder().setLabel(etiqueta).setTextInputComponent(input);
};

function texto({ nombre, link, estreno, sinopsis, rolLector }) {
  const titulo = `Nuevo Proyecto — ${nombre.replace(/[[\]]/g, '\\$&')}`;
  return [
    `# 📚 ${link ? `[${titulo}](${link})` : titulo}`,
    estreno && `🗓️ Fecha de estreno: ${estreno}`,
    sinopsis && `**Sinopsis**\n${sinopsis.split('\n').map((l) => `> ${l}`).join('\n')}`,
    `📢 ${rolLector ? `<@&${rolLector}> ` : ''}💬 @everyone`,
  ].filter(Boolean).join('\n\n');
}

const soloTexto = (t) => ({
  flags: MessageFlags.IsComponentsV2, components: [new TextDisplayBuilder().setContent(t)], files: [], attachments: [],
});

export async function execute(interaction) {
  // --- El canal se revisa antes de abrir el formulario, para no hacer escribir en vano ---
  const canal = await interaction.client.channels.fetch(CANAL).catch(() => null);
  if (!canal?.isSendable()) {
    return interaction.reply({
      content: `❌ No puedo entrar al canal \`${CANAL}\`. Revisa que el bot esté en ese servidor y que pueda ver el canal.`,
      flags: MessageFlags.Ephemeral,
    });
  }
  const permisos = canal.permissionsFor(interaction.client.user);
  const faltan = Object.keys(PERMISOS).filter((p) => !permisos?.has(PermissionFlagsBits[p]));
  if (faltan.length) {
    return interaction.reply({
      content: `❌ Al bot le faltan permisos en ${canal}: **${faltan.map((p) => PERMISOS[p]).join(', ')}**.`,
      flags: MessageFlags.Ephemeral,
    });
  }

  // --- Formulario ---
  const modalId = `anunciar-${interaction.id}`;
  await interaction.showModal(new ModalBuilder().setCustomId(modalId).setTitle('Anunciar proyecto nuevo').addLabelComponents(
    campo('nombre', 'Nombre de la serie', { max: 150, requerido: true }),
    campo('link', 'Link de la serie (opcional)', { max: 500, ejemplo: 'https://nexusscanlation.com/...' }),
    campo('estreno', 'Fecha de estreno (opcional)', { max: 100, ejemplo: 'Martes 22 de diciembre' }),
    campo('sinopsis', 'Sinopsis (opcional)', { estilo: TextInputStyle.Paragraph, max: 2500 }),
    new LabelBuilder().setLabel('Imágenes (opcional)').setDescription(`Hasta ${MAX_IMAGENES}, de 10 MB como máximo cada una`)
      .setFileUploadComponent(new FileUploadBuilder().setCustomId('imagenes')
        .setRequired(false).setMinValues(0).setMaxValues(MAX_IMAGENES)),
  ));

  let form;
  try {
    form = await interaction.awaitModalSubmit({ filter: (i) => i.customId === modalId, time: 15 * 60_000 });
  } catch {
    return; // cerró el formulario o pasó el tiempo
  }
  await form.deferReply({ flags: MessageFlags.Ephemeral });

  const valor = (id) => form.fields.getTextInputValue(id)?.trim() || null;
  const nombre = valor('nombre');
  const link = valor('link');
  if (!nombre) return form.editReply('❌ Falta el nombre de la serie. No se publicó nada.');
  if (link && !/^https?:\/\/[^\s()]+$/i.test(link)) {
    return form.editReply('❌ El link no es válido (debe empezar con `https://`). No se publicó nada.');
  }

  const rolLector = canal.guild.roles.cache.has(process.env.ROL_LECTOR_ID) ? process.env.ROL_LECTOR_ID : null;
  const contenido = texto({ nombre, link, estreno: valor('estreno'), sinopsis: valor('sinopsis'), rolLector });
  if (contenido.length > MAX_TEXTO) {
    return form.editReply(`❌ El texto es demasiado largo (${contenido.length} de ${MAX_TEXTO} caracteres). Acorta la sinopsis. No se publicó nada.`);
  }

  const imagenes = [...(form.fields.getUploadedFiles('imagenes')?.values() ?? [])];
  const mala = imagenes.find((a) => !a.contentType?.startsWith('image/') || a.size > MAX_BYTES);
  if (mala) return form.editReply(`❌ **${mala.name}** no es una imagen o pesa más de 10 MB. No se publicó nada.`);

  // Se adjuntan al mensaje (Discord guarda su copia); no pasan por Supabase
  const files = [];
  for (const [i, a] of imagenes.entries()) {
    const res = await fetch(a.url, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (!res?.ok) return form.editReply(`❌ No pude descargar **${a.name}**. No se publicó nada, vuelve a intentarlo.`);
    const ext = a.contentType.split('/')[1].split(/[;+]/)[0].replace('jpeg', 'jpg');
    files.push({ attachment: Buffer.from(await res.arrayBuffer()), name: `proyecto-${i + 1}.${ext}` });
  }

  const anuncio = [
    new TextDisplayBuilder().setContent(contenido),
    ...(files.length ? [new MediaGalleryBuilder().addItems(
      ...files.map((f) => new MediaGalleryItemBuilder().setURL(`attachment://${f.name}`)),
    )] : []),
  ];

  // --- Vista previa (solo la ve quien usa el comando y no menciona a nadie) ---
  const vista = await form.editReply({
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
    files,
    components: [
      new TextDisplayBuilder().setContent(`👀 **Vista previa.** Se publicará en ${canal} (${canal.guild.name}) y avisará a todos.`),
      ...anuncio,
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('publicar').setLabel('Publicar').setEmoji('📢').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('cancelar').setLabel('Cancelar').setStyle(ButtonStyle.Secondary),
      ),
    ],
  });

  let clic;
  try {
    clic = await vista.awaitMessageComponent({
      componentType: ComponentType.Button, filter: (i) => i.user.id === interaction.user.id, time: 10 * 60_000,
    });
  } catch {
    return form.editReply(soloTexto('⌛ Se acabó el tiempo. No se publicó nada.'));
  }
  await clic.deferUpdate();
  if (clic.customId === 'cancelar') return clic.editReply(soloTexto('Cancelado. No se publicó nada.'));

  // --- Publicar ---
  try {
    const mensaje = await canal.send({
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: ['everyone'], roles: rolLector ? [rolLector] : [] },
      files,
      components: anuncio,
    });
    await clic.editReply(soloTexto(`✅ **${nombre}** anunciado: ${mensaje.url}`));
  } catch (err) {
    console.error('❌ /anunciar_proyecto:', err);
    await clic.editReply(soloTexto(`❌ No se pudo publicar el anuncio.\n\`${err.message}\``));
  }
}
