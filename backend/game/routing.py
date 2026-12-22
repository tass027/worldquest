from django.urls import re_path

from .consumers import DuelConsumer

websocket_urlpatterns = [re_path(r"^ws/duel/(?P<code>[A-Z0-9]{4,12})/$", DuelConsumer.as_asgi())]
