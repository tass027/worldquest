"""REST API: accounts (consent, delete, export), content, saves, leaderboard, daily challenge."""
import datetime as dt

import pytest
from django.contrib.auth.models import User

from game.models import DailyChallenge, LeaderboardEntry, Question, UserCard
from game.rng import create_rng, hash_seed
from game.services import daily_question_ids, score_of, season_of
from tests.conftest import make_user

pytestmark = pytest.mark.django_db


def save_doc(conquered=("TUN",), xp=300, updated=1000):
    return {"xp": xp, "updatedAt": updated, "progress": {c: {"conquered": True} for c in conquered}, "cards": list(conquered),
            "achievements": ["first_conquest"], "avatar": {"skin": "#c98e66"}}


def test_seed_loads_shared_content(seeded):
    assert Question.objects.count() == 240
    assert Question.objects.filter(country_id="TUN").count() == 20


def test_register_requires_consent(client_api, seeded):
    r = client_api.post("/api/auth/register/", {"username": "abc_def", "password": "Str0ng-pass-42", "consent": False}, format="json")
    assert r.status_code == 400
    assert "consent" in r.json()


def test_register_rejects_weak_password_and_duplicate(client_api, seeded):
    assert client_api.post("/api/auth/register/", {"username": "abcdef", "password": "password", "consent": True}, format="json").status_code == 400
    make_user(client_api, "abcdef")
    assert client_api.post("/api/auth/register/", {"username": "ABCDEF", "password": "Str0ng-pass-42", "consent": True}, format="json").status_code == 400


def test_me_export_and_delete(auth):
    assert auth.get("/api/auth/me/").json()["username"] == "commander1"
    auth.put("/api/save/", {"data": save_doc()}, format="json")
    exp = auth.get("/api/auth/me/export/").json()
    assert exp["save"]["xp"] == 300
    assert auth.delete("/api/auth/me/").status_code == 204
    assert not User.objects.filter(username="commander1").exists()
    assert LeaderboardEntry.objects.count() == 0


def test_save_roundtrip_last_write_wins(auth):
    assert auth.get("/api/save/").json() == {"data": None, "updated_at": 0}
    auth.put("/api/save/", {"data": save_doc(updated=2000)}, format="json")
    auth.put("/api/save/", {"data": save_doc(xp=1, updated=1500)}, format="json")  # older: ignored
    assert auth.get("/api/save/").json()["data"]["xp"] == 300
    assert UserCard.objects.filter(country_id="TUN").count() == 1


def test_save_rejects_bad_payloads(auth):
    assert auth.put("/api/save/", {"data": [1, 2]}, format="json").status_code == 400
    assert auth.put("/api/save/", {"data": {"progress": [], "updatedAt": 1}}, format="json").status_code == 400


def test_score_ignores_unknown_countries_and_clamps_xp(seeded):
    score, conquered = score_of({"xp": 10**9, "progress": {"TUN": {"conquered": True}, "XXX": {"conquered": True}}})
    assert conquered == 1
    assert score == 50_000 + 400


def test_leaderboard_orders_by_score(client_api, seeded):
    for name, xp in (("alpha_1", 100), ("bravo_2", 900)):
        tok = make_user(client_api, name)
        client_api.credentials(HTTP_AUTHORIZATION=f"Bearer {tok['access']}")
        client_api.put("/api/save/", {"data": save_doc(xp=xp)}, format="json")
    client_api.credentials()
    rows = client_api.get("/api/leaderboard/").json()
    assert [r["username"] for r in rows] == ["bravo_2", "alpha_1"]
    assert rows[0]["season"] == season_of()
    assert "email" not in rows[0]


def test_questions_are_localized_without_answers(client_api, seeded):
    qs = client_api.get("/api/questions/?country=ITA&lang=ar").json()
    assert len(qs) == 20
    assert "correct" not in qs[0]
    q = Question.objects.get(pk=qs[0]["id"])
    assert qs[0]["text"] == q.text["ar"]
    r = client_api.post("/api/questions/check/?lang=it", {"id": q.id, "answer": q.correct}, format="json").json()
    assert r["correct"] is True and r["explanation"] == q.explanation["it"]


def test_daily_is_deterministic_and_matches_client_algorithm(seeded):
    day = dt.date(2026, 12, 20)
    ids = daily_question_ids(day)
    assert len(ids) == 5 and DailyChallenge.objects.filter(date=day).exists()
    # Same PRNG as the client: mulberry32(FNV-1a("daily:2026-12-20")).
    rng = create_rng(hash_seed("daily:2026-12-20"))
    assert round(rng(), 10) == 0.6736950739


def test_daily_result_only_first_counts(auth):
    assert auth.post("/api/daily/", {"score": 400, "correct": 4}, format="json").status_code == 201
    r = auth.post("/api/daily/", {"score": 900, "correct": 5}, format="json")
    assert r.status_code == 200 and r.json()["score"] == 400


def test_anonymous_cannot_save(client_api, seeded):
    assert client_api.get("/api/save/").status_code == 401
