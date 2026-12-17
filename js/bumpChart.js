import { TEAMS, getLogoUrl } from "./teams.js";
import { formatIsoDate, formatShortDate } from "./data.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const BUMP_HEIGHT = 680;
const PADDING = { top: 36, right: 64, bottom: 26, left: 38 };
const LOGO_SIZE = 30;

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, String(val));
  }
  return el;
}

function getPointAtOrBefore(points, dateIndex) {
  let match = null;
  for (const p of points) {
    if (p.dateIndex <= dateIndex) match = p;
    else break;
  }
  return match;
}

export function createBumpChart(containerEl, svgEl, tooltipEl, { onPinChange } = {}) {
  const state = {
    seasonData: null,
    conference: null,
    dateIndex: 0,
    width: 0,
    builtSeasonId: null,
    builtConference: null,
    builtWidth: 0,
    hoveredTeam: null,
    pinnedTeam: null,
    cursorLine: null,
    xScale: null,
    yScale: null,
    teams: new Map(), // abbr -> { points, visiblePath, hitPath, logoGroup }
  };

  function getFocusedTeam() {
    return state.hoveredTeam || state.pinnedTeam;
  }

  function syncFocusClasses() {
    const focused = getFocusedTeam();
    svgEl.classList.toggle("has-focus", Boolean(focused));

    for (const [abbr, item] of state.teams.entries()) {
      const active = abbr === focused;
      const pinned = abbr === state.pinnedTeam;
      item.visiblePath.classList.toggle("highlighted", active);
      item.visiblePath.classList.toggle("pinned", pinned);
      item.logoGroup.classList.toggle("highlighted", active);
      item.logoGroup.classList.toggle("pinned", pinned);
    }
  }

  function hideTooltip() {
    tooltipEl.hidden = true;
    tooltipEl.classList.remove("visible");
  }

  function showTooltip(abbr, clientX, clientY) {
    if (!state.seasonData || !abbr) {
      hideTooltip();
      return;
    }

    const team = TEAMS[abbr];
    const snapshot = state.seasonData.getConferenceSnapshot(state.conference, state.dateIndex);
    const entry = snapshot.byAbbr.get(abbr);
    const confLabel = state.conference === "east" ? "East" : "West";
    const dateLabel = formatIsoDate(state.seasonData.dates[state.dateIndex]);

    if (!entry) {
      hideTooltip();
      return;
    }

    tooltipEl.innerHTML = `
      <div class="tooltip-head">
        <img class="tooltip-logo" src="${getLogoUrl(abbr)}" alt="${team ? team.name : abbr}">
        <div>
          <div class="tooltip-name">${team ? team.name : abbr}</div>
          <div class="tooltip-meta">#${entry.rank} ${confLabel} &middot; ${dateLabel}</div>
        </div>
      </div>
      <div class="tooltip-stats">
        <div class="tooltip-stat"><span>W–L</span><strong>${entry.record}</strong></div>
        <div class="tooltip-stat"><span>PCT</span><strong>${entry.pct}</strong></div>
        <div class="tooltip-stat"><span>GB</span><strong>${entry.gb}</strong></div>
      </div>
    `;

    tooltipEl.hidden = false;
    tooltipEl.classList.add("visible");

    const rect = containerEl.getBoundingClientRect();
    const tipW = tooltipEl.offsetWidth || 210;
    const tipH = tooltipEl.offsetHeight || 96;
    const offset = 14;

    let left = clientX - rect.left + offset;
    if (left + tipW > rect.width - 8) {
      left = clientX - rect.left - tipW - offset;
    }
    left = Math.max(8, Math.min(left, rect.width - tipW - 8));

    let top = clientY - rect.top - tipH - 10;
    if (top < 8) {
      top = clientY - rect.top + offset;
    }
    top = Math.max(8, Math.min(top, rect.height - tipH - 8));

    tooltipEl.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  function findTeamFromEvent(e) {
    const target = e.target instanceof Element ? e.target.closest("[data-team]") : null;
    return target ? target.getAttribute("data-team") : null;
  }

  // Attach delegated listeners ONCE (prevents listener leaks on re-render).
  svgEl.addEventListener("pointerover", (e) => {
    const team = findTeamFromEvent(e);
    if (!team) return;
    state.hoveredTeam = team;
    syncFocusClasses();
    showTooltip(team, e.clientX, e.clientY);
  });

  svgEl.addEventListener("pointermove", (e) => {
    const team = findTeamFromEvent(e);
    if (team) {
      if (state.hoveredTeam !== team) {
        state.hoveredTeam = team;
        syncFocusClasses();
      }
      showTooltip(team, e.clientX, e.clientY);
    } else if (state.hoveredTeam) {
      state.hoveredTeam = null;
      syncFocusClasses();
      hideTooltip();
    }
  });

  svgEl.addEventListener("pointerout", (e) => {
    const related = e.relatedTarget instanceof Element ? e.relatedTarget.closest("[data-team]") : null;
    if (related) return;
    if (state.hoveredTeam) {
      state.hoveredTeam = null;
      syncFocusClasses();
    }
    hideTooltip();
  });

  svgEl.addEventListener("click", (e) => {
    const team = findTeamFromEvent(e);
    if (!team) {
      if (state.pinnedTeam) {
        state.pinnedTeam = null;
        syncFocusClasses();
        onPinChange?.(null);
      }
      return;
    }
    state.pinnedTeam = state.pinnedTeam === team ? null : team;
    syncFocusClasses();
    onPinChange?.(state.pinnedTeam);
  });

  function buildChart() {
    const { seasonData, conference } = state;
    const svgWidth = Math.max(320, Math.floor(containerEl.clientWidth || 800));
    const chartWidth = Math.max(120, svgWidth - PADDING.left - PADDING.right);
    const chartHeight = BUMP_HEIGHT - PADDING.top - PADDING.bottom;

    svgEl.setAttribute("viewBox", `0 0 ${svgWidth} ${BUMP_HEIGHT}`);
    svgEl.innerHTML = "";
    state.teams.clear();

    const dates = seasonData.dates;
    const endIdx = Math.max(0, dates.length - 1);
    const denom = Math.max(1, endIdx);

    const xScale = (dateIndex) => PADDING.left + (dateIndex / denom) * chartWidth;
    const yScale = (rank) => PADDING.top + ((rank - 1) / 14) * chartHeight;

    state.xScale = xScale;
    state.yScale = yScale;

    // Date ticks along top
    if (dates.length > 0) {
      const rawTicks = dates.length === 1
        ? [0]
        : [0, Math.floor(endIdx * 0.25), Math.floor(endIdx * 0.5), Math.floor(endIdx * 0.75), endIdx];
      const tickIndices = Array.from(new Set(rawTicks));

      for (const di of tickIndices) {
        const label = createSvgEl("text", {
          x: xScale(di),
          y: 16,
          "text-anchor": "middle",
          class: "bump-rank-label",
        });
        label.textContent = formatShortDate(dates[di]);
        svgEl.appendChild(label);
      }
    }

    // Rank labels 1..15 on left
    for (let r = 1; r <= 15; r++) {
      const label = createSvgEl("text", {
        x: PADDING.left - 12,
        y: yScale(r) + 4,
        "text-anchor": "end",
        class: "bump-rank-label",
      });
      label.textContent = String(r);
      svgEl.appendChild(label);
    }

    // Playoff (6/7) and Play-In (10/11) cutlines + labels
    const cutlines = [
      { rank: 6, lineClass: "bump-cutline-playoff", labelClass: "bump-cutline-label-playoff", text: "PLAYOFFS" },
      { rank: 10, lineClass: "bump-cutline-playin", labelClass: "bump-cutline-label-playin", text: "PLAY-IN" },
    ];
    for (const cut of cutlines) {
      const lineY = yScale(cut.rank) + (yScale(cut.rank + 1) - yScale(cut.rank)) / 2;
      svgEl.appendChild(createSvgEl("line", {
        x1: PADDING.left,
        x2: svgWidth - PADDING.right,
        y1: lineY,
        y2: lineY,
        class: cut.lineClass,
      }));
      const cutLabel = createSvgEl("text", {
        x: PADDING.left + 6,
        y: lineY - 6,
        class: cut.labelClass,
      });
      cutLabel.textContent = cut.text;
      svgEl.appendChild(cutLabel);
    }

    // Date cursor line
    const cursorLine = createSvgEl("line", {
      y1: PADDING.top - 6,
      y2: BUMP_HEIGHT - PADDING.bottom + 6,
      class: "bump-cursor-line",
    });
    svgEl.appendChild(cursorLine);
    state.cursorLine = cursorLine;

    const linesLayer = createSvgEl("g", { class: "bump-lines-layer" });
    const hitsLayer = createSvgEl("g", { class: "bump-hits-layer" });
    const logosLayer = createSvgEl("g", { class: "bump-logos-layer" });
    svgEl.appendChild(linesLayer);
    svgEl.appendChild(hitsLayer);
    svgEl.appendChild(logosLayer);

    const seriesMap = seasonData.getTeamSeries(conference);
    for (const [abbr, points] of seriesMap.entries()) {
      if (!points || points.length === 0) continue;
      const color = TEAMS[abbr]?.color || "#94a3b8";

      const visiblePath = createSvgEl("path", {
        class: "bump-line",
        "data-team": abbr,
      });
      visiblePath.style.stroke = color;
      linesLayer.appendChild(visiblePath);

      const hitPath = createSvgEl("path", {
        class: "bump-hit-line",
        "data-team": abbr,
      });
      hitsLayer.appendChild(hitPath);

      const logoGroup = createSvgEl("g", {
        class: "bump-logo-group",
        "data-team": abbr,
      });
      const logoImg = createSvgEl("image", {
        href: getLogoUrl(abbr),
        width: LOGO_SIZE,
        height: LOGO_SIZE,
        "data-team": abbr,
      });
      logoGroup.appendChild(logoImg);
      logosLayer.appendChild(logoGroup);

      state.teams.set(abbr, { points, visiblePath, hitPath, logoGroup });
    }

    state.builtSeasonId = seasonData.season;
    state.builtConference = conference;
    state.builtWidth = svgWidth;
    syncFocusClasses();
  }

  function updatePositions(dateIndex) {
    state.dateIndex = dateIndex;
    if (!state.xScale || !state.yScale || !state.cursorLine) return;

    const cursorX = state.xScale(dateIndex);
    state.cursorLine.setAttribute("x1", cursorX);
    state.cursorLine.setAttribute("x2", cursorX);

    for (const item of state.teams.values()) {
      const visiblePoints = [];
      for (const p of item.points) {
        if (p.dateIndex <= dateIndex) visiblePoints.push(p);
        else break;
      }

      if (visiblePoints.length === 0) {
        item.visiblePath.setAttribute("d", "");
        item.hitPath.setAttribute("d", "");
        item.logoGroup.style.display = "none";
        continue;
      }

      item.logoGroup.style.display = "";

      const parts = visiblePoints.map((p, idx) => {
        const px = state.xScale(p.dateIndex).toFixed(1);
        const py = state.yScale(p.rank).toFixed(1);
        return idx === 0 ? `M ${px} ${py}` : `L ${px} ${py}`;
      });

      const lastPoint = visiblePoints[visiblePoints.length - 1];
      if (lastPoint.dateIndex < dateIndex) {
        parts.push(`L ${cursorX.toFixed(1)} ${state.yScale(lastPoint.rank).toFixed(1)}`);
      }

      const d = parts.join(" ");
      item.visiblePath.setAttribute("d", d);
      item.hitPath.setAttribute("d", d);

      const currentPoint = getPointAtOrBefore(item.points, dateIndex);
      if (currentPoint) {
        const lx = cursorX + 6;
        const ly = state.yScale(currentPoint.rank) - LOGO_SIZE / 2;
        item.logoGroup.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px)`;
      }
    }
  }

  function render(seasonData, conference, dateIndex) {
    const needsConferenceReset =
      state.builtSeasonId !== seasonData.season || state.builtConference !== conference;

    if (needsConferenceReset && state.pinnedTeam) {
      state.pinnedTeam = null;
      onPinChange?.(null);
    }

    state.seasonData = seasonData;
    state.conference = conference;
    state.dateIndex = dateIndex;

    const currentWidth = Math.max(320, Math.floor(containerEl.clientWidth || 800));
    const needsRebuild = needsConferenceReset || Math.abs(currentWidth - state.builtWidth) > 2;

    if (needsRebuild) {
      buildChart();
    }
    updatePositions(dateIndex);
  }

  function clearPin() {
    if (state.pinnedTeam) {
      state.pinnedTeam = null;
      syncFocusClasses();
      onPinChange?.(null);
    }
  }

  const resizeObserver = new ResizeObserver(() => {
    if (!state.seasonData || !containerEl.classList.contains("active")) return;
    const w = Math.max(320, Math.floor(containerEl.clientWidth || 800));
    if (Math.abs(w - state.builtWidth) > 2) {
      buildChart();
      updatePositions(state.dateIndex);
    }
  });
  resizeObserver.observe(containerEl);

  return { render, clearPin };
}
