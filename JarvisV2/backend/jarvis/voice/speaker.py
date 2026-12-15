from __future__ import annotations


class Speaker:
    def __init__(self, enabled: bool = True) -> None:
        self.enabled = enabled
        self.engine = None
        if enabled:
            try:
                import pyttsx3

                self.engine = pyttsx3.init()
                self.engine.setProperty("rate", 175)
            except Exception:
                self.engine = None

    def say(self, text: str) -> None:
        if not self.enabled or not self.engine:
            return
        self.engine.say(text)
        self.engine.runAndWait()
