import 'dotenv/config';
import { PermissionFlagsBits, REST, Routes } from 'discord.js';
import { loadCommands } from './utils/loadCommands.js';

// Registra los comandos solo en tu servidor (aparecen al instante)
const commands = await loadCommands();
const body = [...commands.values()].map((c) => c.data.toJSON());

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

try {
  const data = await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body },
  );
  console.log(`✅ ${data.length} comando(s) registrado(s): ${data.map((c) => '/' + c.name).join(', ')}`);
} catch (err) {
  console.error('❌ No se pudieron registrar los comandos:', err);
}

// Comandos que también van en el servidor principal (los que exportan "principal").
// Allí solo los ve quien puede banear: el rol Admin sí, los lectores no.
const porServidor = new Map();
for (const c of commands.values()) {
  if (!c.principal) continue;
  const lista = porServidor.get(c.principal.servidor) ?? [];
  lista.push({ ...c.data.toJSON(), default_member_permissions: String(PermissionFlagsBits.BanMembers) });
  porServidor.set(c.principal.servidor, lista);
}
for (const [servidor, lista] of porServidor) {
  try {
    const data = await rest.put(Routes.applicationGuildCommands(process.env.CLIENT_ID, servidor), { body: lista });
    console.log(`✅ Servidor ${servidor}: ${data.map((c) => '/' + c.name).join(', ')}`);
  } catch (err) {
    console.error(`❌ No se pudieron registrar los comandos en ${servidor}:`, err);
  }
}
