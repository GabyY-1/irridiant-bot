const {
    Client,
    Collection,
    GatewayIntentBits,
    Events,
    MessageFlags
} = require('discord.js');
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

client.once(Events.ClientReady, readyClient => {
    console.log(`Connecté en tant que ${readyClient.user.tag}`);
    console.log(`${client.commands.size} commande(s) chargée(s).`);
});

client.on(Events.InteractionCreate, async interaction => {
    try {
        if (interaction.isChatInputCommand()) {
            const command = client.commands.get(interaction.commandName);
            if (!command) return;

            await command.execute(interaction, client);
            return;
        }

        if (interaction.isModalSubmit()) {
            const importCommand = client.commands.get('import');

            if (
                importCommand
                && typeof importCommand.handleModal === 'function'
                && interaction.customId.startsWith('import_result:')
            ) {
                await importCommand.handleModal(interaction);
            }
            return;
        }

        if (interaction.isStringSelectMenu() || interaction.isButton()) {
            const profileCommand = client.commands.get('profile');

            if (
                profileCommand
                && typeof profileCommand.handleComponent === 'function'
                && interaction.customId.startsWith('profile_')
            ) {
                await profileCommand.handleComponent(interaction);
            }
        }
    } catch (error) {
        console.error('Erreur lors du traitement d’une interaction :', error);

        const response = {
            content: 'Une erreur est survenue. Vérifie les informations et réessaie.',
            flags: MessageFlags.Ephemeral
        };

        if (interaction.isRepliable()) {
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(response).catch(console.error);
            } else {
                await interaction.reply(response).catch(console.error);
            }
        }
    }
});

client.login(process.env.DISCORD_TOKEN);
