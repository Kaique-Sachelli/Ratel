from __future__ import annotations

from jarvis.core.models import AssistantResponse
from jarvis.core.router import CommandRouter
from jarvis.core.settings import Settings
from jarvis.integrations.openai_client import OpenAIClient


class AssistantCore:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.router = CommandRouter(settings=settings)
        self.ai = OpenAIClient(settings=settings)

    def handle(self, user_text: str) -> AssistantResponse:
        normalized = user_text.strip()
        lower = normalized.lower()

        if lower in {"sair", "jarvis sair", "exit", "quit"}:
            return AssistantResponse("Encerrando sistemas. Ate logo.", should_exit=True)

        if lower.startswith(self.settings.wake_word):
            normalized = normalized[len(self.settings.wake_word):].strip() or "status"

        local_response = self.router.try_handle(normalized)
        if local_response:
            return local_response

        answer = self.ai.ask(normalized)
        return AssistantResponse(answer)
