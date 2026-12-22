"""
Friend duel over WebSockets (spec §4.11): two signed-in players join a room and answer the same five
questions about one country, each reading them in their own language. Each correct answer scores 100 plus a speed
bonus (up to 50). The server keeps the authoritative state in the DuelRoom row, so it works with
several ASGI workers behind Redis.

Protocol (JSON):
  client → {"type": "answer", "round": n, "answer": index|null, "ms": elapsed}
  server → {"type": "lobby", "players": [...]}
           {"type": "question", "round": n, "total": 5, "question": {...}, "seconds": 20}
           {"type": "round", "round": n, "correct": index, "results": {user: {correct, points}}, "scores": {...}}
           {"type": "end", "scores": {...}, "winner": username|null}
           {"type": "error", "code": "..."}
"""
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.db import transaction

from .models import DuelRoom, Question
from .rng import create_rng, hash_seed, shuffle

ROUNDS = 5
SECONDS = 20


class DuelConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        self.code = self.scope["url_route"]["kwargs"]["code"]
        self.group = f"duel_{self.code}"
        self.username = user.username
        joined = await self.join()
        if joined is None:
            await self.close(code=4404)
            return
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()
        players, started = joined
        await self.channel_layer.group_send(self.group, {"type": "relay", "payload": {"type": "lobby", "players": players}})
        if started:
            await self.broadcast_question(0)

    async def disconnect(self, code):
        if hasattr(self, "group"):
            await self.channel_layer.group_discard(self.group, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content.get("type") != "answer":
            return
        result = await self.record(content.get("round"), content.get("answer"), content.get("ms"))
        if result is None:
            return
        await self.channel_layer.group_send(self.group, {"type": "relay", "payload": result["round"]})
        if result.get("end"):
            await self.channel_layer.group_send(self.group, {"type": "relay", "payload": result["end"]})
        elif result.get("next") is not None:
            await self.broadcast_question(result["next"])

    async def relay(self, event):
        await self.send_json(event["payload"])

    async def broadcast_question(self, rnd: int):
        q = await self.question_payload(rnd)
        await self.channel_layer.group_send(self.group, {"type": "relay", "payload": q})

    # ---------------- database ----------------

    @database_sync_to_async
    def join(self):
        with transaction.atomic():
            room = DuelRoom.objects.select_for_update().filter(code=self.code).first()
            if not room or room.status == "done":
                return None
            if self.username not in room.players:
                if len(room.players) >= 2:
                    return None
                room.players.append(self.username)
                room.scores[self.username] = 0
            started = False
            if len(room.players) == 2 and room.status == "lobby":
                pool = list(Question.objects.filter(country=room.country).exclude(qtype="order").order_by("position").values_list("id", flat=True))
                room.question_ids = shuffle(pool, create_rng(hash_seed(f"duel:{room.code}")))[:ROUNDS]
                room.status = "playing"
                started = True
            room.save()
            return list(room.players), started

    @database_sync_to_async
    def question_payload(self, rnd: int) -> dict:
        room = DuelRoom.objects.get(code=self.code)
        q = Question.objects.get(pk=room.question_ids[rnd])
        return {"type": "question", "round": rnd, "total": len(room.question_ids), "question": q.all_languages(), "seconds": SECONDS}

    @database_sync_to_async
    def record(self, rnd, answer, ms):
        with transaction.atomic():
            room = DuelRoom.objects.select_for_update().get(code=self.code)
            if room.status != "playing" or rnd != room.round or self.username not in room.players:
                return None
            key = str(rnd)
            answers = room.answers.setdefault(key, {})
            if self.username in answers:
                return None
            try:
                ms = max(0, min(SECONDS * 1000, int(ms)))
            except (TypeError, ValueError):
                ms = SECONDS * 1000
            answers[self.username] = {"answer": answer, "ms": ms}
            if len(answers) < len(room.players):
                room.save()
                return None
            q = Question.objects.get(pk=room.question_ids[rnd])
            results = {}
            for user, a in answers.items():
                ok = a["answer"] == q.correct
                pts = 100 + round(50 * (1 - a["ms"] / (SECONDS * 1000))) if ok else 0
                room.scores[user] = room.scores.get(user, 0) + pts
                results[user] = {"correct": ok, "points": pts}
            out = {"round": {"type": "round", "round": rnd, "correct": q.correct, "results": results, "scores": dict(room.scores)}}
            room.round += 1
            if room.round >= len(room.question_ids):
                room.status = "done"
                ranked = sorted(room.scores.items(), key=lambda kv: -kv[1])
                winner = ranked[0][0] if len(ranked) > 1 and ranked[0][1] != ranked[1][1] else None
                out["end"] = {"type": "end", "scores": dict(room.scores), "winner": winner}
            else:
                out["next"] = room.round
            room.save()
            return out
