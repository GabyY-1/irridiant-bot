const sharp = require('sharp');

function escapeXml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function formatNumber(value, decimals = 0) {
    return new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    }).format(Number(value) || 0);
}

function rankLabel(value) {
    return value ? '#' + formatNumber(value) : '—';
}

async function getAvatarData(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) return null;

        const buffer = Buffer.from(await response.arrayBuffer());
        return 'data:image/png;base64,' + buffer.toString('base64');
    } catch {
        return null;
    }
}

async function createProfileImage({ user, stats }) {
    const avatar = await getAvatarData(user.avatarURL);
    const gameName = escapeXml(user.gameName || user.playfabId || 'Joueur');
    const initials = escapeXml(
        (user.gameName || user.playfabId || 'IR')
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part[0] || '')
            .join('')
            .toUpperCase()
    );

    const totalPoints = formatNumber(stats.totalPoints);
    const totalKills = formatNumber(stats.totalKills);
    const tournamentsPlayed = formatNumber(stats.tournamentsPlayed);
    const averageKills = formatNumber(stats.averageKills, 1);
    const averagePoints = formatNumber(stats.averagePoints, 1);

    const winPercentage = Math.max(0, Math.min(100, Number(stats.winPercentage) || 0));
    const wins = formatNumber(stats.tournamentsWon);
    const barWidth = 870 * winPercentage / 100;
    const barLabelX = 200 + Math.max(0, barWidth / 2);
    const avatarElement = avatar
        ? '<image href="' + avatar + '" x="48" y="40" width="160" height="160" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)"/>'
        : '<text x="128" y="143" text-anchor="middle" font-size="64" font-weight="800">' + initials + '</text>';

    const svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720" font-family="Arial, sans-serif" fill="#fff">',
        '<defs><clipPath id="avatarClip"><rect x="48" y="40" width="160" height="160" rx="20"/></clipPath></defs>',
        '<rect width="1280" height="720" rx="24" fill="#000"/>',
        '<rect x="48" y="40" width="160" height="160" rx="20" fill="#292929"/>',
        avatarElement,
        '<text x="240" y="130" font-size="62" font-weight="800">' + gameName + '</text>',
        '<rect x="48" y="232" width="1184" height="3" fill="#fff"/>',
        '<text x="48" y="288" font-size="26" font-weight="700">Statistiques</text>',
        '<text x="680" y="288" font-size="26" font-weight="700">Classement serveur</text>',
        '<rect x="640" y="260" width="1" height="340" fill="#555"/>',
        '<g font-size="25">',
        '<text x="48" y="345">Points totaux</text>',
        '<text x="48" y="405">Kills totaux</text>',
        '<text x="48" y="465">Tournois joués</text>',
        '<text x="48" y="525">Kills par tournoi (moy.)</text>',
        '<text x="48" y="585">Points par tournoi (moy.)</text>',
        '<text x="680" y="345">Points</text>',
        '<text x="680" y="405">Points par tournoi (moy.)</text>',
        '<text x="680" y="465">Kills totaux</text>',
        '<text x="680" y="525">Kills par tournoi (moy.)</text>',
        '</g>',
        '<g font-size="34" font-weight="800" text-anchor="end">',
        '<text x="600" y="348">' + totalPoints + '</text>',
        '<text x="600" y="408">' + totalKills + '</text>',
        '<text x="600" y="468">' + tournamentsPlayed + '</text>',
        '<text x="600" y="528">' + averageKills + '</text>',
        '<text x="600" y="588">' + averagePoints + '</text>',
        '<text x="1232" y="348">' + rankLabel(stats.rankPoints) + '</text>',
        '<text x="1232" y="408">' + rankLabel(stats.rankAveragePoints) + '</text>',
        '<text x="1232" y="468">' + rankLabel(stats.rankKills) + '</text>',
        '<text x="1232" y="528">' + rankLabel(stats.rankAverageKills) + '</text>',
        '</g>',
        '<g fill="#333">',
        '<rect x="48" y="365" width="552" height="1"/>',
        '<rect x="48" y="425" width="552" height="1"/>',
        '<rect x="48" y="485" width="552" height="1"/>',
        '<rect x="48" y="545" width="552" height="1"/>',
        '<rect x="680" y="365" width="552" height="1"/>',
        '<rect x="680" y="425" width="552" height="1"/>',
        '<rect x="680" y="485" width="552" height="1"/>',
        '</g>',
        '<text x="48" y="665" font-size="26">% Victoire</text>',
        '<rect x="200" y="642" width="870" height="28" rx="10" fill="none" stroke="#fff" stroke-width="2"/>',
        '<rect x="200" y="642" width="' + barWidth + '" height="28" rx="10" fill="#fff"/>',
        '<text x="' + barLabelX + '" y="663" text-anchor="middle" font-size="21" font-weight="800" fill="' + (barWidth > 0 ? '#000' : '#fff') + '">' + wins + '</text>',
        '<text x="1232" y="670" text-anchor="end" font-size="42" font-weight="800">' + formatNumber(winPercentage, 1) + ' %</text>',
        '</svg>'
    ].join('');

    return sharp(Buffer.from(svg)).png().toBuffer();
}

module.exports = { createProfileImage };
