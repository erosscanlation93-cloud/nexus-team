import { SlashCommandBuilder, EmbedBuilder, MessageFlags } from 'discord.js';
import { serieDelCanal } from '../utils/series.js';
import { obtenerRegistros } from '../utils/registros.js';
import { formatearCapitulos } from '../utils/capitulos.js';
import { calcularAvance, ROLES_AVANCE } from '../utils/avance.js';

export const permiso = 'admin';

export const data = new SlashCommandBuilder()
  .setName('status')
  .setDescription('Muestra en qué capítulo van TL, CL y TP y qué falta por hacer (usar en el canal de la serie)');

const lista = (caps) => {
  const t = formatearCapitulos(caps);
  return t.length > 250 ? `${t.slice(0, 250)}…` : t;
};

export async function execute(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral }); // solo lo ve quien lo usa

  const serie = await serieDelCanal(interaction.channel);
  if (!serie) return interaction.editReply('❌ Usa este comando dentro del canal de una serie.');

  const avance = calcularAvance(await obtenerRegistros({ serieId: serie.id }));
  if (!avance) return interaction.editReply(`ℹ️ **${serie.nombre}** todavía no tiene trabajos registrados.`);
  const { va, pendientes } = avance;

  const falta = ROLES_AVANCE.filter((rol) => pendientes[rol].caps.length).map((rol) => {
    const { caps, desde } = pendientes[rol];
    return `**${rol}:** ${lista(caps)}${desde ? `, desde <t:${Math.floor(desde / 1000)}:R>` : ''}`;
  });

  await interaction.editReply({
    embeds: [new EmbedBuilder()
      .setColor(falta.length ? 0xf59e0b : 0x22c55e)
      .setTitle(`📊 ${serie.nombre}`)
      .setDescription(ROLES_AVANCE.map((rol) => `**${rol}:** ${va[rol] === null ? 'sin registros' : `va en el **${va[rol]}**`}`).join('\n'))
      .addFields({ name: '⏳ Falta por hacer', value: falta.join('\n') || '✅ Nada, está al día' })],
  });
}
