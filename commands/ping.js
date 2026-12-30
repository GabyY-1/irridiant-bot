const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Affiche la latence du bot.'),

    async execute(interaction, client) {
        const latence = Date.now() - interaction.createdTimestamp;
        const latenceAPI = client.ws.ping;

        const embed = new EmbedBuilder()
            .setColor('#424242')
            .setTitle('Pong !')
            .addFields(
                {
                    name: 'Latence du bot',
                    value: `${latence} ms`,
                    inline: true
                },
                {
                    name: 'Latence API',
                    value: `${latenceAPI} ms`,
                    inline: true
                }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }
};
