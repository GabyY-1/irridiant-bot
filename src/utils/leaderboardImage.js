const sharp = require('sharp');

function escapeXml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function formatNumber(value) {
    return new Intl.NumberFormat('fr-FR', {
        maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

async function createLeaderboardImage({ tournamentName, leaderboard }) {
    const width = 1500;
    const rowHeight = 112;
    const firstRowY = 335;
    const height = firstRowY + leaderboard.length * rowHeight + 80;

    const elements = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" font-family="Segoe UI, Arial, sans-serif" fill="#fff">',
        '<rect width="' + width + '" height="' + height + '" fill="#000"/>',
        '<text x="50" y="105" font-size="58" font-weight="800">' + escapeXml(tournamentName) + '</text>',
        '<text x="50" y="160" font-size="26" fill="#888" letter-spacing="3">LEADERBOARD</text>',
        '<g font-size="22" fill="#999">',
        '<text x="105" y="275" text-anchor="middle">#</text>',
        '<text x="225" y="275">IGN</text>',
        '<text x="760" y="275" text-anchor="middle" font-weight="400">Total kills</text>',
        '<text x="930" y="275" text-anchor="middle">Kills pts</text>',
        '<text x="1120" y="275" text-anchor="middle">Placement pts</text>',
        '<text x="1345" y="275" text-anchor="middle">Total points</text>',
        '</g>'
    ];

    leaderboard.forEach((player, index) => {
        const y = firstRowY + index * rowHeight;
        const baseline = y + 68;
        const background = index % 2 === 0 ? '#1C1C1C' : '#292929';

        elements.push(
            '<rect x="50" y="' + y + '" width="1400" height="' + rowHeight + '" fill="' + background + '"/>',
            '<g font-size="28">',
            '<text x="105" y="' + baseline + '" text-anchor="middle" fill="#888">' + (index + 1) + '</text>',
            '<text x="225" y="' + baseline + '" font-weight="700">' + escapeXml(player.username) + '</text>',
            '<text x="760" y="' + baseline + '" text-anchor="middle">' + formatNumber(player.kills) + '</text>',
            '<text x="930" y="' + baseline + '" text-anchor="middle">' + formatNumber(player.killPoints) + '</text>',
            '<text x="1120" y="' + baseline + '" text-anchor="middle">' + formatNumber(player.placementPoints) + '</text>',
            '<text x="1345" y="' + baseline + '" text-anchor="middle" font-weight="700">' + formatNumber(player.points) + '</text>',
            '</g>'
        );
    });

    elements.push('</svg>');
    return sharp(Buffer.from(elements.join(''))).png().toBuffer();
}

module.exports = { createLeaderboardImage };
