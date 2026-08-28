"use strict";

/* ------------------------------------------------------------------ init */

buildGames();
refreshQuickStart();

// A skin was just changed from a night list (menu.js wrote the season id right
// before it reloaded the page): go straight back to that list.
try {
  const sid = sessionStorage.getItem(RESUME_KEY);
  if (sid) {
    sessionStorage.removeItem(RESUME_KEY);
    const season = SEASONS.find(s => s.id === sid);
    if (season && season.open) { currentSeason = sid; buildNights(season); show('nights'); }
  }
} catch (e) {}
