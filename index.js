const { Client, Collection, GatewayIntentBits } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

client.commands = new Collection();

const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath)
    .filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);

    if (!command.data || !command.execute) {
        console.warn(`La commande ${file} est invalide et a été ignorée.`);
        continue;
    }

    client.commands.set(command.data.name, command);
}

client.once('ready', () => {
    console.log(`Connecté en tant que ${client.user.tag}`);
    console.log(`${client.commands.size} commande(s) chargée(s).`);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
        await command.execute(interaction, client);
    } catch (error) {
        console.error(`Erreur avec la commande /${interaction.commandName} :`, error);

        const response = {
            content: 'Une erreur est survenue lors de l’exécution de cette commande.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            await interaction.followUp(response);
        } else {
            await interaction.reply(response);
        }
    }
});

client.login(process.env.DISCORD_TOKEN);
