const express = require("express");
const router = express.Router();
const Team = require("../models/Team");

const API_KEY = process.env.SPORTS_API_KEY || "123";

// Cache mémoire uniquement pour les réponses NON VIDES
const apiCache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchSafeJson(url) {
    const cached = apiCache.get(url);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.data;
    }

    await sleep(250);
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const rawText = await resp.text();

    let data;
    try {
        data = JSON.parse(rawText);
    } catch {
        throw new Error(`RATE_LIMIT: ${rawText.slice(0, 60)}`);
    }

    // Ne mettre en cache QUE si la réponse contient réellement des données
    const hasData =
        (Array.isArray(data.teams) && data.teams.length > 0) ||
        (Array.isArray(data.events) && data.events.length > 0) ||
        (Array.isArray(data.results) && data.results.length > 0) ||
        (Array.isArray(data.event) && data.event.length > 0);

    if (hasData) {
        apiCache.set(url, { data, timestamp: Date.now() });
    }

    return data;
}

const SPORTS_LIST = [
    { value: "Soccer", label: "Football (Soccer)" },
    { value: "Basketball", label: "Basketball (NBA / EuroLeague)" },
    { value: "American Football", label: "American Football (NFL)" },
    { value: "Baseball", label: "Baseball (MLB)" },
    { value: "Ice Hockey", label: "Ice Hockey (NHL)" },
    { value: "Rugby", label: "Rugby" }
];

const TOP_COUNTRIES = [
    "England", "Spain", "Germany", "Italy", "France",
    "United States", "Brazil", "Argentina", "Portugal", "Netherlands",
    "Belgium", "Cameroon", "Nigeria", "Morocco", "Senegal",
    "Egypt", "Mexico", "Canada", "Japan", "South Korea",
    "Australia", "Scotland", "Turkey", "Saudi Arabia", "Switzerland"
];

const ALL_WORLD_COUNTRIES = [
    "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan",
    "Bahrain", "Bangladesh", "Belarus", "Belgium", "Benin", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Bulgaria", "Burkina Faso",
    "Cameroon", "Canada", "Cape Verde", "Chile", "China", "Colombia", "Congo", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czech Republic",
    "Denmark", "Dominican Republic", "DR Congo",
    "Ecuador", "Egypt", "El Salvador", "England", "Estonia", "Ethiopia",
    "Finland", "France",
    "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Guatemala", "Guinea",
    "Haiti", "Honduras", "Hungary",
    "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Ivory Coast",
    "Jamaica", "Japan", "Jordan",
    "Kazakhstan", "Kenya", "Kuwait",
    "Latvia", "Lebanon", "Liberia", "Libya", "Lithuania", "Luxembourg",
    "Madagascar", "Malaysia", "Mali", "Malta", "Mauritania", "Mexico", "Moldova", "Monaco", "Montenegro", "Morocco", "Mozambique",
    "Namibia", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Northern Ireland", "Norway",
    "Oman",
    "Pakistan", "Panama", "Paraguay", "Peru", "Philippines", "Poland", "Portugal",
    "Qatar",
    "Romania", "Russia", "Rwanda",
    "Saudi Arabia", "Scotland", "Senegal", "Serbia", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "South Africa", "South Korea", "Spain", "Sudan", "Sweden", "Switzerland", "Syria",
    "Tanzania", "Thailand", "Togo", "Trinidad and Tobago", "Tunisia", "Turkey",
    "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan",
    "Venezuela", "Vietnam",
    "Wales",
    "Zambia", "Zimbabwe"
];

const FALLBACK_LEAGUES_BY_SPORT = {
    "Basketball": "NBA",
    "American Football": "NFL",
    "Baseball": "MLB",
    "Ice Hockey": "NHL",
    "Rugby": "English Premiership Rugby"
};

const COMMON_ALIASES = {
    "barca": "Barcelona",
    "psg": "Paris Saint-Germain",
    "bayern": "Bayern Munich",
    "dortmund": "Borussia Dortmund",
    "bvb": "Borussia Dortmund",
    "man utd": "Manchester United",
    "man united": "Manchester United",
    "man city": "Manchester City",
    "juve": "Juventus",
    "inter": "Inter Milan",
    "spurs": "Tottenham",
    "lakers": "Los Angeles Lakers",
    "warriors": "Golden State Warriors",
    "celtics": "Boston Celtics",
    "boston celtics": "Boston Celtics",
    "bulls": "Chicago Bulls",
    "heat": "Miami Heat",
    "nets": "Brooklyn Nets",
    "knicks": "New York Knicks",
    "bucks": "Milwaukee Bucks",
    "suns": "Phoenix Suns",
    "mavs": "Dallas Mavericks",
    "nuggets": "Denver Nuggets",
    "chiefs": "Kansas City Chiefs",
    "patriots": "New England Patriots",
    "cowboys": "Dallas Cowboys",
    "eagles": "Philadelphia Eagles",
    "49ers": "San Francisco 49ers",
    "packers": "Green Bay Packers",
    "yankees": "New York Yankees",
    "dodgers": "Los Angeles Dodgers",
    "red sox": "Boston Red Sox",
    "cubs": "Chicago Cubs"
};

function normalizeText(str) {
    if (!str) return "";
    return str
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, "")
        .trim();
}

function getSimilarity(query, target) {
    const q = normalizeText(query);
    const t = normalizeText(target);
    if (!q || !t) return 0;
    if (q === t) return 1.0;
    if (t.startsWith(q) || t.includes(q)) return 0.92;
    if (q.length < 2 || t.length < 2) return 0;

    const getBigrams = (s) => {
        const set = new Set();
        for (let i = 0; i < s.length - 1; i++) {
            set.add(s.slice(i, i + 2));
        }
        return set;
    };

    const qBigrams = getBigrams(q);
    const tBigrams = getBigrams(t);
    let matches = 0;
    for (const bg of qBigrams) {
        if (tBigrams.has(bg)) matches++;
    }
    return (2 * matches) / (qBigrams.size + tBigrams.size);
}

// Bon format de saison selon le sport (NBA/NHL/Soccer = AAAA-AAAA, MLB = AAAA)
function getSeasonsForSport(sport) {
    if (sport === "Baseball") return ["2026", "2025"];
    if (sport === "American Football") return ["2026", "2025", "2026-2027"];
    return ["2026-2027", "2025-2026"];
}

// Synchronise et sauvegarde les matchs de l'équipe dans MongoDB pour qu'ils ne retombent jamais à 0
async function syncAndGetTeamMatches(team) {
    const matchesMap = new Map();

    // 1. Charger d'abord l'historique déjà sauvegardé dans MongoDB
    if (Array.isArray(team.matches)) {
        for (const m of team.matches) {
            if (m.idEvent) matchesMap.set(m.idEvent, m);
        }
    }

    const addEventIfValid = (ev) => {
        if (!ev || !ev.idEvent) return;
        if (ev.intHomeScore === null || ev.intHomeScore === "" || ev.intHomeScore === undefined) return;
        matchesMap.set(ev.idEvent, {
            idEvent: ev.idEvent,
            dateEvent: ev.dateEvent || "",
            strLeague: ev.strLeague || team.league,
            strHomeTeam: ev.strHomeTeam,
            strAwayTeam: ev.strAwayTeam,
            intHomeScore: String(ev.intHomeScore),
            intAwayScore: String(ev.intAwayScore),
            idHomeTeam: ev.idHomeTeam || "",
            idAwayTeam: ev.idAwayTeam || ""
        });
    };

    // 2. Récupérer le dernier match officiel via eventslast.php
    try {
        const lastUrl = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/eventslast.php?id=${team.apiTeamId}`;
        const lastData = await fetchSafeJson(lastUrl);
        if (lastData && Array.isArray(lastData.results)) {
            lastData.results.forEach(addEventIfValid);
        }
    } catch (e) {
        console.warn("eventslast info:", e.message);
    }

    // 3. Récupérer les matchs par nom d'équipe toutes compétitions confondues (avec underscores)
    try {
        const underscoredName = team.name.trim().replace(/\s+/g, "_");
        const searchEvUrl = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/searchevents.php?e=${encodeURIComponent(underscoredName)}`;
        const searchEvData = await fetchSafeJson(searchEvUrl);
        if (searchEvData && Array.isArray(searchEvData.event)) {
            for (const ev of searchEvData.event) {
                const sameSport = !ev.strSport || ev.strSport === team.sport;
                const involved =
                    ev.idHomeTeam === team.apiTeamId ||
                    ev.idAwayTeam === team.apiTeamId ||
                    normalizeText(ev.strHomeTeam) === normalizeText(team.name) ||
                    normalizeText(ev.strAwayTeam) === normalizeText(team.name);

                if (sameSport && involved) addEventIfValid(ev);
            }
        }
    } catch (e) {
        console.warn("searchevents info:", e.message);
    }

    // 4. Récupérer les matchs de saison sur la ligue principale
    if (team.idLeague) {
        const seasons = getSeasonsForSport(team.sport);
        for (const season of seasons) {
            try {
                const seasonUrl = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/eventsseason.php?id=${team.idLeague}&s=${season}`;
                const seasonData = await fetchSafeJson(seasonUrl);
                if (seasonData && Array.isArray(seasonData.events)) {
                    for (const ev of seasonData.events) {
                        const isThisTeam =
                            ev.idHomeTeam === team.apiTeamId ||
                            ev.idAwayTeam === team.apiTeamId ||
                            normalizeText(ev.strHomeTeam) === normalizeText(team.name) ||
                            normalizeText(ev.strAwayTeam) === normalizeText(team.name);

                        if (isThisTeam) addEventIfValid(ev);
                    }
                }
            } catch (e) {
                console.warn("eventsseason info:", e.message);
            }
        }
    }

    const sortedMatches = Array.from(matchesMap.values())
        .sort((a, b) => new Date(b.dateEvent) - new Date(a.dateEvent));

    // Sauvegarder en base si de nouveaux matchs ont été trouvés
    if (sortedMatches.length > (team.matches ? team.matches.length : 0)) {
        team.matches = sortedMatches;
        await team.save();
    }

    return sortedMatches;
}

// Calcule le bilan (Victoires, Nuls, Défaites, Points/Buts) d'une liste de matchs
function computeTeamForm(team, matches) {
    let stats = { played: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0 };
    for (const m of matches) {
        const h = parseInt(m.intHomeScore, 10);
        const a = parseInt(m.intAwayScore, 10);
        if (isNaN(h) || isNaN(a)) continue;

        const isHome = m.idHomeTeam === team.apiTeamId ||
            normalizeText(m.strHomeTeam) === normalizeText(team.name);

        stats.played++;
        if (isHome) {
            stats.scored += h;
            stats.conceded += a;
        } else {
            stats.scored += a;
            stats.conceded += h;
        }

        if (h === a) stats.draws++;
        else if ((isHome && h > a) || (!isHome && a > h)) stats.wins++;
        else stats.losses++;
    }
    return stats;
}

// 1. Page principale
router.get("/", async (req, res) => {
    const { sport, country, priority } = req.query;

    try {
        const allTeams = await Team.find().sort({ createdAt: -1 });
        const filter = {};
        if (sport && sport !== "ALL") filter.sport = sport;
        if (country && country !== "ALL") filter.country = country;
        if (priority && priority !== "ALL") filter.priority = priority;

        const teams = await Team.find(filter).sort({ createdAt: -1 });

        res.render("index", {
            teams,
            totalCount: allTeams.length,
            topCountries: TOP_COUNTRIES,
            allWorldCountries: ALL_WORLD_COUNTRIES,
            sportsList: SPORTS_LIST,
            selectedFilters: { sport: sport || "ALL", country: country || "ALL", priority: priority || "ALL" },
            searchResults: [],
            suggestions: [],
            searchMeta: { q: "", sport: "ALL", country: "" },
            message: null
        });
    } catch (err) {
        console.error(err);
        res.render("index", {
            teams: [],
            totalCount: 0,
            topCountries: TOP_COUNTRIES,
            allWorldCountries: ALL_WORLD_COUNTRIES,
            sportsList: SPORTS_LIST,
            selectedFilters: { sport: "ALL", country: "ALL", priority: "ALL" },
            searchResults: [],
            suggestions: [],
            searchMeta: { q: "", sport: "ALL", country: "" },
            message: "Error loading saved teams."
        });
    }
});

// 2. Recherche multi-sports intelligente
router.get("/search", async (req, res) => {
    const { q, sport, country } = req.query;

    try {
        const allTeams = await Team.find().sort({ createdAt: -1 });
        if (!q || q.trim().length === 0) return res.redirect("/");

        const rawQuery = q.trim();
        const normQuery = normalizeText(rawQuery);
        const resolvedQuery = COMMON_ALIASES[normQuery] || rawQuery;

        const candidateMap = new Map();
        let rateLimited = false;

        try {
            const url = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/searchteams.php?t=${encodeURIComponent(resolvedQuery)}`;
            const data = await fetchSafeJson(url);
            if (data && Array.isArray(data.teams)) {
                for (const t of data.teams) candidateMap.set(t.idTeam, t);
            }
        } catch (err) {
            console.error("Search warning:", err.message);
            rateLimited = true;
        }

        if (!rateLimited && candidateMap.size === 0 && sport && FALLBACK_LEAGUES_BY_SPORT[sport]) {
            try {
                const leagueUrl = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/search_all_teams.php?l=${encodeURIComponent(FALLBACK_LEAGUES_BY_SPORT[sport])}`;
                const leagueData = await fetchSafeJson(leagueUrl);
                if (leagueData && Array.isArray(leagueData.teams)) {
                    for (const t of leagueData.teams) candidateMap.set(t.idTeam, t);
                }
            } catch {}
        }

        const allCandidates = Array.from(candidateMap.values());

        const scored = allCandidates.map(team => {
            const scoreMain = getSimilarity(rawQuery, team.strTeam);
            const scoreResolved = getSimilarity(resolvedQuery, team.strTeam);
            const scoreAlt = getSimilarity(rawQuery, team.strTeamAlternate || "");
            const bestScore = Math.max(scoreMain, scoreResolved, scoreAlt);
            return { team, similarity: Math.round(bestScore * 100) };
        });

        const similarTeams = scored
            .filter(item => item.similarity >= 65)
            .sort((a, b) => b.similarity - a.similarity);

        const exactFiltered = similarTeams.filter(item => {
            const matchSport = !sport || sport === "ALL" || item.team.strSport === sport;
            const matchCountry = !country || country === "" ||
                (item.team.strCountry && item.team.strCountry.toLowerCase() === country.toLowerCase());
            return matchSport && matchCountry;
        });

        let searchResults = exactFiltered.slice(0, 12);
        let suggestions = [];
        let message = null;

        if (rateLimited) {
            message = "TheSportsDB free API is temporarily busy. Wait 10 seconds and click Search again.";
        } else if (searchResults.length === 0 && similarTeams.length > 0) {
            suggestions = similarTeams.slice(0, 12);
            message = `No exact match with those filters — showing close teams (~70%+ match) for "${rawQuery}":`;
        } else if (searchResults.length === 0) {
            message = `No team found for "${rawQuery}". Check the spelling or try another sport.`;
        }

        res.render("index", {
            teams: allTeams,
            totalCount: allTeams.length,
            topCountries: TOP_COUNTRIES,
            allWorldCountries: ALL_WORLD_COUNTRIES,
            sportsList: SPORTS_LIST,
            selectedFilters: { sport: "ALL", country: "ALL", priority: "ALL" },
            searchResults,
            suggestions,
            searchMeta: { q: rawQuery, sport: sport || "ALL", country: country || "" },
            message
        });
    } catch (err) {
        console.error("Search error:", err);
        res.redirect("/");
    }
});

// 3. Sauvegarder le club dans MongoDB + pré-charger ses matchs
router.post("/add", async (req, res) => {
    const {
        apiTeamId, name, sport, league, league2, league3,
        idLeague, idLeague2, idLeague3, stadium, stadiumCapacity,
        formedYear, country, badge, banner, jersey, description,
        priority, tacticalTag, userNote
    } = req.body;

    try {
        let teamDoc = await Team.findOne({ apiTeamId });
        if (teamDoc) {
            teamDoc.priority = priority || teamDoc.priority;
            teamDoc.tacticalTag = tacticalTag || teamDoc.tacticalTag;
            teamDoc.userNote = userNote || teamDoc.userNote;
            await teamDoc.save();
        } else {
            teamDoc = new Team({
                apiTeamId,
                name,
                sport: sport || "Soccer",
                league: league || "Unknown League",
                league2: league2 || "",
                league3: league3 || "",
                idLeague: idLeague || "",
                idLeague2: idLeague2 || "",
                idLeague3: idLeague3 || "",
                stadium: stadium || "Unknown Venue",
                stadiumCapacity: stadiumCapacity || "N/A",
                formedYear: formedYear || "N/A",
                country: country || "Unknown",
                badge: badge || "",
                banner: banner || "",
                jersey: jersey || "",
                description: description || "No historical biography provided by the API.",
                priority: priority || "Title Contender",
                tacticalTag: tacticalTag || "High-Scoring Attack",
                userNote: userNote || "No scouting note added.",
                matches: []
            });
            await teamDoc.save();
        }

        // Synchroniser immédiatement les matchs de l'équipe dans MongoDB
        await syncAndGetTeamMatches(teamDoc);
        res.redirect("/");
    } catch (err) {
        console.error("Save error:", err);
        res.redirect("/");
    }
});

// 4. Fiche détaillée : Informations complètes + matchs synchronisés
router.get("/team/:id", async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);
        if (!team) return res.redirect("/");

        const recentMatches = await syncAndGetTeamMatches(team);
        const record = computeTeamForm(team, recentMatches);

        res.render("details", { team, recentMatches, record });
    } catch (err) {
        console.error(err);
        res.redirect("/");
    }
});

// 5. Comparateur Face-à-Face : Confrontations directes (dans les 2 sens) + Comparaison de forme
router.get("/compare", async (req, res) => {
    const { team1Id, team2Id } = req.query;

    try {
        const allTeams = await Team.find().sort({ name: 1 });
        const team1 = team1Id ? await Team.findById(team1Id) : (allTeams[0] || null);
        const team2 = team2Id ? await Team.findById(team2Id) : (allTeams[1] || null);

        let h2hMatches = [];
        let stats = { team1Wins: 0, team2Wins: 0, draws: 0, team1Goals: 0, team2Goals: 0 };
        let team1Form = { played: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0 };
        let team2Form = { played: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0 };

        if (team1 && team2) {
            const t1Matches = await syncAndGetTeamMatches(team1);
            const t2Matches = !team1._id.equals(team2._id)
                ? await syncAndGetTeamMatches(team2)
                : t1Matches;

            team1Form = computeTeamForm(team1, t1Matches);
            team2Form = computeTeamForm(team2, t2Matches);

            if (!team1._id.equals(team2._id)) {
                const h2hMap = new Map();

                // A. Chercher dans les matchs synchronisés des 2 équipes
                for (const m of [...t1Matches, ...t2Matches]) {
                    const involvesT1 = m.idHomeTeam === team1.apiTeamId || m.idAwayTeam === team1.apiTeamId ||
                        normalizeText(m.strHomeTeam).includes(normalizeText(team1.name)) ||
                        normalizeText(m.strAwayTeam).includes(normalizeText(team1.name));
                    const involvesT2 = m.idHomeTeam === team2.apiTeamId || m.idAwayTeam === team2.apiTeamId ||
                        normalizeText(m.strHomeTeam).includes(normalizeText(team2.name)) ||
                        normalizeText(m.strAwayTeam).includes(normalizeText(team2.name));

                    if (involvesT1 && involvesT2) {
                        h2hMap.set(m.idEvent, m);
                    }
                }

                // B. Chercher directement via searchevents.php avec underscores dans LES DEUX SENS
                const t1Slug = team1.name.trim().replace(/\s+/g, "_");
                const t2Slug = team2.name.trim().replace(/\s+/g, "_");
                const vsQueries = [`${t1Slug}_vs_${t2Slug}`, `${t2Slug}_vs_${t1Slug}`];

                for (const q of vsQueries) {
                    try {
                        const url = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/searchevents.php?e=${encodeURIComponent(q)}`;
                        const data = await fetchSafeJson(url);
                        if (data && Array.isArray(data.event)) {
                            for (const ev of data.event) {
                                if (ev.intHomeScore !== null && ev.intHomeScore !== "") {
                                    h2hMap.set(ev.idEvent, ev);
                                }
                            }
                        }
                    } catch {}
                }

                h2hMatches = Array.from(h2hMap.values())
                    .sort((a, b) => new Date(b.dateEvent) - new Date(a.dateEvent));

                for (const m of h2hMatches) {
                    const h = parseInt(m.intHomeScore, 10);
                    const a = parseInt(m.intAwayScore, 10);
                    if (isNaN(h) || isNaN(a)) continue;

                    const isTeam1Home = m.idHomeTeam === team1.apiTeamId ||
                        normalizeText(m.strHomeTeam).includes(normalizeText(team1.name));

                    if (isTeam1Home) {
                        stats.team1Goals += h;
                        stats.team2Goals += a;
                    } else {
                        stats.team1Goals += a;
                        stats.team2Goals += h;
                    }

                    if (h === a) stats.draws++;
                    else if ((isTeam1Home && h > a) || (!isTeam1Home && a > h)) stats.team1Wins++;
                    else stats.team2Wins++;
                }
            }
        }

        res.render("compare", {
            allTeams,
            team1,
            team2,
            h2hMatches,
            stats,
            team1Form,
            team2Form
        });
    } catch (err) {
        console.error(err);
        res.redirect("/");
    }
});

// 6. Mettre à jour la note
router.post("/update/:id", async (req, res) => {
    const { priority, tacticalTag, userNote } = req.body;
    try {
        await Team.findByIdAndUpdate(req.params.id, { priority, tacticalTag, userNote });
        res.redirect(`/team/${req.params.id}`);
    } catch (err) {
        console.error(err);
        res.redirect("/");
    }
});

// 7. Supprimer une équipe
router.post("/delete/:id", async (req, res) => {
    try {
        await Team.findByIdAndDelete(req.params.id);
        res.redirect("/");
    } catch (err) {
        console.error(err);
        res.redirect("/");
    }
});

module.exports = router;