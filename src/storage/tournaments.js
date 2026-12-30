const { getSupabase } = require('../services/supabase');

function formatTournament(row) {
    return {
        id: row.tournament_number,
        databaseId: row.id,
        guildId: row.guild_id,
        name: row.name,
        status: row.status,
        createdBy: row.created_by,
        createdAt: row.created_at,
        matches: (row.matches || []).map(match => ({
            id: match.id,
            number: match.match_number,
            fileName: match.filename,
            importedAt: match.imported_at
        }))
    };
}

function getPlacementPoints(placement) {
    if (placement === 1) return 25;
    if (placement === 2) return 20;
    if (placement === 3) return 15;
    if (placement >= 4 && placement <= 5) return 10;
    if (placement >= 6 && placement <= 10) return 5;
    if (placement >= 11 && placement <= 20) return 3;
    if (placement >= 21 && placement <= 30) return 2;
    if (placement >= 31 && placement <= 40) return 1;
    return 0;
}

async function getTournament(guildId, tournamentNumber) {
    const { data, error } = await getSupabase()
        .from('tournaments')
        .select('id, guild_id, tournament_number, name, status, created_by, created_at, matches(id, match_number, filename, imported_at)')
        .eq('guild_id', guildId)
        .eq('tournament_number', Number(tournamentNumber))
        .maybeSingle();

    if (error) throw error;
    return data ? formatTournament(data) : null;
}

async function getGuildTournaments(guildId) {
    const { data, error } = await getSupabase()
        .from('tournaments')
        .select('id, guild_id, tournament_number, name, status, created_by, created_at, matches(id, match_number, filename, imported_at)')
        .eq('guild_id', guildId)
        .order('tournament_number', { ascending: true });

    if (error) throw error;
    return (data || []).map(formatTournament);
}

async function createTournament({ guildId, name, createdBy }) {
    const supabase = getSupabase();
    const { data: latest, error: latestError } = await supabase
        .from('tournaments')
        .select('tournament_number')
        .eq('guild_id', guildId)
        .order('tournament_number', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (latestError) throw latestError;

    const nextNumber = Number(latest?.tournament_number || 0) + 1;
    const { data, error } = await supabase
        .from('tournaments')
        .insert({
            guild_id: guildId,
            tournament_number: nextNumber,
            name: name.trim(),
            created_by: createdBy
        })
        .select('id, guild_id, tournament_number, name, status, created_by, created_at')
        .single();

    if (error) throw error;
    return formatTournament(data);
}

async function addTournamentMatch(guildId, tournamentNumber, match) {
    const supabase = getSupabase();
    const tournament = await getTournament(guildId, tournamentNumber);

    if (!tournament) throw new Error('Tournoi introuvable.');
    if (tournament.status !== 'open') throw new Error('Ce tournoi est fermé.');
    if (tournament.matches.some(item => item.number === match.number)) {
        throw new Error('La partie n°' + match.number + ' est déjà enregistrée.');
    }

    const uniquePlayers = new Map();
    for (const player of match.players) {
        uniquePlayers.set(player.playfabId, player);
    }

    const playersToSave = [...uniquePlayers.values()].map(player => ({
        playfab_id: player.playfabId,
        username: player.name
    }));

    const { error: playersError } = await supabase
        .from('players')
        .upsert(playersToSave, { onConflict: 'playfab_id' });

    if (playersError) throw playersError;

    const playfabIds = playersToSave.map(player => player.playfab_id);
    const { data: savedPlayers, error: savedPlayersError } = await supabase
        .from('players')
        .select('id, playfab_id')
        .in('playfab_id', playfabIds);

    if (savedPlayersError) throw savedPlayersError;

    const playerIds = new Map(savedPlayers.map(player => [player.playfab_id, player.id]));

    const { data: savedMatch, error: matchError } = await supabase
        .from('matches')
        .insert({
            tournament_id: tournament.databaseId,
            match_number: match.number,
            filename: match.fileName
        })
        .select('id')
        .single();

    if (matchError) throw matchError;

    const results = [...uniquePlayers.values()].map(player => {
        const placementPoints = getPlacementPoints(player.placement);
        const killPoints = player.kills * 2;

        return {
            match_id: savedMatch.id,
            player_id: playerIds.get(player.playfabId),
            kills: player.kills,
            placement: player.placement,
            true_score: player.trueScore,
            placement_points: placementPoints,
            kill_points: killPoints,
            total_points: placementPoints + killPoints
        };
    });

    const { error: resultsError } = await supabase
        .from('player_match_results')
        .insert(results);

    if (resultsError) {
        await supabase.from('matches').delete().eq('id', savedMatch.id);
        throw resultsError;
    }

    return getTournament(guildId, tournamentNumber);
}

async function finishTournament(guildId, tournamentNumber) {
    const supabase = getSupabase();
    const tournament = await getTournament(guildId, tournamentNumber);

    if (!tournament) throw new Error('Tournoi introuvable.');
    if (tournament.status !== 'open') throw new Error('Ce tournoi est déjà terminé.');

    const { data: matches, error: matchesError } = await supabase
        .from('matches')
        .select('id')
        .eq('tournament_id', tournament.databaseId);

    if (matchesError) throw matchesError;
    const matchIds = (matches || []).map(match => match.id);

    if (matchIds.length === 0) {
        throw new Error('Impossible de terminer un tournoi sans partie importée.');
    }

    const { data: rows, error: resultsError } = await supabase
        .from('player_match_results')
        .select('id, player_id, kills, placement, players!inner(id, playfab_id, username)')
        .in('match_id', matchIds);

    if (resultsError) throw resultsError;

    const totals = new Map();
    for (const row of rows || []) {
        const player = Array.isArray(row.players) ? row.players[0] : row.players;
        const kills = Number(row.kills || 0);
        const placementPoints = getPlacementPoints(Number(row.placement));
        const killPoints = kills * 2;
        const totalPoints = placementPoints + killPoints;

        const { error: scoreError } = await supabase
            .from('player_match_results')
            .update({
                placement_points: placementPoints,
                kill_points: killPoints,
                total_points: totalPoints
            })
            .eq('id', row.id);

        if (scoreError) throw scoreError;
        if (!player) continue;

        const current = totals.get(row.player_id) || {
            playerId: row.player_id,
            username: player.username || player.playfab_id,
            kills: 0,
            killPoints: 0,
            placementPoints: 0,
            points: 0
        };

        current.kills += kills;
        current.killPoints += killPoints;
        current.placementPoints += placementPoints;
        current.points += totalPoints;
        totals.set(row.player_id, current);
    }

    const leaderboard = [...totals.values()].sort((a, b) =>
        b.points - a.points || b.kills - a.kills || a.username.localeCompare(b.username, 'fr')
    );

    if (leaderboard.length === 0) {
        throw new Error('Aucun participant trouvé dans les résultats importés.');
    }

    const { error: closeError } = await supabase
        .from('tournaments')
        .update({ status: 'closed' })
        .eq('id', tournament.databaseId)
        .eq('status', 'open');

    if (closeError) throw closeError;

    const winners = [leaderboard[0]];

    const { error: clearWinnersError } = await supabase
        .from('tournament_winners')
        .delete()
        .eq('tournament_id', tournament.databaseId);

    if (clearWinnersError) throw clearWinnersError;

    const { error: winnersError } = await supabase
        .from('tournament_winners')
        .insert(winners.map(player => ({
            tournament_id: tournament.databaseId,
            player_id: player.playerId
        })));

    if (winnersError) throw winnersError;

    return {
        tournament: { ...tournament, status: 'closed' },
        participantCount: leaderboard.length,
        leaderboard
    };
}

module.exports = {
    createTournament,
    getTournament,
    getGuildTournaments,
    addTournamentMatch,
    finishTournament
};
