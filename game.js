(() => {
  'use strict';

  const COLS = 21;
  const ROWS = 15;
  const TILE = 36;
  const TOTAL_LEVELS = 40;
  const STORAGE_KEY = 'busquedaTesoroPirata.v1';
  const themes = [
    { region: 'ARCHIPIÉLAGO TROPICAL', name: ['Brisa Dorada', 'Palmera Escondida', 'Bahía Turquesa', 'Arena de Coral', 'Playa del Naufragio', 'Cayo Mariposa', 'Atolón Esmeralda', 'Costa de los Loros', 'Laguna Secreta', 'Isla del Amanecer'], floor: '#d9b670', floorAlt: '#e2c482', wall: '#386648', wallTop: '#568558', accent: '#80c8b0', obstacle: '🌴', scenery: ['🐚', '🌺', '🪸', '🥥', '🌼'] },
    { region: 'ISLAS DE LAS CATARATAS', name: ['Cueva del Susurro', 'Puente Colgante', 'Río de Cristal', 'Garganta Azul', 'Cascada Oculta', 'Gruta de los Ecos', 'Puente del Vigía', 'Caverna de Jade', 'Río de la Niebla', 'Catarata del Capitán'], floor: '#a99161', floorAlt: '#b7a16e', wall: '#465b4d', wallTop: '#658069', accent: '#83c9cf', obstacle: '🪨', scenery: ['💧', '🌿', '🪨', '🍄', '🐸'] },
    { region: 'ISLAS MISTERIOSAS', name: ['Cráter de la Luna', 'Ruinas del Jaguar', 'Volcán Dormido', 'Templo de Ceniza', 'Piedras del Oráculo', 'Caldera Carmesí', 'Santuario Perdido', 'Ruinas del Eclipse', 'Isla del Fénix'], floor: '#75645d', floorAlt: '#847069', wall: '#403940', wallTop: '#635552', accent: '#f18456', obstacle: '🗿', scenery: ['🔥', '🌿', '💀', '🔱', '🌋'] },
    { region: 'ISLAS DE LA NOCHE', name: ['Bahía de las Sombras', 'Cayo Fantasma', 'Puerto de la Niebla', 'Isla del Cuervo', 'Cementerio de Barcos', 'Fortaleza Hundida', 'Acantilado Oscuro', 'Gruta de la Luna Negra', 'El Último Refugio', 'La Isla del Gran Tesoro', 'El Fin del Mundo'], floor: '#344a4b', floorAlt: '#3e5855', wall: '#172d32', wallTop: '#274344', accent: '#a3c2a6', obstacle: '🌑', scenery: ['🕯️', '🍄', '🦇', '🦴', '🕸️'] }
  ];

  const ui = {
    home: document.querySelector('#home-screen'),
    levels: document.querySelector('#level-screen'),
    game: document.querySelector('#game-screen'),
    grid: document.querySelector('#level-grid'),
    canvas: document.querySelector('#game-canvas'),
    map: document.querySelector('#map-canvas'),
    modal: document.querySelector('#modal-backdrop'),
    toast: document.querySelector('#toast')
  };
  const ctx = ui.canvas.getContext('2d');
  const mapCtx = ui.map.getContext('2d');
  let save = readSave();
  let level = null;
  let audioContext = null;
  let musicTimer = null;
  let toastTimer = null;
  let lastMove = 0;
  let revealed = new Set();
  let discoveredSecrets = new Set();
  let viewed = new Set();

  function readSave() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        unlocked: Math.min(TOTAL_LEVELS, Math.max(1, Number(saved.unlocked) || 1)),
        completed: Array.isArray(saved.completed) ? saved.completed.filter(n => Number.isInteger(n) && n >= 1 && n <= TOTAL_LEVELS) : [],
        coins: Math.max(0, Number(saved.coins) || 0),
        gems: Math.max(0, Number(saved.gems) || 0)
      };
    } catch (error) {
      console.warn('No se pudo leer el progreso guardado.', error);
      return { unlocked: 1, completed: [], coins: 0, gems: 0 };
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (error) {
      console.warn('No se pudo guardar el progreso.', error);
      showToast('No se pudo guardar el progreso en este navegador.');
    }
    updateProgress();
  }

  function updateProgress() {
    const finished = save.completed.length;
    const percent = Math.round(finished / TOTAL_LEVELS * 100);
    document.querySelector('#progress-label').textContent = finished ? '¡Tu leyenda crece!' : 'Tu expedición';
    document.querySelector('#progress-detail').textContent = `${finished} de ${TOTAL_LEVELS} tesoros encontrados`;
    document.querySelector('#progress-bar').style.width = `${percent}%`;
    document.querySelector('#progress-percent').textContent = `${percent}%`;
    document.querySelector('#side-progress').textContent = `${finished} / ${TOTAL_LEVELS}`;
    document.querySelector('#side-progress-bar').style.width = `${percent}%`;
    document.querySelector('#coin-count').textContent = save.coins;
    document.querySelector('#gem-count').textContent = save.gems;
    document.querySelector('#home-coins').textContent = save.coins;
    document.querySelector('#continue-button').textContent = save.completed.length ? 'CONTINUAR' : 'VER LAS ISLAS';
  }

  function showScreen(name) {
    ui.home.classList.toggle('hidden', name !== 'home');
    ui.levels.classList.toggle('hidden', name !== 'levels');
    ui.game.classList.toggle('hidden', name !== 'game');
    if (name === 'levels') renderLevelGrid();
  }

  function makeRandom(seed) {
    let value = seed >>> 0;
    return () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function levelTheme(number) {
    const group = number <= 10 ? 0 : number <= 20 ? 1 : number <= 29 ? 2 : 3;
    const details = themes[group];
    return { ...details, group, title: details.name[number - (group === 0 ? 1 : group === 1 ? 11 : group === 2 ? 21 : 30)] };
  }

  function renderLevelGrid() {
    ui.grid.innerHTML = '';
    for (let n = 1; n <= TOTAL_LEVELS; n++) {
      const t = levelTheme(n);
      const complete = save.completed.includes(n);
      const locked = n > save.unlocked;
      const button = document.createElement('button');
      button.className = `level-card${complete ? ' completed' : ''}${n === save.unlocked && !complete ? ' current' : ''}`;
      button.disabled = locked;
      button.setAttribute('aria-label', `Nivel ${n}: ${t.title}${locked ? ', bloqueado' : ''}${complete ? ', completado' : ''}`);
      button.innerHTML = `<span class="card-top"><span>${String(n).padStart(2, '0')}</span><span class="card-status">${locked ? '🔒' : complete ? '★' : n === save.unlocked ? '⚓' : ''}</span></span><span class="card-emoji">${levelEmoji(n)}</span><span class="card-name">${escapeHtml(t.title)}</span>`;
      if (!locked) button.addEventListener('click', () => startLevel(n));
      ui.grid.append(button);
    }
    updateProgress();
  }

  function levelEmoji(n) {
    if (n <= 10) return ['🏝️', '🌴', '🐚', '🦜', '⛵', '🌺', '🦀', '🥥', '🐠', '☀️'][n - 1];
    if (n <= 20) return ['🕳️', '🌉', '💧', '🪨', '🌊', '🍄', '🌿', '🦇', '🪷', '💦'][n - 11];
    if (n <= 29) return ['🌋', '🗿', '🔥', '🏛️', '💀', '🔱', '🌑', '🗝️', '🦅'][n - 21];
    return ['🌘', '👻', '🌫️', '🐦‍⬛', '🚢', '🏰', '🌒', '🦇', '⚓', '💰', '👑'][n - 30];
  }

  function escapeHtml(text) {
    return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }

  function generateLevel(number) {
    const random = makeRandom(number * 7919 + 104729);
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
    const start = { x: 1, y: 1 };
    const stack = [start];
    grid[start.y][start.x] = 0;
    const dirs = [[0, -2], [2, 0], [0, 2], [-2, 0]];
    while (stack.length) {
      const current = stack[stack.length - 1];
      const choices = dirs.map(([dx, dy]) => ({ x: current.x + dx, y: current.y + dy, dx, dy }))
        .filter(p => p.x > 0 && p.x < COLS - 1 && p.y > 0 && p.y < ROWS - 1 && grid[p.y][p.x] === 1);
      if (!choices.length) { stack.pop(); continue; }
      const next = choices[Math.floor(random() * choices.length)];
      grid[current.y + next.dy / 2][current.x + next.dx / 2] = 0;
      grid[next.y][next.x] = 0;
      stack.push({ x: next.x, y: next.y });
    }

    const floors = [];
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) if (grid[y][x] === 0) floors.push({ x, y });
    const distance = new Map([[keyOf(start), 0]]);
    const parent = new Map();
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const next = { x: p.x + dx, y: p.y + dy };
        const key = keyOf(next);
        if (grid[next.y]?.[next.x] !== 0 || distance.has(key)) continue;
        distance.set(key, distance.get(keyOf(p)) + 1);
        parent.set(key, keyOf(p));
        queue.push(next);
      }
    }
    const goal = [...floors].sort((a, b) => distance.get(keyOf(b)) - distance.get(keyOf(a)))[0];
    const path = [];
    let cursor = keyOf(goal);
    while (cursor) {
      const [x, y] = cursor.split(',').map(Number);
      path.push({ x, y });
      cursor = parent.get(cursor);
    }
    path.reverse();

    const items = [];
    const used = new Set([keyOf(start), keyOf(goal)]);
    const addItem = (type, position) => {
      const pos = position || floors.filter(p => !used.has(keyOf(p))).sort(() => random() - .5)[0];
      if (!pos) return null;
      used.add(keyOf(pos));
      const item = { type, x: pos.x, y: pos.y };
      items.push(item);
      return item;
    };

    const keyIndex = Math.max(3, Math.floor(path.length * .22));
    const gateIndex = Math.max(keyIndex + 3, Math.floor(path.length * .55));
    const lanternIndex = Math.max(keyIndex + 1, Math.floor(path.length * .4));
    const keyItem = number >= 11 ? addItem('key', path[Math.min(keyIndex, path.length - 4)]) : null;
    const gate = number >= 11 ? { ...path[Math.min(gateIndex, path.length - 2)] } : null;
    const lantern = number >= 30 ? addItem('lantern', path[Math.min(lanternIndex, path.length - 3)]) : null;
    for (let i = 0, placed = 0; i < 70 && placed < 5 + Math.floor(number / 7); i++) {
      const p = floors[Math.floor(random() * floors.length)];
      if (used.has(keyOf(p)) || distance.get(keyOf(p)) < 3) continue;
      addItem('coin', p); placed++;
    }
    if (number % 2 === 0) addItem('gem');
    addItem('chest');

    const secretCandidates = [];
    for (let y = 2; y < ROWS - 2; y++) for (let x = 2; x < COLS - 2; x++) {
      if (grid[y][x] !== 1) continue;
      if ((grid[y][x - 1] === 0 && grid[y][x + 1] === 0 && grid[y - 1][x] === 1 && grid[y + 1][x] === 1) ||
          (grid[y - 1][x] === 0 && grid[y + 1][x] === 0 && grid[y][x - 1] === 1 && grid[y][x + 1] === 1)) secretCandidates.push({ x, y });
    }
    const secret = secretCandidates.length ? secretCandidates[Math.floor(random() * secretCandidates.length)] : null;

    const traps = new Set();
    const candidates = floors.filter(p => !used.has(keyOf(p)) && keyOf(p) !== keyOf(start) && keyOf(p) !== keyOf(goal));
    const trapCount = Math.min(number < 15 ? 0 : number <= 20 ? Math.floor((number - 12) / 3) : Math.floor((number - 15) / 2), candidates.length);
    for (let i = 0; i < trapCount; i++) {
      const idx = Math.floor(random() * candidates.length);
      const [p] = candidates.splice(idx, 1);
      if (p) traps.add(keyOf(p));
    }

    return {
      number, theme: levelTheme(number), grid, start, player: { ...start }, goal, items, keyItem, gate, lantern, secret, traps,
      hasKey: false, hasLantern: false, won: false,
      scenery: floors.filter(p => !used.has(keyOf(p)) && random() < .28).map(p => ({ ...p, emoji: levelTheme(number).scenery[Math.floor(random() * levelTheme(number).scenery.length)] })),
      visibleRadius: number >= 30 ? 2 : Infinity
    };
  }

  function keyOf(p) { return `${p.x},${p.y}`; }

  function startLevel(number) {
    level = generateLevel(number);
    revealed = new Set([keyOf(level.start)]);
    discoveredSecrets = new Set();
    viewed = new Set();
    showScreen('game');
    updateGameHud();
    draw();
    playTone(440, .08, .045);
    const title = document.querySelector('#level-banner');
    title.textContent = `${level.theme.title}  ·  NIVEL ${number}`;
    title.classList.remove('hidden');
    setTimeout(() => title.classList.add('hidden'), 1050);
  }

  function updateGameHud() {
    if (!level) return;
    document.querySelector('#level-island').textContent = level.theme.region;
    document.querySelector('#level-name').textContent = level.theme.title;
    document.querySelector('#level-number').innerHTML = `${String(level.number).padStart(2, '0')} <small>/ 40</small>`;
    document.querySelector('#key-status').textContent = level.hasKey ? 'Encontrada ✓' : level.number >= 11 ? 'Busca la llave' : 'No necesaria';
    document.querySelector('#lantern-status').textContent = level.hasLantern ? 'Encendida ✓' : level.number >= 30 ? 'Busca la linterna' : 'No necesaria';
    document.querySelector('#objective-text').textContent = level.number >= 30 && !level.hasLantern ? 'Encuentra la linterna y el cofre' : level.number >= 11 && !level.hasKey ? 'Encuentra la llave y el cofre' : 'Encuentra el cofre del tesoro';
    document.querySelector('#tip-text').textContent = level.number >= 30 && !level.hasLantern
      ? '¡Está oscuro! Encuentra la linterna antes de buscar el tesoro.'
      : level.number >= 11 && !level.hasKey ? 'La puerta antigua necesita una llave. ¡Explora la isla!'
      : 'Cada isla esconde un camino secreto. Busca entre las paredes.';
    document.querySelector('#lantern-row').classList.toggle('hidden', level.number < 30);
  }

  function draw() {
    if (!level) return;
    const { theme, grid } = level;
    ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height);
    ctx.fillStyle = theme.wall;
    ctx.fillRect(0, 0, ui.canvas.width, ui.canvas.height);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const px = x * TILE, py = y * TILE;
      const pos = { x, y };
      const key = keyOf(pos);
      const isHidden = level.number >= 30 && !level.hasLantern && Math.abs(x - level.player.x) + Math.abs(y - level.player.y) > 2;
      if (isHidden) continue;
      viewed.add(key);
      if (grid[y][x] === 1) {
        const secret = level.secret && level.secret.x === x && level.secret.y === y;
        const found = secret && discoveredSecrets.has(key);
        ctx.fillStyle = theme.wall;
        ctx.fillRect(px, py, TILE, TILE);
        if (found) {
          drawFloor(px, py, x, y);
          ctx.fillStyle = theme.accent;
          ctx.globalAlpha = .75;
          ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#fff2c767';
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
        } else {
          ctx.fillStyle = theme.wallTop;
          ctx.fillRect(px + 1, py + 1, TILE - 2, 5);
          ctx.fillStyle = '#081a1d35';
          ctx.fillRect(px, py + TILE - 5, TILE, 5);
          if (secret) {
            ctx.fillStyle = level.number >= 30 && !level.hasLantern ? '#f5bc5577' : '#f5bc5599';
            ctx.beginPath();
            ctx.arc(px + TILE / 2, py + TILE / 2, 2.2, 0, Math.PI * 2);
            ctx.fill();
          } else if ((x * 7 + y * 13 + level.number) % 17 === 0) {
            ctx.fillStyle = '#c9bd9255';
            ctx.fillRect(px + 7, py + 10, 4, 2);
            ctx.fillRect(px + 22, py + 19, 3, 2);
          }
        }
        continue;
      }
      drawFloor(px, py, x, y);
      if (level.gate && level.gate.x === x && level.gate.y === y && !level.hasKey) {
        ctx.fillStyle = '#593d2e';
        ctx.fillRect(px + 5, py + 3, TILE - 10, TILE - 5);
        ctx.fillStyle = '#daa950';
        ctx.fillRect(px + 8, py + 5, 3, TILE - 7);
        ctx.fillRect(px + TILE / 2 - 2, py + 5, 3, TILE - 7);
        ctx.fillRect(px + TILE - 11, py + 5, 3, TILE - 7);
        ctx.fillStyle = '#ffe397';
        ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🔒', px + TILE / 2, py + TILE / 2);
      }
      if (level.traps.has(key)) {
        ctx.fillStyle = '#172d2980';
        ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d5b875';
        ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✳', px + TILE / 2, py + TILE / 2);
      }
      const decoration = level.scenery.find(p => p.x === x && p.y === y);
      if (decoration && !itemAt(x, y)) {
        ctx.globalAlpha = .68;
        ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(decoration.emoji, px + TILE / 2, py + TILE / 2);
        ctx.globalAlpha = 1;
      }
      const item = itemAt(x, y);
      if (item) drawItem(item, px, py);
      if (level.goal.x === x && level.goal.y === y) {
        ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(level.won ? '✨' : '🧰', px + TILE / 2, py + TILE / 2);
      }
    }

    drawPirate();
    if (level.number >= 30 && level.hasLantern) drawDarkness();
    drawMinimap();
  }

  function drawFloor(px, py, x, y) {
    ctx.fillStyle = (x + y) % 3 === 0 ? level.theme.floorAlt : level.theme.floor;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#ffffff10';
    ctx.fillRect(px + 2, py + 2, TILE - 4, 1);
    if ((x * 13 + y * 5 + level.number) % 9 === 0) {
      ctx.fillStyle = '#59684b38';
      ctx.beginPath(); ctx.arc(px + 8 + (x * 7 % 17), py + 10 + (y * 9 % 13), 1.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawItem(item, px, py) {
    const config = {
      coin: ['🪙', 19], gem: ['💎', 20], chest: ['🎁', 21], key: ['🗝️', 20], lantern: ['🏮', 21]
    }[item.type];
    const pulse = 1 + Math.sin(Date.now() / 190 + item.x + item.y) * .04;
    ctx.save();
    ctx.translate(px + TILE / 2, py + TILE / 2);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = item.type === 'lantern' ? '#ffd777' : '#f3bd56';
    ctx.shadowBlur = item.type === 'lantern' ? 13 : 7;
    ctx.font = `${config[1]}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(config[0], 0, 0);
    ctx.restore();
  }

  function drawPirate() {
    const { x, y } = level.player;
    const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
    ctx.save();
    ctx.shadowColor = '#102126';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    ctx.font = '27px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏴‍☠️', px, py + Math.sin(Date.now() / 120) * 1.2);
    ctx.restore();
  }

  function drawDarkness() {
    const px = level.player.x * TILE + TILE / 2;
    const py = level.player.y * TILE + TILE / 2;
    const gradient = ctx.createRadialGradient(px, py, TILE * 1.4, px, py, TILE * 5.5);
    gradient.addColorStop(0, '#08151c00');
    gradient.addColorStop(.5, '#08151c99');
    gradient.addColorStop(1, '#08151cf5');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, ui.canvas.width, ui.canvas.height);
  }

  function drawMinimap() {
    const width = ui.map.width, height = ui.map.height;
    const cellW = width / COLS, cellH = height / ROWS;
    mapCtx.fillStyle = '#0a242d';
    mapCtx.fillRect(0, 0, width, height);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const key = keyOf({ x, y });
      const isHidden = level.number >= 30 && !level.hasLantern && Math.abs(x - level.player.x) + Math.abs(y - level.player.y) > 2;
      if (isHidden || !viewed.has(key)) continue;
      if (level.grid[y][x] === 1 && !(level.secret && level.secret.x === x && level.secret.y === y && discoveredSecrets.has(key))) continue;
      mapCtx.fillStyle = level.grid[y][x] === 1 ? level.theme.accent : level.theme.floorAlt;
      mapCtx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
    }
    mapCtx.fillStyle = '#ffc954';
    mapCtx.fillRect(level.goal.x * cellW, level.goal.y * cellH, Math.max(2, cellW), Math.max(2, cellH));
    mapCtx.fillStyle = '#fff0d3';
    mapCtx.beginPath(); mapCtx.arc((level.player.x + .5) * cellW, (level.player.y + .5) * cellH, Math.max(2, cellW * 1.3), 0, Math.PI * 2); mapCtx.fill();
  }

  function itemAt(x, y) {
    return level.items.find(item => item.x === x && item.y === y);
  }

  function move(dx, dy) {
    if (!level || level.won || !ui.modal.classList.contains('hidden')) return;
    const now = performance.now();
    if (now - lastMove < 85) return;
    lastMove = now;
    const next = { x: level.player.x + dx, y: level.player.y + dy };
    if (level.grid[next.y]?.[next.x] !== 0) { playTone(115, .055, .025); return; }
    if (level.gate && next.x === level.gate.x && next.y === level.gate.y && !level.hasKey) {
      showToast('🔒 La puerta está cerrada. ¡Busca la llave!');
      playTone(170, .11, .04);
      return;
    }
    if (level.number >= 11 && !level.hasKey && next.x === level.goal.x && next.y === level.goal.y) {
      showToast('🗝️ El tesoro está sellado. ¡Encuentra la llave!');
      return;
    }
    if (level.number >= 30 && !level.hasLantern && next.x === level.goal.x && next.y === level.goal.y) {
      showToast('🌑 Sin linterna no puedes abrir el cofre. ¡Encuéntrala!');
      return;
    }
    level.player = next;
    revealed.add(keyOf(next));
    collectItem(next.x, next.y);
    if (level.traps.has(keyOf(next))) {
      level.traps.delete(keyOf(next));
      showToast('💥 ¡Trampa! Un paso más y estarás a salvo.');
      playTone(105, .17, .055);
    }
    if (level.goal.x === next.x && level.goal.y === next.y && (level.number < 30 || level.hasLantern)) completeLevel();
    else if (!level.traps.has(keyOf(next))) playTone(280 + next.x * 17, .035, .012);
    draw();
  }

  function collectItem(x, y) {
    const item = itemAt(x, y);
    if (!item) return;
    level.items = level.items.filter(found => found !== item);
    if (item.type === 'coin') {
      save.coins++;
      showToast('🪙 ¡Moneda de oro!');
      persist();
      playTone(740, .12, .055);
    } else if (item.type === 'gem') {
      save.gems++;
      showToast('💎 ¡Diamante brillante!');
      persist();
      playTone(980, .18, .055);
    } else if (item.type === 'key') {
      level.hasKey = true;
      showToast('🗝️ ¡Conseguiste la llave de la puerta!');
      updateGameHud();
      playTone(600, .2, .055);
    } else if (item.type === 'lantern') {
      level.hasLantern = true;
      level.visibleRadius = Infinity;
      showToast('🏮 ¡La linterna ilumina la isla!');
      updateGameHud();
      playTone(780, .25, .055);
    } else if (item.type === 'chest') {
      save.coins += 2;
      showToast('🎁 ¡Cofre sorpresa! +2 monedas');
      persist();
      playTone(880, .22, .06);
    }
  }

  function revealSecret() {
    if (!level || level.won || !ui.modal.classList.contains('hidden')) return;
    const secret = level.secret;
    if (!secret) { showToast('🧭 Parece que esta isla no tiene un pasadizo oculto.'); return; }
    const distance = Math.abs(secret.x - level.player.x) + Math.abs(secret.y - level.player.y);
    if (distance > 1) { showToast('🔍 Acércate a una pared misteriosa para buscar un pasadizo.'); return; }
    const key = keyOf(secret);
    if (discoveredSecrets.has(key)) { showToast('✨ ¡Ya descubriste este pasadizo!'); return; }
    discoveredSecrets.add(key);
    level.grid[secret.y][secret.x] = 0;
    revealed.add(key);
    showToast('✨ ¡Encontraste un pasadizo secreto!');
    playTone(620, .2, .06);
    draw();
  }

  function completeLevel() {
    level.won = true;
    const number = level.number;
    const firstCompletion = !save.completed.includes(number);
    const treasureCoins = firstCompletion ? 5 + Math.floor(number / 4) : 0;
    if (firstCompletion) {
      save.coins += treasureCoins;
      save.gems++;
      save.completed.push(number);
    }
    save.unlocked = Math.max(save.unlocked, Math.min(TOTAL_LEVELS, number + 1));
    persist();
    if (number === TOTAL_LEVELS) {
      showModal('👑', '¡EL GRAN TESORO ES TUYO!', '¡Lo lograste, capitán! Has explorado las 40 islas, vencido sus desafíos y encontrado el legendario tesoro pirata. Tu nombre vivirá para siempre en la historia de los siete mares.', `🏆 ${save.coins} monedas · 💎 ${save.gems} diamantes`, [['VOLVER AL INICIO', 'home']]);
    } else {
      showModal('🏴‍☠️', '¡Tesoro encontrado!', `El cofre de ${level.theme.title} es tuyo. La siguiente isla te espera, capitán.`, firstCompletion ? `🪙 +${treasureCoins} monedas · 💎 +1 diamante` : '¡Has vuelto a explorar esta isla!', [['SIGUIENTE ISLA →', 'next'], ['MAPA DE ISLAS', 'levels']]);
    }
    playFanfare();
  }

  function showModal(icon, title, copy, reward, actions) {
    document.querySelector('#modal-art').textContent = icon;
    document.querySelector('#modal-eyebrow').textContent = level?.number === TOTAL_LEVELS ? 'LA LEYENDA ES CIERTA' : '¡TESORO ENCONTRADO!';
    document.querySelector('#modal-title').textContent = title;
    document.querySelector('#modal-copy').textContent = copy;
    document.querySelector('#modal-reward').textContent = reward;
    const container = document.querySelector('#modal-actions');
    container.innerHTML = '';
    actions.forEach(([label, action], index) => {
      const button = document.createElement('button');
      button.className = `button ${index === 0 ? 'button-gold' : 'button-quiet'}`;
      button.textContent = label;
      button.addEventListener('click', () => {
        ui.modal.classList.add('hidden');
        if (action === 'next') startLevel(Math.min(TOTAL_LEVELS, level.number + 1));
        else showScreen(action);
      });
      container.append(button);
    });
    ui.modal.classList.remove('hidden');
    container.querySelector('button')?.focus();
  }

  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.add('hidden'), 2000);
  }

  function playTone(frequency, duration = .1, volume = .035) {
    if (!audioContext || audioContext.state !== 'running') return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  }

  function toggleMusic() {
    const button = document.querySelector('#sound-button');
    if (!ensureAudioContext()) { showToast('Tu navegador no admite sonido.'); return; }
    if (audioContext.state === 'suspended') audioContext.resume();
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
      button.innerHTML = '♫ <span>MÚSICA</span>';
      button.setAttribute('aria-label', 'Activar música');
      return;
    }
    const notes = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 392, 349.23];
    let index = 0;
    musicTimer = setInterval(() => {
      playTone(notes[index % notes.length], .3, .018);
      if (index % 2 === 0) playTone(notes[index % notes.length] / 2, .38, .009);
      index++;
    }, 500);
    button.innerHTML = '♫ <span>MÚSICA ON</span>';
    button.setAttribute('aria-label', 'Pausar música');
  }

  function ensureAudioContext() {
    if (!audioContext) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      audioContext = new AudioContext();
    }
    if (audioContext.state === 'suspended') audioContext.resume();
    return true;
  }

  function playFanfare() {
    [523, 659, 784, 1047].forEach((note, i) => setTimeout(() => playTone(note, .3, .045), i * 120));
  }

  function handleKey(event) {
    if (event.key === 'Escape') {
      if (!ui.modal.classList.contains('hidden')) return;
      if (!ui.game.classList.contains('hidden')) showScreen('levels');
      return;
    }
    const key = event.key.toLowerCase();
    const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (moves[key]) { event.preventDefault(); move(...moves[key]); }
    else if (key === 'e' || key === ' ') { event.preventDefault(); revealSecret(); }
  }

  document.querySelector('#start-button').addEventListener('click', () => { ensureAudioContext(); showScreen('levels'); });
  document.querySelector('#continue-button').addEventListener('click', () => { ensureAudioContext(); showScreen('levels'); });
  document.querySelector('#sound-button').addEventListener('click', toggleMusic);
  document.querySelector('#map-back-button').addEventListener('click', () => showScreen('levels'));
  document.querySelector('#map-levels-button').addEventListener('click', () => showScreen('levels'));
  document.querySelectorAll('.back-button').forEach(button => button.addEventListener('click', () => showScreen(button.dataset.screen)));
  document.querySelector('#secret-button').addEventListener('click', revealSecret);
  document.addEventListener('keydown', handleKey);
  document.querySelectorAll('[data-move]').forEach(button => {
    const moves = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    button.addEventListener('pointerdown', event => { event.preventDefault(); move(...moves[button.dataset.move]); });
  });
  ui.modal.addEventListener('click', event => { if (event.target === ui.modal) event.preventDefault(); });
  window.addEventListener('resize', () => { if (level && !ui.game.classList.contains('hidden')) draw(); });
  updateProgress();
  showScreen('home');
})();
