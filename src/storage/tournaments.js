const fs = require('node:fs');
const path = require('node:path');

const dataDirectory = path.join(__dirname, '..', '..', 'data');
const dataFile = path.join(dataDirectory, 'tournaments.json');

function readData() {
    if (!fs.existsSync(dataFile)) return { nextIds: {}, tournaments: [] };

    try {
        const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        return {
            nextIds: data.nextIds || {},
            tournaments: Array.isArray(data.tournaments) ? data.tournaments : []
        };
    } catch {
        throw new Error('Le fichier data/tournaments.json est illisible ou contient un JSON invalide.');
    }
}

function writeData(data) {
    fs.mkdirSync(dataDirectory, { recursive: true });
    const temporaryFile = `${dataFile}.tmp`;
    fs.writeFileSync(temporaryFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(temporaryFile, dataFile);
}

function getTournament(guildId, tournamentId) {
    const data = readData();
    return data.tournaments.find(tournament =>
        tournament.guildId === guildId && tournament.id === Number(tournamentId)
    ) || null;
}

function getGuildTournaments(guildId) {
    return readData().tournaments.filter(tournament => tournament.guildId === guildId);
}

function createTournament({ guildId, name, createdBy }) {
    const data = readData();
    const nextId = Number(data.nextIds[guildId] || 1);
    const tournament = {
        id: nextId,
        guildId,
        name: name.trim(),
        createdBy,
        createdAt: new Date().toISOString(),
        matches: []
    };

    data.nextIds[guildId] = nextId + 1;
    data.tournaments.push(tournament);
    writeData(data);
    return tournament;
}

function addTournamentMatch(guildId, tournamentId, match) {
    const data = readData();
    const tournament = data.tournaments.find(item =>
        item.guildId === guildId && item.id === Number(tournamentId)
    );

    if (!tournament) throw new Error('Tournoi introuvable.');
    if (tournament.matches.some(item => item.number === match.number)) {
        throw new Error(`La partie n°${match.number} est déjà enregistrée.`);
    }

    tournament.matches.push({ ...match, importedAt: new Date().toISOString() });
    tournament.matches.sort((a, b) => a.number - b.number);
    writeData(data);
    return tournament;
}

module.exports = { createTournament, getTournament, getGuildTournaments, addTournamentMatch };
