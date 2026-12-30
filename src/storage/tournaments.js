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

    const results = [...uniquePlayers.values()].map(player => ({
        match_id: savedMatch.id,
        player_id: playerIds.get(player.playfabId),
        kills: player.kills,
        placement: player.placement,
        true_score: player.trueScore,
        placement_points: 0,
        kill_points: 0,
        total_points: 0
    }));

    const { error: resultsError } = await supabase
        .from('player_match_results')
        .insert(results);

    if (resultsError) {
        await supabase.from('matches').delete().eq('id', savedMatch.id);
        throw resultsError;
    }

    return getTournament(guildId, tournamentNumber);
}

async function recordTournamentWinners(guildId, tournamentNumber, playfabIds, recordedBy) {
    const supabase = getSupabase();
    const tournament = await getTournament(guildId, tournamentNumber);

    if (!tournament) throw new Error('Tournoi introuvable.');
    if (tournament.status !== 'closed') {
        throw new Error('Ferme le tournoi avant d’enregistrer ses gagnants.');
    }

    const normalizedIds = [...new Set(playfabIds.map(id => id.trim().toUpperCase()).filter(Boolean))];
    if (normalizedIds.length === 0) throw new Error('Aucun PlayFab ID fourni.');

    const { data: players, error: playersError } = await supabase
        .from('players')
        .select('id, playfab_id')
        .in('playfab_id', normalizedIds);

    if (playersError) throw playersError;

    if ((players || []).length !== normalizedIds.length) {
        throw new Error('Un ou plusieurs PlayFab ID ne sont pas connus. Ils doivent apparaître dans un import de résultats.');
    }

    const { data: tournamentMatches, error: matchesError } = await supabase
        .from('matches')
        .select('id')
        .eq('tournament_id', tournament.databaseId);

    if (matchesError) throw matchesError;

    const matchIds = (tournamentMatches || []).map(match => match.id);
    if (matchIds.length === 0) {
        throw new Error('Ce tournoi ne contient aucune partie importée.');
    }

    const { data: participants, error: participantsError } = await supabase
        .from('player_match_results')
        .select('player_id')
        .in('match_id', matchIds)
        .in('player_id', players.map(player => player.id));

    if (participantsError) throw participantsError;

    const participantIds = new Set((participants || []).map(row => row.player_id));
    if (players.some(player => !participantIds.has(player.id))) {
        throw new Error('Tous les gagnants doivent avoir participé à au moins une partie de ce tournoi.');
    }

    const { error: deleteError } = await supabase
        .from('tournament_winners')
        .delete()
        .eq('tournament_id', tournament.databaseId);

    if (deleteError) throw deleteError;

    const { error } = await supabase
        .from('tournament_winners')
        .insert(players.map(player => ({
            tournament_id: tournament.databaseId,
            player_id: player.id,
            recorded_by: recordedBy
        })));

    if (error) throw error;
    return players.length;
}

async function closeTournament(guildId, tournamentNumber) {
    const { data, error } = await getSupabase()
        .from('tournaments')
        .update({ status: 'closed' })
        .eq('guild_id', guildId)
        .eq('tournament_number', Number(tournamentNumber))
        .eq('status', 'open')
        .select('id')
        .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('Tournoi introuvable ou déjà fermé.');
    return data;
}

module.exports = {
    createTournament,
    getTournament,
    getGuildTournaments,
    addTournamentMatch,
    closeTournament,
    recordTournamentWinners
};
