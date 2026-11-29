// Smart Network Tracker & Adaptive Network Manager for Ludoverse
// Detects offline / slow connections automatically and initializes Offline Mode seamlessly

class SmartNetworkTracker {
    constructor() {
        this.state = navigator.onLine ? 'online' : 'offline';
        this.rttMs = null;
        this.effectiveType = null;
        this.reason = navigator.onLine ? '' : 'No internet connection';
        this.offlineModeActive = !navigator.onLine;
        this.listeners = [];
        this.probingPromise = null;
        this.monitorTimer = null;
        this.slowTypes = new Set(['slow-2g', '2g']);

        this.bindEnvironmentListeners();
    }

    getConnection() {
        return navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    }

    onChange(fn) {
        if (typeof fn === 'function') {
            this.listeners.push(fn);
        }
    }

    getStatus() {
        return {
            state: this.state,
            rttMs: this.rttMs,
            effectiveType: this.effectiveType,
            reason: this.reason,
            offlineModeActive: this.offlineModeActive
        };
    }

    evaluateConnectionAPI() {
        const conn = this.getConnection();
        if (!conn) return { slow: false, reason: '', effectiveType: null };

        this.effectiveType = conn.effectiveType || null;
        if (conn.saveData === true) {
            return { slow: true, reason: 'Data Saver enabled', effectiveType: this.effectiveType };
        }
        if (this.slowTypes.has(conn.effectiveType)) {
            return { slow: true, reason: `Slow network (${conn.effectiveType})`, effectiveType: this.effectiveType };
        }
        if (typeof conn.rtt === 'number' && conn.rtt >= 1000) {
            return { slow: true, reason: `High latency (${conn.rtt}ms)`, effectiveType: this.effectiveType };
        }
        if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 0.4) {
            return { slow: true, reason: 'Low bandwidth connection', effectiveType: this.effectiveType };
        }
        return { slow: false, reason: '', effectiveType: this.effectiveType };
    }

    bindEnvironmentListeners() {
        window.addEventListener('offline', () => {
            this.applyState('offline', 'No internet connection', null);
        });

        window.addEventListener('online', () => {
            this.checkNow();
        });

        const conn = this.getConnection();
        if (conn && typeof conn.addEventListener === 'function') {
            conn.addEventListener('change', () => {
                this.checkNow();
            });
        }

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.checkNow();
            }
        });
    }

    startMonitoring(intervalMs = 15000) {
        if (this.monitorTimer) clearInterval(this.monitorTimer);
        this.monitorTimer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                this.checkNow();
            }
        }, intervalMs);
        return this.checkNow();
    }

    applyState(newState, reason = '', rttMs = null) {
        const prevState = this.state;
        this.state = newState;
        this.reason = reason;
        if (rttMs !== null) this.rttMs = rttMs;
        this.offlineModeActive = (newState !== 'online');

        if (newState !== 'online' && window.networkManager) {
            window.networkManager.activateOfflineMode(newState, reason);
        } else if (newState === 'online' && window.networkManager) {
            window.networkManager.isOfflineFallback = false;
        }

        if (prevState !== newState || newState !== 'online') {
            const payload = { ...this.getStatus(), prevState };
            this.listeners.forEach(fn => {
                try { fn(payload); } catch (e) {}
            });
        }
        return this.getStatus();
    }

    async checkNow() {
        if (this.probingPromise) return this.probingPromise;

        const runProbe = async () => {
            if (!navigator.onLine) {
                return this.applyState('offline', 'No internet connection', null);
            }

            const apiCheck = this.evaluateConnectionAPI();
            if (apiCheck.slow) {
                return this.applyState('slow', apiCheck.reason, null);
            }

            // Lightweight live reachability & RTT probe bypassing Service Worker cache
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2500);
            const start = performance.now();

            try {
                const res = await fetch(`./manifest.json?netcheck=1&t=${Date.now()}`, {
                    method: 'GET',
                    cache: 'no-store',
                    signal: controller.signal
                });
                clearTimeout(timeoutId);
                const rtt = Math.round(performance.now() - start);

                if (!res || !res.ok) {
                    return this.applyState('offline', 'Server unreachable', rtt);
                }
                if (rtt >= 1200) {
                    return this.applyState('slow', `Slow connection (${rtt}ms)`, rtt);
                }
                return this.applyState('online', '', rtt);
            } catch (err) {
                clearTimeout(timeoutId);
                if (err && err.name === 'AbortError') {
                    return this.applyState('offline', 'Connection timed out', 2500);
                }
                return this.applyState('offline', 'No internet connection', null);
            }
        };

        const promise = runProbe().finally(() => {
            if (this.probingPromise === promise) {
                this.probingPromise = null;
            }
        });
        this.probingPromise = promise;
        return promise;
    }
}

class NetworkManager {
    constructor() {
        this.peer = null;
        this.connections = new Map();
        this.mode = 'VS_BOT'; // 'ONLINE' | 'LOCAL' | 'VS_BOT'
        this.isHost = true;
        this.hostPeerId = null;
        this.myPeerId = null;
        this.roomCode = '';
        this.pings = new Map();
        this.heartbeatTimer = null;
        this.signalingTimer = null;
        this.peerLoadPromise = null;
        this.isOfflineFallback = !navigator.onLine;
        this.callbacks = {};
        this.iceServers = [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun.cloudflare.com:3478' }
        ];
    }

    on(event, fn) {
        if (!this.callbacks[event]) this.callbacks[event] = [];
        this.callbacks[event].push(fn);
    }

    emit(event, data) {
        if (this.callbacks[event]) {
            this.callbacks[event].forEach(fn => fn(data));
        }
    }

    clearSignalingTimer() {
        if (this.signalingTimer) {
            clearTimeout(this.signalingTimer);
            this.signalingTimer = null;
        }
    }

    loadPeerJS(timeoutMs = 5000) {
        if (typeof window.Peer !== 'undefined') {
            return Promise.resolve();
        }
        if (this.peerLoadPromise) {
            return this.peerLoadPromise;
        }

        this.peerLoadPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js';
            script.async = true;

            const timer = setTimeout(() => {
                cleanup();
                this.peerLoadPromise = null;
                reject(new Error('Multiplayer library timed out'));
            }, timeoutMs);

            const cleanup = () => {
                clearTimeout(timer);
                script.onload = null;
                script.onerror = null;
            };

            script.onload = () => {
                cleanup();
                if (typeof window.Peer !== 'undefined') {
                    resolve();
                } else {
                    this.peerLoadPromise = null;
                    reject(new Error('Multiplayer library failed to load'));
                }
            };

            script.onerror = () => {
                cleanup();
                if (script.parentNode) script.parentNode.removeChild(script);
                this.peerLoadPromise = null;
                reject(new Error('Multiplayer library unreachable'));
            };

            document.head.appendChild(script);
        });

        return this.peerLoadPromise;
    }

    activateOfflineMode(state = 'offline', reason = '') {
        const wasOnline = (this.mode === 'ONLINE');
        this.clearSignalingTimer();
        if (this.peer || this.connections.size > 0 || this.heartbeatTimer) {
            this.destroy();
        }
        this.isOfflineFallback = true;
        if (this.mode === 'ONLINE') {
            this.mode = 'VS_BOT';
            this.isHost = true;
        }
        this.emit('offline_fallback', { state, reason, wasOnline });
    }

    initLocalOrBot(mode) {
        this.destroy();
        this.mode = mode;
        this.isHost = true;
        this.myPeerId = 'local-player-' + Math.random().toString(36).substring(7);
        this.emit('ready', { peerId: this.myPeerId, code: 'OFFLINE' });
    }

    async initOnline(isCreate, roomCode, userProfile) {
        this.destroy();
        this.mode = 'ONLINE';
        this.isHost = isCreate;
        this.roomCode = roomCode.toUpperCase().trim();

        // Check live connection health before attempting signaling
        if (window.networkTracker) {
            const netStatus = await window.networkTracker.checkNow();
            if (netStatus.state !== 'online') {
                this.activateOfflineMode(netStatus.state, netStatus.reason);
                return;
            }
        }

        // Lazy-load PeerJS only when online play is requested
        try {
            await this.loadPeerJS(5000);
        } catch (err) {
            this.activateOfflineMode('slow', err.message || 'Multiplayer server unreachable');
            return;
        }

        const myId = isCreate
            ? `LUDOVERSE-${this.roomCode}`
            : `LUDOVERSE-GUEST-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;

        try {
            this.peer = new Peer(myId, {
                config: { iceServers: this.iceServers },
                debug: 1
            });
        } catch (err) {
            this.activateOfflineMode('slow', 'Multiplayer server unreachable');
            return;
        }

        let connectedReady = false;
        this.clearSignalingTimer();
        this.signalingTimer = setTimeout(() => {
            if (!connectedReady) {
                this.activateOfflineMode('slow', 'Multiplayer server timed out');
            }
        }, 6000);

        this.peer.on('open', (id) => {
            this.myPeerId = id;
            if (isCreate) {
                connectedReady = true;
                this.clearSignalingTimer();
                this.hostPeerId = id;
                this.isOfflineFallback = false;
                this.emit('ready', { peerId: id, code: this.roomCode });
                this.startHeartbeat();
            } else {
                this.hostPeerId = `LUDOVERSE-${this.roomCode}`;
                const conn = this.peer.connect(this.hostPeerId, { reliable: true });
                this.setupConnection(conn);
                conn.on('open', () => {
                    connectedReady = true;
                    this.clearSignalingTimer();
                    this.isOfflineFallback = false;
                    this.emit('ready', { peerId: id, code: this.roomCode });
                    this.sendTo(this.hostPeerId, {
                        type: 'JOIN_REQ',
                        profile: userProfile,
                        peerId: id
                    });
                    this.startHeartbeat();
                });
            }
        });

        this.peer.on('connection', (conn) => {
            this.setupConnection(conn);
        });

        this.peer.on('error', (err) => {
            if (err.type === 'unavailable-id') {
                this.clearSignalingTimer();
                this.emit('error', 'Room code is already in use. Try creating another room.');
            } else if (err.type === 'peer-unavailable') {
                this.clearSignalingTimer();
                this.emit('error', 'Room not found. Please verify the 6-character room code.');
            } else {
                this.activateOfflineMode('slow', 'Multiplayer server unreachable');
            }
        });

        this.peer.on('disconnected', () => {
            if (this.mode !== 'ONLINE') return;
            if (!connectedReady) {
                this.activateOfflineMode('offline', 'Connection interrupted');
                return;
            }
            if (this.peer && !this.peer.destroyed) {
                this.peer.reconnect();
            }
        });
    }

    setupConnection(conn) {
        conn.on('open', () => {
            this.connections.set(conn.peer, conn);
            this.emit('peer_connected', conn.peer);
        });

        conn.on('data', (data) => {
            this.handleIncomingData(conn.peer, data);
        });

        conn.on('close', () => {
            this.connections.delete(conn.peer);
            this.emit('peer_disconnected', conn.peer);
            this.checkHostMigration(conn.peer);
        });

        conn.on('error', () => {});
    }

    handleIncomingData(senderPeerId, data) {
        if (!data || !data.type) return;

        if (data.type === 'PING') {
            this.sendTo(senderPeerId, { type: 'PONG', t: data.t });
            return;
        }

        if (data.type === 'PONG') {
            const rtt = Date.now() - data.t;
            this.pings.set(senderPeerId, rtt);
            this.emit('ping_updated', { peerId: senderPeerId, ping: rtt });
            return;
        }

        if (data.type === 'HOST_MIGRATED') {
            this.hostPeerId = data.newHostId;
            this.isHost = (this.myPeerId === this.hostPeerId);
            this.emit('host_changed', { hostId: this.hostPeerId, isHost: this.isHost });
            return;
        }

        this.emit('message', { sender: senderPeerId, data });
    }

    startHeartbeat() {
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => {
            const now = Date.now();
            this.connections.forEach((conn) => {
                if (conn.open) {
                    conn.send({ type: 'PING', t: now });
                }
            });
        }, 2500);
    }

    checkHostMigration(droppedPeerId) {
        if (this.mode !== 'ONLINE') return;
        if (droppedPeerId === this.hostPeerId) {
            const activePeers = [this.myPeerId, ...Array.from(this.connections.keys())].sort();
            const electedHost = activePeers[0];
            this.hostPeerId = electedHost;
            this.isHost = (this.myPeerId === electedHost);

            this.broadcast({ type: 'HOST_MIGRATED', newHostId: electedHost });
            this.emit('host_changed', { hostId: electedHost, isHost: this.isHost });
        }
    }

    broadcast(data) {
        if (this.mode !== 'ONLINE') {
            setTimeout(() => {
                this.emit('message', { sender: this.myPeerId, data });
            }, 0);
            return;
        }

        this.connections.forEach(conn => {
            if (conn.open) {
                try {
                    conn.send(data);
                } catch (e) {}
            }
        });
    }

    sendTo(peerId, data) {
        const conn = this.connections.get(peerId);
        if (conn && conn.open) {
            try {
                conn.send(data);
            } catch (e) {}
        }
    }

    getPing(peerId) {
        return this.pings.get(peerId) || 0;
    }

    destroy() {
        this.clearSignalingTimer();
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        this.connections.forEach(conn => {
            try { conn.close(); } catch (e) {}
        });
        this.connections.clear();
        if (this.peer) {
            try { this.peer.destroy(); } catch (e) {}
            this.peer = null;
        }
    }
}

window.networkManager = new NetworkManager();
window.networkTracker = new SmartNetworkTracker();
