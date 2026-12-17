#!/usr/bin/env python3
"""Fetch and compute day-by-day NBA conference standings from ESPN public APIs."""

from __future__ import annotations

import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import json
from pathlib import Path
import time
from typing import Any
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

EASTERN_TZ = ZoneInfo("America/New_York")
REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"

ESPN_ABBR_TO_NBA: dict[str, str] = {
    "NY": "NYK",
    "WSH": "WAS",
    "SA": "SAS",
    "GS": "GSW",
    "NO": "NOP",
    "UTAH": "UTA",
}

ESPN_SLUGS: list[str] = [
    "atl", "bos", "bkn", "cha", "chi", "cle", "dal", "den", "det", "gs",
    "hou", "ind", "lac", "lal", "mem", "mia", "mil", "min", "no", "ny",
    "okc", "orl", "phi", "phx", "por", "sac", "sa", "tor", "utah", "wsh",
]

STANDINGS_URL = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?season={season_year}"
SCHEDULE_URL = (
    "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/"
    "{slug}/schedule?season={season_year}&seasontype=2"
)


def normalize_abbr(espn_abbr: str) -> str:
    upper = espn_abbr.strip().upper()
    return ESPN_ABBR_TO_NBA.get(upper, upper)


def parse_season_arg(season_id: str) -> tuple[str, int, str]:
    """Parse '2026-27' -> ('2026-27', 2027, '2026–27')."""
    parts = season_id.strip().split("-")
    if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
        raise ValueError(f"Invalid season format '{season_id}'. Expected YYYY-YY, e.g. 2026-27.")
    start_year = int(parts[0])
    end_short = int(parts[1])
    if (start_year + 1) % 100 != end_short:
        raise ValueError(f"Season '{season_id}' years do not align.")
    end_year = start_year + 1
    label = f"{start_year}–{parts[1].zfill(2)}"
    return season_id, end_year, label


def fetch_json(url: str, retries: int = 3) -> dict[str, Any]:
    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "application/json",
    }
    last_err: Exception | None = None
    for attempt in range(retries):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as err:
            last_err = err
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}") from last_err


def fetch_official_standings(season_year: int) -> tuple[dict[str, str], dict[str, tuple[int, int]]]:
    """Return (team_conference_map, official_records_map) from ESPN standings."""
    payload = fetch_json(STANDINGS_URL.format(season_year=season_year))
    team_conf: dict[str, str] = {}
    official_records: dict[str, tuple[int, int]] = {}

    for child in payload.get("children", []):
        conf_name = child.get("name", "").lower()
        conf_abbr = child.get("abbreviation", "").lower()
        if "east" in conf_name or conf_abbr == "east":
            conf = "east"
        elif "west" in conf_name or conf_abbr == "west":
            conf = "west"
        else:
            continue

        for entry in child.get("standings", {}).get("entries", []):
            abbr = normalize_abbr(entry["team"]["abbreviation"])
            stats_by_name = {s.get("name"): s.get("value") for s in entry.get("stats", []) if "name" in s}
            wins = int(round(float(stats_by_name.get("wins", 0))))
            losses = int(round(float(stats_by_name.get("losses", 0))))
            team_conf[abbr] = conf
            official_records[abbr] = (wins, losses)

    if len(team_conf) != 30:
        raise RuntimeError(f"Expected 30 teams in ESPN standings, got {len(team_conf)}")

    return team_conf, official_records


def extract_score(competitor: dict[str, Any]) -> int:
    score = competitor.get("score")
    if isinstance(score, dict):
        if score.get("value") is not None:
            return int(round(float(score["value"])))
        if score.get("displayValue") is not None:
            return int(score["displayValue"])
    if isinstance(score, (int, float)):
        return int(round(score))
    if isinstance(score, str) and score.isdigit():
        return int(score)
    return 0


def fetch_all_regular_games(season_year: int) -> list[dict[str, Any]]:
    """Fetch all 30 team schedules and return deduplicated completed standard regular-season games."""
    schedules: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {
            pool.submit(fetch_json, SCHEDULE_URL.format(slug=slug, season_year=season_year)): slug
            for slug in ESPN_SLUGS
        }
        for fut in as_completed(futures):
            slug = futures[fut]
            try:
                schedules.append(fut.result())
            except Exception as exc:
                raise RuntimeError(f"Failed schedule fetch for '{slug}': {exc}") from exc

    games_by_id: dict[str, dict[str, Any]] = {}
    for sched in schedules:
        for ev in sched.get("events", []):
            ev_id = str(ev.get("id", ""))
            if not ev_id or ev_id in games_by_id:
                continue

            competitions = ev.get("competitions") or []
            if not competitions:
                continue
            comp = competitions[0]

            # Exclude non-standard games (e.g. NBA Cup Championship has slug 'commissioners-cup').
            comp_type = comp.get("type") or {}
            if comp_type.get("slug") != "standard":
                continue

            status_type = (comp.get("status") or {}).get("type") or {}
            if status_type.get("completed") is not True:
                continue

            competitors = comp.get("competitors") or []
            if len(competitors) != 2:
                continue

            c1, c2 = competitors[0], competitors[1]
            t1 = normalize_abbr(c1["team"]["abbreviation"])
            t2 = normalize_abbr(c2["team"]["abbreviation"])
            s1 = extract_score(c1)
            s2 = extract_score(c2)

            if c1.get("winner") is True:
                winner, loser = t1, t2
                w_pts, l_pts = s1, s2
            elif c2.get("winner") is True:
                winner, loser = t2, t1
                w_pts, l_pts = s2, s1
            elif s1 > s2:
                winner, loser = t1, t2
                w_pts, l_pts = s1, s2
            elif s2 > s1:
                winner, loser = t2, t1
                w_pts, l_pts = s2, s1
            else:
                continue

            utc_dt = datetime.fromisoformat(ev["date"].replace("Z", "+00:00"))
            eastern_date = utc_dt.astimezone(EASTERN_TZ).date().isoformat()

            games_by_id[ev_id] = {
                "id": ev_id,
                "date": eastern_date,
                "timestamp": ev["date"],
                "winner": winner,
                "loser": loser,
                "w_pts": w_pts,
                "l_pts": l_pts,
            }

    games = sorted(games_by_id.values(), key=lambda g: (g["date"], g["timestamp"], g["id"]))
    return games


def compute_h2h_pct(
    team: str,
    tied_group: list[str],
    h2h: dict[tuple[str, str], list[int]],
) -> float | None:
    wins = 0
    losses = 0
    for opp in tied_group:
        if opp == team:
            continue
        w, l = h2h[(team, opp)]
        wins += w
        losses += l
    total = wins + losses
    if total == 0:
        return None
    return wins / total


def sort_conference_teams(
    conf_teams: list[str],
    stats: dict[str, dict[str, int]],
    h2h: dict[tuple[str, str], list[int]],
) -> list[list[Any]]:
    active = [t for t in conf_teams if (stats[t]["w"] + stats[t]["l"]) > 0]
    if not active:
        return []

    def win_pct(t: str) -> float:
        w, l = stats[t]["w"], stats[t]["l"]
        return w / (w + l)

    def conf_pct(t: str) -> float:
        cw, cl = stats[t]["cw"], stats[t]["cl"]
        return cw / (cw + cl) if (cw + cl) > 0 else 0.0

    def pt_diff(t: str) -> int:
        return stats[t]["pf"] - stats[t]["pa"]

    # Group by rounded win percentage to apply tied-group head-to-head tiebreaker
    by_pct: dict[float, list[str]] = defaultdict(list)
    for t in active:
        by_pct[round(win_pct(t), 9)].append(t)

    ordered: list[str] = []
    for pct_val in sorted(by_pct.keys(), reverse=True):
        group = by_pct[pct_val]
        if len(group) == 1:
            ordered.extend(group)
            continue

        h2h_scores = {t: compute_h2h_pct(t, group, h2h) for t in group}
        use_h2h = all(val is not None for val in h2h_scores.values())

        group.sort(
            key=lambda t: (
                -(h2h_scores[t] if use_h2h and h2h_scores[t] is not None else 0.0),
                -conf_pct(t),
                -pt_diff(t),
                -stats[t]["w"],
                t,
            )
        )
        ordered.extend(group)

    return [[t, stats[t]["w"], stats[t]["l"]] for t in ordered]


def build_daily_standings(
    games: list[dict[str, Any]],
    team_conf: dict[str, str],
) -> tuple[list[str], dict[str, list[list[Any]]], dict[str, list[list[Any]]], dict[str, tuple[int, int]]]:
    stats: dict[str, dict[str, int]] = {
        t: {"w": 0, "l": 0, "cw": 0, "cl": 0, "pf": 0, "pa": 0}
        for t in team_conf
    }
    h2h: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])

    east_teams = sorted([t for t, c in team_conf.items() if c == "east"])
    west_teams = sorted([t for t, c in team_conf.items() if c == "west"])

    games_by_date: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for g in games:
        games_by_date[g["date"]].append(g)

    all_dates = sorted(games_by_date.keys())
    east_by_date: dict[str, list[list[Any]]] = {}
    west_by_date: dict[str, list[list[Any]]] = {}

    for d in all_dates:
        confs_played: set[str] = set()
        for g in games_by_date[d]:
            w_team, l_team = g["winner"], g["loser"]
            w_conf, l_conf = team_conf[w_team], team_conf[l_team]
            confs_played.add(w_conf)
            confs_played.add(l_conf)

            stats[w_team]["w"] += 1
            stats[l_team]["l"] += 1
            stats[w_team]["pf"] += g["w_pts"]
            stats[w_team]["pa"] += g["l_pts"]
            stats[l_team]["pf"] += g["l_pts"]
            stats[l_team]["pa"] += g["w_pts"]

            if w_conf == l_conf:
                stats[w_team]["cw"] += 1
                stats[l_team]["cl"] += 1

            h2h[(w_team, l_team)][0] += 1
            h2h[(l_team, w_team)][1] += 1

        if "east" in confs_played:
            east_by_date[d] = sort_conference_teams(east_teams, stats, h2h)
        if "west" in confs_played:
            west_by_date[d] = sort_conference_teams(west_teams, stats, h2h)

    final_records = {t: (stats[t]["w"], stats[t]["l"]) for t in team_conf}
    return all_dates, east_by_date, west_by_date, final_records


def validate_records(
    computed: dict[str, tuple[int, int]],
    official: dict[str, tuple[int, int]],
) -> list[str]:
    mismatches: list[str] = []
    for team in sorted(official.keys()):
        comp_rec = computed.get(team)
        off_rec = official[team]
        if comp_rec != off_rec:
            mismatches.append(f"{team}: computed {comp_rec} != ESPN official {off_rec}")
    return mismatches


def write_season_json(
    out_path: Path,
    payload_core: dict[str, Any],
) -> bool:
    """Write season JSON idempotently, preserving updatedAt when standings haven't changed."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.exists():
        try:
            existing = json.loads(out_path.read_text(encoding="utf-8"))
            same = (
                existing.get("season") == payload_core["season"]
                and existing.get("label") == payload_core["label"]
                and existing.get("source") == payload_core["source"]
                and existing.get("dates") == payload_core["dates"]
                and existing.get("east") == payload_core["east"]
                and existing.get("west") == payload_core["west"]
            )
            if same:
                return False
        except (OSError, json.JSONDecodeError):
            pass

    full_payload = {
        "season": payload_core["season"],
        "label": payload_core["label"],
        "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": payload_core["source"],
        "dates": payload_core["dates"],
        "east": payload_core["east"],
        "west": payload_core["west"],
    }
    out_path.write_text(json.dumps(full_payload, indent=2) + "\n", encoding="utf-8")
    return True


def ensure_seasons_manifest(season_id: str, label: str) -> None:
    manifest_path = DATA_DIR / "seasons.json"
    default_entries = [
        {"id": "2026-27", "label": "2026–27", "file": "data/2026-27.json", "live": True},
        {"id": "2025-26", "label": "2025–26", "file": "data/2025-26.json", "live": False},
    ]
    if manifest_path.exists():
        try:
            entries = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            entries = default_entries
    else:
        entries = default_entries

    if not any(item.get("id") == season_id for item in entries):
        entries.insert(
            0,
            {
                "id": season_id,
                "label": label,
                "file": f"data/{season_id}.json",
                "live": True,
            },
        )

    serialized = json.dumps(entries, indent=2, ensure_ascii=False) + "\n"
    if not manifest_path.exists() or manifest_path.read_text(encoding="utf-8") != serialized:
        manifest_path.write_text(serialized, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch daily NBA standings from ESPN.")
    parser.add_argument("--season", default="2026-27", help="Season ID (e.g. 2026-27 or 2025-26)")
    parser.add_argument(
        "--allow-mismatch",
        action="store_true",
        help="Write file even if computed W-L differs from ESPN standings summary",
    )
    args = parser.parse_args()

    season_id, season_year, label = parse_season_arg(args.season)
    print(f"Fetching {label} (ESPN season={season_year})...")

    team_conf, official_records = fetch_official_standings(season_year)
    games = fetch_all_regular_games(season_year)
    print(f"Fetched {len(games)} completed standard regular-season games.")

    dates, east_by_date, west_by_date, final_records = build_daily_standings(games, team_conf)
    mismatches = validate_records(final_records, official_records)
    if mismatches:
        msg = "Standings mismatch vs ESPN official records:\n  " + "\n  ".join(mismatches)
        if not args.allow_mismatch:
            raise RuntimeError(msg)
        print(f"WARNING: {msg}")
    else:
        print("Validated 30/30 teams match ESPN official W-L records.")

    out_path = DATA_DIR / f"{season_id}.json"
    changed = write_season_json(
        out_path,
        {
            "season": season_id,
            "label": label,
            "source": "ESPN",
            "dates": dates,
            "east": east_by_date,
            "west": west_by_date,
        },
    )
    ensure_seasons_manifest(season_id, label)
    print(
        f"{'Updated' if changed else 'Unchanged'} {out_path} "
        f"({len(dates)} dates, {len(east_by_date)} East snapshots, {len(west_by_date)} West snapshots)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
