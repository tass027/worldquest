"""
Game data models (spec §5.2). Content (countries, questions, units, achievements) is seeded from the
shared JSON used by the frontend, so both sides always agree. Player progress is stored as the
client's save document plus a few derived, queryable tables (cards, achievements, leaderboard).
"""
from django.conf import settings
from django.db import models

User = settings.AUTH_USER_MODEL


class Country(models.Model):
    code = models.CharField(primary_key=True, max_length=3)
    iso2 = models.CharField(max_length=2)
    region = models.CharField(max_length=32)
    order = models.PositiveSmallIntegerField(default=0)
    level = models.PositiveSmallIntegerField()
    boss = models.BooleanField(default=False)
    name = models.JSONField(help_text="{en, it, ar}")
    capital = models.JSONField()
    requires = models.JSONField(default=list)
    minigame = models.CharField(max_length=16)
    lat = models.FloatField()
    lon = models.FloatField()
    accent = models.JSONField(default=list)

    class Meta:
        ordering = ["order"]
        verbose_name_plural = "countries"

    def __str__(self) -> str:
        return self.code


class Question(models.Model):
    TYPES = [("mcq", "Multiple choice"), ("tf", "True/false"), ("photo", "Photo"), ("order", "Ordering"), ("audio", "Audio")]
    id = models.CharField(primary_key=True, max_length=32)
    country = models.ForeignKey(Country, on_delete=models.CASCADE, related_name="questions")
    category = models.CharField(max_length=32)
    qtype = models.CharField(max_length=8, choices=TYPES)
    difficulty = models.PositiveSmallIntegerField()
    text = models.JSONField()
    answers = models.JSONField()
    correct = models.PositiveSmallIntegerField()
    explanation = models.JSONField()
    hint = models.JSONField()
    media = models.JSONField(null=True, blank=True)
    position = models.PositiveIntegerField(default=0, help_text="Order in the shared bank (daily challenge determinism).")

    class Meta:
        ordering = ["position"]

    def all_languages(self) -> dict:
        """Question in every language (duels: each player reads it in their own), without the answer."""
        return {"id": self.id, "country": self.country_id, "type": self.qtype, "difficulty": self.difficulty,
                "text": self.text, "answers": self.answers, "media": self.media}

    def localized(self, lang: str, reveal: bool = False) -> dict:
        pick = lambda d: d.get(lang) or d.get("en")  # noqa: E731
        out = {
            "id": self.id, "country": self.country_id, "category": self.category, "type": self.qtype,
            "difficulty": self.difficulty, "text": pick(self.text), "answers": [pick(a) for a in self.answers],
            "media": self.media,
        }
        if reveal:
            out.update(correct=self.correct, explanation=pick(self.explanation), hint=pick(self.hint))
        return out


class Unit(models.Model):
    code = models.CharField(primary_key=True, max_length=16)
    cost = models.PositiveIntegerField()
    attack = models.PositiveSmallIntegerField()
    defense = models.PositiveSmallIntegerField()
    speed = models.PositiveSmallIntegerField()


class Achievement(models.Model):
    code = models.CharField(primary_key=True, max_length=32)
    reward = models.PositiveIntegerField(default=0)


class Season(models.Model):
    number = models.PositiveIntegerField(primary_key=True)
    starts = models.DateField()
    ends = models.DateField()


class SaveGame(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="savegame")
    data = models.JSONField()
    client_updated_at = models.BigIntegerField(default=0, help_text="Client timestamp (ms) for last-write-wins sync.")
    updated_at = models.DateTimeField(auto_now=True)


class Appearance(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="appearance")
    data = models.JSONField()


class UserCard(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="cards")
    country = models.ForeignKey(Country, on_delete=models.CASCADE)

    class Meta:
        unique_together = [("user", "country")]


class UserAchievement(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="achievements")
    achievement = models.ForeignKey(Achievement, on_delete=models.CASCADE)

    class Meta:
        unique_together = [("user", "achievement")]


class LeaderboardEntry(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="leaderboard")
    season = models.PositiveIntegerField(db_index=True)
    score = models.PositiveIntegerField(default=0)
    conquered = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("user", "season")]
        ordering = ["-score", "updated_at"]


class DailyChallenge(models.Model):
    date = models.DateField(primary_key=True)
    question_ids = models.JSONField()


class DailyResult(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="daily_results")
    date = models.DateField()
    score = models.PositiveIntegerField()
    correct = models.PositiveSmallIntegerField()

    class Meta:
        unique_together = [("user", "date")]


class DuelRoom(models.Model):
    """A friend duel: two players answer the same five questions; state lives here (multi-worker safe)."""
    code = models.CharField(primary_key=True, max_length=12)
    country = models.ForeignKey(Country, on_delete=models.CASCADE)
    lang = models.CharField(max_length=2, default="en")
    status = models.CharField(max_length=8, default="lobby", choices=[("lobby", "lobby"), ("playing", "playing"), ("done", "done")])
    players = models.JSONField(default=list)
    question_ids = models.JSONField(default=list)
    round = models.PositiveSmallIntegerField(default=0)
    answers = models.JSONField(default=dict, help_text="{round: {username: {answer, ms}}}")
    scores = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
