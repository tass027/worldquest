"""WSGI entry point (admin / management only; the game server runs on ASGI)."""
import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "worldquest.settings")
application = get_wsgi_application()
