-- IRRIDIANT BOT - SCHEMA SUPABASE
-- À exécuter une seule fois dans Supabase > SQL Editor.

CREATE TABLE IF NOT EXISTS public.players (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    discord_id TEXT UNIQUE,
    playfab_id TEXT NOT NULL UNIQUE,
    username TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tournaments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    guild_id TEXT NOT NULL,
    tournament_number INTEGER NOT NULL CHECK (tournament_number > 0),
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (guild_id, tournament_number)
);

CREATE TABLE IF NOT EXISTS public.matches (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tournament_id BIGINT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
    match_number INTEGER NOT NULL CHECK (match_number > 0),
    filename TEXT NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tournament_id, match_number)
);

CREATE TABLE IF NOT EXISTS public.player_match_results (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    match_id BIGINT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
    player_id BIGINT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
    kills INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
    placement INTEGER NOT NULL DEFAULT -1,
    true_score INTEGER NOT NULL DEFAULT 0,
    placement_points INTEGER NOT NULL DEFAULT 0,
    kill_points INTEGER NOT NULL DEFAULT 0,
    total_points INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (match_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.tournament_winners (
    tournament_id BIGINT NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
    player_id BIGINT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
    recorded_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tournament_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.scoring_configs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    guild_id TEXT NOT NULL,
    name TEXT NOT NULL,
    placement_points JSONB NOT NULL DEFAULT '{}'::JSONB,
    points_per_kill INTEGER NOT NULL DEFAULT 0 CHECK (points_per_kill >= 0),
    active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (guild_id, name)
);

CREATE INDEX IF NOT EXISTS idx_players_playfab ON public.players(playfab_id);
CREATE INDEX IF NOT EXISTS idx_players_discord ON public.players(discord_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_guild ON public.tournaments(guild_id);
CREATE INDEX IF NOT EXISTS idx_matches_tournament ON public.matches(tournament_id);
CREATE INDEX IF NOT EXISTS idx_results_player ON public.player_match_results(player_id);
CREATE INDEX IF NOT EXISTS idx_results_match ON public.player_match_results(match_id);
CREATE INDEX IF NOT EXISTS idx_winners_player ON public.tournament_winners(player_id);

CREATE OR REPLACE VIEW public.player_guild_statistics
WITH (security_invoker = TRUE)
AS
WITH tournament_player_totals AS (
    SELECT
        t.guild_id,
        t.id AS tournament_id,
        p.id AS player_id,
        p.playfab_id,
        p.username,
        SUM(r.kills)::BIGINT AS tournament_kills,
        SUM(r.total_points)::BIGINT AS tournament_points
    FROM public.player_match_results r
    JOIN public.players p ON p.id = r.player_id
    JOIN public.matches m ON m.id = r.match_id
    JOIN public.tournaments t ON t.id = m.tournament_id
    GROUP BY t.guild_id, t.id, p.id, p.playfab_id, p.username
),
player_totals AS (
    SELECT
        guild_id,
        player_id,
        MAX(playfab_id) AS playfab_id,
        MAX(username) AS username,
        COUNT(*)::INTEGER AS tournaments_played,
        SUM(tournament_kills)::BIGINT AS total_kills,
        SUM(tournament_points)::BIGINT AS total_points,
        ROUND(AVG(tournament_kills)::NUMERIC, 1) AS average_kills,
        ROUND(AVG(tournament_points)::NUMERIC, 1) AS average_points
    FROM tournament_player_totals
    GROUP BY guild_id, player_id
),
player_wins AS (
    SELECT
        t.guild_id,
        w.player_id,
        COUNT(DISTINCT w.tournament_id)::INTEGER AS tournaments_won
    FROM public.tournament_winners w
    JOIN public.tournaments t ON t.id = w.tournament_id
    GROUP BY t.guild_id, w.player_id
),
ranked_players AS (
    SELECT
        pt.*,
        COALESCE(pw.tournaments_won, 0)::INTEGER AS tournaments_won,
        RANK() OVER (PARTITION BY pt.guild_id ORDER BY pt.total_points DESC) AS rank_points,
        RANK() OVER (PARTITION BY pt.guild_id ORDER BY pt.average_points DESC) AS rank_average_points,
        RANK() OVER (PARTITION BY pt.guild_id ORDER BY pt.total_kills DESC) AS rank_kills,
        RANK() OVER (PARTITION BY pt.guild_id ORDER BY pt.average_kills DESC) AS rank_average_kills
    FROM player_totals pt
    LEFT JOIN player_wins pw
        ON pw.guild_id = pt.guild_id AND pw.player_id = pt.player_id
)
SELECT
    *,
    CASE
        WHEN tournaments_played > 0
        THEN ROUND((tournaments_won * 100.0 / tournaments_played)::NUMERIC, 1)
        ELSE 0
    END AS win_percentage
FROM ranked_players;

ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_winners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scoring_configs ENABLE ROW LEVEL SECURITY;
