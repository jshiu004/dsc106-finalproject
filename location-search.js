/* Search the bundled place names locally and send selected coordinates to the map. */
(() => {
  'use strict';

  const normalize = text => text.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim();

  function readCoordinates(query) {
    const match = query.match(/^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*[, ]\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*$/);
    if (!match) return null;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return { invalid: true };
    return { latitude, longitude };
  }

  function initializeLocationSearch(form, onPick) {
    const input = form.querySelector('input');
    const results = form.querySelector('[role=listbox]');
    const status = form.querySelector('[role=status]');
    let indexPromise, active = -1, matches = [], request = 0, searchTimer;

    function loadPlaces() {
      indexPromise ??= fetch('data/places.json').then(response => {
        if (!response.ok) throw new Error('Place index unavailable');
        return response.json();
      }).then(data => data.places.map(([name, region, latitude, longitude, alias]) => ({
        name, region, latitude, longitude, nameKey: normalize(name),
        words: normalize([name, alias, region].join(' ')).split(' ')
      }))).catch(error => {
        indexPromise = null;
        throw error;
      });
      return indexPromise;
    }

    function findMatches(index, query) {
      const key = normalize(query);
      if (!key) return [];
      const terms = key.split(' ');
      const ranked = [[], [], []];
      for (const place of index) {
        const rank = place.nameKey === key ? 0 : place.nameKey.startsWith(key) ? 1 : 2;
        if (ranked[rank].length === 8) continue;
        if (terms.every(term => place.words.some(word => word.startsWith(term)))) ranked[rank].push(place);
      }
      return ranked.flat().slice(0, 8);
    }

    function close() {
      clearTimeout(searchTimer);
      request++;
      results.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    }

    function setPlace(place) {
      close();
      input.value = place.name ? [place.name, place.region].filter(Boolean).join(', ') : `${place.latitude}, ${place.longitude}`;
      status.textContent = '';
    }

    function pick(place) {
      setPlace(place);
      onPick(place);
    }

    function renderMatches(places) {
      matches = places;
      active = -1;
      input.removeAttribute('aria-activedescendant');
      results.replaceChildren(...matches.map((place, i) => {
        const item = document.createElement('li');
        item.id = 'location-option-' + i;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');
        const name = document.createElement('strong');
        name.textContent = place.name;
        const region = document.createElement('span');
        region.textContent = place.region;
        item.append(name, region);
        item.addEventListener('mousedown', event => event.preventDefault());
        item.addEventListener('click', () => pick(place));
        return item;
      }));
      results.hidden = !matches.length;
      input.setAttribute('aria-expanded', String(matches.length > 0));
      status.textContent = matches.length ? '' : 'No places found. Try another spelling or enter latitude, longitude.';
    }

    async function search(submit = false) {
      const query = input.value.trim();
      close();
      status.textContent = '';
      if (!query) return;
      const coordinates = readCoordinates(query);
      if (coordinates) {
        if (coordinates.invalid) status.textContent = 'Use latitude −90 to 90 and longitude −180 to 180.';
        else if (submit) pick(coordinates);
        return;
      }
      if (query.length < 2) {
        if (submit) status.textContent = 'Enter at least two characters or a pair of coordinates.';
        return;
      }
      const version = request;
      status.textContent = 'Searching places…';
      try {
        const index = await loadPlaces();
        if (version !== request) return;
        const places = findMatches(index, query);
        if (submit && places.length) pick(places[0]);
        else renderMatches(places);
      } catch {
        if (version === request) status.textContent = 'Place names are temporarily unavailable. Enter coordinates or select the map.';
      }
    }

    input.addEventListener('focus', () => { loadPlaces().catch(() => {}); });
    input.addEventListener('input', () => {
      close();
      status.textContent = '';
      searchTimer = setTimeout(() => search(), 120);
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !results.hidden) {
        event.preventDefault();
        close();
      } else if (event.key === 'Enter' && !results.hidden && active >= 0) {
        event.preventDefault();
        pick(matches[active]);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (results.hidden) { search(); return; }
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        active = active < 0 ? (delta > 0 ? 0 : matches.length - 1) : (active + delta + matches.length) % matches.length;
        Array.from(results.children).forEach((option, i) => option.setAttribute('aria-selected', String(i === active)));
        input.setAttribute('aria-activedescendant', results.children[active].id);
        results.children[active].scrollIntoView({ block: 'nearest' });
      }
    });
    form.addEventListener('submit', event => { event.preventDefault(); search(true); });
    form.addEventListener('focusout', event => { if (!form.contains(event.relatedTarget)) close(); });
    document.addEventListener('pointerdown', event => { if (!form.contains(event.target)) close(); });
    form.querySelector('#location-example').addEventListener('click', () => {
      pick({ name: 'San Diego', region: 'California, United States', latitude: 32.71571, longitude: -117.16472 });
    });
    form.querySelectorAll('[disabled]').forEach(control => { control.disabled = false; });

    return {
      setPlace,
      reset() {
        close();
        input.value = '';
        status.textContent = '';
      }
    };
  }

  window.initializeLocationSearch = initializeLocationSearch;
})();
