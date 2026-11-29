// Main Application UI, State Controller, Offline PWA & Smart Network Integration for Ludoverse

window.ludoverseApp = {
    renderer: null,
    sound: null,
    network: null,
    tracker: null,
    bot: null,
    game: null,
    currentScreen: 'modes',
    profile: {
        name: 'PLAYER',
        color: 'RED'
    },
    gameSettings: {
        mode: 'VS_BOT',
        winTarget: 4,
        botCount: 3,
        botDifficulty: 'SMART',
        localPlayersCount: 4,
        theme: 'classic',
        fastMode: false
    },
    lobbyPlayers: []
};

// Safe storage restoration
try {
    const savedName = localStorage.getItem('ludo_name');
    const savedColor = localStorage.getItem('ludo_color');
    const savedTheme = localStorage.getItem('ludo_theme');
    const savedFast = localStorage.getItem('ludo_fast');

    if (savedName) window.ludoverseApp.profile.name = savedName;
    else window.ludoverseApp.profile.name = 'PLAYER ' + Math.floor(Math.random() * 900 + 100);
    if (savedColor && ['RED', 'GREEN', 'YELLOW', 'BLUE'].includes(savedColor)) {
        window.ludoverseApp.profile.color = savedColor;
    }
    if (savedTheme && ['classic', 'royalWood', 'emeraldParlor'].includes(savedTheme)) {
        window.ludoverseApp.gameSettings.theme = savedTheme;
    }
    if (savedFast === 'true') {
        window.ludoverseApp.gameSettings.fastMode = true;
    }
} catch (e) {}

function setInlineError(elementId, message) {
    const el = document.getElementById(elementId);
    if (!el) return;
    if (message) {
        el.innerText = message;
        el.classList.remove('hidden');
    } else {
        el.innerText = '';
        el.classList.add('hidden');
    }
}

function updateNetworkUI(status) {
    if (!status) return;
    document.body.dataset.netState = status.state;

    const banner = document.getElementById('netStatusBanner');
    const textEl = document.getElementById('netStatusText');
    const isUnavailable = (status.state !== 'online');

    if (banner && textEl) {
        if (isUnavailable) {
            banner.classList.remove('hidden', 'is-slow', 'is-offline');
            banner.classList.add(status.state === 'slow' ? 'is-slow' : 'is-offline');
            textEl.innerText = status.state === 'slow'
                ? 'Slow connection — Offline mode active'
                : 'No internet — Offline mode active';
        } else {
            banner.classList.add('hidden');
            banner.classList.remove('is-slow', 'is-offline');
        }
    }

    document.querySelectorAll('[data-requires-online="true"]').forEach(card => {
        card.classList.toggle('mode-card-unavailable', isUnavailable);
        const sub = card.querySelector('[data-online-sub]');
        if (sub) {
            sub.innerText = isUnavailable
                ? 'Requires stable internet'
                : sub.dataset.onlineSub;
        }
    });
}

window.recheckNetwork = async function() {
    if (window.soundEngine) window.soundEngine.playClick();
    if (!window.networkTracker) return;

    const btn = document.querySelector('.net-retry-btn');
    if (btn) btn.innerText = '...';

    const status = await window.networkTracker.checkNow();
    updateNetworkUI(status);

    if (btn) btn.innerText = 'Retry';

    if (window.ludoverseApp.game) {
        if (status.state === 'online') {
            window.ludoverseApp.game.showMessage('Connection restored', '#86EFAC');
        } else {
            window.ludoverseApp.game.showMessage('Offline mode active', '#E5B95C');
        }
    }
};

window.showScreen = function(name, silent = false) {
    const screens = ['modes', 'vs-bot-setup', 'local-setup', 'join', 'profile', 'lobby'];
    screens.forEach(s => {
        const el = document.getElementById(`screen-${s}`);
        if (el) el.classList.add('hidden');
    });
    setInlineError('joinError', '');
    setInlineError('profileError', '');

    window.ludoverseApp.currentScreen = name;
    const target = document.getElementById(`screen-${name}`);
    if (target) target.classList.remove('hidden');
    if (!silent && window.soundEngine) window.soundEngine.playClick();
};

window.navBackToModes = function() {
    if (window.ludoverseApp.network && window.ludoverseApp.network.mode === 'ONLINE') {
        window.ludoverseApp.network.destroy();
        window.ludoverseApp.network.mode = 'VS_BOT';
    }
    window.showScreen('modes');
};

window.selectGameMode = function(mode) {
    const app = window.ludoverseApp;
    app.gameSettings.mode = mode;
    if (window.soundEngine) window.soundEngine.playClick();

    if ((mode === 'ONLINE_CREATE' || mode === 'ONLINE_JOIN') && window.networkTracker && window.networkTracker.state !== 'online') {
        app.network.activateOfflineMode(window.networkTracker.state, 'Offline mode active');
        app.gameSettings.mode = 'VS_BOT';
        window.showScreen('vs-bot-setup', true);
        if (app.game) {
            app.game.showMessage('Offline mode active — Play Solo or Pass & Play', '#E5B95C');
        }
        return;
    }

    if (mode === 'VS_BOT') {
        window.showScreen('vs-bot-setup', true);
    } else if (mode === 'LOCAL') {
        window.showScreen('local-setup', true);
    } else if (mode === 'ONLINE_CREATE') {
        window.showScreen('profile', true);
    } else if (mode === 'ONLINE_JOIN') {
        window.showScreen('join', true);
    }
};

window.setBotCount = function(count) {
    window.ludoverseApp.gameSettings.botCount = count;
    document.querySelectorAll('.bot-count-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.count) === count);
    });
    if (window.soundEngine) window.soundEngine.playClick();
};

window.setBotDifficulty = function(diff) {
    window.ludoverseApp.gameSettings.botDifficulty = diff;
    if (window.ludoBot) window.ludoBot.setDifficulty(diff);
    document.querySelectorAll('.bot-diff-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.diff === diff);
    });
    if (window.soundEngine) window.soundEngine.playClick();
};

window.setGameRule = function(ruleTarget) {
    window.ludoverseApp.gameSettings.winTarget = ruleTarget;
    document.querySelectorAll('.rule-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.target) === ruleTarget);
    });
    if (window.soundEngine) window.soundEngine.playClick();
};

window.startVsBotMatch = function() {
    tryEnterMobileFullscreen();
    const app = window.ludoverseApp;
    app.network.initLocalOrBot('VS_BOT');

    const naturalNames = ['Aarav', 'Sofia', 'Rahul', 'Elena', 'Zayan', 'Priya', 'Tariq', 'Maya', 'Rohan', 'Liam'];
    const colors = ['RED', 'GREEN', 'YELLOW', 'BLUE'];

    const players = [{
        name: app.profile.name,
        color: app.profile.color,
        isBot: false,
        peerId: 'local-human'
    }];

    const oppColors = colors.filter(c => c !== app.profile.color);

    for (let i = 0; i < app.gameSettings.botCount; i++) {
        players.push({
            name: naturalNames[i % naturalNames.length],
            color: oppColors[i % oppColors.length],
            isBot: true,
            peerId: 'player-' + (i + 1)
        });
    }

    app.game.startNewGame(players, app.gameSettings.winTarget);
};

window.setLocalPlayerCount = function(count) {
    window.ludoverseApp.gameSettings.localPlayersCount = count;
    document.querySelectorAll('.local-count-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.count) === count);
    });
    if (window.soundEngine) window.soundEngine.playClick();
};

window.startLocalMatch = function() {
    tryEnterMobileFullscreen();
    const app = window.ludoverseApp;
    app.network.initLocalOrBot('LOCAL');

    const colors = ['RED', 'GREEN', 'YELLOW', 'BLUE'];
    const count = app.gameSettings.localPlayersCount;

    const players = [];
    for (let i = 0; i < count; i++) {
        players.push({
            name: `PLAYER ${i + 1}`,
            color: colors[i],
            isBot: false,
            peerId: `local-p-${i + 1}`
        });
    }

    app.game.startNewGame(players, app.gameSettings.winTarget);
};

// Online Room Handlers
window.confirmJoinCode = function() {
    const code = document.getElementById('roomCodeInput').value.trim().toUpperCase();
    if (code.length < 4) {
        setInlineError('joinError', 'Please enter a valid room invitation code.');
        return;
    }
    setInlineError('joinError', '');
    window.ludoverseApp.gameSettings.mode = 'ONLINE_JOIN';
    window.showScreen('profile');
};

window.confirmProfile = function() {
    const app = window.ludoverseApp;
    const codeInput = document.getElementById('roomCodeInput').value.trim().toUpperCase();
    const isCreate = (app.gameSettings.mode === 'ONLINE_CREATE');
    const roomCode = isCreate
        ? Math.random().toString(36).substring(2, 8).toUpperCase()
        : codeInput;

    setInlineError('profileError', '');
    document.getElementById('lobbyCodeDisplay').innerText = roomCode;
    app.network.initOnline(isCreate, roomCode, app.profile);
};

function renderLobbyList() {
    const app = window.ludoverseApp;
    const list = document.getElementById('lobbyList');
    if (!list) return;

    list.innerHTML = app.lobbyPlayers.map((p, idx) => {
        const teamDotCol = app.renderer.colors[p.color];
        const teamTextCol = app.game ? app.game.getReadableTeamColor(p.color) : teamDotCol;
        return `
            <div class="lobby-player-row">
                <div class="lobby-player-left">
                    <span class="lobby-player-dot" style="background:${teamDotCol}"></span>
                    <div class="lobby-player-name" style="color: ${teamTextCol}">${p.name}</div>
                </div>
                ${app.network.isHost && idx !== 0 ? `
                    <button class="lobby-remove-btn" onclick="kickPlayer(${idx})">Remove</button>
                ` : '<span class="lobby-ready-label">Ready</span>'}
            </div>
        `;
    }).join('');

    const startBtn = document.getElementById('launchGameBtn');
    const addBotBtn = document.getElementById('addBotBtn');

    if (startBtn) {
        startBtn.style.display = app.network.isHost ? 'block' : 'none';
        startBtn.disabled = app.lobbyPlayers.length < 2;
    }
    if (addBotBtn) {
        addBotBtn.style.display = (app.network.isHost && app.lobbyPlayers.length < 4) ? 'block' : 'none';
    }
}

window.addBotToLobby = function() {
    const app = window.ludoverseApp;
    if (!app.network.isHost || app.lobbyPlayers.length >= 4) return;
    if (window.soundEngine) window.soundEngine.playClick();

    const takenColors = app.lobbyPlayers.map(p => p.color);
    const freeColors = ['RED', 'GREEN', 'YELLOW', 'BLUE'].filter(c => !takenColors.includes(c));
    const botColor = freeColors[0] || 'BLUE';

    const naturalNames = ['Aarav', 'Sofia', 'Rahul', 'Elena', 'Zayan', 'Priya', 'Tariq', 'Maya', 'Rohan', 'Liam'];
    const botIdx = app.lobbyPlayers.filter(p => p.isBot).length;

    app.lobbyPlayers.push({
        name: naturalNames[botIdx % naturalNames.length],
        color: botColor,
        peerId: 'guest-' + Math.random().toString(36).substring(7),
        isHost: false,
        isBot: true
    });

    app.network.broadcast({ type: 'LOBBY_SYNC', players: app.lobbyPlayers });
    renderLobbyList();
};

window.kickPlayer = function(idx) {
    const app = window.ludoverseApp;
    if (!app.network.isHost || idx <= 0) return;
    if (window.soundEngine) window.soundEngine.playClick();
    const removed = app.lobbyPlayers[idx];
    if (!removed.isBot) {
        app.network.sendTo(removed.peerId, { type: 'KICKED' });
    }
    app.lobbyPlayers.splice(idx, 1);
    app.network.broadcast({ type: 'LOBBY_SYNC', players: app.lobbyPlayers });
    renderLobbyList();
};

window.launchMatch = function() {
    tryEnterMobileFullscreen();
    const app = window.ludoverseApp;
    if (!app.network.isHost || app.lobbyPlayers.length < 2) return;
    if (window.soundEngine) window.soundEngine.playClick();
    app.game.startNewGame(app.lobbyPlayers, app.gameSettings.winTarget);
};

// Clipboard Sharing
window.copyRoomCode = function() {
    const code = document.getElementById('lobbyCodeDisplay').innerText;
    if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    if (window.soundEngine) window.soundEngine.playClick();
    const btn = document.getElementById('copyBtnText');
    if (btn) {
        btn.innerText = 'Copied';
        setTimeout(() => { btn.innerText = 'Copy Code'; }, 2000);
    }
};

window.copyShareLink = function() {
    const code = document.getElementById('lobbyCodeDisplay').innerText;
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
    if (window.soundEngine) window.soundEngine.playClick();
    const btn = document.getElementById('shareBtnText');
    if (btn) {
        btn.innerText = 'Link Copied';
        setTimeout(() => { btn.innerText = 'Share Link'; }, 2000);
    }
};

// Modals & Settings Controls
window.openSettings = function() {
    if (window.soundEngine) window.soundEngine.playClick();
    document.getElementById('settingsModal').style.display = 'flex';
};

window.closeSettings = function() {
    if (window.soundEngine) window.soundEngine.playClick();
    document.getElementById('settingsModal').style.display = 'none';
};

window.openRules = function() {
    if (window.soundEngine) window.soundEngine.playClick();
    document.getElementById('rulesModal').style.display = 'flex';
};

window.closeRules = function() {
    if (window.soundEngine) window.soundEngine.playClick();
    document.getElementById('rulesModal').style.display = 'none';
};

window.confirmQuit = function() {
    if (window.soundEngine) window.soundEngine.playClick();
    document.getElementById('quitModal').style.display = 'flex';
};

window.closeQuitModal = function() {
    if (window.soundEngine) window.soundEngine.playClick();
    document.getElementById('quitModal').style.display = 'none';
};

window.executeQuit = function() {
    location.reload();
};

window.setFastMode = function(isFast) {
    const fast = !!isFast;
    window.ludoverseApp.gameSettings.fastMode = fast;
    if (window.ludoverseApp.game) {
        window.ludoverseApp.game.fastMode = fast;
    }
    document.querySelectorAll('.speed-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.dataset.speed === 'fast') === fast);
    });
    try { localStorage.setItem('ludo_fast', String(fast)); } catch (e) {}
    if (window.soundEngine) window.soundEngine.playClick();
};

window.changeTheme = function(themeName, silent = false) {
    const app = window.ludoverseApp;
    app.gameSettings.theme = themeName;
    document.body.dataset.theme = themeName;
    if (app.renderer) {
        app.renderer.setTheme(themeName);
    }
    if (app.game && app.game.gameActive) {
        app.game.updateTurnUI();
    }
    document.querySelectorAll('.theme-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.theme === themeName);
    });
    try { localStorage.setItem('ludo_theme', themeName); } catch (e) {}
    if (!silent && window.soundEngine) window.soundEngine.playClick();
};

// Register Offline PWA Service Worker & Native Install / Fullscreen Helpers
let deferredInstallPrompt = null;

window.isStandaloneMode = function() {
    return (
        (window.matchMedia && (
            window.matchMedia('(display-mode: standalone)').matches ||
            window.matchMedia('(display-mode: fullscreen)').matches
        )) ||
        window.navigator.standalone === true
    );
};

function tryEnterMobileFullscreen() {
    const isCoarseMobile = window.matchMedia && window.matchMedia('(max-width: 900px) and (pointer: coarse)').matches;
    if (!isCoarseMobile || window.isStandaloneMode() || document.fullscreenElement) return;
    if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }
}

window.toggleFullscreen = function(forceState) {
    const wantFs = typeof forceState === 'boolean' ? forceState : !document.fullscreenElement;
    if (wantFs) {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
                const toggle = document.getElementById('fullscreenToggle');
                if (toggle) toggle.checked = !!document.fullscreenElement;
            });
        }
    } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
    }
    if (window.soundEngine) window.soundEngine.playClick();
};

window.installLudoverseApp = async function() {
    if (!deferredInstallPrompt) return;
    if (window.soundEngine) window.soundEngine.playClick();
    try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
    } catch (e) {}
    deferredInstallPrompt = null;
    const btn = document.getElementById('installAppBtn');
    if (btn) btn.classList.add('hidden');
};

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('installAppBtn');
    if (btn && !window.isStandaloneMode()) {
        btn.classList.remove('hidden');
    }
});

window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    const btn = document.getElementById('installAppBtn');
    if (btn) btn.classList.add('hidden');
});

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
        });
    }
}

// Main DOM Setup
function initializeApp() {
    registerServiceWorker();

    const canvas = document.getElementById('ludoCanvas');
    if (!canvas) return;

    const renderer = new LudoRenderer(canvas);
    const sound = window.soundEngine;
    const network = window.networkManager;
    const tracker = window.networkTracker;
    const bot = window.ludoBot;
    const game = new LudoGame(renderer, sound, network, bot);

    window.ludoverseApp.renderer = renderer;
    window.ludoverseApp.sound = sound;
    window.ludoverseApp.network = network;
    window.ludoverseApp.tracker = tracker;
    window.ludoverseApp.bot = bot;
    window.ludoverseApp.game = game;

    // Apply persisted preferences
    window.changeTheme(window.ludoverseApp.gameSettings.theme, true);
    game.fastMode = window.ludoverseApp.gameSettings.fastMode;
    document.querySelectorAll('.speed-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.dataset.speed === 'fast') === game.fastMode);
    });

    // Network lifecycle listeners (registered once)
    network.on('ready', () => {
        if (network.mode !== 'ONLINE') return;
        window.showScreen('lobby');
        if (network.isHost) {
            window.ludoverseApp.lobbyPlayers = [{
                name: window.ludoverseApp.profile.name,
                color: window.ludoverseApp.profile.color,
                peerId: network.myPeerId,
                isHost: true,
                isBot: false
            }];
            renderLobbyList();
        }
    });

    network.on('error', (err) => {
        setInlineError('profileError', err);
        if (game.gameActive) {
            game.showMessage(err, '#FCA5A5');
        }
    });

    network.on('offline_fallback', ({ state, wasOnline }) => {
        if (game.gameActive && wasOnline) {
            game.convertOnlineMatchToOffline(state);
            return;
        }
        const screen = window.ludoverseApp.currentScreen;
        if (['join', 'profile', 'lobby'].includes(screen)) {
            window.showScreen('modes', true);
            game.showMessage('Offline mode active — Play Solo or Pass & Play', '#E5B95C');
        }
    });

    // Smart Network Tracker binding
    if (tracker) {
        updateNetworkUI(tracker.getStatus());

        tracker.onChange((status) => {
            updateNetworkUI(status);

            if (status.state !== 'online') {
                if (game.gameActive && network.mode === 'ONLINE') {
                    game.convertOnlineMatchToOffline(status.state);
                } else if (['join', 'profile', 'lobby'].includes(window.ludoverseApp.currentScreen)) {
                    window.showScreen('modes', true);
                    game.showMessage('Offline mode active — Play Solo or Pass & Play', '#E5B95C');
                }
            } else if (status.prevState && status.prevState !== 'online') {
                game.showMessage('Connection restored', '#86EFAC');
            }
        });

        tracker.startMonitoring(15000);
    }

    // Lobby message listeners
    network.on('message', ({ sender, data }) => {
        const app = window.ludoverseApp;
        if (data.type === 'JOIN_REQ' && network.isHost) {
            const takenColors = app.lobbyPlayers.map(p => p.color);
            let playerColor = data.profile.color;
            if (takenColors.includes(playerColor)) {
                const freeCol = ['RED', 'GREEN', 'YELLOW', 'BLUE'].find(c => !takenColors.includes(c));
                playerColor = freeCol || 'RED';
            }

            if (app.lobbyPlayers.length < 4) {
                app.lobbyPlayers.push({
                    name: data.profile.name,
                    color: playerColor,
                    peerId: data.peerId,
                    isHost: false,
                    isBot: false
                });

                network.broadcast({ type: 'LOBBY_SYNC', players: app.lobbyPlayers });
                renderLobbyList();
            }
        }

        if (data.type === 'LOBBY_SYNC') {
            app.lobbyPlayers = data.players;
            renderLobbyList();
        }

        if (data.type === 'KICKED') {
            location.reload();
        }
    });

    network.on('peer_disconnected', (peerId) => {
        const app = window.ludoverseApp;
        const idx = app.lobbyPlayers.findIndex(p => p.peerId === peerId);
        if (idx !== -1) {
            const leftName = app.lobbyPlayers[idx].name;
            app.lobbyPlayers.splice(idx, 1);
            if (network.isHost) {
                network.broadcast({ type: 'LOBBY_SYNC', players: app.lobbyPlayers });
                renderLobbyList();
            }
            game.showMessage(`${leftName} disconnected`, '#FCA5A5');
        }
    });

    // Nickname
    const nameInput = document.getElementById('userNameInput');
    if (nameInput) {
        nameInput.value = window.ludoverseApp.profile.name;
        nameInput.addEventListener('input', (e) => {
            window.ludoverseApp.profile.name = e.target.value.trim().toUpperCase() || 'PLAYER';
            try { localStorage.setItem('ludo_name', window.ludoverseApp.profile.name); } catch (e) {}
        });
    }

    // Color pills initialization & click binding
    document.querySelectorAll('.color-pill').forEach(pill => {
        pill.classList.toggle('active', pill.dataset.color === window.ludoverseApp.profile.color);
        pill.addEventListener('click', () => {
            document.querySelectorAll('.color-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            window.ludoverseApp.profile.color = pill.dataset.color;
            try { localStorage.setItem('ludo_color', window.ludoverseApp.profile.color); } catch (e) {}
            sound.playClick();
        });
    });

    // Direct room join URL param (only if connection is healthy)
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');
    if (roomParam) {
        const canGoOnline = tracker ? tracker.state === 'online' : navigator.onLine;
        if (canGoOnline) {
            window.ludoverseApp.gameSettings.mode = 'ONLINE_JOIN';
            const input = document.getElementById('roomCodeInput');
            if (input) input.value = roomParam.toUpperCase();
            window.showScreen('profile', true);
        } else {
            window.showScreen('modes', true);
            game.showMessage('Offline mode active — Play Solo or Pass & Play', '#E5B95C');
        }
    }

    // Dice Click
    const diceContainer = document.getElementById('diceContainer') || document.getElementById('diceWrap');
    if (diceContainer) {
        diceContainer.addEventListener('click', () => {
            const diceWrap = document.getElementById('diceWrap');
            if (diceWrap && (diceWrap.classList.contains('dull') || diceWrap.classList.contains('dice-disabled') || diceWrap.classList.contains('dice-locked'))) return;
            game.rollDice();
        });
    }

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

        if (e.key === 'Escape') {
            window.closeSettings();
            window.closeRules();
            window.closeQuitModal();
            return;
        }

        if (e.code === 'Space' && game.gameActive) {
            const modalOpen = ['settingsModal', 'rulesModal', 'quitModal', 'win-overlay'].some(id => {
                const m = document.getElementById(id);
                return m && m.style.display === 'flex';
            });
            if (modalOpen) return;

            e.preventDefault();
            const diceWrap = document.getElementById('diceWrap');
            if (diceWrap && (diceWrap.classList.contains('dull') || diceWrap.classList.contains('dice-disabled') || diceWrap.classList.contains('dice-locked'))) return;
            game.rollDice();
        }
    });

    // Helper: Find nearest movable piece within hit radius
    function findMovablePieceAt(mx, my) {
        const player = game.players[game.activePlayerIdx];
        if (!player) return null;

        let bestIdx = null;
        let bestDist = renderer.S * 0.78;
        player.pieces.forEach((pc, idx) => {
            const movable = !pc.finished && (
                (pc.p === -1 && game.diceVal === 6) ||
                (pc.p >= 0 && pc.p + game.diceVal <= 56)
            );
            if (!movable) return;
            const dist = Math.hypot(pc.x - mx, pc.y - my);
            if (dist < bestDist) {
                bestDist = dist;
                bestIdx = idx;
            }
        });
        return bestIdx !== null ? { idx: bestIdx, piece: player.pieces[bestIdx], color: player.color } : null;
    }

    canvas.addEventListener('pointermove', (e) => {
        if (!game.gameActive || game.isMoving || game.isRolling || game.diceVal === 0 || !game.isMyTurn()) {
            renderer.hoverPiece = null;
            return;
        }
        const rect = canvas.getBoundingClientRect();
        const mx = (e.clientX - rect.left) * (renderer.virtualSize / rect.width);
        const my = (e.clientY - rect.top) * (renderer.virtualSize / rect.height);
        const hit = findMovablePieceAt(mx, my);
        renderer.hoverPiece = hit ? { color: hit.color, p: hit.piece.p } : null;
    });

    canvas.addEventListener('pointerleave', () => {
        renderer.hoverPiece = null;
    });

    canvas.addEventListener('pointerdown', (e) => {
        if (!game.gameActive || game.isMoving || game.isRolling || game.diceVal === 0 || !game.isMyTurn()) return;
        const rect = canvas.getBoundingClientRect();
        const mx = (e.clientX - rect.left) * (renderer.virtualSize / rect.width);
        const my = (e.clientY - rect.top) * (renderer.virtualSize / rect.height);
        const hit = findMovablePieceAt(mx, my);
        if (hit) {
            renderer.hoverPiece = null;
            game.selectPiece(game.activePlayerIdx, hit.idx);
        }
    });

    // Volume & Mute Controls
    const volSlider = document.getElementById('volSlider');
    if (volSlider) {
        volSlider.value = sound.volume * 100;
        volSlider.addEventListener('input', (e) => {
            sound.setVolume(e.target.value / 100);
        });
    }

    const muteToggle = document.getElementById('muteToggle');
    if (muteToggle) {
        muteToggle.checked = !sound.muted;
        muteToggle.addEventListener('change', (e) => {
            sound.setMuted(!e.target.checked);
        });
    }

    // Fullscreen Setting Visibility & Sync
    const fsRow = document.getElementById('fullscreenSettingRow');
    const fsToggle = document.getElementById('fullscreenToggle');
    const canFullscreen = !!(document.fullscreenEnabled || document.documentElement.requestFullscreen);
    if (fsRow && (!canFullscreen || window.isStandaloneMode())) {
        fsRow.classList.add('hidden');
    } else if (fsToggle) {
        fsToggle.checked = !!document.fullscreenElement;
        document.addEventListener('fullscreenchange', () => {
            fsToggle.checked = !!document.fullscreenElement;
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}
