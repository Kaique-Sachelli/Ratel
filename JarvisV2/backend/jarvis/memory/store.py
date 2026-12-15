from __future__ import annotations


class MemoryStore:
    def remember(self, key: str, value: str) -> None:
        raise NotImplementedError("Memoria persistente sera implementada com SQLite na fase 2.")

    def recall(self, key: str) -> str | None:
        raise NotImplementedError("Memoria persistente sera implementada com SQLite na fase 2.")
