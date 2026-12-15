from __future__ import annotations


class Listener:
    def listen_once(self) -> str:
        raise NotImplementedError(
            "Reconhecimento de voz entra na proxima fase. Use --mode text no MVP atual."
        )
