const {
    SlashCommandBuilder,
    AttachmentBuilder,
    MessageFlags
} = require('discord.js');
const { getSupabase } = require('../src/services/supabase');
const { createProfileImage } = require('../src/utils/profileImage');

async function getPlayerChoices(interaction) {
    const focused = interaction.options.getFocused().trim();
    let query = getSupabase()
        .from('players')
        .select('id, playfab_id, username')
        .order('username', { ascending: true })
        .limit(25);

    if (focused) {
        query = query.ilike('username', '%' + focused.replace(/[%_,]/g, '') + '%');
    }

    const { data, error } = await query;
    if (error) throw error;

    return (data || []).map(player => ({
        name: (player.username || player.playfab_id).slice(0, 100),
        value: String(player.id)
    }));
}

async function showSelectedProfile(interaction, playerId) {
    const supabase = getSupabase();
    const { data: player, error: playerError } = await supabase
        .from('players')
        .select('id, playfab_id, username')
        .eq('id', playerId)
        .maybeSingle();

    if (playerError) throw playerError;
    if (!player) {
        await interaction.editReply('Ce joueur est introuvable.');
        return;
    }

    const { data: stats, error: statsError } = await supabase
        .from('player_statistics')
        .select('tournaments_played, total_kills, total_points, average_kills, average_points, tournaments_won, win_percentage, rank_points, rank_average_points, rank_kills, rank_average_kills')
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
            gameName: player.username || player.playfab_id,
            playfabId: player.playfab_id
        },
        stats: profileStats
    });

    await interaction.editReply({
        content: 'Profil de **' + (player.username || player.playfab_id) + '**',
        files: [new AttachmentBuilder(image, { name: 'profile.png' })]
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('profile')
        .setDescription('Affiche le profil d’un joueur.')
        .addStringOption(option =>
            option
                .setName('joueur')
                .setDescription('Le joueur dont tu veux consulter le profil.')
                .setRequired(true)
                .setAutocomplete(true)
        ),

    async autocomplete(interaction) {
        const choices = await getPlayerChoices(interaction);
        await interaction.respond(choices);
    },

    async execute(interaction) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const playerId = interaction.options.getString('joueur', true);
        await showSelectedProfile(interaction, playerId);
    }
};
