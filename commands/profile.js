const {
    SlashCommandBuilder,
    AttachmentBuilder
} = require('discord.js');
const { getSupabase } = require('../src/services/supabase');
const { createProfileImage } = require('../src/utils/profileImage');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('profile')
        .setDescription('Affiche ton profil compétitif.')
        .addStringOption(option => option
            .setName('playfab_id')
            .setDescription('À renseigner une seule fois pour lier ton compte.')
            .setMinLength(16)
            .setMaxLength(16)
            .setRequired(false)),

    async execute(interaction) {
        await interaction.deferReply();

        const supabase = getSupabase();
        const playfabId = interaction.options.getString('playfab_id');

        if (playfabId) {
            if (!/^[a-f0-9]{16}$/i.test(playfabId)) {
                await interaction.editReply({
                    content: 'Le PlayFab ID doit contenir exactement 16 caractères hexadécimaux.'
                });
                return;
            }

            const { error } = await supabase
                .from('players')
                .upsert({
                    discord_id: interaction.user.id,
                    playfab_id: playfabId.toUpperCase()
                }, { onConflict: 'discord_id' });

            if (error) {
                console.error('Erreur lors de la liaison du profil :', error);
                await interaction.editReply({
                    content: 'Impossible de lier ce PlayFab ID. Il est peut-être déjà associé à un autre compte Discord.'
                });
                return;
            }
        }

        const { data: player, error: playerError } = await supabase
            .from('players')
            .select('id, playfab_id, username')
            .eq('discord_id', interaction.user.id)
            .maybeSingle();

        if (playerError) throw playerError;

        if (!player) {
            await interaction.editReply({
                content: 'Ton profil n’est pas encore lié. Utilise /profile avec le paramètre playfab_id pour le lier.'
            });
            return;
        }

        const { data: stats, error: statsError } = await supabase
            .from('player_guild_statistics')
            .select('tournaments_played, total_kills, total_points, average_kills, average_points, tournaments_won, win_percentage, rank_points, rank_average_points, rank_kills, rank_average_kills')
            .eq('guild_id', interaction.guildId)
            .eq('player_id', player.id)
            .maybeSingle();

        if (statsError) throw statsError;

        const profileStats = {
            tournamentsPlayed: Number(stats?.tournaments_played || 0),
            totalKills: Number(stats?.total_kills || 0),
            totalPoints: Number(stats?.total_points || 0),
            averageKills: Number(stats?.average_kills || 0),
            averagePoints: Number(stats?.average_points || 0),
            tournamentsWon: Number(stats?.tournaments_won || 0),
            winPercentage: Number(stats?.win_percentage || 0),
            rankPoints: stats?.rank_points || null,
            rankAveragePoints: stats?.rank_average_points || null,
            rankKills: stats?.rank_kills || null,
            rankAverageKills: stats?.rank_average_kills || null
        };

        const image = await createProfileImage({
            user: {
                avatarURL: interaction.user.displayAvatarURL({
                    extension: 'png',
                    size: 256
                }),
                gameName: player.username || player.playfab_id,
                playfabId: player.playfab_id
            },
            stats: profileStats
        });

        const attachment = new AttachmentBuilder(image, {
            name: 'profile.png'
        });

        await interaction.editReply({
            files: [attachment]
        });
    }
};
