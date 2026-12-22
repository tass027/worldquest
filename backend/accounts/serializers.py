"""Registration with explicit consent; usernames are public on the leaderboard, emails never are."""
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .models import Profile

User = get_user_model()


class RegisterSerializer(serializers.Serializer):
    username = serializers.RegexField(r"^[A-Za-z0-9_.-]{3,20}$", max_length=20)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    email = serializers.EmailField(required=False, allow_blank=True)
    consent = serializers.BooleanField()
    language = serializers.ChoiceField(choices=["en", "fr", "it", "ar"], required=False, default="en")

    def validate_username(self, value: str) -> str:
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("taken")
        return value

    def validate_consent(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("required")
        return value

    def validate(self, attrs):
        validate_password(attrs["password"], User(username=attrs["username"]))
        return attrs

    @transaction.atomic
    def create(self, data):
        user = User.objects.create_user(username=data["username"], password=data["password"], email=data.get("email", ""))
        Profile.objects.create(user=user, consent=True, consent_at=timezone.now(), language=data.get("language", "en"))
        return user


class MeSerializer(serializers.Serializer):
    username = serializers.CharField()
    email = serializers.EmailField()
    language = serializers.CharField(source="profile.language")
    consent_at = serializers.DateTimeField(source="profile.consent_at")
    date_joined = serializers.DateTimeField()
