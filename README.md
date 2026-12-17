# NBA Standings Race

Animated day-by-day NBA conference standings visualization for the **2026–27** (live) and **2025–26** (archived) seasons.

**Live site:** https://philbergdorf.github.io/NBA-Standings/

## Features

- **Season Switcher:** Toggle between live `2026–27` standings and the completed `2025–26` season.
- **Animated List View:** Smooth daily rank transitions with `W–L`, `PCT`, `GB`, and Playoffs (1–6) / Play-In (7–10) cutlines.
- **Interactive Bump Chart:** Progressive season trajectories with moving team logos, hover tooltips, and click-to-pin team highlighting.
- **Playback Controls & Shortcuts:** Play/pause (`Space`), step day-by-day (`←` / `→`), jump to Day 1, scrub the timeline, or adjust speed (`0.25×`–`3×`).

## Local Preview

Because the app uses ES modules (`type="module"`) and `fetch()` for JSON data, serve it over a local HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.

## Updating Standings Data

`scripts/fetch_season.py` uses Python 3.9+ standard library only (no external packages required) to fetch regular-season results from ESPN's public endpoints and validate all 30 team `W–L` records against ESPN's official standings:

```bash
python3 scripts/fetch_season.py --season 2026-27
```

A GitHub Actions workflow (`.github/workflows/update-standings.yml`) runs daily at `11:00 UTC` (and via manual `workflow_dispatch`) to keep `data/2026-27.json` up to date on GitHub Pages.
