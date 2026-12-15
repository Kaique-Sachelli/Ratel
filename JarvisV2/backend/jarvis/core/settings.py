from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import os

from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    openai_api_key: str | None
    openai_model: str
    wake_word: str
    voice_enabled: bool
    project_root: Path

    @classmethod
    def from_env(cls) -> "Settings":
        backend_root = Path(__file__).resolve().parents[2]
        load_dotenv(backend_root / ".env")
        load_dotenv(backend_root.parent / ".env")

        return cls(
            openai_api_key=os.getenv("OPENAI_API_KEY"),
            openai_model=os.getenv("OPENAI_MODEL", "gpt-4.1-mini"),
            wake_word=os.getenv("JARVIS_WAKE_WORD", "jarvis").lower(),
            voice_enabled=os.getenv("JARVIS_VOICE_ENABLED", "true").lower() == "true",
            project_root=backend_root.parent,
        )
