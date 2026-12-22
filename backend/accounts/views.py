"""Account endpoints: register (consent required), profile, data export and account deletion."""
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .models import Profile
from .serializers import MeSerializer, RegisterSerializer


class RegisterThrottle(AnonRateThrottle):
    rate = "10/hour"


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RegisterThrottle])
def register(request):
    s = RegisterSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    user = s.save()
    return Response({"username": user.username}, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def me(request):
    user = request.user
    Profile.objects.get_or_create(user=user)
    if request.method == "DELETE":
        # Right to erasure: cascades to the save, leaderboard entries and duel history.
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if request.method == "PATCH":
        lang = request.data.get("language")
        if lang in ("en", "fr", "it", "ar"):
            user.profile.language = lang
            user.profile.save(update_fields=["language"])
    return Response(MeSerializer(user).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def export(request):
    """Everything stored about the player, as JSON (data portability)."""
    from game.models import DailyResult, LeaderboardEntry, SaveGame

    user = request.user
    save = SaveGame.objects.filter(user=user).first()
    return Response(
        {
            "account": MeSerializer(user).data,
            "save": save.data if save else None,
            "leaderboard": list(LeaderboardEntry.objects.filter(user=user).values("season", "score", "conquered")),
            "daily": list(DailyResult.objects.filter(user=user).values("date", "score", "correct")),
        }
    )
