from __future__ import annotations

import argparse

from jarvis.core.assistant import AssistantCore
from jarvis.core.settings import Settings
from jarvis.voice.speaker import Speaker


def run_text_mode() -> None:
    settings = Settings.from_env()
    assistant = AssistantCore(settings=settings)
    speaker = Speaker(enabled=settings.voice_enabled)

    print("JARVIS online. Digite 'jarvis sair' para encerrar.")
    while True:
        user_text = input("Voce > ").strip()
        if not user_text:
            continue

        response = assistant.handle(user_text)
        print(f"Jarvis > {response.message}")
        if response.speak:
            speaker.say(response.message)
        if response.should_exit:
            break


def main() -> None:
    parser = argparse.ArgumentParser(description="JarvisV2 assistant")
    parser.add_argument("--mode", choices=["text"], default="text")
    args = parser.parse_args()

    if args.mode == "text":
        run_text_mode()


if __name__ == "__main__":
    main()
