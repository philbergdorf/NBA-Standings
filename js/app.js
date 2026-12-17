import { loadSeasonsManifest, loadSeasonData, formatIsoDate } from "./data.js";
import { createListView } from "./listView.js";
import { createBumpChart } from "./bumpChart.js";
import { TEAMS } from "./teams.js";

const state = {
  seasons: [],
  currentSeasonMeta: null,
  seasonData: null,
  conference: "east",
  view: "list",
  dateIndex: 0,
  isPlaying: false,
  speed: 1,
  timerId: null,
};

const els = {
  seasonSelect: document.getElementById("seasonSelect"),
  liveIndicator: document.getElementById("liveIndicator"),
  dateDisplay: document.getElementById("dateDisplay"),
  timelineProgress: document.getElementById("timelineProgress"),
  dateSlider: document.getElementById("dateSlider"),
  boardTitle: document.getElementById("boardTitle"),
  pinBadge: document.getElementById("pinBadge"),
  pinBadgeText: document.getElementById("pinBadgeText"),
  clearPinBtn: document.getElementById("clearPinBtn"),
  standingsArea: document.getElementById("standingsArea"),
  standingsRows: document.getElementById("standingsRows"),
  bumpChart: document.getElementById("bumpChart"),
  bumpSvg: document.getElementById("bumpSvg"),
  bumpTooltip: document.getElementById("bumpTooltip"),
  resetBtn: document.getElementById("resetBtn"),
  backBtn: document.getElementById("backBtn"),
  playBtn: document.getElementById("playBtn"),
  forwardBtn: document.getElementById("forwardBtn"),
  speedSlider: document.getElementById("speedSlider"),
  speedValue: document.getElementById("speedValue"),
  footerMeta: document.getElementById("footerMeta"),
  confTabs: Array.from(document.querySelectorAll(".conf-tab")),
  viewBtns: Array.from(document.querySelectorAll(".view-btn")),
};

const listView = createListView(els.standingsArea, els.standingsRows);
const bumpChart = createBumpChart(els.bumpChart, els.bumpSvg, els.bumpTooltip, {
  onPinChange(abbr) {
    if (abbr && TEAMS[abbr]) {
      els.pinBadgeText.textContent = `Pinned: ${TEAMS[abbr].shortName}`;
      els.pinBadge.hidden = false;
    } else {
      els.pinBadge.hidden = true;
    }
  },
});

function getStepInterval() {
  return Math.max(60, Math.round(520 / state.speed));
}

function updateHeaderMetadata() {
  if (!state.seasonData || !state.currentSeasonMeta) return;
  const dates = state.seasonData.dates;
  const total = dates.length;
  const isoDate = dates[state.dateIndex] || "";

  document.title = `${state.currentSeasonMeta.label} NBA Standings Race`;
  els.dateDisplay.textContent = isoDate ? formatIsoDate(isoDate) : "—";
  els.timelineProgress.textContent = total > 0 ? `Day ${state.dateIndex + 1} of ${total}` : "No games";
  els.dateSlider.max = String(Math.max(0, total - 1));
  els.dateSlider.value = String(state.dateIndex);
  els.boardTitle.textContent = state.conference === "east" ? "Eastern Conference" : "Western Conference";

  els.liveIndicator.hidden = !state.currentSeasonMeta.live;

  const updatedLabel = state.seasonData.updatedAt
    ? formatIsoDate(state.seasonData.updatedAt.slice(0, 10))
    : "";
  els.footerMeta.textContent = updatedLabel
    ? `Data sourced from ${state.seasonData.source} · Updated ${updatedLabel}`
    : `Data sourced from ${state.seasonData.source}`;
}

function render() {
  if (!state.seasonData) return;
  updateHeaderMetadata();

  if (state.view === "list") {
    const snapshot = state.seasonData.getConferenceSnapshot(state.conference, state.dateIndex);
    listView.render(snapshot, state.conference);
  } else {
    bumpChart.render(state.seasonData, state.conference, state.dateIndex);
  }
}

function setDateIndex(nextIndex) {
  if (!state.seasonData || state.seasonData.dates.length === 0) return;
  const maxIdx = state.seasonData.dates.length - 1;
  state.dateIndex = Math.max(0, Math.min(nextIndex, maxIdx));
  render();
}

function scheduleNextTick() {
  if (state.timerId !== null) {
    clearTimeout(state.timerId);
    state.timerId = null;
  }
  if (!state.isPlaying) return;

  state.timerId = setTimeout(() => {
    if (!state.isPlaying || !state.seasonData) return;
    const maxIdx = state.seasonData.dates.length - 1;
    if (state.dateIndex >= maxIdx) {
      pause();
      return;
    }
    setDateIndex(state.dateIndex + 1);
    if (state.dateIndex >= maxIdx) {
      pause();
      return;
    }
    scheduleNextTick();
  }, getStepInterval());
}

function play() {
  if (state.isPlaying || !state.seasonData || state.seasonData.dates.length === 0) return;
  const maxIdx = state.seasonData.dates.length - 1;
  if (state.dateIndex >= maxIdx) {
    setDateIndex(0);
  }
  state.isPlaying = true;
  els.playBtn.textContent = "⏸";
  els.playBtn.setAttribute("aria-pressed", "true");
  els.playBtn.setAttribute("aria-label", "Pause animation");
  scheduleNextTick();
}

function pause() {
  state.isPlaying = false;
  if (state.timerId !== null) {
    clearTimeout(state.timerId);
    state.timerId = null;
  }
  els.playBtn.textContent = "▶";
  els.playBtn.setAttribute("aria-pressed", "false");
  els.playBtn.setAttribute("aria-label", "Play animation");
}

function setConference(conf) {
  if (state.conference === conf) return;
  state.conference = conf;
  for (const tab of els.confTabs) {
    const active = tab.dataset.conference === conf;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  }
  render();
}

function setView(view) {
  if (state.view === view) return;
  state.view = view;
  for (const btn of els.viewBtns) {
    const active = btn.dataset.view === view;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  els.standingsArea.classList.toggle("active", view === "list");
  els.bumpChart.classList.toggle("active", view === "chart");
  if (view === "list") {
    els.pinBadge.hidden = true;
  } else {
    bumpChart.clearPin();
  }
  render();
}

async function selectSeason(seasonId) {
  pause();
  const meta = state.seasons.find((s) => s.id === seasonId) || state.seasons[0];
  if (!meta) return;

  state.currentSeasonMeta = meta;
  els.seasonSelect.value = meta.id;

  const url = new URL(window.location.href);
  url.searchParams.set("season", meta.id);
  window.history.replaceState(null, "", url.toString());

  try {
    els.dateDisplay.textContent = "Loading…";
    state.seasonData = await loadSeasonData(meta);
    const maxIdx = Math.max(0, state.seasonData.dates.length - 1);
    state.dateIndex = maxIdx;
    bumpChart.clearPin();
    render();
  } catch (err) {
    console.error(err);
    els.dateDisplay.textContent = "Error loading data";
  }
}

function bindEvents() {
  els.seasonSelect.addEventListener("change", (e) => {
    selectSeason(e.target.value);
  });

  for (const tab of els.confTabs) {
    tab.addEventListener("click", () => {
      setConference(tab.dataset.conference);
    });
  }

  for (const btn of els.viewBtns) {
    btn.addEventListener("click", () => {
      setView(btn.dataset.view);
    });
  }

  els.clearPinBtn.addEventListener("click", () => {
    bumpChart.clearPin();
  });

  els.playBtn.addEventListener("click", () => {
    if (state.isPlaying) pause();
    else play();
  });

  els.resetBtn.addEventListener("click", () => {
    pause();
    setDateIndex(0);
  });

  els.backBtn.addEventListener("click", () => {
    pause();
    setDateIndex(state.dateIndex - 1);
  });

  els.forwardBtn.addEventListener("click", () => {
    pause();
    setDateIndex(state.dateIndex + 1);
  });

  els.speedSlider.addEventListener("input", (e) => {
    state.speed = parseFloat(e.target.value) || 1;
    els.speedValue.textContent = `${state.speed}×`;
    if (state.isPlaying) {
      scheduleNextTick();
    }
  });

  els.dateSlider.addEventListener("input", (e) => {
    pause();
    setDateIndex(parseInt(e.target.value, 10) || 0);
  });

  document.addEventListener("keydown", (e) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === "INPUT" || activeTag === "SELECT" || activeTag === "TEXTAREA" || activeTag === "BUTTON") {
      return;
    }

    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      if (state.isPlaying) pause();
      else play();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      pause();
      setDateIndex(state.dateIndex - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      pause();
      setDateIndex(state.dateIndex + 1);
    }
  });
}

async function init() {
  bindEvents();
  try {
    state.seasons = await loadSeasonsManifest();
    els.seasonSelect.innerHTML = "";
    for (const season of state.seasons) {
      const opt = document.createElement("option");
      opt.value = season.id;
      opt.textContent = season.label;
      els.seasonSelect.appendChild(opt);
    }

    const params = new URLSearchParams(window.location.search);
    const requested = params.get("season");
    const initialId = state.seasons.some((s) => s.id === requested)
      ? requested
      : state.seasons[0]?.id;

    if (initialId) {
      await selectSeason(initialId);
    }
  } catch (err) {
    console.error(err);
    els.dateDisplay.textContent = "Failed to initialize";
  }
}

init();
