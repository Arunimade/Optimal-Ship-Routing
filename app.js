/* NavRoute — Optimal Ship Routing · app.js */

/* ─── SERVICES DATA ─────────────────────────────────────────────── */
const SERVICES = {
  "Location Specific Forecast":    { d: 3,  f: 3,  icon: "📍" },
  "Forecast for the Islands":      { d: 7,  f: 3,  icon: "🏝" },
  "Coastal Forecast":              { d: 7,  f: 3,  icon: "🌊" },
  "Deep Sea Forecast":             { d: 7,  f: 3,  icon: "🌐" },
  "Indian Ocean Forecast":         { d: 5,  f: 6,  icon: "🗺" },
  "Global Forecast":               { d: 5,  f: 6,  icon: "🌍" },
  "Forecast along Ship Tracks":    { d: 3,  f: 6,  icon: "🚢" },
  "Port and Harbour Forecast":     { d: 2,  f: 3,  icon: "⚓" },
  "Forecast for Maldives":         { d: 3,  f: 3,  icon: "🌴" },
  "High Wave Alert Services":      { d: 2,  f: 3,  icon: "⚠️" },
  "Search and Rescue Operations":  { d: 1,  f: 1,  icon: "🆘" },
  "Inland Vessel Limits":          { d: 1,  f: 3,  icon: "🔰" },
};

const PORT_NAMES = {
  "9.93,76.26": "Kochi, India",
  "13.08,80.27": "Chennai, India",
  "18.96,72.82": "Mumbai, India",
  "1.35,103.82": "Singapore",
  "22.31,114.17": "Hong Kong",
  "3.14,101.69": "Port Klang, MY",
  "23.62,58.59": "Muscat, Oman",
  "12.36,43.48": "Djibouti",
  "11.56,43.15": "Gulf of Aden",
};

const ALERTS = [
  { sev: "sev-high", icon: "🌀", title: "Tropical cyclone warning", body: "Cyclone BIPARJOY tracking NNW at 12 kts. Sustained winds 85 kts. Avoid lat 15–22°N, lon 64–72°E for next 72 hrs.", time: "2h ago" },
  { sev: "sev-med",  icon: "🌊", title: "High wave alert — Arabian Sea", body: "Significant wave height 4.5–6m expected along 10–15°N. Vessels should exercise caution and seek alternate routing.", time: "5h ago" },
  { sev: "sev-low",  icon: "💨", title: "Strong winds advisory", body: "SW monsoon onset advancing. Wind speed 25–35 kts expected along Malabar Coast. Small craft warnings in effect.", time: "8h ago" },
  { sev: "sev-low",  icon: "📡", title: "NAVTEX broadcast", body: "Fishing activity reported in lat 08–10°N, lon 78–80°E. Vessels to maintain heightened lookout.", time: "12h ago" },
];

/* ─── STATE ─────────────────────────────────────────────────────── */
let weatherGrid = null;
let bestRoute   = null;
let hazards     = [];
let routeHistory = [];
let selectedVessel = "container";
let gaRunning = false;
const GS = 12;

/* ─── INIT ──────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initTime();
  initTabs();
  initSliders();
  initWeatherPill();
  initForecastTab();
  initAlertsTab();
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  drawIdleMap();
});

/* ─── TIME DISPLAY ──────────────────────────────────────────────── */
function initTime() {
  const el = document.getElementById('timeDisplay');
  const update = () => {
    const now = new Date();
    el.textContent = now.toUTCString().slice(17, 25) + ' UTC';
  };
  update();
  setInterval(update, 1000);
}

/* ─── TABS ──────────────────────────────────────────────────────── */
function initTabs() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
      item.classList.add('active');
      const tab = item.dataset.tab;
      document.getElementById('tab-' + tab)?.classList.add('active');
    });
  });
}

/* ─── SLIDERS ───────────────────────────────────────────────────── */
function initSliders() {
  const gs = document.getElementById('genSlider');
  const ss = document.getElementById('speedSlider');
  gs.addEventListener('input', () => { document.getElementById('genVal').textContent = gs.value; });
  ss.addEventListener('input', () => { document.getElementById('speedVal').textContent = ss.value; });
}

/* ─── VESSEL SELECTION ──────────────────────────────────────────── */
function selectVessel(btn) {
  document.querySelectorAll('.vt').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  selectedVessel = btn.dataset.v;
  document.getElementById('sideVesselName').textContent = {
    container: 'MV Coastal Star', tanker: 'MT Sagar Devi',
    bulk: 'MV Bulk Pioneer', ferry: 'MV Island Queen', sar: 'MRCC Vessel 07'
  }[selectedVessel] || 'MV Coastal Star';
}

/* ─── COORD SWAP ────────────────────────────────────────────────── */
function swapCoords() {
  const oLat = document.getElementById('origLat');
  const oLon = document.getElementById('origLon');
  const dLat = document.getElementById('destLat');
  const dLon = document.getElementById('destLon');
  const tmp = [oLat.value, oLon.value];
  oLat.value = dLat.value; oLon.value = dLon.value;
  dLat.value = tmp[0];     dLon.value = tmp[1];
  lookupPortNames();
}

function lookupPortNames() {
  const oLat = parseFloat(document.getElementById('origLat').value).toFixed(2);
  const oLon = parseFloat(document.getElementById('origLon').value).toFixed(2);
  const dLat = parseFloat(document.getElementById('destLat').value).toFixed(2);
  const dLon = parseFloat(document.getElementById('destLon').value).toFixed(2);
  document.getElementById('origName').textContent = PORT_NAMES[`${oLat},${oLon}`] || `${oLat}°N, ${oLon}°E`;
  document.getElementById('destName').textContent = PORT_NAMES[`${dLat},${dLon}`] || `${dLat}°N, ${dLon}°E`;
}

['origLat','origLon','destLat','destLon'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', lookupPortNames);
});
lookupPortNames();

/* ─── SERVICE CHANGE ────────────────────────────────────────────── */
document.getElementById('serviceType')?.addEventListener('change', e => {
  document.getElementById('currentSvc').textContent = e.target.value;
});

/* ─── WEATHER PILL ──────────────────────────────────────────────── */
function initWeatherPill() {
  const conditions = [
    'SW Monsoon · Wind 22 kts · Wave 2.8m',
    'Fair · Wind 8 kts · Wave 1.2m',
    'Moderate SW · Wave 3.4m · Vis 8nm',
    'Strong winds advisory · Wave 4.1m',
  ];
  const el = document.getElementById('weatherSummary');
  let i = 0;
  el.textContent = conditions[i];
  setInterval(() => { i = (i+1) % conditions.length; el.textContent = conditions[i]; }, 6000);
}

/* ─── FORECAST TAB ──────────────────────────────────────────────── */
function initForecastTab() {
  const grid = document.getElementById('forecastGrid');
  grid.innerHTML = Object.entries(SERVICES).map(([name, s]) => `
    <div class="forecast-card">
      <div class="fc-service">${s.icon} ${name}</div>
      <div class="fc-duration">${s.d}</div>
      <div class="fc-unit">day forecast horizon</div>
      <div class="fc-freq">↻ Every ${s.f}h</div>
    </div>
  `).join('');
}

/* ─── ALERTS TAB ────────────────────────────────────────────────── */
function initAlertsTab() {
  const list = document.getElementById('alertsList');
  list.innerHTML = ALERTS.map(a => `
    <div class="alert-item ${a.sev}">
      <div class="alert-icon">${a.icon}</div>
      <div>
        <div class="alert-title">${a.title}</div>
        <div class="alert-body">${a.body}</div>
      </div>
      <div class="alert-time">${a.time}</div>
    </div>
  `).join('');
}

/* ─── CANVAS RESIZE ─────────────────────────────────────────────── */
const canvas = document.getElementById('mapCanvas');
const ctx    = canvas.getContext('2d');

function resizeCanvas() {
  const wrap = canvas.parentElement;
  const dpr  = window.devicePixelRatio || 1;
  canvas.width  = wrap.clientWidth  * dpr;
  canvas.height = wrap.clientHeight * dpr;
  canvas.style.width  = wrap.clientWidth  + 'px';
  canvas.style.height = wrap.clientHeight + 'px';
  ctx.scale(dpr, dpr);
  if (bestRoute && weatherGrid) drawMap();
  else drawIdleMap();
}

function W() { return canvas.width  / (window.devicePixelRatio||1); }
function H() { return canvas.height / (window.devicePixelRatio||1); }

/* ─── IDLE MAP ──────────────────────────────────────────────────── */
function drawIdleMap() {
  const w = W(), h = H();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(4,18,34,0.95)';
  ctx.fillRect(0, 0, w, h);

  // Ocean depth gradient bands
  for (let i = 0; i < 6; i++) {
    const y = h * (0.2 + i * 0.13);
    ctx.fillStyle = `rgba(55,138,221,${0.015 + i*0.008})`;
    ctx.fillRect(0, y, w, h * 0.1);
  }

  // Grid lines
  const pad = 30, cols = 8, rows = 6;
  ctx.strokeStyle = 'rgba(126,207,207,0.06)';
  ctx.lineWidth = 0.5;
  for (let c = 0; c <= cols; c++) {
    const x = pad + (w - 2*pad) * c / cols;
    ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, h-pad); ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = pad + (h - 2*pad) * r / rows;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w-pad, y); ctx.stroke();
  }

  // Compass rose
  const cx = w - 50, cy = h - 50, cr = 18;
  ctx.strokeStyle = 'rgba(126,207,207,0.2)';
  ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI*2); ctx.stroke();
  ['N','E','S','W'].forEach((d,i) => {
    const angle = i * Math.PI/2 - Math.PI/2;
    const x2 = cx + Math.cos(angle) * (cr-4);
    const y2 = cy + Math.sin(angle) * (cr-4);
    ctx.fillStyle = d === 'N' ? 'rgba(126,207,207,0.6)' : 'rgba(139,168,191,0.3)';
    ctx.font = `${d==='N'?'600 ':''}9px "Instrument Sans", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d, x2, y2);
  });
}

/* ─── WEATHER GENERATION ────────────────────────────────────────── */
function seededRand(seed) {
  let s = (seed % 2147483647 + 2147483647) % 2147483647;
  return () => { s = s * 16807 % 2147483647; return (s-1) / 2147483646; };
}

function generateWeather(svcKey) {
  const r = seededRand(Date.now() % 99991);
  const avoidHighWaves = document.getElementById('avoidHighWaves').checked;
  const avoidStorms    = document.getElementById('avoidStorms').checked;
  const grid = [];
  for (let x = 0; x < GS; x++) {
    grid[x] = [];
    for (let y = 0; y < GS; y++) {
      const coastalBonus = (x < 2 || y < 2 || x > GS-3 || y > GS-3) ? 0.3 : 0;
      grid[x][y] = {
        wind:    r() * 30 + 5,
        current: r() * 4  + 0.5,
        wave:    Math.max(0.3, r() * 5 + 1 - coastalBonus),
        storm:   avoidStorms && r() < 0.08,
      };
    }
  }
  // Generate realistic hazard clusters
  hazards = [];
  const numH = 3 + Math.floor(r() * 3);
  for (let i = 0; i < numH; i++) {
    const cx = 2 + Math.floor(r() * (GS-4));
    const cy = 2 + Math.floor(r() * (GS-4));
    hazards.push({x: cx, y: cy});
    // Cluster
    if (r() > 0.5) hazards.push({x: cx+1, y: cy});
    if (r() > 0.5) hazards.push({x: cx, y: cy+1});
  }
  return grid;
}

function isHazard(x, y) {
  return hazards.some(h => h.x === x && h.y === y) ||
    (weatherGrid && weatherGrid[x]?.[y]?.storm);
}

/* ─── GENETIC ALGORITHM ─────────────────────────────────────────── */
function fuelCost(route, grid) {
  return route.reduce((s, [x, y]) => {
    const c = grid[x]?.[y];
    if (!c) return s + 99;
    return s + c.wind*0.35 + c.current*1.0 + c.wave*0.9;
  }, 0);
}

function routeFitness(route, grid) {
  const f   = fuelCost(route, grid);
  const hPen = route.filter(([x,y]) => isHazard(x,y)).length * 30;
  const stormPen = route.filter(([x,y]) => grid[x]?.[y]?.storm).length * 50;
  // Smoothness bonus — penalise sharp turns
  let turnPen = 0;
  for (let i = 1; i < route.length-1; i++) {
    const dx1 = route[i][0] - route[i-1][0];
    const dy1 = route[i][1] - route[i-1][1];
    const dx2 = route[i+1][0] - route[i][0];
    const dy2 = route[i+1][1] - route[i][1];
    const dot = dx1*dx2 + dy1*dy2;
    if (dot < 0) turnPen += 5;
  }
  return 1 / (f + hPen + stormPen + turnPen + 1);
}

function initPopulation(n, origin, dest) {
  const pop = [];
  for (let i = 0; i < n; i++) {
    const steps = 7 + Math.floor(Math.random()*5);
    const route = [origin];
    // Bias toward straight-line path
    for (let j = 1; j <= steps; j++) {
      const t = j / (steps+1);
      const bx = Math.round(origin[0] + (dest[0]-origin[0])*t);
      const by = Math.round(origin[1] + (dest[1]-origin[1])*t);
      const jx = Math.floor(Math.random()*3) - 1;
      const jy = Math.floor(Math.random()*3) - 1;
      route.push([
        Math.max(0, Math.min(GS-1, bx+jx)),
        Math.max(0, Math.min(GS-1, by+jy))
      ]);
    }
    route.push(dest);
    pop.push(route);
  }
  return pop;
}

function crossover(a, b) {
  if (a.length < 3) return [...a];
  const pt = 1 + Math.floor(Math.random() * (a.length-2));
  return [...a.slice(0,pt), ...b.slice(pt)];
}

function mutate(route, strength=1) {
  const r = [...route.map(p=>[...p])];
  const n = Math.ceil(strength * 2);
  for (let i = 0; i < n; i++) {
    const idx = 1 + Math.floor(Math.random() * (r.length-2));
    r[idx] = [
      Math.max(0, Math.min(GS-1, r[idx][0] + Math.floor(Math.random()*3)-1)),
      Math.max(0, Math.min(GS-1, r[idx][1] + Math.floor(Math.random()*3)-1))
    ];
  }
  return r;
}

function runGA() {
  if (gaRunning) return;
  gaRunning = true;

  const svc  = document.getElementById('serviceType').value;
  const oLat = parseFloat(document.getElementById('origLat').value) || 9.93;
  const oLon = parseFloat(document.getElementById('origLon').value) || 76.26;
  const dLat = parseFloat(document.getElementById('destLat').value) || 13.08;
  const dLon = parseFloat(document.getElementById('destLon').value) || 80.27;
  const generations = parseInt(document.getElementById('genSlider').value);
  const speed = parseInt(document.getElementById('speedSlider').value);
  const popSize = 40;

  weatherGrid = generateWeather(svc);
  const origin = [0, 0];
  const dest   = [GS-1, GS-1];

  // Show progress
  document.getElementById('mapOverlay').style.display = 'none';
  document.getElementById('progressOverlay').style.display = 'flex';
  document.getElementById('calcBtn').disabled = true;

  let pop = initPopulation(popSize, origin, dest);
  let gen = 0;
  const ring    = document.getElementById('ringFill');
  const ringPct = document.getElementById('ringPct');
  const msg     = document.getElementById('progressMsg');
  const circumf = 2 * Math.PI * 24; // 150.8

  const step = () => {
    if (gen >= generations) {
      // Sort and finish
      pop.sort((a,b) => routeFitness(b,weatherGrid) - routeFitness(a,weatherGrid));
      bestRoute = pop[0];

      finishRoute(oLat, oLon, dLat, dLon, speed, svc);
      document.getElementById('progressOverlay').style.display = 'none';
      document.getElementById('calcBtn').disabled = false;
      gaRunning = false;
      return;
    }

    // Evolve
    pop.sort((a,b) => routeFitness(b,weatherGrid) - routeFitness(a,weatherGrid));
    const elite = pop.slice(0, 4);
    const newPop = [...elite];
    const mutStrength = 1 - gen/generations; // decreasing mutation

    while (newPop.length < popSize) {
      const p1 = pop[Math.floor(Math.random()*14)];
      const p2 = pop[Math.floor(Math.random()*14)];
      let child = crossover(p1, p2);
      if (Math.random() < 0.25) child = mutate(child, mutStrength);
      newPop.push(child);
    }
    pop = newPop;
    gen++;

    // Update progress ring
    const pct = gen / generations;
    const offset = circumf * (1 - pct);
    ring.style.strokeDashoffset = offset.toFixed(1);
    ringPct.textContent = Math.round(pct*100) + '%';

    const stage = pct < 0.3 ? 'Exploring routes...' : pct < 0.6 ? 'Optimising path...' : pct < 0.85 ? 'Refining waypoints...' : 'Converging...';
    msg.textContent = stage;

    // Draw evolving route every 5 gens
    if (gen % 5 === 0) {
      bestRoute = pop[0];
      drawMap(oLat, oLon, dLat, dLon);
    }

    requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
}

/* ─── FINISH ROUTE ──────────────────────────────────────────────── */
function finishRoute(oLat, oLon, dLat, dLon, speed, svc) {
  const latStep = (dLat - oLat) / (GS-1);
  const lonStep = (dLon - oLon) / (GS-1);

  // Calculate metrics
  let dist = 0;
  for (let i = 1; i < bestRoute.length; i++) {
    const dlat = (bestRoute[i][0] - bestRoute[i-1][0]) * latStep;
    const dlon = (bestRoute[i][1] - bestRoute[i-1][1]) * lonStep;
    const nm   = Math.sqrt(dlat*dlat + dlon*dlon) * 60;
    dist += nm;
  }
  dist = Math.round(dist);

  const fuel   = fuelCost(bestRoute, weatherGrid);
  const fit    = routeFitness(bestRoute, weatherGrid);
  const eta    = Math.round(dist / speed * 10) / 10;
  const avgWave = bestRoute.reduce((s,[x,y]) => s + (weatherGrid[x]?.[y]?.wave||0), 0) / bestRoute.length;

  let safety, safeClass;
  if (avgWave < 1.5)      { safety = 'Excellent'; safeClass = 'status-ok'; }
  else if (avgWave < 2.5) { safety = 'Good';      safeClass = 'status-ok'; }
  else if (avgWave < 3.5) { safety = 'Moderate';  safeClass = 'status-warn'; }
  else if (avgWave < 5)   { safety = 'Adverse';   safeClass = 'status-warn'; }
  else                    { safety = 'Dangerous';  safeClass = 'status-danger'; }

  // Update stat cards
  document.getElementById('mDist').textContent = dist.toLocaleString();
  document.getElementById('mETA').textContent  = eta.toFixed(1);
  document.getElementById('mFuel').textContent = fuel.toFixed(1);
  document.getElementById('mSafe').innerHTML   = `<span class="${safeClass}">${safety}</span>`;
  document.getElementById('fitnessPct').textContent = (fit * 100).toFixed(2) + '%';
  document.getElementById('fitnessFill').style.width = Math.min(100, fit * 300) + '%';
  document.getElementById('liveBadge').style.display = 'inline-block';

  // Build waypoints table
  const tbody = document.getElementById('wpBody');
  const rows  = bestRoute.map(([x,y], i) => {
    const lat   = (oLat + x * latStep).toFixed(3);
    const lon   = (oLon + y * lonStep).toFixed(3);
    const wind  = weatherGrid[x]?.[y]?.wind.toFixed(1) ?? '—';
    const wave  = weatherGrid[x]?.[y]?.wave.toFixed(1) ?? '—';
    const hz    = isHazard(x, y);
    const wfloat = parseFloat(wave);
    let status;
    if (hz) status = `<span class="status-danger">⚠ Hazard</span>`;
    else if (wfloat >= 4) status = `<span class="status-warn">Caution</span>`;
    else status = `<span class="status-ok">Clear</span>`;
    const label = i === 0 ? 'Origin' : i === bestRoute.length-1 ? 'Dest.' : `WP ${String(i).padStart(2,'0')}`;
    return `<tr>
      <td>${label}</td>
      <td>${lat}°N</td>
      <td>${lon}°E</td>
      <td>${wind} kts</td>
      <td>${wave} m</td>
      <td>${status}</td>
    </tr>`;
  });
  tbody.innerHTML = rows.join('');
  document.getElementById('wpCount').textContent = `${bestRoute.length} points`;

  // Draw final map
  drawMap(oLat, oLon, dLat, dLon);

  // Save history
  routeHistory.unshift({
    from: document.getElementById('origName').textContent,
    to:   document.getElementById('destName').textContent,
    dist, eta, svc,
    time: new Date().toLocaleTimeString(),
  });
  updateHistory();
}

/* ─── HISTORY ───────────────────────────────────────────────────── */
function updateHistory() {
  const el = document.getElementById('historyList');
  if (!routeHistory.length) { el.innerHTML = '<p class="empty-state">No routes calculated yet in this session.</p>'; return; }
  el.innerHTML = routeHistory.map((r, i) => `
    <div class="history-item">
      <div class="hi-num">${String(i+1).padStart(2,'0')}</div>
      <div class="hi-route">
        <div class="hi-from">${r.from} → ${r.to}</div>
        <div class="hi-to">${r.svc} · ${r.time}</div>
      </div>
      <div class="hi-meta">
        <div class="hi-dist">${r.dist.toLocaleString()} nm</div>
        <div class="hi-time">ETA ${r.eta}h</div>
      </div>
    </div>
  `).join('');
}

/* ─── DRAW MAP ──────────────────────────────────────────────────── */
function drawMap(oLat, oLon, dLat, dLon) {
  if (!bestRoute || !weatherGrid) return;
  const w = W(), h = H();
  const pad = 36;
  const cw = w - 2*pad, ch = h - 2*pad;
  const cx = i => pad + i/(GS-1) * cw;
  const cy = j => pad + j/(GS-1) * ch;

  ctx.clearRect(0, 0, w, h);

  // Background
  ctx.fillStyle = 'rgba(4,18,34,0.97)';
  ctx.fillRect(0, 0, w, h);

  // Ocean depth bands
  for (let x = 0; x < GS; x++) {
    for (let y = 0; y < GS; y++) {
      const wave = weatherGrid[x]?.[y]?.wave ?? 0;
      const storm = weatherGrid[x]?.[y]?.storm;
      let alpha = 0.04 + wave/5 * 0.1;
      let color = storm ? `rgba(232,96,74,0.1)` : `rgba(55,138,221,${alpha})`;
      ctx.fillStyle = color;
      const bx = cx(x) - cw/(GS-1)*0.45;
      const by = cy(y) - ch/(GS-1)*0.45;
      const bw = cw/(GS-1) * 0.9;
      const bh = ch/(GS-1) * 0.9;
      ctx.fillRect(bx, by, bw, bh);
    }
  }

  // Grid
  ctx.strokeStyle = 'rgba(126,207,207,0.06)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i < GS; i++) {
    ctx.beginPath(); ctx.moveTo(cx(i), pad); ctx.lineTo(cx(i), h-pad); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pad, cy(i)); ctx.lineTo(w-pad, cy(i)); ctx.stroke();
  }

  // Lat/lon labels
  ctx.fillStyle = 'rgba(74,107,130,0.8)';
  ctx.font = '9px "DM Mono", monospace';
  ctx.textAlign = 'center';
  if (oLat != null) {
    const latStep = (dLat-oLat)/(GS-1);
    const lonStep = (dLon-oLon)/(GS-1);
    for (let i = 0; i < GS; i+=2) {
      const lat = (oLat + i*latStep).toFixed(1);
      const lon = (oLon + i*lonStep).toFixed(1);
      ctx.fillText(lat+'°', cx(i), pad-6);
      ctx.textAlign = 'right';
      ctx.fillText(lon+'°', pad-4, cy(i)+3);
      ctx.textAlign = 'center';
    }
  }

  // Hazard zones
  hazards.forEach(({x, y}) => {
    const px = cx(x), py = cy(y);
    const r = cw/(GS-1)*0.55;
    ctx.fillStyle = 'rgba(232,96,74,0.12)';
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(232,96,74,0.25)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI*2); ctx.stroke();
    // X mark
    ctx.strokeStyle = 'rgba(232,96,74,0.4)';
    ctx.lineWidth = 0.8;
    const s = 4;
    ctx.beginPath(); ctx.moveTo(px-s,py-s); ctx.lineTo(px+s,py+s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px+s,py-s); ctx.lineTo(px-s,py+s); ctx.stroke();
  });

  // Wave arrows
  for (let x = 0; x < GS; x+=2) {
    for (let y = 0; y < GS; y+=2) {
      const c = weatherGrid[x]?.[y];
      if (!c) continue;
      const px = cx(x), py = cy(y);
      const len = c.current * 3;
      const angle = (x*y*1.1 + x*0.7) % (Math.PI*2);
      ctx.strokeStyle = `rgba(126,207,207,${0.08 + c.current/4*0.12})`;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(angle)*len, py + Math.sin(angle)*len);
      ctx.stroke();
    }
  }

  // Route path — glow + solid
  if (bestRoute.length > 1) {
    // Glow
    ctx.save();
    ctx.shadowColor = 'rgba(126,207,207,0.5)';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(126,207,207,0.25)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    bestRoute.forEach(([x,y],i) => i===0?ctx.moveTo(cx(x),cy(y)):ctx.lineTo(cx(x),cy(y)));
    ctx.stroke();
    ctx.restore();

    // Solid route
    ctx.strokeStyle = '#7ECFCF';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    ctx.beginPath();
    bestRoute.forEach(([x,y],i) => i===0?ctx.moveTo(cx(x),cy(y)):ctx.lineTo(cx(x),cy(y)));
    ctx.stroke();

    // Midpoint waypoints
    bestRoute.slice(1,-1).forEach(([x,y]) => {
      ctx.fillStyle = '#0A2238';
      ctx.beginPath(); ctx.arc(cx(x),cy(y),4,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#7ECFCF';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx(x),cy(y),4,0,Math.PI*2); ctx.stroke();
    });
  }

  // Origin marker
  const [ox,oy] = bestRoute[0];
  ctx.save();
  ctx.shadowColor = 'rgba(92,216,176,0.8)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#5CD8B0';
  ctx.beginPath(); ctx.arc(cx(ox),cy(oy),8,0,Math.PI*2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#050D1A';
  ctx.font = 'bold 9px "Instrument Sans", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('O', cx(ox), cy(oy));

  // Dest marker
  const [dx,dy] = bestRoute[bestRoute.length-1];
  ctx.save();
  ctx.shadowColor = 'rgba(232,96,74,0.8)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#E8604A';
  ctx.beginPath(); ctx.arc(cx(dx),cy(dy),8,0,Math.PI*2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px "Instrument Sans", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('D', cx(dx), cy(dy));

  // Compass rose (bottom-right)
  const crx = w - 36, cry = h - 36, crr = 16;
  ctx.strokeStyle = 'rgba(126,207,207,0.15)';
  ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.arc(crx,cry,crr,0,Math.PI*2); ctx.stroke();
  ['N','E','S','W'].forEach((d,i) => {
    const a = i * Math.PI/2 - Math.PI/2;
    const tx = crx + Math.cos(a)*(crr-5);
    const ty = cry + Math.sin(a)*(crr-5);
    ctx.fillStyle = d === 'N' ? 'rgba(126,207,207,0.9)' : 'rgba(139,168,191,0.3)';
    ctx.font = `${d==='N'?'600 ':''}8px "Instrument Sans"`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d, tx, ty);
  });

  // Scale bar
  ctx.strokeStyle = 'rgba(139,168,191,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pad, h-14); ctx.lineTo(pad+50, h-14); ctx.stroke();
  ctx.fillStyle = 'rgba(139,168,191,0.5)';
  ctx.font = '8px "DM Mono"';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('50 nm', pad+54, h-14);
}

/* ─── EXPORT ROUTE ──────────────────────────────────────────────── */
function exportRoute() {
  if (!bestRoute) { alert('No route to export. Calculate a route first.'); return; }
  const oLat = parseFloat(document.getElementById('origLat').value);
  const oLon = parseFloat(document.getElementById('origLon').value);
  const dLat = parseFloat(document.getElementById('destLat').value);
  const dLon = parseFloat(document.getElementById('destLon').value);
  const latStep = (dLat-oLat)/(GS-1);
  const lonStep = (dLon-oLon)/(GS-1);

  const lines = ['NavRoute Export', '================',
    `Origin: ${document.getElementById('origName').textContent}`,
    `Destination: ${document.getElementById('destName').textContent}`,
    `Service: ${document.getElementById('serviceType').value}`,
    `Vessel: ${selectedVessel}`,
    `Generated: ${new Date().toISOString()}`, '',
    'Waypoints:',
    ...bestRoute.map(([x,y],i) => {
      const lat = (oLat + x*latStep).toFixed(4);
      const lon = (oLon + y*lonStep).toFixed(4);
      return `  WP${String(i).padStart(2,'0')}: ${lat}°N  ${lon}°E`;
    })
  ];

  const blob = new Blob([lines.join('\n')], {type:'text/plain'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'navroute-export.txt';
  a.click();
}

/* ─── RESET MAP ─────────────────────────────────────────────────── */
function resetMap() {
  bestRoute   = null;
  weatherGrid = null;
  hazards     = [];
  document.getElementById('mapOverlay').style.display = 'flex';
  drawIdleMap();
  document.getElementById('wpBody').innerHTML = '<tr><td colspan="6" class="wp-empty">No route calculated yet</td></tr>';
  document.getElementById('wpCount').textContent = '';
  document.getElementById('mDist').textContent = '—';
  document.getElementById('mETA').textContent  = '—';
  document.getElementById('mFuel').textContent = '—';
  document.getElementById('mSafe').textContent = '—';
  document.getElementById('fitnessFill').style.width = '0%';
  document.getElementById('fitnessPct').textContent = '0%';
  document.getElementById('liveBadge').style.display = 'none';
}
