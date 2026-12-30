const { REST, Routes } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const commands = [];
const commandsPath = path.join(__dirname, 'commands');

const commandFiles = fs.readdirSync(commandsPath)
    .filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);

    if (!command.data) {
        console.warn(`La commande ${file} ne contient pas de définition valide.`);
        continue;
    }

    commands.push(command.data.toJSON());
}

const requiredVariables = ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID'];
const missingVariables = requiredVariables.filter(variable => !process.env[variable]);

if (missingVariables.length > 0) {
    console.error(`Variables manquantes dans le fichier .env : ${missingVariables.join(', ')}`);
    process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

async function deployCommands() {
    try {
        console.log(`Déploiement de ${commands.length} commande(s)...`);

        // Supprime les anciennes commandes globales pour éviter les doublons obsolètes.
        await rest.put(
            Routes.applicationCommands(process.env.CLIENT_ID),
            { body: [] }
        );

        // Remplace entièrement les commandes du serveur par celles du dossier commands.
        await rest.put(
            Routes.applicationGuildCommands(
                process.env.CLIENT_ID,
                process.env.GUILD_ID
            ),
            { body: commands }
        );

        console.log('Commandes du serveur mises à jour avec succès.');
    } catch (error) {
        console.error('Impossible de déployer les commandes :', error);
        process.exitCode = 1;
    }
}

deployCommands();
