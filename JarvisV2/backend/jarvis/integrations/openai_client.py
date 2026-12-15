from __future__ import annotations

from jarvis.core.settings import Settings


class OpenAIClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = None
        self._load_error: str | None = None

        if settings.openai_api_key:
            try:
                from openai import OpenAI

                self.client = OpenAI(api_key=settings.openai_api_key)
            except Exception as exc:
                self._load_error = str(exc)

    def ask(self, prompt: str) -> str:
        if self._load_error:
            return (
                "Encontrei uma chave da OpenAI, mas a biblioteca ainda nao carregou. "
                "Instale as dependencias com: pip install -r requirements.txt."
            )

        if not self.client:
            return (
                "Minha conexao com a OpenAI ainda nao foi configurada. "
                "Coloque sua OPENAI_API_KEY no arquivo .env para eu responder com IA."
            )

        response = self.client.responses.create(
            model=self.settings.openai_model,
            instructions=(
                "Voce e o JarvisV2, um assistente pessoal em portugues do Brasil. "
                "Seja direto, util, tecnico quando necessario e com tom elegante."
            ),
            input=prompt,
        )
        return response.output_text.strip()
