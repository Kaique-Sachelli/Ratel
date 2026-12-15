from __future__ import annotations

import subprocess


class AppLauncher:
    def __init__(self, apps: dict[str, str]) -> None:
        self.apps = apps

    def open(self, app_name: str) -> str:
        command = self.apps.get(app_name)
        if not command:
            known = ", ".join(sorted(self.apps)) or "nenhum app configurado"
            return f"Nao encontrei o app '{app_name}'. Apps conhecidos: {known}."

        subprocess.Popen(command, shell=True)
        return f"Abrindo {app_name}."

    def open_mode(self, mode: str, modes: dict[str, list[str]]) -> str:
        apps = modes.get(mode)
        if not apps:
            known = ", ".join(sorted(modes)) or "nenhum modo configurado"
            return f"Modo '{mode}' nao existe. Modos conhecidos: {known}."

        results = [self.open(app) for app in apps]
        return f"Modo {mode} ativado. " + " ".join(results)
