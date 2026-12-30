const {
    SlashCommandBuilder,
    AttachmentBuilder
} = require('discord.js');
const { getSupabase } = require('../src/services/supabase');
const { createProfileImage } = require('../src/utils/profileImage');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('profile')
        .setDescription('Affiche ton profil compétitif.'),

    async execute(interaction) {
        await interaction.deferReply();

        const supabase = getSupabase();

        const { data: player, error: playerError } = await supabase
            .from('players')
            .select('id, playfab_id, username')
            .eq('discord_id', interaction.user.id)
            .maybeSingle();

        if (playerError) throw playerError;

        if (!player) {
            await interaction.editReply({
                content: 'Aucun profil n’est encore associé à ton compte Discord.'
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
