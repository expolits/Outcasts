import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ChannelType,
    MessageFlags,
} from 'discord.js';
import { successEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { replyUserError, ErrorTypes } from '../../utils/errorHandler.js';

const TEXT_CHANNEL_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

// Role names (lowercased, spaces/dashes removed) that get pinged alongside @here.
const ROLE_NAMES = ['chatrevive', 'chatreive'];

export default {
    data: new SlashCommandBuilder()
        .setName('chatrevive')
        .setDescription('Ping @here to revive the chat')
        .setDefaultMemberPermissions(PermissionFlagsBits.MentionEveryone)
        .setDMPermission(false),
    category: 'moderation',
    abuseProtection: { maxAttempts: 3, windowMs: 60_000 },

    async execute(interaction) {
        const deferred = await InteractionHelper.safeDefer(interaction, {
            flags: MessageFlags.Ephemeral,
        });
        if (!deferred) {
            logger.warn('Chatrevive interaction defer failed', {
                userId: interaction.user.id,
                guildId: interaction.guildId,
            });
            return;
        }

        const channel = interaction.channel;
        if (!channel || !TEXT_CHANNEL_TYPES.includes(channel.type)) {
            return replyUserError(interaction, {
                type: ErrorTypes.VALIDATION,
                message: 'Run this command in a text channel.',
            });
        }

        const memberPerms = channel.permissionsFor(interaction.member);
        const botPerms = channel.permissionsFor(interaction.guild.members.me);

        if (!memberPerms?.has(PermissionFlagsBits.MentionEveryone)) {
            return replyUserError(interaction, {
                type: ErrorTypes.PERMISSION,
                message: 'You need the Mention Everyone permission to ping @here.',
            });
        }
        if (
            !botPerms?.has(PermissionFlagsBits.SendMessages) ||
            !botPerms?.has(PermissionFlagsBits.MentionEveryone)
        ) {
            return replyUserError(interaction, {
                type: ErrorTypes.PERMISSION,
                message: `I need Send Messages and Mention Everyone in ${channel}.`,
            });
        }

        const role = interaction.guild.roles.cache.find((r) =>
            ROLE_NAMES.includes(r.name.toLowerCase().replace(/[\s_-]+/g, '')),
        );
        const roleMention = role ? ` ${role}` : '';

        const sent = await channel.send({
            content: `@here${roleMention} lets revive chat`,
            allowedMentions: { parse: ['everyone'], roles: role ? [role.id] : [] },
        });

        await InteractionHelper.safeEditReply(interaction, {
            embeds: [successEmbed('Chat Revive Sent', `Pinged @here${role ? ` and ${role}` : ''}. [Jump to message](${sent.url})`)],
            flags: MessageFlags.Ephemeral,
        });
    },
};
