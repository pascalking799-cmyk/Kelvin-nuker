require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const {
  Client, GatewayIntentBits, Partials, PermissionFlagsBits, ChannelType,
  EmbedBuilder, Events, AuditLogEvent
} = require("discord.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  partials: [Partials.GuildMember]
});

const DATA_DIR = path.join(__dirname, "data");
const BACKUP_FILE = path.join(DATA_DIR, "backups.json");
const LOCK_FILE = path.join(DATA_DIR, "lockdowns.json");
fs.mkdirSync(DATA_DIR, {recursive:true});
function readJson(file, fallback={}) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJson(file, value) { fs.writeFileSync(file, JSON.stringify(value, null, 2)); }

async function log(guild, message) {
  const id = process.env.LOG_CHANNEL_ID || process.env.ALERT_CHANNEL_ID;
  if (!id) return;
  const channel = guild.channels.cache.get(id);
  if (channel?.isTextBased()) channel.send({content:message}).catch(()=>{});
}
function isAdmin(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
}
function cleanNames(input) {
  return [...new Set(input.split(",").map(x => x.trim()).filter(Boolean))].slice(0, 15);
}
function safeName(s) {
  return s.toLowerCase().replace(/[^a-z0-9-_]/g, "-").replace(/-+/g, "-").slice(0, 90) || "new-channel";
}

client.once(Events.ClientReady, c => console.log(`KELVIN NUKER online as ${c.user.tag}`));

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  const name = interaction.commandName;
  try {
    if (name === "help") {
      return interaction.reply({ephemeral:true, content:
        "**KELVIN NUKER commands**\n" +
        "`/setup` — create a starter layout\n" +
        "`/create-channels` — create up to 15 channels\n" +
        "`/create-roles` — create up to 15 roles\n" +
        "`/backup` — save roles and channel structure\n" +
        "`/restore` — recreate missing structure (does not delete anything)\n" +
        "`/lockdown` / `/unlockdown` — manage emergency text-channel lockdown\n" +
        "`/audit` — view recent audit entries\n\n" +
        "Sensitive commands require Discord permissions. This bot never bypasses server permissions."
      });
    }

    if (name === "setup") {
      await interaction.deferReply({ephemeral:true});
      const defaults = [
        ["announcements", "text"], ["general", "text"], ["media", "text"],
        ["voice-lounge", "voice"]
      ];
      let made = 0;
      for (const [n,t] of defaults) {
        if (interaction.guild.channels.cache.some(c => c.name === n)) continue;
        await interaction.guild.channels.create({
          name:n, type:t === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText,
          reason:"KELVIN NUKER starter layout"
        });
        made++;
      }
      return interaction.editReply(`Setup complete. Created ${made} missing channels.`);
    }

    if (name === "create-channels") {
      await interaction.deferReply({ephemeral:true});
      const names = cleanNames(interaction.options.getString("names", true));
      const type = interaction.options.getString("type", true);
      let made = 0;
      for (const raw of names) {
        const n = safeName(raw);
        if (interaction.guild.channels.cache.some(c => c.name === n)) continue;
        await interaction.guild.channels.create({
          name:n,
          type:type === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText,
          reason:`Requested by ${interaction.user.tag} via KELVIN NUKER`
        });
        made++;
      }
      return interaction.editReply(`Created ${made} channel(s). Existing names were skipped; maximum 15 per command.`);
    }

    if (name === "create-roles") {
      await interaction.deferReply({ephemeral:true});
      const names = cleanNames(interaction.options.getString("names", true));
      let made = 0;
      for (const raw of names) {
        const n = raw.slice(0, 90);
        if (interaction.guild.roles.cache.some(r => r.name.toLowerCase() === n.toLowerCase())) continue;
        await interaction.guild.roles.create({
          name:n, reason:`Requested by ${interaction.user.tag} via KELVIN NUKER`
        });
        made++;
      }
      return interaction.editReply(`Created ${made} role(s). Existing names were skipped; maximum 15 per command.`);
    }

    if (name === "backup") {
      await interaction.deferReply({ephemeral:true});
      const guild = interaction.guild;
      const data = {
        createdAt:new Date().toISOString(),
        roles:guild.roles.cache.filter(r => r.id !== guild.id && !r.managed)
          .map(r => ({name:r.name, color:r.color, hoist:r.hoist, mentionable:r.mentionable})),
        channels:guild.channels.cache.map(c => ({
          name:c.name, type:c.type, parentName:c.parent?.name || null,
          topic:c.topic || null, nsfw:!!c.nsfw, rateLimitPerUser:c.rateLimitPerUser || 0
        })).filter(c => [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement, ChannelType.GuildCategory].includes(c.type))
      };
      const all = readJson(BACKUP_FILE, {});
      all[guild.id] = data;
      writeJson(BACKUP_FILE, all);
      return interaction.editReply(`Backup saved: ${data.roles.length} roles and ${data.channels.length} channels. Keep persistent storage enabled on your host.`);
    }

    if (name === "restore") {
      await interaction.deferReply({ephemeral:true});
      const backup = readJson(BACKUP_FILE, {})[interaction.guild.id];
      if (!backup) return interaction.editReply("No backup found for this server. Run /backup first.");
      let rolesMade = 0, channelsMade = 0;
      for (const r of backup.roles || []) {
        if (interaction.guild.roles.cache.some(x => x.name === r.name)) continue;
        await interaction.guild.roles.create({
          name:r.name, color:r.color, hoist:r.hoist, mentionable:r.mentionable,
          reason:"Restore missing role from KELVIN NUKER backup"
        });
        rolesMade++;
      }
      // Restore categories first so child channels can be placed under them.
      const categoryMap = new Map();
      for (const c of backup.channels.filter(x => x.type === ChannelType.GuildCategory)) {
        let existing = interaction.guild.channels.cache.find(x => x.type === ChannelType.GuildCategory && x.name === c.name);
        if (!existing) {
          existing = await interaction.guild.channels.create({name:c.name, type:ChannelType.GuildCategory, reason:"Restore from backup"});
          channelsMade++;
        }
        categoryMap.set(c.name, existing.id);
      }
      for (const c of backup.channels.filter(x => x.type !== ChannelType.GuildCategory)) {
        if (interaction.guild.channels.cache.some(x => x.name === c.name && x.type === c.type)) continue;
        const opts = {name:c.name, type:c.type, reason:"Restore missing channel from KELVIN NUKER backup"};
        if (c.parentName && categoryMap.has(c.parentName)) opts.parent = categoryMap.get(c.parentName);
        if (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) {
          if (c.topic) opts.topic = c.topic;
          opts.nsfw = c.nsfw;
          opts.rateLimitPerUser = c.rateLimitPerUser;
        }
        await interaction.guild.channels.create(opts);
        channelsMade++;
      }
      return interaction.editReply(`Restore finished. Recreated ${rolesMade} roles and ${channelsMade} channels. Nothing was deleted; permissions and role hierarchy need manual review.`);
    }

    if (name === "lockdown" || name === "unlockdown") {
      await interaction.deferReply({ephemeral:true});
      const locks = readJson(LOCK_FILE, {});
      const guildId = interaction.guild.id;
      if (name === "lockdown") {
        const changed = [];
        for (const ch of interaction.guild.channels.cache.filter(c => c.type === ChannelType.GuildText).values()) {
          const overwrite = ch.permissionOverwrites.cache.get(interaction.guild.roles.everyone.id);
          const old = overwrite?.deny.has(PermissionFlagsBits.SendMessages) || false;
          if (!old) {
            await ch.permissionOverwrites.edit(interaction.guild.roles.everyone, {SendMessages:false}, {reason:"Emergency lockdown by KELVIN NUKER"});
            changed.push(ch.id);
          }
        }
        locks[guildId] = changed;
        writeJson(LOCK_FILE, locks);
        await log(interaction.guild, `🚨 Lockdown enabled by ${interaction.user.tag}.`);
        return interaction.editReply(`Lockdown enabled in ${changed.length} text channel(s).`);
      } else {
        const ids = locks[guildId] || [];
        let restored = 0;
        for (const id of ids) {
          const ch = interaction.guild.channels.cache.get(id);
          if (ch) {
            await ch.permissionOverwrites.edit(interaction.guild.roles.everyone, {SendMessages:null}, {reason:"Lockdown lifted by KELVIN NUKER"});
            restored++;
          }
        }
        delete locks[guildId]; writeJson(LOCK_FILE, locks);
        await log(interaction.guild, `🔓 Lockdown lifted by ${interaction.user.tag}.`);
        return interaction.editReply(`Lockdown lifted in ${restored} channel(s). Review any custom permissions afterward.`);
      }
    }

    if (name === "audit") {
      await interaction.deferReply({ephemeral:true});
      const logs = await interaction.guild.fetchAuditLogs({limit:10});
      const lines = [...logs.entries.values()].slice(0,10).map(e =>
        `• **${e.action}** — ${e.executor?.tag || "Unknown"} — <t:${Math.floor(e.createdTimestamp/1000)}:R>`
      );
      return interaction.editReply(lines.join("\n") || "No recent audit entries found.");
    }
  } catch (err) {
    console.error(err);
    const msg = "Command failed. Check the bot's role position, permissions, and hosting logs.";
    if (interaction.deferred || interaction.replied) await interaction.editReply(msg).catch(()=>{});
    else await interaction.reply({content:msg, ephemeral:true}).catch(()=>{});
  }
});

// Basic anti-nuke signal: alerts when multiple channels are deleted in a short window.
// It does not retaliate, ban users, or modify permissions automatically.
const deletionEvents = new Map();
client.on(Events.ChannelDelete, async channel => {
  const guild = channel.guild;
  const now = Date.now();
  const list = (deletionEvents.get(guild.id) || []).filter(t => now - t < 60_000);
  list.push(now);
  deletionEvents.set(guild.id, list);
  if (list.length >= 3) {
    await log(guild, `🚨 **Possible mass channel deletion detected** (${list.length} channel deletions within 60 seconds). Check Server Settings → Audit Log immediately.`);
  }
});

client.on(Events.GuildRoleDelete, async role => {
  await log(role.guild, `⚠️ Role deleted: **${role.name}**. Check the audit log if this was unexpected.`);
});

client.on(Events.GuildMemberRemove, async member => {
  // Intentionally no punitive action: member departures can be normal.
});

client.login(process.env.DISCORD_TOKEN);
