# KELVIN NUKER — Security Edition

A Discord.js v14 server administration and recovery bot.

## Included
- `/setup`: creates a small starter channel layout.
- `/create-channels`: creates up to 15 text or voice channels per command.
- `/create-roles`: creates up to 15 roles per command.
- `/backup`: saves role names and channel structure to `data/backups.json`.
- `/restore`: recreates missing roles/channels from the latest backup. It does not delete anything.
- `/lockdown` and `/unlockdown`: temporarily deny @everyone the ability to send messages in text channels.
- `/audit`: shows recent audit-log entries.
- Alerts for repeated channel deletion and role deletion.

## Requirements
- Node.js 20+
- A Discord application and bot
- A web host that supports a persistent Node.js process and persistent storage

## Discord setup
1. Create an application at https://discord.com/developers/applications
2. Open **Bot** and create/reset the bot token. Keep it private.
3. Enable the **Server Members Intent** only if you later add member-specific features; this starter does not require privileged message-content intent.
4. In **OAuth2 → URL Generator**, select `bot` and `applications.commands`.
5. Grant only the permissions needed: View Channels, Manage Channels, Manage Roles, View Audit Log, Send Messages, and Read Message History.
6. Invite it to your own server. Put the bot role below trusted administrator roles and above roles it must manage.

## Configure
Copy `.env.example` to `.env` locally, then fill in:
- `DISCORD_TOKEN`
- `CLIENT_ID`
- `GUILD_ID` (optional but recommended while testing)
- `LOG_CHANNEL_ID` (optional: channel where alerts should be posted)

Never upload `.env` or share your bot token. If it was exposed, reset it in the Developer Portal immediately.

## Run
```bash
npm install
npm run deploy
npm start
```

For a web host, add the environment variables in the host's secret/environment settings, run `npm run deploy` once, and set the start command to `npm start`. Use a persistent disk mounted to the project's `data/` directory; otherwise backups may disappear when the host restarts or redeploys.

## Important limitations
- This bot cannot bypass Discord permissions or restore access to an account/server you no longer control.
- Backups preserve basic names and selected channel settings, not every permission overwrite, webhook, message, invite, or integration.
- Review role hierarchy and permissions manually after restoring.
- Anti-nuke alerts are signals, not proof of who caused an event. Check the Discord audit log.
- Lockdown changes @everyone's Send Messages overwrite in text channels. Test in a private server first and keep an administrator recovery path.
