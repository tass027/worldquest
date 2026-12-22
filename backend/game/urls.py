from django.urls import path

from . import views

urlpatterns = [
    path("countries/", views.countries),
    path("questions/", views.questions),
    path("questions/check/", views.check_answer),
    path("save/", views.save),
    path("leaderboard/", views.leaderboard),
    path("daily/", views.daily),
    path("duels/", views.create_duel),
]
