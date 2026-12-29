import { PermissionFlagsBits } from 'discord.js';

// Rol 「 Admin 」 del servidor principal (el de ROL_ADMIN_ID es el del servidor del scan)
const ROL_ADMIN_PRINCIPAL = '910618280887218225';

// ¿Puede este usuario usar un comando con este nivel de permiso?
//  - 'admin'   → rol Admin (ROL_ADMIN_ID) o quien tenga permiso de Administrador del servidor
//  - 'miembro' → rol de miembros del scan (ROL_MIEMBROS_ID)
//  - 'subida'  → admin o rol de subida (ROL_SUBIDA_ID)
export function tienePermiso(interaction, permiso = 'admin') {
  const member = interaction.member;
  if (!member) return false;

  // member.roles puede venir como caché o como lista de IDs
  const roles = member.roles?.cache ? [...member.roles.cache.keys()] : (member.roles ?? []);
  const esAdmin = roles.includes(process.env.ROL_ADMIN_ID)
    || roles.includes(ROL_ADMIN_PRINCIPAL)
    || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);

  if (permiso === 'admin') return esAdmin;
  if (permiso === 'miembro') return roles.includes(process.env.ROL_MIEMBROS_ID);
  if (permiso === 'subida') return esAdmin || roles.includes(process.env.ROL_SUBIDA_ID);
  return false;
}
