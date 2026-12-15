from __future__ import annotations

import subprocess
import urllib.parse


class WebSearch:
    def open(self, query: str) -> str:
        if not query:
            return "Diga o que voce quer pesquisar."
        url = "https://www.google.com/search?q=" + urllib.parse.quote_plus(query)
        subprocess.Popen(f"start {url}", shell=True)
        return f"Pesquisando por: {query}."
