import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { logger } from '../utils/logger.js';

// Role names (lowercased, spaces/dashes removed) pinged alongside @here.
const ROLE_NAMES = ['chatrevive', 'chatreive'];
const CHANNEL_NAME_PART = 'lobby';

function normalize(name) {
    return name.toLowerCase().replace(/[\s_-]+/g, '');
}

export async function sendChatRevive(client) {
    for (const guild of client.guilds.cache.values()) {
        try {
            const channel = guild.channels.cache.find(
                (c) =>
                    (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) &&
                    c.name.toLowerCase().includes(CHANNEL_NAME_PART),
            );
            if (!channel) continue;

            const perms = channel.permissionsFor(guild.members.me);
            if (
                !perms?.has(PermissionFlagsBits.SendMessages) ||
                !perms?.has(PermissionFlagsBits.MentionEveryone)
            ) {
                logger.warn(`Chat revive: missing Send Messages/Mention Everyone in #${channel.name} (${guild.id})`);
                continue;
            }

            const role = guild.roles.cache.find((r) => ROLE_NAMES.includes(normalize(r.name)));
            await channel.send({
                content: `@here${role ? ` ${role}` : ''} lets revive chat`,
                allowedMentions: { parse: ['everyone'], roles: role ? [role.id] : [] },
            });
        } catch (error) {
            logger.error(`Chat revive failed in guild ${guild.id}:`, error);
        }
    }
}
