const PLAYFAB_ID_PATTERN = /^[a-f0-9]{16}$/i;

function parseSarExport(content) {
    const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const players = [];
    const errors = [];

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (/^pID\s+/i.test(line)) continue;

        const match = line.match(
            /^(-?\d+)\s+(.+?)\s+([a-f0-9]{16})\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s*$/i
        );

        if (!match || !PLAYFAB_ID_PATTERN.test(match[3])) {
            errors.push(`Ligne ${index + 1} : format non reconnu.`);
            continue;
        }

        const player = {
            playerId: Number(match[1]),
            name: match[2].trim(),
            playfabId: match[3].toUpperCase(),
            squadId: Number(match[4]),
            teamId: Number(match[5]),
            kills: Number(match[6]),
            placement: Number(match[7]),
            trueScore: Number(match[8])
        };

        if (!player.name || player.kills < 0) {
            errors.push(`Ligne ${index + 1} : pseudo ou nombre de kills invalide.`);
            continue;
        }
        players.push(player);
    }

    return { players, errors };
}

module.exports = { parseSarExport };
