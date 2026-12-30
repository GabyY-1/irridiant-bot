const {
    SlashCommandBuilder,
    AttachmentBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags
} = require('discord.js');
const { getSupabase } = require('../src/services/supabase');
const { createProfileImage } = require('../src/utils/profileImage');

const PAGE_SIZE = 25;

async function getPlayers() {
    const { data, error } = await getSupabase()
        .from('players')
        .select('id, playfab_id, username')
        .order('username', { ascending: true });

    if (error) throw error;
    return data || [];
}

function buildPlayerMenu(players, page, userId) {
    const pageCount = Math.max(1, Math.ceil(players.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(0, page), pageCount - 1);
    const pagePlayers = players.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const select = new StringSelectMenuBuilder()
        .setCustomId('profile_select:' + userId)
        .setPlaceholder('Choisis un pseudo en jeu')
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(pagePlayers.map(player => ({
            label: (player.username || player.playfab_id).slice(0, 100),
            description: ('PlayFab : ' + player.playfab_id).slice(0, 100),
            value: String(player.id)
        })));

    const rows = [new ActionRowBuilder().addComponents(select)];

    if (pageCount > 1) {
        const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('profile_page:' + userId + ':' + (safePage - 1))
                .setLabel('Précédent')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage === 0),
            new ButtonBuilder()
                .setCustomId('profile_page:' + userId + ':' + (safePage + 1))
                .setLabel('Suivant')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage >= pageCount - 1)
        );
        rows.push(buttons);
    }

    return {
        content: 'Sélectionne le joueur dont tu veux consulter le profil. Page ' + (safePage + 1) + '/' + pageCount + '.',
        components: rows
    };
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
        await interaction.update({
            content: 'Ce joueur est introuvable.',
            components: []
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
            avatarURL: null,
            gameName: player.username || player.playfab_id,
            playfabId: player.playfab_id
        },
        stats: profileStats
    });

    await interaction.update({
        content: 'Profil de **' + (player.username || player.playfab_id) + '**',
        components: [],
        files: [new AttachmentBuilder(image, { name: 'profile.png' })]
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('profile')
        .setDescription('Recherche le profil d’un joueur.'),

    async execute(interaction) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const players = await getPlayers();

        if (players.length === 0) {
            await interaction.editReply('Aucun joueur n’est encore enregistré.');
            return;
        }

        await interaction.editReply(buildPlayerMenu(players, 0, interaction.user.id));
    },

    async handleComponent(interaction) {
        const [action, ownerId, pageText] = interaction.customId.split(':');
        if (interaction.user.id !== ownerId) {
            await interaction.reply({
                content: 'Ce menu appartient à une autre personne.',
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        if (action === 'profile_page') {
            const players = await getPlayers();
            await interaction.update(buildPlayerMenu(players, Number(pageText), ownerId));
            return;
        }

        if (action === 'profile_select') {
            const playerId = interaction.values[0];
            await interaction.deferUpdate();
            await showSelectedProfile({
                ...interaction,
                update: async payload => interaction.editReply(payload)
            }, playerId);
        }
    }
};
