// The continuous route remains available beside the new campaign.
if(new URLSearchParams(location.search).has('legacy')){document.body.classList.add('legacy-mode');await import('./legacy.js');}
else await import('./game.js');
