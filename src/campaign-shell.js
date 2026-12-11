// Campaign controls extend the shared title scene; the legacy walk keeps its UI.
const controls=`
<button id="map-button" class="icon-button" aria-label="Карта путешествия" title="Карта (Tab)" hidden><svg viewBox="0 0 24 24"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16" /></svg></button>`;
document.querySelector('.tools').insertAdjacentHTML('afterbegin',controls);
document.getElementById('chapter').insertAdjacentHTML('afterend','<span id="stage-number">01 / 30</span>');
document.querySelector('.start-row').insertAdjacentHTML('beforeend','<button id="menu-map" class="menu-choice secondary">Карта путешествия</button>');
document.querySelector('.footer-chapter').textContent='Бета 0.6 · 30 больших уровней';
document.getElementById('hint').insertAdjacentHTML('beforebegin','<div id="objective" class="objective" hidden><span id="objective-text"></span></div>');
document.querySelector('[data-control="run"]').insertAdjacentHTML('beforebegin',`<button data-control="slow" class="small-touch sneak-touch" aria-label="Красться и прятаться" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M4 16c3-2 4-5 7-5s5 5 9 5M7 7h.01M12 5h.01M17 7h.01M6 20h12" /></svg></button>`);
document.getElementById('to-menu').insertAdjacentHTML('afterend','<button id="pause-map" class="text-button">Карта путешествия</button><button id="legacy-walk" class="text-button legacy-choice">Прогулка по старой тропе</button>');
document.querySelector('.pause-help').innerHTML='A / D — идти · Shift — ускориться · C / Ctrl — красться<br>Пробел — прыжок / подтянуться · S — отпустить край<br>E — действие · Удерживать E и направление — тянуть';
document.getElementById('rotate').insertAdjacentHTML('beforebegin',`
<section id="level-complete" class="modal" role="dialog" aria-modal="true" aria-labelledby="completed-name" hidden>
 <div class="modal-content level-result"><p class="eyebrow">Тропа найдена</p><h2 id="completed-name"></h2><p id="completed-copy"></p>
 <button id="next-stage" class="primary">Дальше <span>→</span></button><span id="next-stage-title" class="next-stage-title"></span>
 <div class="result-actions"><button id="replay-stage" class="text-button">Пройти ещё раз</button><button id="complete-map" class="text-button">Карта</button></div></div>
</section>
<section id="stage-map" class="stage-map" role="dialog" aria-modal="true" aria-labelledby="map-title" hidden>
 <div class="map-sheet"><header class="map-header"><div><p class="map-kicker">IX Souls · Дорога домой</p><h2 id="map-title">Тридцать маленьких историй</h2></div><button id="close-map" class="icon-button" aria-label="Закрыть карту"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg></button></header>
 <div id="map-stages" class="map-stages"></div><footer class="map-footer"><p id="map-description"></p><span id="map-progress"></span></footer></div>
</section>`);
