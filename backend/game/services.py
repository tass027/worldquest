"""
Game services shared by views and the duel consumer: seasons, scoring, save validation and the
deterministic daily challenge. Kept free of HTTP concerns so they are easy to test.
"""
import datetime as dt

from django.db import transaction

from .models import (
    Achievement,
    Appearance,
    Country,
    DailyChallenge,
    LeaderboardEntry,
    Question,
    SaveGame,
    UserAchievement,
    UserCard,
)
from .rng import create_rng, hash_seed, shuffle

MAX_SAVE_BYTES = 200_000
POINTS_PER_CONQUEST = 400
MAX_XP = 50_000  # far above what the campaign can award; rejects obviously forged saves


def season_of(day: dt.date | None = None) -> int:
    """Same formula as frontend/src/game/daily.ts seasonOf: quarterly seasons from 2026."""
    day = day or dt.datetime.now(dt.UTC).date()
    return (day.year - 2026) * 4 + (day.month - 1) // 3 + 1


def score_of(data: dict) -> tuple[int, int]:
    """Leaderboard score from a save: XP plus a bonus per conquered country. Returns (score, conquered)."""
    known = set(Country.objects.values_list("code", flat=True))
    progress = data.get("progress") or {}
    conquered = sum(1 for code, p in progress.items() if code in known and isinstance(p, dict) and p.get("conquered") is True)
    xp = data.get("xp", 0)
    xp = int(xp) if isinstance(xp, (int, float)) else 0
    xp = max(0, min(MAX_XP, xp))
    return xp + conquered * POINTS_PER_CONQUEST, conquered


class SaveError(ValueError):
    pass


def validate_save(data) -> dict:
    import json

    if not isinstance(data, dict):
        raise SaveError("not_an_object")
    if len(json.dumps(data)) > MAX_SAVE_BYTES:
        raise SaveError("too_large")
    if not isinstance(data.get("progress", {}), dict):
        raise SaveError("bad_progress")
    return data


@transaction.atomic
def store_save(user, data: dict) -> SaveGame:
    """Stores the client save (last write wins) and refreshes derived tables and the leaderboard."""
    data = validate_save(data)
    updated = int(data.get("updatedAt") or 0)
    save, _ = SaveGame.objects.select_for_update().get_or_create(user=user, defaults={"data": data, "client_updated_at": updated})
    if updated >= save.client_updated_at:
        save.data = data
        save.client_updated_at = updated
        save.save()
    d = save.data
    codes = set(Country.objects.values_list("code", flat=True))
    for code in set(d.get("cards") or []) & codes:
        UserCard.objects.get_or_create(user=user, country_id=code)
    known_ach = set(Achievement.objects.values_list("code", flat=True))
    for code in set(d.get("achievements") or []) & known_ach:
        UserAchievement.objects.get_or_create(user=user, achievement_id=code)
    if isinstance(d.get("avatar"), dict):
        Appearance.objects.update_or_create(user=user, defaults={"data": d["avatar"]})
    score, conquered = score_of(d)
    entry, _ = LeaderboardEntry.objects.get_or_create(user=user, season=season_of())
    if score >= entry.score:
        entry.score, entry.conquered = score, conquered
        entry.save()
    return save


def daily_question_ids(day: dt.date, count: int = 5) -> list[str]:
    """Port of dailyQuestions(): shuffle the non-ordering questions with the date seed."""
    existing = DailyChallenge.objects.filter(date=day).first()
    if existing:
        return existing.question_ids
    pool = list(Question.objects.exclude(qtype="order").order_by("position").values_list("id", flat=True))
    ids = shuffle(pool, create_rng(hash_seed(f"daily:{day.isoformat()}")))[:count]
    DailyChallenge.objects.get_or_create(date=day, defaults={"question_ids": ids})
    return ids
