const {
    SlashCommandBuilder, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle,
    FileUploadBuilder, PermissionFlagsBits, MessageFlags, EmbedBuilder
} = require('discord.js');
const { getTournament, addTournamentMatch } = require('../src/storage/tournaments');
const { parseSarExport } = require('../src/utils/parseSarExport');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('import')
        .setDescription('Importe les résultats d’un tournoi.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand(subcommand => subcommand
            .setName('result')
            .setDescription('Ouvre le formulaire d’import des résultats.')
            .addIntegerOption(option => option.setName('tournoi').setDescription('Numéro du tournoi').setMinValue(1).setRequired(true))),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({ content: 'Tu dois être administrateur pour importer des résultats.', flags: MessageFlags.Ephemeral });
            return;
        }

        const tournamentId = interaction.options.getInteger('tournoi', true);
        const tournament = getTournament(interaction.guildId, tournamentId);
        if (!tournament) {
            await interaction.reply({ content: `Le tournoi n°${tournamentId} n’existe pas sur ce serveur.`, flags: MessageFlags.Ephemeral });
            return;
        }

        const modal = new ModalBuilder()
            .setCustomId(`import_result:${interaction.guildId}:${tournamentId}:${interaction.user.id}`)
            .setTitle(`Importer tournoi n°${tournamentId}`);

        const countInput = new TextInputBuilder()
            .setCustomId('nombre_parties')
            .setStyle(TextInputStyle.Short)
            .setMinLength(1)
            .setMaxLength(2)
            .setPlaceholder('Exemple : 5')
            .setRequired(true);

        const filesInput = new FileUploadBuilder()
            .setCustomId('fichiers')
            .setMinValues(1)
            .setMaxValues(10)
            .setRequired(true)
            .setFileTypes('.txt');

        modal.addLabelComponents(
            new LabelBuilder()
                .setLabel('Nombre de parties à importer')
                .setDescription('Doit correspondre au nombre de fichiers sélectionnés.')
                .setTextInputComponent(countInput),
            new LabelBuilder()
                .setLabel('Fichiers de résultats')
                .setDescription('Un fichier .txt par partie, par exemple resultats-1.txt.')
                .setFileUploadComponent(filesInput)
        );

        await interaction.showModal(modal);
    },

    async handleModal(interaction) {
        const [, guildId, tournamentIdText, userId] = interaction.customId.split(':');
        if (interaction.user.id !== userId || interaction.guildId !== guildId) {
            await interaction.reply({ content: 'Ce formulaire ne correspond pas à ton interaction.', flags: MessageFlags.Ephemeral });
            return;
        }

        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({ content: 'Tu dois être administrateur pour importer des résultats.', flags: MessageFlags.Ephemeral });
            return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const tournamentId = Number(tournamentIdText);
        const tournament = getTournament(guildId, tournamentId);
        if (!tournament) {
            await interaction.editReply(`Le tournoi n°${tournamentId} n’existe plus.`);
            return;
        }

        const expectedCount = Number(interaction.fields.getTextInputValue('nombre_parties'));
        const attachments = interaction.fields.getUploadedFiles('fichiers', true);
        if (!Number.isInteger(expectedCount) || expectedCount < 1 || expectedCount > 10) {
            await interaction.editReply('Le nombre de parties doit être compris entre 1 et 10 par import.');
            return;
        }
        if (attachments.size !== expectedCount) {
            await interaction.editReply(`Tu as indiqué ${expectedCount} partie(s), mais tu as envoyé ${attachments.size} fichier(s).`);
            return;
        }

        const parsedMatches = [];
        const seenNumbers = new Set();

        for (const attachment of attachments.values()) {
            if (!attachment.name.toLowerCase().endsWith('.txt')) {
                await interaction.editReply(`Le fichier ${attachment.name} n’est pas un fichier .txt.`);
                return;
            }

            const numberMatch = attachment.name.match(/(\d+)\.txt$/i);
            if (!numberMatch) {
                await interaction.editReply(`Le nom ${attachment.name} doit se terminer par un numéro, par exemple resultats-1.txt.`);
                return;
            }

            const partNumber = Number(numberMatch[1]);
            if (partNumber < 1 || seenNumbers.has(partNumber)) {
                await interaction.editReply(`Le numéro de partie ${partNumber} est invalide ou présent plusieurs fois.`);
                return;
            }
            if (tournament.matches.some(match => match.number === partNumber)) {
                await interaction.editReply(`La partie n°${partNumber} est déjà enregistrée dans le tournoi.`);
                return;
            }
            seenNumbers.add(partNumber);

            if (attachment.size > 2 * 1024 * 1024) {
                await interaction.editReply(`Le fichier ${attachment.name} dépasse la limite de 2 Mo.`);
                return;
            }

            const response = await fetch(attachment.url);
            if (!response.ok) {
                await interaction.editReply(`Impossible de télécharger ${attachment.name}.`);
                return;
            }

            const parsed = parseSarExport(await response.text());
            if (parsed.errors.length > 0) {
                await interaction.editReply(`Le fichier ${attachment.name} contient des lignes invalides :\n${parsed.errors.slice(0, 5).join('\n')}`);
                return;
            }
            if (parsed.players.length === 0) {
                await interaction.editReply(`Aucun joueur valide n’a été trouvé dans ${attachment.name}.`);
                return;
            }

            parsedMatches.push({ number: partNumber, fileName: attachment.name, players: parsed.players });
        }

        parsedMatches.sort((a, b) => a.number - b.number);
        for (const match of parsedMatches) {
            addTournamentMatch(guildId, tournamentId, { ...match, importedBy: interaction.user.id });
        }

        const updatedTournament = getTournament(guildId, tournamentId);
        const uniquePlayers = new Set(parsedMatches.flatMap(match => match.players.map(player => player.playfabId)));
        const embed = new EmbedBuilder()
            .setColor('#424242')
            .setTitle('Import terminé')
            .setDescription(`Résultats ajoutés au tournoi **${updatedTournament.name}** (#${tournamentId}).`)
            .addFields(
                { name: 'Fichiers importés', value: String(parsedMatches.length), inline: true },
                { name: 'Parties', value: parsedMatches.map(match => `#${match.number}`).join(', '), inline: true },
                { name: 'Joueurs enregistrés', value: String(uniquePlayers.size), inline: true }
            )
            .setFooter({ text: 'Le barème de points reste en attente de validation.' });
        await interaction.editReply({ embeds: [embed] });
    }
};
