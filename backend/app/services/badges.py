"""Badges and win streaks, derived from a player's confirmed matches. Nothing is stored, so a badge can
never go stale or be edited: change the rules here and everyone's badges update.

An *event* is one confirmed, decisive match from one player's point of view:
  {id, fmt: 'singles'|'doubles', won: bool, surface: str|None, competition: bool, upset: bool, rating_after: int|None}
`events` must be in play order (oldest first)."""

START_RATING = 1000
UPSET_GAP = 100        # beating someone rated this many points higher earns Giant Killer

# key, emoji, name, description, metric, target
CATALOG = [
    ("first_match",  "🎾", "First Match",       "Play your first confirmed match",          "played",      1),
    ("regular",      "📅", "Regular",           "Play 5 confirmed matches",                 "played",      5),
    ("club_player",  "🏟️", "Club Player",       "Play 25 confirmed matches",                "played",      25),
    ("veteran",      "🎖️", "Veteran",           "Play 50 confirmed matches",                "played",      50),
    ("first_win",    "🥇", "First Win",         "Win your first confirmed match",           "wins",        1),
    ("ten_wins",     "🔟", "Double Digits",     "Win 10 matches",                           "wins",        10),
    ("streak_3",     "🔥", "Hot Streak",        "Win 3 matches in a row",                   "best_streak", 3),
    ("streak_5",     "⚡", "On Fire",           "Win 5 matches in a row",                   "best_streak", 5),
    ("streak_10",    "🚀", "Unstoppable",       "Win 10 matches in a row",                  "best_streak", 10),
    ("giant_killer", "⚔️", "Giant Killer",      "Beat a player rated 100+ points above you", "upsets",     1),
    ("hard_5",       "🏙️", "Hard Court Pro",    "Win 5 matches on hard courts",             "wins_hard",   5),
    ("clay_5",       "🧱", "Clay Specialist",   "Win 5 matches on clay",                    "wins_clay",   5),
    ("grass_5",      "🌿", "Grass Specialist",  "Win 5 matches on grass",                   "wins_grass",  5),
    ("doubles",      "🤝", "Doubles Debut",     "Play a confirmed doubles match",           "doubles",     1),
    ("competitor",   "🎟️", "Competitor",        "Play a match in a ladder, league or knockout", "comp_matches", 1),
    ("champion",     "👑", "Champion",          "Win a competition",                        "titles",      1),
    ("rated_1100",   "📈", "Rated 1100",        "Reach a singles rating of 1100",           "peak_rating", 1100),
    ("rated_1200",   "💎", "Rated 1200",        "Reach a singles rating of 1200",           "peak_rating", 1200),
]


def streaks(events: list) -> tuple:
    """(current_win_streak, best_win_streak) over every format, oldest event first."""
    cur = best = 0
    for e in events:
        cur = cur + 1 if e["won"] else 0
        best = max(best, cur)
    return cur, best


def compute(events: list, titles: int = 0) -> dict:
    cur, best = streaks(events)
    metrics = {
        "played": len(events),
        "wins": sum(1 for e in events if e["won"]),
        "best_streak": best,
        "upsets": sum(1 for e in events if e["won"] and e.get("upset")),
        "doubles": sum(1 for e in events if e["fmt"] == "doubles"),
        "comp_matches": sum(1 for e in events if e.get("competition")),
        "titles": titles,
        "peak_rating": max([e["rating_after"] for e in events if e["fmt"] == "singles" and e.get("rating_after")] or [0]),
    }
    for sfc in ("hard", "clay", "grass"):
        metrics[f"wins_{sfc}"] = sum(1 for e in events if e["won"] and (e.get("surface") or "").lower() == sfc)
    badges = []
    for key, emoji, name, desc, metric, target in CATALOG:
        have = metrics[metric]
        earned = have >= target
        if metric == "peak_rating":      # measured in points above the starting rating, so the bar is meaningful
            prog, tgt = max(0, min(have, target) - START_RATING) if have else 0, target - START_RATING
        else:
            prog, tgt = min(have, target), target
        badges.append({"key": key, "emoji": emoji, "name": name, "desc": desc, "earned": earned, "progress": prog, "target": tgt})
    return {"badges": badges, "earned_count": sum(1 for b in badges if b["earned"]),
            "current_win_streak": cur, "best_win_streak": best}


def newly_earned(before: dict, after: dict) -> list:
    had = {b["key"] for b in before["badges"] if b["earned"]}
    return [b for b in after["badges"] if b["earned"] and b["key"] not in had]
