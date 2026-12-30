const scoring = {
    active: false,
    status: 'pending',
    killPoints: 2,
    placementPoints: [
        { from: 1, to: 1, points: 20 },
        { from: 2, to: 2, points: 15 },
        { from: 3, to: 3, points: 12 },
        { from: 4, to: 5, points: 9 },
        { from: 6, to: 10, points: 6 },
        { from: 11, to: 20, points: 3 },
        { from: 21, to: 30, points: 1 },
        { from: 31, to: null, points: 0 }
    ]
};

module.exports = scoring;
