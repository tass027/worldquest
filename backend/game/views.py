"""REST endpoints: public content (countries, questions), saves, leaderboard, daily challenge, duels."""
import datetime as dt
import secrets

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import Country, DailyResult, DuelRoom, LeaderboardEntry, Question, SaveGame
from .services import SaveError, daily_question_ids, season_of, store_save

LANGS = {"en", "fr", "it", "ar"}


def _lang(request) -> str:
    lang = request.query_params.get("lang", "en")
    return lang if lang in LANGS else "en"


@api_view(["GET"])
@permission_classes([AllowAny])
def countries(request):
    lang = _lang(request)
    return Response([
        {"code": c.code, "iso2": c.iso2, "region": c.region, "level": c.level, "boss": c.boss, "name": c.name.get(lang),
         "capital": c.capital.get(lang), "requires": c.requires, "minigame": c.minigame, "lat": c.lat, "lon": c.lon}
        for c in Country.objects.all()
    ])


@api_view(["GET"])
@permission_classes([AllowAny])
def questions(request):
    """Questions for a country in one language. Answers are not revealed (check them via /questions/check/)."""
    lang = _lang(request)
    qs = Question.objects.select_related("country")
    country = request.query_params.get("country")
    if country:
        qs = qs.filter(country_id=country.upper())
    try:
        difficulty = int(request.query_params.get("difficulty", 0))
    except ValueError:
        difficulty = 0
    if difficulty:
        qs = qs.filter(difficulty=difficulty)
    return Response([q.localized(lang) for q in qs[:200]])


@api_view(["POST"])
@permission_classes([AllowAny])
def check_answer(request):
    q = Question.objects.filter(pk=request.data.get("id")).first()
    if not q:
        return Response({"detail": "not_found"}, status=status.HTTP_404_NOT_FOUND)
    answer = request.data.get("answer")
    if q.qtype == "order":
        correct = answer == list(range(len(q.answers)))
    else:
        correct = answer == q.correct
    info = q.localized(_lang(request), reveal=True)
    return Response({"correct": correct, "correct_index": q.correct, "explanation": info["explanation"]})


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def save(request):
    if request.method == "PUT":
        try:
            s = store_save(request.user, request.data.get("data"))
        except SaveError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"updated_at": s.client_updated_at})
    s = SaveGame.objects.filter(user=request.user).first()
    return Response({"data": s.data if s else None, "updated_at": s.client_updated_at if s else 0})


@api_view(["GET"])
@permission_classes([AllowAny])
def leaderboard(request):
    try:
        season = int(request.query_params.get("season") or season_of())
    except ValueError:
        season = season_of()
    rows = LeaderboardEntry.objects.filter(season=season).select_related("user")[:100]
    data = [{"rank": i + 1, "username": r.user.username, "score": r.score, "conquered": r.conquered, "season": season} for i, r in enumerate(rows)]
    return Response(data)


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def daily(request):
    today = dt.datetime.now(dt.UTC).date()
    if request.method == "GET":
        ids = daily_question_ids(today)
        lang = _lang(request)
        qs = {q.id: q for q in Question.objects.filter(id__in=ids)}
        return Response({"date": today.isoformat(), "questions": [qs[i].localized(lang) for i in ids if i in qs]})
    if not request.user.is_authenticated:
        return Response(status=status.HTTP_401_UNAUTHORIZED)
    try:
        score = max(0, min(5000, int(request.data.get("score", 0))))
        correct = max(0, min(5, int(request.data.get("correct", 0))))
    except (TypeError, ValueError):
        return Response({"detail": "bad_result"}, status=status.HTTP_400_BAD_REQUEST)
    obj, created = DailyResult.objects.get_or_create(user=request.user, date=today, defaults={"score": score, "correct": correct})
    return Response({"first": created, "score": obj.score}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_duel(request):
    """Creates a duel room for a country; share the code with a friend."""
    code = (request.data.get("country") or "TUN").upper()
    country = Country.objects.filter(code=code).first()
    if not country:
        return Response({"detail": "unknown_country"}, status=status.HTTP_400_BAD_REQUEST)
    room = DuelRoom.objects.create(code=secrets.token_hex(3).upper(), country=country, lang=_lang(request))
    return Response({"code": room.code, "country": country.code}, status=status.HTTP_201_CREATED)
