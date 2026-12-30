const PLAYFAB_TIMEOUT_MS = 8000;

async function getSteamAvatar(steamId) {
    if (!steamId) return null;

    try {
        const response = await fetch(
            'https://steamcommunity.com/profiles/' + encodeURIComponent(steamId) + '?xml=1',
            { signal: AbortSignal.timeout(PLAYFAB_TIMEOUT_MS) }
        );

        if (!response.ok) return null;

        const xml = await response.text();
        const match = xml.match(/<avatarFull>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/avatarFull>/i);
        if (!match) return null;

        const avatarUrl = match[1].trim();
        return avatarUrl.startsWith('https://') ? avatarUrl : null;
    } catch {
        return null;
    }
}

async function getPlayFabAvatar(playFabId) {
    const titleId = process.env.PLAYFAB_TITLE_ID;
    const secretKey = process.env.PLAYFAB_SECRET_KEY;

    if (!titleId || !secretKey || !playFabId) {
        return null;
    }

    try {
        const response = await fetch(
            'https://' + encodeURIComponent(titleId) + '.playfabapi.com/Server/GetUserAccountInfo',
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-SecretKey': secretKey
                },
                body: JSON.stringify({ PlayFabId: playFabId }),
                signal: AbortSignal.timeout(PLAYFAB_TIMEOUT_MS)
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            console.warn('PlayFab : impossible de récupérer le compte du joueur.', response.status, errorText);
            return null;
        }

        const result = await response.json();
        const userInfo = result.data?.UserInfo
            || result.data?.InfoResultPayload?.UserInfo
            || {};

        const steamId = userInfo.SteamInfo?.SteamId
            || userInfo.SteamInfo?.SteamID
            || userInfo.SteamId
            || userInfo.SteamID;

        const steamAvatar = await getSteamAvatar(steamId);
        if (steamAvatar) return steamAvatar;

        const playFabAvatar = userInfo.TitleInfo?.AvatarUrl
            || userInfo.TitleInfo?.AvatarURL;

        return typeof playFabAvatar === 'string' && playFabAvatar.startsWith('https://')
            ? playFabAvatar
            : null;
    } catch (error) {
        console.warn('PlayFab : récupération de l’avatar impossible.', error.message);
        return null;
    }
}

module.exports = { getPlayFabAvatar };
