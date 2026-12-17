export const TEAMS = {
  ATL: { abbr: "ATL", name: "Atlanta Hawks", shortName: "Hawks", conference: "east", logoSlug: "atl", color: "#E03A3E" },
  BKN: { abbr: "BKN", name: "Brooklyn Nets", shortName: "Nets", conference: "east", logoSlug: "bkn", color: "#888888" },
  BOS: { abbr: "BOS", name: "Boston Celtics", shortName: "Celtics", conference: "east", logoSlug: "bos", color: "#007A33" },
  CHA: { abbr: "CHA", name: "Charlotte Hornets", shortName: "Hornets", conference: "east", logoSlug: "cha", color: "#00788C" },
  CHI: { abbr: "CHI", name: "Chicago Bulls", shortName: "Bulls", conference: "east", logoSlug: "chi", color: "#CE1141" },
  CLE: { abbr: "CLE", name: "Cleveland Cavaliers", shortName: "Cavaliers", conference: "east", logoSlug: "cle", color: "#860038" },
  DET: { abbr: "DET", name: "Detroit Pistons", shortName: "Pistons", conference: "east", logoSlug: "det", color: "#C8102E" },
  IND: { abbr: "IND", name: "Indiana Pacers", shortName: "Pacers", conference: "east", logoSlug: "ind", color: "#FDBB30" },
  MIA: { abbr: "MIA", name: "Miami Heat", shortName: "Heat", conference: "east", logoSlug: "mia", color: "#F9A01B" },
  MIL: { abbr: "MIL", name: "Milwaukee Bucks", shortName: "Bucks", conference: "east", logoSlug: "mil", color: "#00471B" },
  NYK: { abbr: "NYK", name: "New York Knicks", shortName: "Knicks", conference: "east", logoSlug: "ny", color: "#F58426" },
  ORL: { abbr: "ORL", name: "Orlando Magic", shortName: "Magic", conference: "east", logoSlug: "orl", color: "#0077C0" },
  PHI: { abbr: "PHI", name: "Philadelphia 76ers", shortName: "76ers", conference: "east", logoSlug: "phi", color: "#006BB6" },
  TOR: { abbr: "TOR", name: "Toronto Raptors", shortName: "Raptors", conference: "east", logoSlug: "tor", color: "#A1A1A4" },
  WAS: { abbr: "WAS", name: "Washington Wizards", shortName: "Wizards", conference: "east", logoSlug: "wsh", color: "#E31837" },

  DAL: { abbr: "DAL", name: "Dallas Mavericks", shortName: "Mavericks", conference: "west", logoSlug: "dal", color: "#00538C" },
  DEN: { abbr: "DEN", name: "Denver Nuggets", shortName: "Nuggets", conference: "west", logoSlug: "den", color: "#FEC524" },
  GSW: { abbr: "GSW", name: "Golden State Warriors", shortName: "Warriors", conference: "west", logoSlug: "gs", color: "#1D428A" },
  HOU: { abbr: "HOU", name: "Houston Rockets", shortName: "Rockets", conference: "west", logoSlug: "hou", color: "#CE1141" },
  LAC: { abbr: "LAC", name: "LA Clippers", shortName: "Clippers", conference: "west", logoSlug: "lac", color: "#ED174C" },
  LAL: { abbr: "LAL", name: "Los Angeles Lakers", shortName: "Lakers", conference: "west", logoSlug: "lal", color: "#552583" },
  MEM: { abbr: "MEM", name: "Memphis Grizzlies", shortName: "Grizzlies", conference: "west", logoSlug: "mem", color: "#5D76A9" },
  MIN: { abbr: "MIN", name: "Minnesota Timberwolves", shortName: "Timberwolves", conference: "west", logoSlug: "min", color: "#236192" },
  NOP: { abbr: "NOP", name: "New Orleans Pelicans", shortName: "Pelicans", conference: "west", logoSlug: "no", color: "#B4975A" },
  OKC: { abbr: "OKC", name: "Oklahoma City Thunder", shortName: "Thunder", conference: "west", logoSlug: "okc", color: "#007AC1" },
  PHX: { abbr: "PHX", name: "Phoenix Suns", shortName: "Suns", conference: "west", logoSlug: "phx", color: "#E56020" },
  POR: { abbr: "POR", name: "Portland Trail Blazers", shortName: "Trail Blazers", conference: "west", logoSlug: "por", color: "#E03A3E" },
  SAC: { abbr: "SAC", name: "Sacramento Kings", shortName: "Kings", conference: "west", logoSlug: "sac", color: "#5A2D81" },
  SAS: { abbr: "SAS", name: "San Antonio Spurs", shortName: "Spurs", conference: "west", logoSlug: "sa", color: "#C4CED4" },
  UTA: { abbr: "UTA", name: "Utah Jazz", shortName: "Jazz", conference: "west", logoSlug: "utah", color: "#5C88AB" },
};

export const EAST_TEAMS = Object.values(TEAMS)
  .filter((team) => team.conference === "east")
  .map((team) => team.abbr);

export const WEST_TEAMS = Object.values(TEAMS)
  .filter((team) => team.conference === "west")
  .map((team) => team.abbr);

export function getConferenceTeams(conference) {
  return conference === "east" ? EAST_TEAMS : WEST_TEAMS;
}

export function getLogoUrl(abbr) {
  const team = TEAMS[abbr];
  const slug = team ? team.logoSlug : abbr.toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/nba/500/${slug}.png`;
}
