const mongoose = require("mongoose");

const matchSubSchema = new mongoose.Schema({
    idEvent: String,
    dateEvent: String,
    strLeague: String,
    strHomeTeam: String,
    strAwayTeam: String,
    intHomeScore: String,
    intAwayScore: String,
    idHomeTeam: String,
    idAwayTeam: String
}, { _id: false });

const teamSchema = new mongoose.Schema({
    apiTeamId: { type: String, required: true },
    name: { type: String, required: true },
    sport: { type: String, default: "Soccer" },
    league: String,
    league2: String,
    league3: String,
    idLeague: String,
    idLeague2: String,
    idLeague3: String,
    stadium: String,
    stadiumCapacity: String,
    formedYear: String,
    country: String,
    badge: String,
    banner: String,
    jersey: String,
    description: String,
    priority: { type: String, default: "Title Contender" },
    tacticalTag: { type: String, default: "High-Scoring Attack" },
    userNote: String,
    matches: [matchSubSchema],
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Team", teamSchema);