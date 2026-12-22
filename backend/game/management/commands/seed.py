"""
Seeds content from the shared JSON used by the frontend (shared/countries.json, shared/questions.json)
plus unit and achievement catalogues (mirroring frontend/src/game/armory.ts and achievements.ts).
Idempotent: safe to run on every container start.
"""
import datetime as dt
import json

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from game.models import Achievement, Country, Question, Season, Unit
from game.services import season_of

UNITS = {"infantry": (50, 6, 6, 5), "armor": (150, 14, 13, 3), "air": (220, 17, 5, 10), "navy": (260, 15, 15, 6)}
ACHIEVEMENTS = {
    "first_conquest": 100, "perfect_quiz": 150, "scholar": 300, "no_losses": 200, "streak_5": 120, "mediterranean": 400,
    "collector": 250, "games_master": 300, "daily_3": 150, "engineer": 150, "around_the_world": 1000,
}


class Command(BaseCommand):
    help = "Load countries, questions, units, achievements and the current season."

    @transaction.atomic
    def handle(self, *args, **opts):
        shared = settings.SHARED_DIR
        countries = json.loads((shared / "countries.json").read_text(encoding="utf-8"))
        for i, c in enumerate(countries["countries"]):
            Country.objects.update_or_create(code=c["id"], defaults={
                "iso2": c["iso2"], "region": c["region"], "order": i, "level": c["level"], "boss": c["boss"], "name": c["name"],
                "capital": c["capital"], "requires": c["requires"], "minigame": c["minigame"], "lat": c["lat"], "lon": c["lon"],
                "accent": c["accent"],
            })
        bank = json.loads((shared / "questions.json").read_text(encoding="utf-8"))["questions"]
        for i, q in enumerate(bank):
            Question.objects.update_or_create(id=q["id"], defaults={
                "country_id": q["country"], "category": q["category"], "qtype": q["type"], "difficulty": q["difficulty"],
                "text": q["text"], "answers": q["answers"], "correct": q["correct"], "explanation": q["explanation"],
                "hint": q["hint"], "media": q.get("media"), "position": i,
            })
        for code, (cost, atk, dfn, spd) in UNITS.items():
            Unit.objects.update_or_create(code=code, defaults={"cost": cost, "attack": atk, "defense": dfn, "speed": spd})
        for code, reward in ACHIEVEMENTS.items():
            Achievement.objects.update_or_create(code=code, defaults={"reward": reward})
        n = season_of()
        year = 2026 + (n - 1) // 4
        q = (n - 1) % 4
        start = dt.date(year, q * 3 + 1, 1)
        end = (dt.date(year + (q == 3), (q * 3 + 3) % 12 + 1, 1) - dt.timedelta(days=1))
        Season.objects.update_or_create(number=n, defaults={"starts": start, "ends": end})
        self.stdout.write(self.style.SUCCESS(f"Seeded {len(countries['countries'])} countries, {len(bank)} questions, season {n}."))
