import { TEAMS, getConferenceTeams, getLogoUrl } from "./teams.js";

function getRowHeight(containerEl) {
  const raw = getComputedStyle(containerEl).getPropertyValue("--row-height").trim();
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 52;
}

export function createListView(containerEl, rowsEl) {
  let builtConference = null;
  let teamElements = new Map();

  function buildRows(conference) {
    rowsEl.innerHTML = "";
    teamElements = new Map();

    const teams = getConferenceTeams(conference);
    for (const abbr of teams) {
      const team = TEAMS[abbr];
      const row = document.createElement("div");
      row.className = "team-row";
      row.style.transform = "translateY(0px)";
      row.style.display = "none";

      const zoneInd = document.createElement("div");
      zoneInd.className = "zone-indicator zone-lottery";

      const rankEl = document.createElement("div");
      rankEl.className = "rank lottery";
      rankEl.textContent = "—";

      const logo = document.createElement("img");
      logo.className = "team-logo";
      logo.src = getLogoUrl(abbr);
      logo.alt = team ? team.name : abbr;
      logo.loading = "lazy";
      logo.decoding = "async";
      logo.addEventListener("error", () => {
        logo.style.visibility = "hidden";
      });

      const identityEl = document.createElement("div");
      identityEl.className = "team-identity";

      const nameEl = document.createElement("div");
      nameEl.className = "team-name";
      nameEl.textContent = team ? team.name : abbr;

      const abbrEl = document.createElement("div");
      abbrEl.className = "team-abbr";
      abbrEl.textContent = abbr;

      identityEl.appendChild(nameEl);
      identityEl.appendChild(abbrEl);

      const recordEl = document.createElement("div");
      recordEl.className = "stat-col stat-record";
      recordEl.textContent = "0-0";

      const pctEl = document.createElement("div");
      pctEl.className = "stat-col stat-pct";
      pctEl.textContent = ".000";

      const gbEl = document.createElement("div");
      gbEl.className = "stat-col stat-gb";
      gbEl.textContent = "—";

      row.appendChild(zoneInd);
      row.appendChild(rankEl);
      row.appendChild(logo);
      row.appendChild(identityEl);
      row.appendChild(recordEl);
      row.appendChild(pctEl);
      row.appendChild(gbEl);

      rowsEl.appendChild(row);
      teamElements.set(abbr, { row, zoneInd, rankEl, recordEl, pctEl, gbEl });
    }

    builtConference = conference;
  }

  function render(snapshot, conference) {
    if (builtConference !== conference) {
      buildRows(conference);
    }

    const rowHeight = getRowHeight(containerEl);
    const activeSet = new Set();

    for (const entry of snapshot.entries) {
      const el = teamElements.get(entry.abbr);
      if (!el) continue;

      activeSet.add(entry.abbr);
      el.row.style.display = "flex";
      el.row.style.transform = `translateY(${(entry.rank - 1) * rowHeight}px)`;

      el.rankEl.textContent = String(entry.rank);
      el.rankEl.className = "rank";
      if (entry.rank <= 3) el.rankEl.classList.add("top-3");
      else if (entry.rank <= 6) el.rankEl.classList.add("playoff");
      else if (entry.rank <= 10) el.rankEl.classList.add("playin");
      else el.rankEl.classList.add("lottery");

      el.zoneInd.className = "zone-indicator";
      if (entry.rank <= 6) el.zoneInd.classList.add("zone-playoff");
      else if (entry.rank <= 10) el.zoneInd.classList.add("zone-playin");
      else el.zoneInd.classList.add("zone-lottery");

      el.recordEl.textContent = entry.record;
      el.pctEl.textContent = entry.pct;
      el.gbEl.textContent = entry.gb;
    }

    for (const [abbr, el] of teamElements.entries()) {
      if (!activeSet.has(abbr)) {
        el.row.style.display = "none";
      }
    }
  }

  return { render };
}
