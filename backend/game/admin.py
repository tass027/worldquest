from django.contrib import admin

from . import models

admin.site.register(models.Country)
admin.site.register(models.Unit)
admin.site.register(models.Achievement)
admin.site.register(models.Season)


@admin.register(models.Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ("id", "country", "qtype", "difficulty", "category")
    list_filter = ("country", "qtype", "difficulty")


@admin.register(models.LeaderboardEntry)
class LeaderboardAdmin(admin.ModelAdmin):
    list_display = ("user", "season", "score", "conquered")
    list_filter = ("season",)


@admin.register(models.DuelRoom)
class DuelAdmin(admin.ModelAdmin):
    list_display = ("code", "country", "status", "round", "created_at")
