// Campaign controls extend the shared title scene; the legacy walk keeps its UI.
const start=document.getElementById('start'),continueButton=document.getElementById('continue');
start.before(continueButton);
continueButton.insertAdjacentHTML('afterbegin','<span class="choice-rule" aria-hidden="true"></span>');
document.querySelector('.start-row').insertAdjacentHTML('beforeend','<button id="menu-map" class="menu-choice secondary">Карта</button>');
document.getElementById('notice').insertAdjacentHTML('afterend','<p id="memory-caption" role="status"></p>');

const pause=document.getElementById('pause-panel'),pauseContent=pause.querySelector('.modal-content');
pause.setAttribute('role','dialog');
pause.setAttribute('aria-modal','true');
pause.setAttribute('aria-labelledby','pause-title');
pauseContent.querySelector('.eyebrow').remove();
pauseContent.querySelector('h2').id='pause-title';
pauseContent.querySelector('h2').textContent='Пауза';
pauseContent.insertAdjacentHTML('beforeend',`
 <div class="pause-actions">
  <button id="pause-map" class="text-button">Карта путешествия</button>
  <button id="legacy-walk" class="text-button legacy-choice">Старая тропа</button>
  <div class="pause-settings" role="group" aria-label="Настройки игры"></div>
 </div>
 <div class="pause-stage">
  <p id="objective" class="objective"><span id="objective-text"></span></p>
 </div>
 <p id="settings-status" role="status" hidden></p>`);
const actions=pauseContent.querySelector('.pause-actions'),settings=pauseContent.querySelector('.pause-settings');
actions.prepend(document.getElementById('resume'),document.getElementById('restart-checkpoint'));
actions.insertBefore(document.getElementById('to-menu'),document.getElementById('legacy-walk'));
settings.append(document.getElementById('sound'),document.getElementById('fullscreen'));
const journey=document.getElementById('journey');
journey.hidden=false;
journey.innerHTML='<span id="stage-number"></span><strong id="chapter"></strong><span>Воспоминания <span id="memories"></span></span>';
const route=document.getElementById('route');
route.hidden=false;
route.role='progressbar';
route.setAttribute('aria-label','Путь домой');
route.setAttribute('aria-valuenow','0');
pauseContent.querySelector('.pause-stage').prepend(journey);
pauseContent.querySelector('.pause-stage').append(route);
pauseContent.append(pauseContent.querySelector('.pause-help'));
document.querySelector('[data-control="run"]').insertAdjacentHTML('beforebegin',`<button data-control="slow" class="small-touch sneak-touch" aria-label="Красться и прятаться" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M4 16c3-2 4-5 7-5s5 5 9 5M7 7h.01M12 5h.01M17 7h.01M6 20h12" /></svg></button>`);
document.querySelector('.pause-help').innerHTML='A / D или ← / → — идти · Shift — бежать<br>C / Ctrl — красться · Пробел — прыгнуть / подтянуться<br>S / ↓ — отпустить край · E — действие<br>Удерживай E и направление, чтобы тянуть<br>Tab — карта · M — звук · F — полный экран';
document.getElementById('rotate').insertAdjacentHTML('beforebegin',`
<section id="level-complete" class="modal" role="dialog" aria-modal="true" aria-labelledby="completed-name" hidden>
 <div class="modal-content level-result"><p class="eyebrow">Тропа найдена</p><h2 id="completed-name"></h2><p id="completed-copy"></p>
 <button id="next-stage" class="primary">Дальше <span>→</span></button><span id="next-stage-title" class="next-stage-title"></span>
 <div class="result-actions"><button id="replay-stage" class="text-button">Пройти ещё раз</button><button id="complete-map" class="text-button">Карта</button></div></div>
</section>
<section id="stage-map" class="stage-map" role="dialog" aria-modal="true" aria-labelledby="map-title" hidden>
 <div class="map-sheet"><header class="map-header"><div><p class="map-kicker">IX Souls · Дорога домой</p><h2 id="map-title">Карта путешествия</h2></div><button id="close-map" class="icon-button" aria-label="Закрыть карту"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg></button></header>
 <div id="map-stages" class="map-stages"></div><footer class="map-footer"><p id="map-description"></p><span id="map-progress"></span></footer></div>
</section>`);
