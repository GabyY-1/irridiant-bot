const {
    SlashCommandBuilder,
    EmbedBuilder,
    PermissionFlagsBits,
    MessageFlags,
    ChannelType
} = require('discord.js');
const {
    createTournament,
    finishTournament
} = require('../src/storage/tournaments');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('tournoi')
        .setDescription('Gère les tournois IRRIDIANT.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand(subcommand => subcommand
            .setName('creer')
            .setDescription('Crée un nouveau tournoi.')
            .addStringOption(option => option
                .setName('nom')
                .setDescription('Nom du tournoi')
                .setMaxLength(80)
                .setRequired(true)))
        .addSubcommand(subcommand => subcommand
            .setName('finir')
            .setDescription('Termine le tournoi et publie son leaderboard.')
            .addIntegerOption(option => option
                .setName('tournoi')
                .setDescription('Numéro du tournoi')
                .setMinValue(1)
                .setRequired(true))
            .addChannelOption(option => option
                .setName('salon')
                .setDescription('Salon où publier le leaderboard')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({
                content: 'Tu dois être administrateur pour utiliser cette commande.',
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'creer') {
            const name = interaction.options.getString('nom', true);
            const tournament = await createTournament({
                guildId: interaction.guildId,
                name,
                createdBy: interaction.user.id
            });

            const embed = new EmbedBuilder()
                .setColor('#424242')
                .setTitle('Tournoi n°' + tournament.id + ' créé')
                .setDescription('**' + tournament.name + '**')
                .addFields(
                    { name: 'Numéro', value: '#' + tournament.id, inline: true },
                    { name: 'Parties importées', value: '0', inline: true },
                    { name: 'Statut', value: 'En cours', inline: true }
                )
                .setTimestamp();

            await interaction.reply({ embeds: [embed] });
            return;
        }

        if (subcommand === 'finir') {
            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const tournamentNumber = interaction.options.getInteger('tournoi', true);
            const channel = interaction.options.getChannel('salon', true);
            const result = await finishTournament(interaction.guildId, tournamentNumber);
            const pageSize = 25;

            for (let offset = 0; offset < result.leaderboard.length; offset += pageSize) {
                const page = result.leaderboard.slice(offset, offset + pageSize);
                const lines = page.map((player, index) => {
                    const rank = offset + index + 1;
                    return '**' + rank + '.** ' + player.username + ' · ' + player.points + ' pts';
                });

                const embed = new EmbedBuilder()
                    .setColor('#424242')
                    .setTitle(result.tournament.name)
                    .setDescription(lines.join('\n'))
                    .setTimestamp();

                if (offset === 0) {
                    embed.addFields({
                        name: 'Participants',
                        value: String(result.participantCount),
                        inline: true
                    });
                    embed.setFooter({ text: 'Leaderboard final IRRIDIANT' });
                } else {
                    embed.setFooter({ text: 'Suite du leaderboard' });
                }

                await channel.send({ embeds: [embed] });
            }

            await interaction.editReply('Le tournoi **' + result.tournament.name + '** est terminé. Le leaderboard a été publié dans ' + channel.toString() + '.');
        }
    }
};
