// mock-data.js — Bundled sample data, clearly labeled "Mock Data (offline sample)".
// Used as the default data source and for any fallback when the backend/API
// is unavailable or the free daily limit is reached. No network calls happen here.

const MockData = {
  leagues: [
    { league: { id: 39, name: 'Premier League', type: 'League', logo: null },
      country: { name: 'England', code: 'GB', flag: null }, seasons: [{ year: 2025, current: true }] }
  ],

  teams: [
    { team: { id: 33, name: 'Manchester United', code: 'MUN', country: 'England', founded: 1878, logo: null },
      venue: { id: 556, name: 'Old Trafford', city: 'Manchester', capacity: 74879, surface: 'grass' } },
    { team: { id: 34, name: 'Newcastle', code: 'NEW', country: 'England', founded: 1892, logo: null },
      venue: { id: 562, name: "St James' Park", city: 'Newcastle upon Tyne', capacity: 52305, surface: 'grass' } }
  ],

  fixtures: [
    {
      fixture: { id: 1001, date: new Date(Date.now() + 86400000).toISOString(),
        timestamp: Math.floor((Date.now() + 86400000) / 1000),
        venue: { id: 556, name: 'Old Trafford', city: 'Manchester' },
        status: { long: 'Not Started', short: 'NS', elapsed: null } },
      league: { id: 39, name: 'Premier League', country: 'England', logo: null, season: 2025, round: 'Regular Season - 3' },
      teams: { home: { id: 33, name: 'Manchester United', logo: null, winner: null },
               away: { id: 34, name: 'Newcastle', logo: null, winner: null } },
      goals: { home: null, away: null }
    },
    {
      fixture: { id: 1000, date: new Date(Date.now() - 3 * 86400000).toISOString(),
        timestamp: Math.floor((Date.now() - 3 * 86400000) / 1000),
        venue: { id: 562, name: "St James' Park", city: 'Newcastle upon Tyne' },
        status: { long: 'Match Finished', short: 'FT', elapsed: 90 } },
      league: { id: 39, name: 'Premier League', country: 'England', logo: null, season: 2025, round: 'Regular Season - 2' },
      teams: { home: { id: 34, name: 'Newcastle', logo: null, winner: true },
               away: { id: 33, name: 'Manchester United', logo: null, winner: false } },
      goals: { home: 2, away: 1 }
    }
  ],

  standings: [
    { rank: 4, team: { id: 33, name: 'Manchester United', logo: null }, points: 14, goalsDiff: 3, form: 'WWDLW',
      all: { played: 6, win: 4, draw: 2, lose: 0, goals: { for: 11, against: 8 } } },
    { rank: 6, team: { id: 34, name: 'Newcastle', logo: null }, points: 11, goalsDiff: 1, form: 'WLDWL',
      all: { played: 6, win: 3, draw: 2, lose: 1, goals: { for: 9, against: 8 } } }
  ],

  events: [
    { time: { elapsed: 23, extra: null }, team: { id: 34, name: 'Newcastle' },
      player: { id: 501, name: 'Sample Striker' }, assist: { id: 502, name: 'Sample Winger' },
      type: 'Goal', detail: 'Normal Goal', comments: null },
    { time: { elapsed: 61, extra: null }, team: { id: 33, name: 'Manchester United' },
      player: { id: 503, name: 'Sample Midfielder' }, assist: null,
      type: 'Card', detail: 'Yellow Card', comments: null }
  ],

  lineups: [
    { team: { id: 33, name: 'Manchester United', logo: null, colors: null },
      coach: { id: 1, name: 'Sample Coach' }, formation: '4-2-3-1',
      startXI: Array.from({ length: 11 }, (_, i) => ({ player: { id: i + 1, name: `Player ${i + 1}`, number: i + 1, pos: 'M' } })),
      substitutes: Array.from({ length: 5 }, (_, i) => ({ player: { id: i + 12, name: `Sub ${i + 12}`, number: i + 12, pos: 'M' } })) }
  ],

  statistics: [
    { team: { id: 33, name: 'Manchester United', logo: null }, statistics: [
      { type: 'Ball Possession', value: '54%' }, { type: 'Total Shots', value: 12 },
      { type: 'Shots on Goal', value: 5 }, { type: 'Corner Kicks', value: 6 },
      { type: 'Fouls', value: 9 }, { type: 'Offsides', value: 2 }
    ] }
  ],

  sampleNews: [
    { title: 'Club statement on upcoming fixture (Sample News)', url: 'https://www.manutd.com/en/news',
      source: 'Manchester United official site', publishedAt: new Date(Date.now() - 5 * 3600000).toISOString(), isSample: true },
    { title: 'League round-up (Sample News)', url: 'https://www.premierleague.com/news',
      source: 'Premier League official site', publishedAt: new Date(Date.now() - 20 * 3600000).toISOString(), isSample: true }
  ],

  officialSources: [
    { name: 'Premier League — Official Site', url: 'https://www.premierleague.com/news' },
    { name: 'FIFA — Official Site', url: 'https://www.fifa.com/en/news' },
    { name: 'UEFA — Official Site', url: 'https://www.uefa.com/insideuefa/news/' }
  ]
};
