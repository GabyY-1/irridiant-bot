const {
    SlashCommandBuilder,
    EmbedBuilder,
    PermissionFlagsBits,
    MessageFlags
} = require('discord.js');
const { createTournament } = require('../src/storage/tournaments');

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
                .setRequired(true))),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({
                content: 'Tu dois être administrateur pour utiliser cette commande.',
                flags: MessageFlags.Ephemeral
            });
            return;
        }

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
    }
};
