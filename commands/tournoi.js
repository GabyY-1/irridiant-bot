const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createTournament, getTournament, getGuildTournaments } = require('../src/storage/tournaments');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('tournoi')
        .setDescription('Gère les tournois IRRIDIANT.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand(subcommand => subcommand
            .setName('creer')
            .setDescription('Crée un nouveau tournoi.')
            .addStringOption(option => option.setName('nom').setDescription('Nom du tournoi').setMaxLength(80).setRequired(true)))
        .addSubcommand(subcommand => subcommand
            .setName('liste')
            .setDescription('Affiche les tournois du serveur.'))
        .addSubcommand(subcommand => subcommand
            .setName('info')
            .setDescription('Affiche les informations d’un tournoi.')
            .addIntegerOption(option => option.setName('numero').setDescription('Numéro du tournoi').setMinValue(1).setRequired(true))),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({ content: 'Tu dois être administrateur pour utiliser cette commande.', flags: MessageFlags.Ephemeral });
            return;
        }

        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'creer') {
            const name = interaction.options.getString('nom', true);
            const tournament = createTournament({ guildId: interaction.guildId, name, createdBy: interaction.user.id });
            const embed = new EmbedBuilder()
                .setColor('#424242')
                .setTitle(`Tournoi n°${tournament.id} créé`)
                .setDescription(`**${tournament.name}**`)
                .addFields(
                    { name: 'Numéro', value: `#${tournament.id}`, inline: true },
                    { name: 'Parties importées', value: '0', inline: true },
                    { name: 'Statut', value: 'En cours', inline: true }
                )
                .setTimestamp();
            await interaction.reply({ embeds: [embed] });
            return;
        }

        if (subcommand === 'liste') {
            const tournaments = getGuildTournaments(interaction.guildId);
            if (tournaments.length === 0) {
                await interaction.reply({ content: 'Aucun tournoi n’a encore été créé sur ce serveur.', flags: MessageFlags.Ephemeral });
                return;
            }

            const lines = tournaments.slice().sort((a, b) => b.id - a.id)
                .map(tournament => `**#${tournament.id}** · ${tournament.name} · ${tournament.matches.length} partie(s)`);
            await interaction.reply({
                embeds: [new EmbedBuilder().setColor('#424242').setTitle('Tournois du serveur').setDescription(lines.join('\n').slice(0, 4000))],
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        if (subcommand === 'info') {
            const id = interaction.options.getInteger('numero', true);
            const tournament = getTournament(interaction.guildId, id);
            if (!tournament) {
                await interaction.reply({ content: `Le tournoi n°${id} n’existe pas sur ce serveur.`, flags: MessageFlags.Ephemeral });
                return;
            }

            const parts = tournament.matches.slice().sort((a, b) => a.number - b.number)
                .map(match => `#${match.number}`).join(', ') || 'Aucune';
            const embed = new EmbedBuilder()
                .setColor('#424242')
                .setTitle(`Tournoi n°${tournament.id}`)
                .setDescription(`**${tournament.name}**`)
                .addFields(
                    { name: 'Parties importées', value: String(tournament.matches.length), inline: true },
                    { name: 'Numéros', value: parts, inline: false }
                )
                .setTimestamp(new Date(tournament.createdAt));
            await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        }
    }
};
