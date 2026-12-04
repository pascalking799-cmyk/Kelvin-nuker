require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require("discord.js");

const commands = [
  new SlashCommandBuilder().setName("help").setDescription("Show KELVIN NUKER commands"),
  new SlashCommandBuilder().setName("setup").setDescription("Create a basic server layout")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName("create-channels").setDescription("Create channels in bulk")
    .addStringOption(o => o.setName("names").setDescription("Comma-separated channel names").setRequired(true))
    .addStringOption(o => o.setName("type").setDescription("Channel type").addChoices(
      {name:"Text",value:"text"},{name:"Voice",value:"voice"}).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName("create-roles").setDescription("Create roles in bulk")
    .addStringOption(o => o.setName("names").setDescription("Comma-separated role names").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
  new SlashCommandBuilder().setName("backup").setDescription("Back up server structure")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("restore").setDescription("Restore missing roles and channels from latest backup")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("lockdown").setDescription("Temporarily restrict @everyone from sending messages")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName("unlockdown").setDescription("Remove KELVIN NUKER lockdown restrictions")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName("audit").setDescription("Show recent server audit log entries")
    .setDefaultMemberPermissions(PermissionFlagsBits.ViewAuditLog)
].map(c => c.toJSON());

(async () => {
  if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) throw new Error("Set DISCORD_TOKEN and CLIENT_ID in environment variables.");
  const rest = new REST({version:"10"}).setToken(process.env.DISCORD_TOKEN);
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, {body:commands});
  console.log("Slash commands registered.");
})().catch(err => { console.error(err); process.exit(1); });
