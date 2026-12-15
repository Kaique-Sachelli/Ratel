from jarvis.core.assistant import AssistantCore
from jarvis.core.settings import Settings


def test_status_command():
    assistant = AssistantCore(Settings(None, "test-model", "jarvis", False, __import__("pathlib").Path(__file__).resolve().parents[1]))
    response = assistant.handle("jarvis status")
    assert "online" in response.message.lower()
