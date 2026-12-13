import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { successEmbed } from '../../utils/embeds.js';
import { logModerationAction } from '../../utils/moderation.js';
import { logger } from '../../utils/logger.js';
import { WarningService } from '../../services/moderation/warningService.js';
import { ModerationService } from '../../services/moderation/moderationService.js';
import { TitanBotError, ErrorTypes } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

export default {
    data: new SlashCommandBuilder()
        .setName("unwarn")
        .setDescription("Remove a warning from a user")
        .addUserOption((o) =>
            o
                .setName("target")
                .setRequired(true)
                .setDescription("User to remove a warning from"),
        )
        .addIntegerOption((o) =>
            o
                .setName("number")
                .setMinValue(1)
                .setDescription("Warning number as shown in /warnings (default: the latest)"),
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
    category: "moderation",

    async execute(interaction, config, client) {
        const deferSuccess = await InteractionHelper.safeDefer(interaction);
        if (!deferSuccess) {
            logger.warn(`Unwarn interaction defer failed`, {
                userId: interaction.user.id,
                guildId: interaction.guildId,
                commandName: 'unwarn'
            });
            return;
        }

        const target = interaction.options.getUser("target");
        const number = interaction.options.getInteger("number");
        const moderator = interaction.user;
        const guildId = interaction.guildId;

        if (!target) {
            throw new TitanBotError(
                'Missing target user',
                ErrorTypes.USER_INPUT,
                'You must specify a user.',
                { subtype: 'invalid_user' },
            );
        }

        const member = interaction.options.getMember("target");
        if (member) {
            ModerationService.assertModerationHierarchy(interaction.member, member, 'unwarn');
        }

        const warnings = await WarningService.getWarnings(guildId, target.id);
        if (warnings.length === 0) {
            throw new TitanBotError(
                'No warnings',
                ErrorTypes.USER_INPUT,
                `${target.tag} has no warnings to remove.`,
            );
        }

        const index = number ? number - 1 : warnings.length - 1;
        const warning = warnings[index];
        if (!warning) {
            throw new TitanBotError(
                'Warning number out of range',
                ErrorTypes.USER_INPUT,
                `${target.tag} only has ${warnings.length} warning(s). Use /warnings to see their numbers.`,
            );
        }

        await WarningService.removeWarning(guildId, target.id, warning.id);

        await logModerationAction({
            client,
            guild: interaction.guild,
            event: {
                action: "Warning Removed",
                target: `${target.tag} (${target.id})`,
                executor: `${moderator.tag} (${moderator.id})`,
                reason: warning.reason,
                metadata: {
                    userId: target.id,
                    moderatorId: moderator.id,
                    warningId: warning.id,
                    remainingWarns: warnings.length - 1
                }
            }
        });

        await InteractionHelper.safeEditReply(interaction, {
            embeds: [
                successEmbed(
                    `✅ **Removed warning** from ${target.tag}`,
                    `**Warning:** ${warning.reason}\n**Remaining Warns:** ${warnings.length - 1}`,
                ),
            ],
        });
    }
};
