// The continuous route remains available beside the new campaign.
if(new URLSearchParams(location.search).has('legacy')){document.body.classList.add('legacy-mode');await import('./legacy.js?v=0.6.5');}
else await import('./game.js?v=0.6.5');
