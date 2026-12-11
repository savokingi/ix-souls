const meter = document.getElementById("stamina");
const fill = document.getElementById("stamina-fill");
const label = document.getElementById("stamina-label");
let lastValue = -1;
let lastExhausted;

export function updateStaminaMeter(player, mode) {
  meter.hidden = mode !== "playing";
  if (meter.hidden) return;
  const value = Math.round(player.stamina * 100);
  meter.classList.toggle("visible", value < 100 || player.fatigue > 0.05);
  if (value !== lastValue) {
    meter.setAttribute("aria-valuenow", String(value));
    fill.style.transform = `scaleX(${player.stamina})`;
    lastValue = value;
  }
  if (player.exhausted !== lastExhausted) {
    label.textContent = player.exhausted ? "Нужен отдых" : "Выносливость";
    meter.classList.toggle("exhausted", player.exhausted);
    lastExhausted = player.exhausted;
  }
}
