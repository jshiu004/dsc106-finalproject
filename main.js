/* Beyond the Average: one state drives scrolling, controls, maps, and bars. */
(() => {
  'use strict';
  const { d3, topojson, scrollama } = window;
  const $ = (selector) => document.querySelector(selector);
  const seasons = { annual: 'Annual average', DJF: 'December–February', MAM: 'March–May', JJA: 'June–August', SON: 'September–November' };
  const formatWarming = value => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(2)}`;
  const northId = 'lat_60_90';
  const usBounds = [-125, -66, 24, 50];
  // Set to 1 to restore the previous linear shared color mapping.
  const sharedColorExponent = 0.5;
  const storyStates = [
    { season: 'annual', region: 'global' },
    { season: 'annual', region: northId },
    { season: 'DJF', region: northId },
    { season: 'JJA', region: northId },
    { season: 'annual', region: 'global' },
  ];
  const state = { ...storyStates[0], step: 0, manual: false, usSeason: 'annual' };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const compactLayout = matchMedia('(max-width: 56rem), (max-height: 50rem)');
  let grid, summary, color, colorMax, chartMax, worldMap, usMap, chart, scroller;
  let bandRows, xScale, chartWidth = 0;
  const steps = [...document.querySelectorAll('.story-step')];

  const formatDelta = value => `${value > 0 ? '+' : ''}${value.toFixed(2)}°C`;
  const coordinates = (latitude, longitude) => `${Math.abs(latitude).toFixed(2)}°${latitude < 0 ? 'S' : 'N'}, ${Math.abs(longitude).toFixed(2)}°${longitude < 0 ? 'W' : 'E'}`;
  function gridCellAt(latitude, longitude) {
    const { latitudes, longitudes } = grid.grid;
    const row = Math.max(0, Math.min(latitudes.length - 1, Math.floor((latitude + 90) / 1.25)));
    const col = Math.max(0, Math.min(longitudes.length - 1, Math.floor((longitude + 180) / 1.875)));
    return { index: row * longitudes.length + col, latitude: latitudes[row], longitude: longitudes[col] };
  }

  function fail(message, error) {
    $('#explorer-status').textContent = message;
    $('#explorer-status').classList.add('load-error');
    console.error(message, error);
  }

  async function loadJSON(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return response.json();
  }

  function warmingPalette(maximum) {
    const exponent = sharedColorExponent;
    return d3.scaleSequentialPow(d3.interpolateYlOrRd).exponent(exponent).domain([0, maximum]).clamp(true);
  }

  function addLegend(selector, { showCooling = true, maximum = colorMax, scale = color } = {}) {
    const host = d3.select(selector);
    const capped = maximum === colorMax && Object.values(grid.warming).some(values => values.some(value => value > maximum));
    host.append('div').attr('class', 'legend-caption').append('span').text('Projected temperature change (°C)');
    const exponent = sharedColorExponent;
    const nonlinear = exponent !== 1;
    if (nonlinear) host.append('p').attr('class', 'scale-transform-note')
      .text('Square root color scale: more detail at lower warming values.');
    // A uniform color ramp with actual Celsius ticks at transformed positions.
    const gradient = Array.from({ length: 21 }, (_, i) => `${scale(maximum * (i / 20) ** (1 / exponent))} ${i * 5}%`).join(',');
    host.append('div').attr('class', 'legend-gradient').style('background', `linear-gradient(to right, ${gradient})`);
    const ticks = host.append('div').attr('class', 'legend-caption legend-ticks');
    const tickValues = nonlinear
      ? (maximum <= 8 ? [0, 1, 2, 4, maximum] : [0, 1, 4, 9, maximum])
      : d3.range(0, maximum + .1, maximum / 4);
    tickValues.forEach((value, index) => ticks.append('span')
      .style('left', `${100 * (value / maximum) ** exponent}%`)
      .style('transform', `translateX(${index === 0 ? 0 : index === tickValues.length - 1 ? -100 : -50}%)`)
      .text(`${d3.format('~g')(value)}${capped && value === maximum ? '+' : ''}`));
    if (capped) host.append('p').attr('class', 'scale-cap-note').text('20+ uses the darkest color for increases of 20°C or more. Readouts retain exact values.');
    if (showCooling && Object.values(grid.warming).some(values => values.some(value => value < 0))) {
      host.append('p').attr('class', 'cooling-key').text('Blue cells: projected decrease (change below 0°C)').attr('hidden', true);
    }

  }

  const tooltip = document.createElement('div');
  tooltip.className = 'map-tooltip';
  tooltip.hidden = true;
  tooltip.setAttribute('role', 'tooltip');
  document.body.append(tooltip);

  function createWorldMap(countries) {
    const width = 960, height = 500;
    const host = d3.select('#warming-map');
    host.selectAll('*').remove();
    const frame = host.append('div').attr('class', 'map-frame equal-earth-frame');
    const canvas = frame.append('canvas').attr('width', width).attr('height', height)
      .attr('role', 'img');
    const context = canvas.node().getContext('2d');
    const projection = d3.geoEqualEarth().fitExtent([[12, 10], [width - 12, height - 10]], { type: 'Sphere' });
    const path = d3.geoPath(projection);
    const spherePath = path({ type: 'Sphere' });
    const sphere = new Path2D(spherePath);
    const overlay = frame.append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('aria-hidden', 'true');
    overlay.append('defs').append('clipPath').attr('id', 'world-sphere-clip').append('path').attr('d', spherePath);
    const globe = overlay.append('g').attr('clip-path', 'url(#world-sphere-clip)');
    globe.append('path').datum(d3.geoGraticule().step([30, 30])()).attr('class', 'map-graticule').attr('d', path);
    globe.append('path').datum(topojson.mesh(countries, countries.objects.countries)).attr('class', 'map-outline').attr('d', path);
    const masks = globe.append('g');
    const highlight = globe.append('path').attr('class', 'band-highlight').attr('visibility', 'hidden');
    overlay.append('path').attr('d', spherePath).attr('class', 'sphere-outline');
    const references = overlay.append('g').attr('class', 'geographic-references');
    const equatorLeft = projection([-180, 0]), equatorRight = projection([180, 0]);
    references.append('line').attr('class', 'equator-reference')
      .attr('x1', equatorLeft[0]).attr('x2', equatorRight[0])
      .attr('y1', equatorLeft[1]).attr('y2', equatorRight[1]);
    references.append('text').attr('class', 'geographic-label equator-label')
      .attr('x', equatorLeft[0] + 22).attr('y', equatorLeft[1] - 12).text('Equator · 0°');
    for (const [latitude, label, offset] of [[90, 'North Pole · 90°N', 30], [-90, 'South Pole · 90°S', -12]]) {
      const [x, y] = projection([0, latitude]);
      references.append('text').attr('class', 'geographic-label pole-label')
        .attr('text-anchor', 'middle').attr('x', x).attr('y', y + offset).text(label);
    }


    // Equal Earth parallels are horizontal. Precompute each screen pixel's original
    // grid cell once, sampling the inverse projection at the pixel center.
    const columns = grid.grid.longitudes.length;
    const rows = grid.grid.latitudes.length;
    const cellIndices = new Int32Array(width * height).fill(-1);
    const top = projection([0, 90])[1], bottom = projection([0, -90])[1];
    for (let py = 0; py < height; py++) {
      const sy = py + .5;
      if (sy < top || sy > bottom) continue;
      const latitude = projection.invert([width / 2, sy])[1];
      const left = projection([-180, latitude])[0], right = projection([180, latitude])[0];
      const row = Math.min(rows - 1, Math.floor((latitude + 90) / 1.25));
      for (let px = Math.max(0, Math.ceil(left - .5)); px < Math.min(width, right - .5); px++) {
        const longitude = (px + .5 - left) / (right - left) * 360 - 180;
        const col = Math.min(columns - 1, Math.floor((longitude + 180) / 1.875));
        cellIndices[py * width + px] = row * columns + col;
      }
    }

    // Trace parallels and curved outer meridians, avoiding spherical polygon
    // orientation and antimeridian ambiguity for a full-width latitude band.
    function bandPath(lower, upper) {
      const shape = d3.path();
      const point = coordinates => projection(coordinates);
      shape.moveTo(...point([-180, upper]));
      shape.lineTo(...point([180, upper]));
      for (let latitude = upper; latitude > lower; latitude -= .5) shape.lineTo(...point([180, latitude]));
      shape.lineTo(...point([180, lower]));
      shape.lineTo(...point([-180, lower]));
      for (let latitude = lower; latitude < upper; latitude += .5) shape.lineTo(...point([-180, latitude]));
      shape.closePath();
      return shape.toString();
    }

    const cache = new Map();
    let currentSeason = null, currentLayer = null, animation = null;
    function seasonLayer(season) {
      if (cache.has(season)) return cache.get(season);
      const layer = document.createElement('canvas');
      layer.width = width; layer.height = height;
      const draw = layer.getContext('2d');
      const pixels = draw.createImageData(width, height);
      const palette = grid.warming[season].map(value => d3.rgb(color(value)));
      for (let pixel = 0; pixel < cellIndices.length; pixel++) {
        const index = cellIndices[pixel];
        if (index < 0) continue;
        const rgb = palette[index];
        const offset = pixel * 4;
        pixels.data[offset] = rgb.r; pixels.data[offset + 1] = rgb.g;
        pixels.data[offset + 2] = rgb.b; pixels.data[offset + 3] = 255;
      }
      draw.putImageData(pixels, 0, 0);
      cache.set(season, layer);
      return layer;
    }

    function update(season, region = 'global') {
      tooltip.hidden = true;
      if (season !== currentSeason) {
        animation?.stop();
        const previous = currentLayer;
        currentLayer = seasonLayer(season);
        const paint = fraction => {
          context.clearRect(0, 0, width, height);
          if (previous && fraction < 1) context.drawImage(previous, 0, 0);
          context.globalAlpha = fraction;
          context.drawImage(currentLayer, 0, 0);
          context.globalAlpha = 1;
        };
        if (previous && !reducedMotion.matches) {
          animation = d3.timer(elapsed => {
            const fraction = Math.min(1, elapsed / 350);
            paint(d3.easeCubicInOut(fraction));
            if (fraction === 1) { animation.stop(); animation = null; }
          });
        } else paint(1);
        currentSeason = season;
      }
      const band = summary.bands.find(d => d.id === region);
      const shaded = band ? [[-90, band.latitude_min], [band.latitude_max, 90]].filter(([lo, hi]) => hi > lo) : [];
      masks.selectAll('path').data(shaded).join('path').attr('class', 'outside-band').attr('d', ([lo, hi]) => bandPath(lo, hi));
      highlight.attr('visibility', band ? 'visible' : 'hidden').attr('d', band ? bandPath(band.latitude_min, band.latitude_max) : null);
      canvas.attr('aria-label', `Equal Earth world map: ${seasons[season]} projected warming, 2081–2100 relative to 1995–2014. Land and ocean. The equator and both poles are labeled. Fixed ${sharedColorExponent === 1 ? 'linear' : 'square root'} color scale 0 to ${colorMax}°C; increases of 20°C or more share the darkest color.${band ? ` Highlighted band: ${band.label}.` : ''} Use the latitude selector for a keyboard alternative.`);
    }

    function locate(event) {
      const rect = canvas.node().getBoundingClientRect();
      const px = (event.clientX - rect.left) * width / rect.width;
      const py = (event.clientY - rect.top) * height / rect.height;
      if (!context.isPointInPath(sphere, px, py)) return null;
      const [longitude, latitude] = projection.invert([px, py]);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
      return { latitude, longitude };
    }
    canvas.on('pointermove', event => {
      const cell = locate(event);
      if (!cell || event.pointerType === 'touch') { tooltip.hidden = true; return; }
      const modelCell = gridCellAt(cell.latitude, cell.longitude);
      const value = grid.warming[currentSeason][modelCell.index];
      tooltip.textContent = `${coordinates(modelCell.latitude, modelCell.longitude)} · ${seasons[currentSeason]}: ${formatDelta(value)}`;
      tooltip.hidden = false;
      tooltip.style.left = `${Math.max(8, Math.min(event.clientX + 14, innerWidth - tooltip.offsetWidth - 8))}px`;
      tooltip.style.top = `${Math.max(8, Math.min(event.clientY + 14, innerHeight - tooltip.offsetHeight - 8))}px`;
    }).on('pointerleave', () => { tooltip.hidden = true; });
    canvas.on('click', event => {
      const cell = locate(event);
      if (!cell) return;
      const band = summary.bands.find(d => cell.latitude >= d.latitude_min && cell.latitude < d.latitude_max);
      if (band) explore({ region: band.id });
    });
    return { update };
  }

  function createMap(selector, bounds, countries, states) {
    const [west, east, south, north] = bounds;
    const width = 960;
    const height = width * (north - south) / (east - west);
    const host = d3.select(selector);
    host.selectAll('*').remove();
    const frame = host.append('div').attr('class', 'map-frame');
    const canvas = frame.append('canvas').attr('width', width).attr('height', Math.ceil(height))
      .attr('role', 'img').attr('aria-label', 'Projected warming map. Use the labeled controls for regional and seasonal comparisons.');
    const context = canvas.node().getContext('2d');
    const overlay = frame.append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('aria-hidden', 'true');
    const projection = d3.geoEquirectangular().scale(width / ((east - west) * Math.PI / 180))
      .center([(west + east) / 2, (south + north) / 2]).translate([width / 2, height / 2]);
    const path = d3.geoPath(projection);
    overlay.append('path').datum(d3.geoGraticule10()).attr('class', 'map-graticule').attr('d', path);
    overlay.append('path').datum(topojson.mesh(countries, countries.objects.countries))
      .attr('class', 'map-outline').attr('d', path);
    if (states) overlay.append('path').datum(topojson.mesh(states, states.objects.states, (a, b) => a !== b))
      .attr('class', 'map-outline').attr('d', path);
    const masks = overlay.append('g');
    const highlight = overlay.append('rect').attr('class', 'band-highlight').attr('x', 0).attr('width', width).attr('visibility', 'hidden');
    const x = d3.scaleLinear().domain([west, east]).range([0, width]);
    const y = d3.scaleLinear().domain([north, south]).range([0, height]);
    const raster = document.createElement('canvas');
    raster.width = grid.grid.longitudes.length;
    raster.height = grid.grid.latitudes.length;
    const rasterContext = raster.getContext('2d');
    const rasterCache = new Map();
    let currentSeason = null, currentMaximum = null;

    function update(season, region = 'global', maximum = colorMax) {
      if (currentSeason !== season || currentMaximum !== maximum) {
        const cacheKey = `${season}:${maximum}`;
        const scale = warmingPalette(maximum);
        if (!rasterCache.has(cacheKey)) {
          const pixels = rasterContext.createImageData(raster.width, raster.height);
          const values = grid.warming[season];
          for (let row = 0; row < raster.height; row++) {
            for (let col = 0; col < raster.width; col++) {
              const value = values[(raster.height - row - 1) * raster.width + col];
              const rgb = d3.rgb(value < 0 ? '#9ecae1' : scale(value));
              const pixel = (row * raster.width + col) * 4;
              pixels.data.set([rgb.r, rgb.g, rgb.b, 255], pixel);
            }
          }
          rasterCache.set(cacheKey, pixels);
        }
        rasterContext.putImageData(rasterCache.get(cacheKey), 0, 0);
        context.clearRect(0, 0, width, Math.ceil(height));
        context.imageSmoothingEnabled = false;
        // Crop the same full global raster for both views, preserving original cell locations.
        const sx = (west + 180) / 360 * raster.width;
        const sy = (90 - north) / 180 * raster.height;
        context.drawImage(raster, sx, sy, (east - west) / 360 * raster.width,
          (north - south) / 180 * raster.height, 0, 0, width, height);
        currentSeason = season; currentMaximum = maximum;
      }
      const band = summary.bands.find(d => d.id === region);
      const shaded = band ? [
        { y: 0, height: Math.max(0, y(band.latitude_max)) },
        { y: y(band.latitude_min), height: Math.max(0, height - y(band.latitude_min)) },
      ] : [];
      masks.selectAll('rect').data(shaded).join('rect').attr('class', 'outside-band')
        .attr('x', 0).attr('width', width).attr('y', d => d.y).attr('height', d => d.height);
      highlight.attr('visibility', band ? 'visible' : 'hidden');
      if (band) highlight.attr('y', y(band.latitude_max)).attr('height', y(band.latitude_min) - y(band.latitude_max));
      canvas.attr('aria-label', `${selector === '#us-map' ? 'Contiguous US area' : 'World'} map: ${seasons[season]} projected warming, 2081–2100 relative to 1995–2014. Fixed ${sharedColorExponent !== 1 ? 'square root' : 'linear'} color scale 0 to ${maximum}°C.${maximum === colorMax ? ' Increases of 20°C or more share the darkest color.' : ''}${band ? ` Highlighted band: ${band.label}.` : ''}`);
    }

    function location(event) {
      const rect = canvas.node().getBoundingClientRect();
      const longitude = west + (event.clientX - rect.left) / rect.width * (east - west);
      const latitude = north - (event.clientY - rect.top) / rect.height * (north - south);
      const row = d3.bisectCenter(grid.grid.latitudes, latitude);
      const col = d3.bisectCenter(grid.grid.longitudes, longitude);
      return { latitude, longitude, row, col };
    }

    canvas.on('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const point = location(event);
      const value = grid.warming[currentSeason][point.row * raster.width + point.col];
      const latitude = grid.grid.latitudes[point.row];
      const longitude = grid.grid.longitudes[point.col];
      tooltip.textContent = `${Math.abs(latitude).toFixed(2)}°${latitude < 0 ? 'S' : 'N'}, ${Math.abs(longitude).toFixed(2)}°${longitude < 0 ? 'W' : 'E'} · ${seasons[currentSeason]}: ${formatWarming(value)}°C`;
      tooltip.hidden = false;
      tooltip.style.left = `${Math.max(8, Math.min(event.clientX + 14, innerWidth - tooltip.offsetWidth - 8))}px`;
      tooltip.style.top = `${Math.max(8, Math.min(event.clientY + 14, innerHeight - tooltip.offsetHeight - 8))}px`;
    }).on('pointerleave', () => { tooltip.hidden = true; });
    if (selector === '#warming-map') canvas.on('click', event => {
      const { latitude } = location(event);
      const band = summary.bands.find(d => latitude >= d.latitude_min && latitude < d.latitude_max);
      if (band) explore({ region: band.id });
    });
    return { update };
  }

  function createSeasonComparison() {
    for (const [id, initial] of [['#season-first', 'DJF'], ['#season-second', 'JJA']]) {
      d3.select(id).selectAll('option').data(Object.entries(seasons)).join('option').attr('value', d => d[0]).text(d => d[1]);
      d3.select(id).property('value', initial);
    }
    const host = d3.select('#season-comparison');
    host.selectAll('*').remove();
    const svg = host.append('svg').attr('role', 'img');
    const axis = svg.append('g').attr('class', 'season-axis');
    const rows = svg.append('g').selectAll('g').data([...summary.bands].reverse()).join('g').attr('class', 'season-comparison-row');
    rows.append('text').attr('class', 'season-band-label');
    rows.append('line').attr('class', 'season-connector');
    for (const side of ['a', 'b']) {
      rows.append('circle').attr('class', `season-dot season-${side}`).attr('r', 5);
      rows.append('text').attr('class', `season-value season-value-${side}`).attr('text-anchor', 'middle');
    }
    function draw() {
      const first = $('#season-first').value, second = $('#season-second').value;
      const width = Math.max(280, Math.round(host.node().clientWidth));
      const left = width < 480 ? 90 : 120, right = 40, top = 30, rowHeight = 58;
      const bottom = top + 6 * rowHeight;
      const x = d3.scaleLinear().domain([0, chartMax]).range([left, width - right]);
      svg.attr('viewBox', `0 0 ${width} ${bottom + 34}`);
      const biggest = d3.greatest(summary.bands, band => Math.abs(band.warming[first] - band.warming[second]));
      rows.attr('transform', (_, i) => `translate(0,${top + i * rowHeight})`)
        .classed('largest-gap', band => first !== second && band.id === biggest.id);
      rows.select('.season-band-label').attr('x', left - 12).attr('y', 5).attr('text-anchor', 'end').text(band => band.label);
      rows.select('.season-connector').attr('x1', band => x(band.warming[first])).attr('x2', band => x(band.warming[second])).attr('y1', 0).attr('y2', 0);
      for (const [side, season, offset] of [['a', first, -12], ['b', second, 24]]) {
        rows.select(`.season-${side}`).attr('cx', band => x(band.warming[season])).attr('cy', 0);
        rows.select(`.season-value-${side}`).attr('x', band => x(band.warming[season])).attr('y', offset).text(band => formatWarming(band.warming[season]));
      }
      axis.attr('transform', `translate(0,${bottom})`).call(d3.axisBottom(x).ticks(width < 480 ? 3 : 5).tickFormat(value => `${value}°C`).tickSizeOuter(0));
      $('#season-first-label').textContent = seasons[first];
      $('#season-second-label').textContent = seasons[second];
      $('#season-comparison-insight').textContent = first === second
        ? 'Both markers show the same months. Choose two different periods to reveal seasonal differences.'
        : `${biggest.label} has the largest gap: ${formatWarming(biggest.warming[first])}°C in ${seasons[first]}, compared with ${formatWarming(biggest.warming[second])}°C in ${seasons[second]}. The gap is ${Math.abs(biggest.warming[first] - biggest.warming[second]).toFixed(2)}°C.`;
      svg.attr('aria-label', `Regional warming comparison: ${seasons[first]} and ${seasons[second]}, in degrees Celsius. ` + [...summary.bands].reverse().map(band => `${band.label}: ${band.warming[first].toFixed(2)} versus ${band.warming[second].toFixed(2)}`).join('; '));
    }
    $('#season-first').disabled = false; $('#season-second').disabled = false;
    $('#season-first').addEventListener('change', draw);
    $('#season-second').addEventListener('change', draw);
    new ResizeObserver(draw).observe(host.node()); draw();
  }

  function createLocalExplorer(countries, states, cityReferences) {
    // Approximate city-center reference coordinates, not climate observations.
    const cities = [
      ['San Diego, CA', 32.72, -117.16], ['Los Angeles, CA', 34.05, -118.24],
      ['Seattle, WA', 47.61, -122.33], ['Phoenix, AZ', 33.45, -112.07],
      ['Denver, CO', 39.74, -104.99], ['Chicago, IL', 41.88, -87.63],
      ['Houston, TX', 29.76, -95.37], ['New York, NY', 40.71, -74.01],
      ['Miami, FL', 25.76, -80.19], ['Anchorage, AK', 61.22, -149.90],
      ['Honolulu, HI', 21.31, -157.86],
      ...cityReferences.cities.map(city => [city.display_name, city.latitude, city.longitude]),
    ];
    const width = 960, height = 480, cols = grid.grid.longitudes.length;
    const projection = d3.geoEquirectangular().scale(width / (2 * Math.PI)).translate([width / 2, height / 2]);
    const path = d3.geoPath(projection);
    const picker = d3.select('#city-select');
    const groups = [
      { label: 'Start near home', indices: [0] },
      { label: 'Highest annual warming worldwide', indices: cities.slice(11).map((_, i) => i + 11) },
      { label: 'More US reference points', indices: cities.slice(1, 11).map((_, i) => i + 1) },
    ];
    picker.selectAll('*').remove();
    picker.selectAll('optgroup').data(groups).join('optgroup').attr('label', d => d.label)
      .each(function(group) {
        d3.select(this).selectAll('option').data(group.indices).join('option')
          .attr('value', index => index).text(index => {
            const [name, latitude, longitude] = cities[index];
            const row = Math.min(143, Math.max(0, Math.floor((latitude + 90) / 1.25)));
            const column = Math.min(191, Math.max(0, Math.floor((longitude + 180) / 1.875)));
            return `${name} · ${formatWarming(grid.warming.annual[row * cols + column])}°C annual`;
          });
      });
    picker.append('option').attr('value', 'custom').text('Selected location').attr('disabled', true);
    picker.property('value', '0');
    const host = d3.select('#local-map'); host.selectAll('*').remove();
    const svg = host.append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('role', 'img')
      .attr('aria-label', 'Zoomable world warming map. Use city and coordinate controls for a keyboard alternative.');
    const layer = svg.append('g');
    // Grid pixels span unequal degrees in latitude and longitude. Fill the
    // geographic extent explicitly instead of letterboxing the raster.
    const image = layer.append('image').attr('width', width).attr('height', height)
      .attr('preserveAspectRatio', 'none').style('image-rendering', 'pixelated');
    layer.append('path').datum(topojson.mesh(countries, countries.objects.countries)).attr('d', path).attr('class', 'local-boundaries');
    layer.append('path').datum(topojson.mesh(states, states.objects.states, (a, b) => a !== b)).attr('d', path).attr('class', 'local-states');
    const cellOutline = layer.append('rect').attr('class', 'local-cell-outline');
    const marker = layer.append('circle').attr('class', 'local-city-marker');
    const label = layer.append('text').attr('class', 'local-city-label');
    const cache = new Map();
    let selected = { name: cities[0][0], latitude: cities[0][1], longitude: cities[0][2] };
    let localSeason = 'annual', transform = d3.zoomIdentity, touched = false;
    const labelSize = () => Math.max(26, 14 * width / (svg.node().getBoundingClientRect().width || width));
    new ResizeObserver(() => label.attr('font-size', labelSize() / transform.k)).observe(host.node());
    const comparisonHost = d3.select('#local-comparison');
    const comparisonSvg = comparisonHost.append('svg').attr('role', 'img');
    const comparisonAxis = comparisonSvg.append('g').attr('class', 'local-comparison-axis');
    const comparisonRows = comparisonSvg.append('g');
    const indexAt = (latitude, longitude) => Math.min(143, Math.max(0, Math.floor((latitude + 90) / 1.25))) * cols
      + Math.min(191, Math.max(0, Math.floor((longitude + 180) / 1.875)));
    const homeIndex = indexAt(cities[0][1], cities[0][2]);
    // Hold the comparison scale steady across presets and seasons; expand for a custom cell if needed.
    const presetMaximum = d3.max(cities, city => d3.max(Object.values(grid.warming), values => values[indexAt(city[1], city[2])]));
    function drawLocalComparison() {
      const cell = selectedCell(), value = grid.warming[localSeason][cell.index];
      const entries = [
        { id: 'selected', label: selected.name ? selected.name.split(',')[0] : 'Selected cell', value },
        { id: 'global', label: 'Global average', value: summary.global[localSeason] },
      ];
      if (cell.index !== homeIndex) entries.push({ id: 'home', label: 'San Diego', value: grid.warming[localSeason][homeIndex] });
      const width = Math.max(220, Math.round(comparisonHost.node().clientWidth));
      const rowHeight = 55, bottom = entries.length * rowHeight + 5;
      const x = d3.scaleLinear().domain([Math.min(0, value), Math.max(presetMaximum, value)]).nice().range([4, width - 4]);
      comparisonSvg.attr('viewBox', `0 0 ${width} ${bottom + 28}`)
        .attr('aria-label', `${seasons[localSeason]} warming comparison. ` + entries.map(entry => `${entry.label}: ${formatWarming(entry.value)} degrees Celsius`).join('. '));
      const rows = comparisonRows.selectAll('g').data(entries, entry => entry.id).join(enter => {
        const row = enter.append('g');
        row.append('text').attr('class', 'comparison-label'); row.append('text').attr('class', 'comparison-value');
        row.append('line').attr('class', 'comparison-track'); row.append('rect').attr('height', 12).attr('rx', 2);
        return row;
      }).attr('class', entry => `comparison-row comparison-${entry.id}`).attr('transform', (_, i) => `translate(0,${i * rowHeight})`);
      rows.select('.comparison-label').attr('x', 0).attr('y', 17).text(entry => {
        const maximumLength = Math.max(10, Math.floor((width - 85) / 7.8));
        return entry.label.length > maximumLength ? entry.label.slice(0, maximumLength - 1) + '…' : entry.label;
      });
      rows.select('.comparison-value').attr('x', width).attr('y', 17).attr('text-anchor', 'end').text(entry => `${formatWarming(entry.value)}°C`);
      rows.select('.comparison-track').attr('x1', x.range()[0]).attr('x2', x.range()[1]).attr('y1', 36).attr('y2', 36);
      rows.select('rect').attr('x', entry => x(Math.min(0, entry.value))).attr('y', 30).attr('width', entry => Math.abs(x(entry.value) - x(0))).style('fill', entry => entry.value < 0 ? '#5797bd' : null);
      comparisonAxis.attr('transform', `translate(0,${bottom})`).call(d3.axisBottom(x).ticks(3).tickFormat(value => `${value}°C`).tickSizeOuter(0));
      const difference = value - summary.global[localSeason];
      $('#local-comparison-insight').textContent = Math.abs(difference) < .005
        ? 'This cell is close to the global average for these months.'
        : `${Math.abs(difference).toFixed(2)}°C ${difference > 0 ? 'more' : 'less'} warming than the global average for these months.`;
    }
    new ResizeObserver(drawLocalComparison).observe(comparisonHost.node());

    const formatCoord = (value, positive, negative) => `${Math.abs(value).toFixed(2)}°${value < 0 ? negative : positive}`;
    const zoom = d3.zoom().extent([[0, 0], [width, height]]).translateExtent([[0, 0], [width, height]])
      .scaleExtent([1, 24])
      // Ordinary wheel scrolling continues the article; Ctrl+wheel opts into map zoom.
      .filter(event => event.type === 'wheel' ? event.ctrlKey : !event.button)
      .on('start', event => { if (event.sourceEvent) touched = true; })
      .on('zoom', event => {
        transform = event.transform;
        layer.attr('transform', transform);
        marker.attr('r', 7 / transform.k);
        label.attr('font-size', labelSize() / transform.k).attr('dx', 12 / transform.k).attr('dy', -12 / transform.k);
      });
    svg.call(zoom).on('dblclick.zoom', null);

    function selectedCell() {
      const row = Math.max(0, Math.min(143, Math.floor((selected.latitude + 90) / 1.25)));
      const col = Math.max(0, Math.min(191, Math.floor((selected.longitude + 180) / 1.875)));
      return { row, col, index: row * cols + col, lat: grid.grid.latitudes[row], lon: grid.grid.longitudes[col] };
    }
    function focus(k = 16) {
      const [x, y] = projection([selected.longitude, selected.latitude]);
      // zoom.scaleTo and translateTo apply the same constraints as map gestures.
      const target = reducedMotion.matches ? svg.interrupt() : svg.interrupt().transition().duration(700);
      const desired = d3.zoomIdentity.translate(width / 2 - k * x, height / 2 - k * y).scale(k);
      const constrained = zoom.constrain()(desired, [[0, 0], [width, height]], [[0, 0], [width, height]]);
      target.call(zoom.transform, constrained);
    }
    function paintSeason() {
      if (!cache.has(localSeason)) {
        const raster = document.createElement('canvas'); raster.width = 192; raster.height = 144;
        const context = raster.getContext('2d'), pixels = context.createImageData(192, 144);
        for (let y = 0; y < 144; y++) for (let x = 0; x < 192; x++) {
          const rgb = d3.rgb(color(grid.warming[localSeason][(143 - y) * 192 + x]));
          pixels.data.set([rgb.r, rgb.g, rgb.b, 255], (y * 192 + x) * 4);
        }
        context.putImageData(pixels, 0, 0); cache.set(localSeason, raster.toDataURL());
      }
      image.attr('href', cache.get(localSeason));
    }
    function renderLocal() {
      const cell = selectedCell(), value = grid.warming[localSeason][cell.index];
      $('#local-season').value = localSeason;
      const band = summary.bands.find(d => cell.lat >= d.latitude_min && cell.lat < d.latitude_max);
      $('#local-place-title').textContent = selected.name ? `Model grid near ${selected.name}` : 'Selected model grid';
      $('#local-value').textContent = `${formatWarming(value)}°C`;
      $('#local-context').textContent = `${seasons[localSeason]} warming · Global: ${formatWarming(summary.global[localSeason])}°C · ${band.label}: ${formatWarming(band.warming[localSeason])}°C`;
      const kmNS = 111.2 * 1.25, kmEW = 111.2 * Math.cos(cell.lat * Math.PI / 180) * 1.875;
      const details = [
        ['Grid center', `${formatCoord(cell.lat, 'N', 'S')}, ${formatCoord(cell.lon, 'E', 'W')}`],
        ['Approximate footprint', `${Math.round(kmNS)} km north–south × ${Math.round(kmEW)} km east–west`],
        ['Model resolution', '1.25° latitude × 1.875° longitude'],
      ];
      d3.select('#local-details').selectAll('div').data(details).join('div').each(function(d) {
        const row = d3.select(this); row.selectAll('dt').data([d[0]]).join('dt').text(v => v);
        row.selectAll('dd').data([d[1]]).join('dd').text(v => v);
      });
      const [x, y] = projection([cell.lon - .9375, cell.lat + .625]);
      cellOutline.attr('x', x).attr('y', y).attr('width', width * 1.875 / 360).attr('height', height * 1.25 / 180);
      const point = projection([selected.longitude, selected.latitude]);
      marker.attr('cx', point[0]).attr('cy', point[1]).attr('r', 7 / transform.k);
      label.attr('x', point[0]).attr('y', point[1]).attr('font-size', labelSize() / transform.k)
        .attr('dx', 12 / transform.k).attr('dy', -12 / transform.k).text(selected.name ? selected.name.split(',')[0] : 'Selected location');
      const rows = Object.keys(seasons).map(key => ({ key, label: seasons[key], value: grid.warming[key][cell.index], global: summary.global[key] }));
      const lower = Math.floor(Math.min(0, d3.min(rows, row => row.value)));
      const upper = Math.ceil(d3.max(rows, row => Math.max(row.value, row.global)));
      const position = d3.scaleLinear().domain([lower, upper]).range([0, 100]);
      const monthLabels = { annual: 'Annual', DJF: 'Dec–Feb', MAM: 'Mar–May', JJA: 'Jun–Aug', SON: 'Sep–Nov' };
      const seasonRows = d3.select('#location-seasons').selectAll('button').data(rows, row => row.key).join(enter => {
        const button = enter.append('button').attr('type', 'button').attr('class', 'location-season')
          .on('click', (_, row) => { touched = true; localSeason = row.key; renderLocal(); });
        button.append('span').attr('class', 'location-season-label');
        button.append('strong').attr('class', 'location-season-value');
        button.append('span').attr('class', 'location-global-value');
        const track = button.append('span').attr('class', 'location-track').attr('aria-hidden', 'true');
        track.append('i').attr('class', 'location-zero');
        track.append('i').attr('class', 'location-bar');
        track.append('i').attr('class', 'location-reference');
        return button;
      });
      seasonRows.attr('aria-pressed', row => String(row.key === localSeason))
        .attr('aria-label', row => `${row.label}: ${formatWarming(row.value)}°C near ${selected.name || 'the selected location'}, ${formatWarming(row.global)}°C globally. Show these months on the local map.`);
      seasonRows.select('.location-season-label').text(row => monthLabels[row.key]);
      seasonRows.select('.location-season-value').text(row => `${formatWarming(row.value)}°C`);
      seasonRows.select('.location-global-value').text(row => `${formatWarming(row.global)}°C`);
      seasonRows.select('.location-zero').style('left', `${position(0)}%`);
      seasonRows.select('.location-bar').style('left', row => `${position(Math.min(0, row.value))}%`)
        .style('width', row => `${Math.abs(position(row.value) - position(0))}%`)
        .style('background-color', row => row.value < 0 ? '#5797bd' : null);
      seasonRows.select('.location-reference').style('left', row => `${position(row.global)}%`);
      $('#local-season-axis').textContent = `Shared linear bar axis: ${lower} to ${upper}°C`;
      $('#local-lat').value = String(selected.latitude); $('#local-lon').value = String(selected.longitude);
      svg.attr('aria-label', `${$('#local-place-title').textContent}: ${seasons[localSeason]} warming ${formatWarming(value)}°C. Outlined cell centered at ${cell.lat}, ${cell.lon}. Use search, city presets, or coordinate controls to select a location.`);
      d3.select('#local-legend .cooling-key').attr('hidden', grid.warming[localSeason].some(value => value < 0) ? null : true);
      drawLocalComparison();
      const strongest = d3.greatest(rows.filter(row => row.key !== 'annual'), row => row.value);
      $('#local-season-insight').textContent = `Largest seasonal increase: ${strongest.label} (${formatWarming(strongest.value)}°C).`;
      $('#takeaway-local').textContent = `Near ${selected.name || 'your selected location'}, this model projects ${formatWarming(value)}°C for ${localSeason === 'annual' ? 'the annual average' : seasons[localSeason]}, compared with ${formatWarming(summary.global[localSeason])}°C globally. A familiar place makes the global pattern concrete.`;
      paintSeason();
    }
    function choosePlace(place, preset = 'custom', zoomToPlace = true) {
      touched = true;
      selected = { name: place.name || null, latitude: place.latitude, longitude: place.longitude };
      picker.property('value', preset);
      localSearch?.setPlace(selected);
      renderLocal();
      if (zoomToPlace) focus();
    }
    const localSearch = window.initializeLocationSearch($('#location-search'), place => {
      const name = [place.name, place.region].filter(Boolean).join(', ');
      choosePlace({ name, latitude: place.latitude, longitude: place.longitude });
    });
    localSearch.setPlace(selected);
    picker.on('change', event => {
      const city = cities[Number(event.target.value)];
      choosePlace({ name: city[0], latitude: city[1], longitude: city[2] }, event.target.value);
    });
    $('#local-season').addEventListener('change', event => { touched = true; localSeason = event.target.value; renderLocal(); });
    svg.on('click', event => {
      if (event.defaultPrevented) return;
      touched = true;
      const [px, py] = transform.invert(d3.pointer(event, svg.node()));
      if (px < 0 || px > width || py < 0 || py > height) return;
      const [longitude, latitude] = projection.invert([px, py]);
      choosePlace({ longitude: Math.max(-180, Math.min(180, longitude)), latitude: Math.max(-90, Math.min(90, latitude)) }, 'custom', false);
    });
    $('#local-coordinate-form').addEventListener('submit', event => {
      event.preventDefault(); touched = true;
      choosePlace({ latitude: Number($('#local-lat').value), longitude: Number($('#local-lon').value) });
    });
    for (const [id, factor] of [['local-zoom-in', 1.6], ['local-zoom-out', 1 / 1.6]]) {
      $(`#${id}`).addEventListener('click', () => {
        touched = true; const target = reducedMotion.matches ? svg.interrupt() : svg.interrupt().transition().duration(250);
        target.call(zoom.scaleBy, factor);
      });
    }
    $('#local-world').addEventListener('click', () => {
      touched = true; const target = reducedMotion.matches ? svg.interrupt() : svg.interrupt().transition().duration(500);
      target.call(zoom.transform, d3.zoomIdentity);
    });
    $('#local-focus').addEventListener('click', () => { touched = true; focus(); });
    document.querySelectorAll('#local-explore button, #local-explore select').forEach(el => { el.disabled = false; });
    addLegend('#local-legend'); renderLocal();
    const arrival = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        if (!touched) focus();
        arrival.disconnect();
      }
    }, { threshold: .5 });
    arrival.observe($('#local-title'));
  }

  async function createTrendExplorer() {
    const data = await loadJSON('data/regional-trends.json');
    const host = d3.select('#trend-chart'); host.selectAll('*').remove();
    const readout = host.append('dl').attr('class', 'trend-readout').attr('aria-label', 'Selected year and annual temperature changes');
    const tip = host.append('div').attr('class', 'trend-tooltip').attr('role', 'tooltip').attr('hidden', true);
    const shortLabels = { global: 'Global', north: 'Northern high latitudes', tropics: 'Tropics' };
    const svg = host.append('svg').attr('role', 'img').attr('aria-label', 'Annual regional warming trajectories from 2015 to 2100, relative to each region’s 1995–2014 mean.');
    const colors = { global: '#3b302b', north: '#a13226', tropics: '#22766b' };
    const dashes = { global: null, north: '9 3', tropics: '2 3' };
    let year = 2090, region = 'all', windowStart = 2081;
    const yearIndex = value => value - data.years[0];
    const maxValue = d3.max(data.regions, d => d3.max(d.annual));
    const minValue = Math.min(0, d3.min(data.regions, d => d3.min(d.annual)));
    const margin = { left: 70, right: 24, top: 35, bottom: 55 };
    const height = 430;
    let width, x, y;
    svg.append('rect').attr('class', 'trend-window');
    svg.append('g').attr('class', 'trend-grid');
    svg.append('g').attr('class', 'trend-x');
    svg.append('g').attr('class', 'trend-y');
    svg.append('line').attr('class', 'trend-zero');
    const lines = svg.append('g').attr('class', 'trend-lines');
    const annual = lines.selectAll('.annual-trend').data(data.regions, d => d.id).join('path').attr('class', 'annual-trend');
    const smoothed = lines.selectAll('.smooth-trend').data(data.regions, d => d.id).join('path').attr('class', 'smooth-trend');
    svg.append('line').attr('class', 'trend-crosshair');
    const dots = svg.append('g').selectAll('circle').data(data.regions, d => d.id).join('circle').attr('r', 4);
    svg.append('text').attr('class', 'trend-axis-label').attr('x', margin.left).attr('y', 18).text('Temperature change (°C)');
    svg.append('text').attr('class', 'trend-year-label').attr('text-anchor', 'middle').attr('y', height - 4).text('Year');
    const legend = d3.select('#trend-legend');
    legend.selectAll('span').data(data.regions).join('span').each(function(d) {
      const item = d3.select(this); item.append('i').style('border-color', colors[d.id]).style('border-top-style', d.id === 'global' ? 'solid' : d.id === 'north' ? 'dashed' : 'dotted');
      item.append('span').text(d.label);
    });
    const table = d3.select('#trend-values').append('table');
    table.append('caption');
    table.append('thead').append('tr').selectAll('th').data(['Region', 'Selected year', 'Selected period mean']).join('th').attr('scope', 'col').text(d => d);
    const rows = table.append('tbody').selectAll('tr').data(data.regions, d => d.id).join('tr');
    rows.append('th').attr('scope', 'row').text(d => d.label);
    rows.append('td').attr('class', 'annual-value'); rows.append('td').attr('class', 'period-value');

    function render() {
      tip.attr('hidden', true);
      const visible = d => region === 'all' || region === d.id;
      const entries = [{ id: 'year', label: 'Selected year', value: String(year) },
        ...data.regions.filter(visible).map(d => ({ id: d.id, label: shortLabels[d.id], value: `${formatWarming(d.annual[yearIndex(year)])}°C` }))];
      readout.selectAll('div').data(entries, d => d.id).join('div').each(function(d) {
        const cell = d3.select(this);
        cell.selectAll('dt').data([d]).join('dt').text(v => v.label);
        cell.selectAll('dd').data([d]).join('dd').text(v => v.value);
      });
      tip.text(`${year} · Annual change\n` + data.regions.filter(visible).map(d => `${shortLabels[d.id]}: ${formatWarming(d.annual[yearIndex(year)])}°C`).join('\n'));

      const startX = x(windowStart), endX = x(windowStart + 19);
      svg.select('.trend-window').attr('x', startX).attr('y', margin.top).attr('width', endX - startX).attr('height', height - margin.top - margin.bottom);
      annual.attr('visibility', d => visible(d) && $('#trend-annual').checked ? 'visible' : 'hidden');
      smoothed.attr('visibility', d => visible(d) ? 'visible' : 'hidden');
      svg.select('.trend-crosshair').attr('x1', x(year)).attr('x2', x(year)).attr('y1', margin.top).attr('y2', height - margin.bottom);
      dots.attr('cx', x(year)).attr('cy', d => y(d.annual[yearIndex(year)])).attr('fill', d => colors[d.id]).attr('visibility', d => visible(d) ? 'visible' : 'hidden');
      $('#trend-year').value = year; $('#trend-year-output').textContent = year;
      table.select('caption').text(`Annual change in ${year} and mean change for ${windowStart}–${windowStart + 19} (°C)`);
      rows.attr('hidden', d => visible(d) ? null : true);
      rows.select('.annual-value').text(d => formatWarming(d.annual[yearIndex(year)]));
      rows.select('.period-value').text(d => formatWarming(d.windows.find(w => w.start === windowStart).warming));
      $('#trend-summary').textContent = `Selected period: ${windowStart}–${windowStart + 19}. Global mean: ${formatWarming(data.regions[0].windows.find(w => w.start === windowStart).warming)}°C. Maps above retain their 2081–2100 comparison.`;
    }
    function resize() {
      width = Math.max(300, Math.round(host.node().clientWidth));
      x = d3.scaleLinear().domain([2015, 2100]).range([margin.left, width - margin.right]);
      y = d3.scaleLinear().domain([minValue, maxValue]).nice().range([height - margin.bottom, margin.top]);
      svg.attr('viewBox', `0 0 ${width} ${height}`);
      svg.select('.trend-x').attr('transform', `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x).ticks(width < 500 ? 4 : 9).tickFormat(d3.format('d')).tickSizeOuter(0));
      svg.select('.trend-y').attr('transform', `translate(${margin.left},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(d => `${d}°C`).tickSizeOuter(0));
      svg.select('.trend-grid').attr('transform', `translate(${margin.left},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(width - margin.left - margin.right)).tickFormat('')).call(g => g.select('.domain').remove());
      svg.select('.trend-zero').attr('x1', margin.left).attr('x2', width - margin.right).attr('y1', y(0)).attr('y2', y(0));
      svg.select('.trend-year-label').attr('x', (width + margin.left - margin.right) / 2);
      const line = values => d3.line().defined(d => d.value !== null).x(d => x(d.year)).y(d => y(d.value))(values.map((value, i) => ({ value, year: data.years[i] })));
      annual.attr('d', d => line(d.annual)).attr('stroke', d => colors[d.id]);
      smoothed.attr('d', d => line(d.smoothed)).attr('stroke', d => colors[d.id]).attr('stroke-dasharray', d => dashes[d.id]);
      render();
    }
    $('#trend-region').addEventListener('change', event => { region = event.target.value; render(); });
    $('#trend-period').addEventListener('change', event => { windowStart = Number(event.target.value); render(); });
    $('#trend-year').addEventListener('input', event => { year = Number(event.target.value); render(); });
    $('#trend-annual').addEventListener('change', render);
    window.addEventListener('scroll', () => tip.attr('hidden', true), { passive: true });
    svg.on('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const [px, py] = d3.pointer(event, svg.node());
      if (py < margin.top || py > height - margin.bottom || px < margin.left || px > width - margin.right) { tip.attr('hidden', true); return; }
      year = Math.max(2015, Math.min(2100, Math.round(x.invert(px)))); render();
      tip.attr('hidden', null);
      const box = tip.node().getBoundingClientRect();
      tip.style('left', `${Math.max(8, Math.min(event.clientX + 16, innerWidth - box.width - 8))}px`)
        .style('top', `${Math.max(8, Math.min(event.clientY + 16, innerHeight - box.height - 8))}px`);
    }).on('pointerleave', () => tip.attr('hidden', true));
    document.addEventListener('keydown', event => { if (event.key === 'Escape') tip.attr('hidden', true); });
    resize(); new ResizeObserver(resize).observe(host.node());
    document.querySelectorAll('#time-trends input, #time-trends select').forEach(el => { el.disabled = false; });
  }

  function createChart() {
    const host = d3.select('#latitude-chart');
    host.selectAll('*').remove();
    chart = host.append('svg').attr('role', 'group').attr('aria-label', 'Latitude-band warming comparison. Each row is a button.');
    chart.append('g').attr('class', 'x-axis');
    const groups = chart.append('g').attr('class', 'band-rows');
    bandRows = groups.selectAll('.band-row').data([...summary.bands].reverse(), d => d.id).join('g')
      .attr('class', 'band-row').attr('role', 'button').attr('tabindex', 0)
      .on('click', (_, d) => explore({ region: state.region === d.id ? 'global' : d.id }))
      .on('keydown', (event, d) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          explore({ region: state.region === d.id ? 'global' : d.id });
        }
      });
    bandRows.append('rect').attr('class', 'row-hit').attr('fill', 'transparent');
    bandRows.append('rect').attr('class', 'band-bar');
    bandRows.append('text').attr('class', 'band-label').attr('text-anchor', 'end');
    bandRows.append('text').attr('class', 'band-value');
    chart.append('line').attr('class', 'global-reference');
    chart.append('text').attr('class', 'axis-unit').attr('text-anchor', 'end').text('°C');
    resizeChart();
    new ResizeObserver(resizeChart).observe(host.node());
  }

  function resizeChart() {
    const width = Math.max(280, Math.round($('#latitude-chart').clientWidth));
    if (width === chartWidth) return;
    chartWidth = width;
    const left = 100, right = 50, top = 6, rowHeight = 25, bottom = top + 6 * rowHeight;
    xScale = d3.scaleLinear().domain([0, chartMax]).range([left, width - right]);
    chart.attr('viewBox', `0 0 ${width} ${bottom + 30}`).attr('height', bottom + 30);
    chart.select('.x-axis').attr('transform', `translate(0,${bottom})`)
      .call(d3.axisBottom(xScale).ticks(4).tickSizeOuter(0));
    bandRows.attr('transform', (_, i) => `translate(0,${top + i * rowHeight})`);
    bandRows.select('.row-hit').attr('x', 1).attr('y', 0).attr('width', width - 2).attr('height', rowHeight - 1);
    bandRows.select('.band-bar').attr('x', left).attr('y', 4).attr('height', 16);
    bandRows.select('.band-label').attr('x', left - 10).attr('y', 16).text(d => d.label);
    bandRows.select('.band-value').attr('y', 16);
    chart.select('.global-reference').attr('y1', 2).attr('y2', bottom);
    chart.select('.axis-unit').attr('x', width - 2).attr('y', bottom + 20);
    updateChart(false);
  }

  function updateChart(animate = true) {
    if (!chart) return;
    const duration = animate && !reducedMotion.matches ? 350 : 0;
    bandRows.classed('is-selected', d => d.id === state.region)
      .attr('aria-pressed', d => String(d.id === state.region))
      .attr('aria-label', d => `${d.label}, ${seasons[state.season]}: ${formatWarming(d.warming[state.season])}°C. Select latitude band.`);
    bandRows.select('.band-bar').interrupt().transition().duration(duration)
      .attr('width', d => xScale(d.warming[state.season]) - xScale(0));
    bandRows.select('.band-value').text(d => d.warming[state.season].toFixed(2)).interrupt()
      .transition().duration(duration).attr('x', d => xScale(d.warming[state.season]) + 6);
    chart.select('.global-reference').interrupt().transition().duration(duration)
      .attr('x1', xScale(summary.global[state.season])).attr('x2', xScale(summary.global[state.season]));
  }

  function render() {
    $('#season-select').value = state.season;
    $('#region-select').value = state.region;
    $('#map-season').textContent = seasons[state.season];
    d3.select('#warming-legend .cooling-key').attr('hidden', grid.warming[state.season].some(value => value < 0) ? null : true);
    $('#resume-story').hidden = !state.manual;
    $('#explorer-status').textContent = state.manual ? 'Exploring manually · Resume the story whenever you’re ready.'
      : state.step === 4 ? 'Your turn · Choose any region and season.' : `Guided story · ${state.step + 1} of ${steps.length}`;
    const band = summary.bands.find(d => d.id === state.region);
    const global = summary.global[state.season];
    $('#selection-summary').textContent = band
      ? `${band.label} · ${seasons[state.season]}: ${formatWarming(band.warming[state.season])}°C · Global: ${formatWarming(global)}°C`
      : `${seasons[state.season]} · Global average: ${formatWarming(global)}°C`;
    worldMap.update(state.season, state.region);
    updateChart();
  }

  function explore(patch) {
    Object.assign(state, patch, { manual: true });
    render();
  }

  function setStory(index, scrollToStep = false) {
    state.step = Math.max(0, Math.min(steps.length - 1, index));
    Object.assign(state, storyStates[state.step], { manual: false });
    steps.forEach((step, i) => {
      step.classList.toggle('is-active', i === state.step);
      if (i === state.step) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
    $('#step-counter').textContent = `Story ${state.step + 1} of ${steps.length}`;
    $('#previous-step').disabled = state.step === 0;
    $('#next-step').disabled = state.step === steps.length - 1;
    render();
    if (scrollToStep && !compactLayout.matches) steps[state.step].scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }

  function setupStory() {
    $('#season-select').addEventListener('change', event => explore({ season: event.target.value }));
    $('#region-select').addEventListener('change', event => explore({ region: event.target.value }));
    $('#resume-story').addEventListener('click', () => {
      if (!compactLayout.matches) {
        const trigger = innerHeight * .5;
        let active = 0;
        steps.forEach((step, i) => { if (step.getBoundingClientRect().top < trigger) active = i; });
        setStory(active);
      } else setStory(state.step);
    });
    $('#previous-step').addEventListener('click', () => setStory(state.step - 1, true));
    $('#next-step').addEventListener('click', () => setStory(state.step + 1, true));
    document.querySelectorAll('[data-show-step]').forEach(button => {
      button.disabled = false;
      button.addEventListener('click', () => setStory(Number(button.dataset.showStep), true));
    });
    document.body.classList.add('story-ready');
    if (scrollama) {
      // Derive the step from current geometry, including fast jumps and upward exits.
      const syncScrollStep = () => {
        if (compactLayout.matches || state.manual) return;
        let index = 0;
        steps.forEach((step, i) => { if (step.getBoundingClientRect().top <= innerHeight * .5) index = i; });
        if (index !== state.step) setStory(index);
      };
      scroller = scrollama().setup({ step: '#warming-story .story-step', offset: .5 })
        .onStepEnter(syncScrollStep).onStepExit(syncScrollStep);
    }
    const updateInstructions = () => {
      $('.story-instructions').textContent = compactLayout.matches
        ? 'Use Previous and Next to follow the five comparisons. You can explore a different region or season with the map controls at any time.'
        : 'Scroll through five comparisons while the map stays in view. Use the controls to explore your own question, then choose Resume story to rejoin the narrative.';
    };
    updateInstructions();
    compactLayout.addEventListener('change', () => { updateInstructions(); if (scroller) scroller.resize(); });
    window.addEventListener('resize', () => { if (scroller) scroller.resize(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') tooltip.hidden = true; });
    window.addEventListener('scroll', () => { tooltip.hidden = true; }, { passive: true });
    setStory(0);
  }

  async function init() {
    if (!d3 || !topojson) throw new Error('Local visualization libraries did not load.');
    const [mapData, bandData, countries, states, cityReferences] = await Promise.all([
      loadJSON('data/warming-grid.json'), loadJSON('data/latitude-bands.json'),
      loadJSON('data/countries-110m.json'), loadJSON('data/states-10m.json'),
      loadJSON('data/city-warming-ranking.json'),
    ]);
    grid = mapData; summary = bandData;
    const count = grid.grid.latitudes.length * grid.grid.longitudes.length;
    for (const key of Object.keys(seasons)) {
      if (grid.warming[key].length !== count || !grid.warming[key].every(Number.isFinite)) throw new Error(`Invalid ${key} grid`);
    }
    // A round shared range; the 20+ legend explicitly includes the one cell above 20°C.
    colorMax = 20;
    const warmingScale = warmingPalette(colorMax);
    color = value => value < 0 ? '#9ecae1' : warmingScale(value);
    $('#map-color-method').textContent = sharedColorExponent === 1
      ? 'All three maps share the same linear 0–20+°C color scale, fixed across regions and seasons.'
      : 'All three maps share the same square root 0–20+°C color scale, fixed across regions and seasons, so equal colors represent equal warming. Celsius ticks mark their nonlinear positions on the legend. Values at or above 20°C share the darkest color; exact readouts remain unchanged. Bars, seasonal dots, and time series retain linear temperature axes.';
    chartMax = Math.ceil(d3.max(summary.bands, band => d3.max(Object.values(band.warming))) / 2) * 2;
    d3.select('#region-select').selectAll('option').data([{ id: 'global', label: 'All latitudes' }, ...[...summary.bands].reverse()], d => d?.id)
      .join('option').attr('value', d => d.id).text(d => d.label);
    worldMap = createWorldMap(countries);
    usMap = createMap('#us-map', usBounds, countries, states);
    addLegend('#warming-legend');
    createChart();
    createSeasonComparison();
    function updateUS() {
      usMap.update(state.usSeason);
      d3.select('#us-legend').selectAll('*').remove();
      addLegend('#us-legend', { showCooling: false });
      $('#us-scale-note').textContent = `Shared ${sharedColorExponent === 1 ? 'linear' : 'square root'} scale · 0–${colorMax}+°C`;
      $('#us-summary').textContent = `${seasons[state.usSeason]} · 2081–2100 relative to 1995–2014. The same color represents the same warming on all three maps. The scale stays fixed across seasons.`;
    }
    $('#us-season-select').addEventListener('change', event => { state.usSeason = event.target.value; updateUS(); });
    ['#season-select', '#region-select', '#us-season-select'].forEach(selector => { $(selector).disabled = false; });
    updateUS();
    setupStory();
    createLocalExplorer(countries, states, cityReferences);
    createTrendExplorer().catch(error => {
      $('#trend-chart').textContent = 'Regional trends could not load. Please reload the page.';
      console.error('Regional trend loading failed', error);
    });
  }

  init().catch(error => fail('The interactive explorer could not load. Please reload the page or use the seasonal data table below.', error));
})();
