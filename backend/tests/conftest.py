import pytest
from django.core.management import call_command


@pytest.fixture
def seeded(db):
    call_command("seed", verbosity=0)


@pytest.fixture
def client_api():
    from rest_framework.test import APIClient

    return APIClient()


def make_user(api, name="commander1", password="Str0ng-pass-42"):
    r = api.post("/api/auth/register/", {"username": name, "password": password, "email": "", "consent": True}, format="json")
    assert r.status_code == 201, r.content
    tok = api.post("/api/auth/login/", {"username": name, "password": password}, format="json").json()
    return tok


@pytest.fixture
def auth(client_api, seeded):
    tok = make_user(client_api)
    client_api.credentials(HTTP_AUTHORIZATION=f"Bearer {tok['access']}")
    return client_api


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Throttle counters live in the cache; reset them so tests stay independent."""
    from django.core.cache import cache

    cache.clear()
    yield
