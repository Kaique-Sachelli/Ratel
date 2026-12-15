from __future__ import annotations

import platform


class SystemStatus:
    def summary(self) -> str:
        return (
            "Sistemas principais online. "
            f"Plataforma: {platform.system()} {platform.release()}. "
            "Backend em modo MVP, aguardando comandos."
        )
