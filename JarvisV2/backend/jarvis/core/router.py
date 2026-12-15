from __future__ import annotations

import json
from pathlib import Path

from jarvis.core.models import AssistantResponse
from jarvis.core.settings import Settings
from jarvis.skills.apps import AppLauncher
from jarvis.skills.search import WebSearch
from jarvis.skills.system_status import SystemStatus


class CommandRouter:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.commands = self._load_commands(settings.project_root / "config" / "commands.json")
        self.launcher = AppLauncher(self.commands.get("apps", {}))
        self.search = WebSearch()
        self.status = SystemStatus()

    def try_handle(self, text: str) -> AssistantResponse | None:
        command = text.lower().strip()

        if command in {"status", "sistema", "diagnostico"}:
            return AssistantResponse(self.status.summary())

        if command.startswith("abrir "):
            app_name = command.replace("abrir ", "", 1).strip()
            return AssistantResponse(self.launcher.open(app_name))

        if command.startswith("pesquisar "):
            query = text.replace("pesquisar ", "", 1).strip()
            return AssistantResponse(self.search.open(query))

        if command.startswith("modo "):
            mode = command.replace("modo ", "", 1).strip()
            return AssistantResponse(self.launcher.open_mode(mode, self.commands.get("modes", {})))

        return None

    @staticmethod
    def _load_commands(path: Path) -> dict:
        if not path.exists():
            return {"apps": {}, "modes": {}}
        return json.loads(path.read_text(encoding="utf-8-sig"))

