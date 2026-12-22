"""Player profile: consent record (GDPR-style) and preferred language. Users are Django's own."""
from django.conf import settings
from django.db import models


class Profile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    consent = models.BooleanField(default=False, help_text="Accepted the privacy notice (required to sign up).")
    consent_at = models.DateTimeField(null=True, blank=True)
    language = models.CharField(max_length=2, default="en", choices=settings.LANGUAGES)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"Profile({self.user.username})"
