const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

function obtenirPointsPlacement(placement) {
    if (placement === 1) return 20;
    if (placement === 2) return 15;
    if (placement === 3) return 12;
    if (placement <= 5) return 9;
    if (placement <= 10) return 6;
    if (placement <= 20) return 3;
    if (placement <= 30) return 1;
    return 0;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('score')
        .setDescription('Calcule les points d’un joueur.')
        .addIntegerOption(option =>
            option
                .setName('placement')
                .setDescription('Placement final du joueur')
                .setMinValue(1)
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option
                .setName('kills')
                .setDescription('Nombre de kills réalisés')
                .setMinValue(0)
                .setRequired(true)
        ),

    async execute(interaction) {
        const placement = interaction.options.getInteger('placement');
        const kills = interaction.options.getInteger('kills');

        const pointsPlacement = obtenirPointsPlacement(placement);
        const pointsKills = kills * 2;
        const total = pointsPlacement + pointsKills;

        const embed = new EmbedBuilder()
            .setColor('#424242')
            .setTitle('Calcul du score')
            .addFields(
                {
                    name: 'Placement',
                    value: `#${placement} : ${pointsPlacement} pts`,
                    inline: true
                },
                {
                    name: 'Kills',
                    value: `${kills} × 2 : ${pointsKills} pts`,
                    inline: true
                },
                {
                    name: 'Score total',
                    value: `**${total} points**`,
                    inline: false
                }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }
};
