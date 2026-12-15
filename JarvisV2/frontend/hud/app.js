const clock = document.querySelector("#clock");
const log = document.querySelector("#log");
const state = document.querySelector("#state");

function tick() {
  clock.textContent = new Date().toLocaleTimeString("pt-BR");
}

function addLog(message) {
  const entry = document.createElement("div");
  entry.className = "log-entry";
  entry.textContent = `${new Date().toLocaleTimeString("pt-BR")} - ${message}`;
  log.prepend(entry);
}

setInterval(tick, 1000);
tick();
addLog("HUD inicializada");
addLog("Backend MVP disponivel via terminal");

document.querySelectorAll("button[data-command]").forEach((button) => {
  button.addEventListener("click", () => {
    const command = button.dataset.command;
    state.textContent = "COMANDO";
    addLog(command);
    window.setTimeout(() => {
      state.textContent = "ONLINE";
    }, 900);
  });
});
