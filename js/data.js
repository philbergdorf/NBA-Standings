const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const seasonCache = new Map();

export function formatIsoDate(isoDate) {
  if (!isoDate) return "";
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const monthIdx = Number(monthStr) - 1;
  const day = Number(dayStr);
  const monthName = MONTHS_SHORT[monthIdx] || monthStr;
  return `${monthName} ${day}, ${yearStr}`;
}

export function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  return `${Number(monthStr)}/${Number(dayStr)}/${yearStr.slice(-2)}`;
}

export function formatPct(wins, losses) {
  const total = wins + losses;
  if (total === 0) return ".000";
  const pct = wins / total;
  if (pct >= 1) return "1.000";
  return pct.toFixed(3).replace(/^0/, "");
}

export function formatGamesBehind(leaderW, leaderL, wins, losses) {
  const gb = ((leaderW - wins) + (losses - leaderL)) / 2;
  if (gb <= 0) return "—";
  return Number.isInteger(gb) ? String(gb) : gb.toFixed(1);
}

function enrichEntries(rawEntries, prevRankMap) {
  if (!rawEntries || rawEntries.length === 0) return [];
  const [, leaderW, leaderL] = rawEntries[0];

  return rawEntries.map(([abbr, wins, losses], idx) => {
    const rank = idx + 1;
    const prevRank = prevRankMap ? (prevRankMap.get(abbr) ?? null) : null;
    const delta = prevRank !== null ? prevRank - rank : null;
    return {
      abbr,
      rank,
      wins,
      losses,
      record: `${wins}-${losses}`,
      pct: formatPct(wins, losses),
      gb: formatGamesBehind(leaderW, leaderL, wins, losses),
      prevRank,
      delta,
    };
  });
}

function buildConferenceLookup(dates, confMap) {
  const snapshots = new Array(dates.length);
  const byTeam = new Map();
  let lastRaw = null;
  let prevRankMap = null;

  for (let di = 0; di < dates.length; di++) {
    const isoDate = dates[di];
    const directRaw = confMap[isoDate];
    if (directRaw && directRaw.length > 0) {
      lastRaw = directRaw;
    }

    const activeRaw = directRaw && directRaw.length > 0 ? directRaw : lastRaw;
    if (!activeRaw) {
      snapshots[di] = { date: isoDate, entries: [], byAbbr: new Map() };
      continue;
    }

    const enriched = enrichEntries(activeRaw, prevRankMap);
    const byAbbr = new Map();
    const currentRankMap = new Map();

    for (const entry of enriched) {
      byAbbr.set(entry.abbr, entry);
      currentRankMap.set(entry.abbr, entry.rank);
      if (directRaw && directRaw.length > 0) {
        if (!byTeam.has(entry.abbr)) byTeam.set(entry.abbr, []);
        byTeam.get(entry.abbr).push({
          dateIndex: di,
          date: isoDate,
          rank: entry.rank,
          wins: entry.wins,
          losses: entry.losses,
          record: entry.record,
          pct: entry.pct,
          gb: entry.gb,
        });
      }
    }

    snapshots[di] = { date: isoDate, entries: enriched, byAbbr };
    prevRankMap = currentRankMap;
  }

  return { snapshots, byTeam };
}

export async function loadSeasonsManifest() {
  const res = await fetch("data/seasons.json", { cache: "no-cache" });
  if (!res.ok) {
    throw new Error(`Failed to load seasons manifest (${res.status})`);
  }
  return res.json();
}

export async function loadSeasonData(seasonMeta) {
  if (seasonCache.has(seasonMeta.id)) {
    return seasonCache.get(seasonMeta.id);
  }

  const res = await fetch(seasonMeta.file, { cache: "no-cache" });
  if (!res.ok) {
    throw new Error(`Failed to load ${seasonMeta.file} (${res.status})`);
  }
  const raw = await res.json();
  const dates = Array.isArray(raw.dates) ? raw.dates : [];

  const eastLookup = buildConferenceLookup(dates, raw.east || {});
  const westLookup = buildConferenceLookup(dates, raw.west || {});

  const prepared = {
    season: raw.season || seasonMeta.id,
    label: raw.label || seasonMeta.label,
    updatedAt: raw.updatedAt || null,
    source: raw.source || "ESPN",
    dates,
    east: eastLookup,
    west: westLookup,
    getConferenceSnapshot(conference, dateIndex) {
      const lookup = conference === "east" ? eastLookup : westLookup;
      const clamped = Math.max(0, Math.min(dateIndex, dates.length - 1));
      return lookup.snapshots[clamped] || { date: dates[clamped] || "", entries: [], byAbbr: new Map() };
    },
    getTeamSeries(conference) {
      const lookup = conference === "east" ? eastLookup : westLookup;
      return lookup.byTeam;
    },
  };

  seasonCache.set(seasonMeta.id, prepared);
  return prepared;
}
