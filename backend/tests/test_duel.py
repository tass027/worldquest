"""WebSocket friend duel: auth, lobby, five synchronized rounds, scoring and the winner."""
import pytest
from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth.models import User
from rest_framework_simplejwt.tokens import AccessToken

from game.models import Country, DuelRoom, Question
from worldquest.asgi import application

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.asyncio]


@database_sync_to_async
def setup_room():
    from django.core.management import call_command

    call_command("seed", verbosity=0)
    a = User.objects.create_user("ana_1", password="x" * 12)
    b = User.objects.create_user("bob_2", password="x" * 12)
    DuelRoom.objects.create(code="ABC123", country=Country.objects.get(code="TUN"), lang="it")
    return str(AccessToken.for_user(a)), str(AccessToken.for_user(b))


@database_sync_to_async
def correct_of(qid):
    return Question.objects.get(pk=qid).correct


def ws(token):
    return WebsocketCommunicator(application, f"/ws/duel/ABC123/?token={token}", headers=[(b"origin", b"http://localhost")])


async def test_rejects_anonymous():
    await setup_room()
    c = WebsocketCommunicator(application, "/ws/duel/ABC123/", headers=[(b"origin", b"http://localhost")])
    ok, code = await c.connect()
    assert not ok and code == 4401


async def test_full_duel():
    ta, tb = await setup_room()
    a, b = ws(ta), ws(tb)
    assert (await a.connect())[0]
    assert (await a.receive_json_from())["players"] == ["ana_1"]
    assert (await b.connect())[0]
    for c in (a, b):
        assert (await c.receive_json_from())["type"] == "lobby"
    for rnd in range(5):
        qa = await a.receive_json_from()
        await b.receive_json_from()
        assert qa["type"] == "question" and qa["round"] == rnd and "correct" not in qa["question"]
        right = await correct_of(qa["question"]["id"])
        await a.send_json_to({"type": "answer", "round": rnd, "answer": right, "ms": 2000})
        await b.send_json_to({"type": "answer", "round": rnd, "answer": None, "ms": 20000})
        res = await a.receive_json_from()
        await b.receive_json_from()
        assert res["type"] == "round" and res["results"]["ana_1"]["correct"] and res["results"]["bob_2"]["points"] == 0
    end = await a.receive_json_from()
    assert end["type"] == "end" and end["winner"] == "ana_1" and end["scores"]["ana_1"] == 5 * 145
    await a.disconnect()
    await b.disconnect()


async def test_third_player_rejected():
    ta, tb = await setup_room()

    @database_sync_to_async
    def third():
        return str(AccessToken.for_user(User.objects.create_user("cyd_3", password="x" * 12)))

    tc = await third()
    a, b, c = ws(ta), ws(tb), ws(tc)
    await a.connect()
    await b.connect()
    ok, code = await c.connect()
    assert not ok and code == 4404
    await a.disconnect()
    await b.disconnect()
