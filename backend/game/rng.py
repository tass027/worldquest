"""
Python port of frontend/src/core/rng.ts (FNV-1a seed hash + mulberry32 + Fisher–Yates) so the
server picks exactly the same daily questions as the client for a given date.
"""
M32 = 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    return (a * b) & M32


def hash_seed(s: str) -> int:
    h = 0x811C9DC5
    for ch in s:  # JS charCodeAt (BMP characters)
        h ^= ord(ch)
        h = _imul(h, 0x01000193)
    return h & M32


def create_rng(seed: int):
    a = seed & M32

    def nxt() -> float:
        nonlocal a
        a = (a + 0x6D2B79F5) & M32
        t = a
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296

    return nxt


def shuffle(items: list, rng) -> list:
    a = list(items)
    for i in range(len(a) - 1, 0, -1):
        j = int(rng() * (i + 1))
        a[i], a[j] = a[j], a[i]
    return a
