from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class AssistantResponse:
    message: str
    speak: bool = True
    should_exit: bool = False
