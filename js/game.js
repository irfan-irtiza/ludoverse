// Comprehensive Ludo Game Rules, State Management & Turn Coordinator

class LudoGame {
    constructor(renderer, sound, network, bot) {
        this.renderer = renderer;
        this.sound = sound;
        this.network = network;
        this.bot = bot;

        this.players = [];
        this.activePlayerIdx = 0;
        this.diceVal = 0;
        this.isRolling = false;
        this.isMoving = false;
        this.consecutiveSixes = 0;
        this.gameActive = false;
        this.loopRunning = false;

        // Continuous Natural Dice Rotations
        this.diceRotX = 0;
        this.diceRotY = 0;

        // Match Rules
        this.winTarget = 4; // 1 for Quick Mode, 4 for Classic Mode
        this.fastMode = false;

        // Turn timer
        this.turnDuration = 25; // seconds
        this.turnTimeRemaining = 25;
        this.turnInterval = null;

        this.initNetworkEvents();
    }

    setWinTarget(target) {
        this.winTarget = target;
    }

    getReadableTeamColor(color) {
        const c = this.renderer.colors;
        return c[color + '_LIGHT'] || c[color] || '#FAF6EE';
    }

    initNetworkEvents() {
        this.network.on('message', ({ sender, data }) => {
            if (!this.gameActive && data.type !== 'START_GAME') return;

            switch (data.type) {
                case 'START_GAME':
                    this.players = data.players;
                    this.activePlayerIdx = data.activePlayerIdx || 0;
                    this.winTarget = data.winTarget || 4;
                    this.startGameUI();
                    break;
                case 'SYNC_ROLL':
                    this.applyDiceRoll(data.val);
                    break;
                case 'SYNC_MOVE':
                    this.executeMove(data.plIdx, data.pcIdx, data.val);
                    break;
                case 'SYNC_TURN':
                    this.activePlayerIdx = data.activePlayerIdx;
                    this.startTurn();
                    break;
            }
        });
    }

    convertOnlineMatchToOffline(state = 'offline') {
        if (!this.gameActive) return;

        const myId = this.network.myPeerId;
        this.players.forEach((p, idx) => {
            if (p.peerId !== myId && idx !== 0) {
                p.isBot = true;
            } else if (p.peerId === myId) {
                p.isBot = false;
            }
        });

        this.network.mode = 'VS_BOT';
        this.network.isHost = true;

        const msg = state === 'slow'
            ? 'Slow connection — Continuing in Offline Mode'
            : 'Connection lost — Continuing in Offline Mode';
        this.showMessage(msg, '#E5B95C');
        this.updateTurnUI();

        const activePlayer = this.players[this.activePlayerIdx];
        if (activePlayer && activePlayer.isBot && !this.isRolling && !this.isMoving) {
            if (this.diceVal === 0) {
                setTimeout(() => {
                    if (this.gameActive && !this.isRolling && this.diceVal === 0) {
                        this.rollDice();
                    }
                }, 600);
            } else {
                this.evaluatePostRoll();
            }
        }
    }

    startNewGame(players, winTarget = 4) {
        this.winTarget = winTarget;
        this.players = players.map(p => ({
            name: p.name,
            color: p.color,
            isBot: !!p.isBot,
            peerId: p.peerId,
            pieces: Array.from({ length: 4 }, (_, i) => ({
                id: i,
                p: -1, // -1: Yard, 0-50: Main Path, 51-55: Home Corridor, 56: Finished
                x: 0,
                y: 0,
                jumpAlt: 0,
                squash: 1,
                finished: false
            }))
        }));

        this.activePlayerIdx = 0;
        this.diceVal = 0;
        this.isRolling = false;
        this.isMoving = false;
        this.consecutiveSixes = 0;
        this.gameActive = true;

        if (this.network.isHost && this.network.mode === 'ONLINE') {
            this.network.broadcast({
                type: 'START_GAME',
                players: this.players,
                activePlayerIdx: this.activePlayerIdx,
                winTarget: this.winTarget
            });
        }

        this.startGameUI();
    }

    startGameUI() {
        this.gameActive = true;
        this.players.forEach(pl => {
            pl.pieces.forEach((pc, idx) => {
                const coord = this.renderer.getPieceTargetCoords(pl.color, -1, idx);
                pc.x = coord.x;
                pc.y = coord.y;
            });
        });

        document.getElementById('ui-layer').classList.add('hidden');
        const gc = document.getElementById('gameContainer');
        gc.classList.add('active');
        gc.style.display = '';

        this.sound.playClick();
        this.startTurn();
        this.runLoop();
    }

    startTurn() {
        if (!this.gameActive) return;
        this.diceVal = 0;
        this.isRolling = false;
        this.isMoving = false;

        const activePlayer = this.players[this.activePlayerIdx];
        if (!activePlayer) return;

        this.turnTimeRemaining = this.turnDuration;
        if (this.turnInterval) clearInterval(this.turnInterval);
        this.updateTurnUI();
        this.updateDiceState();

        this.turnInterval = setInterval(() => {
            this.turnTimeRemaining--;
            this.updateTurnTimerUI();

            if (this.turnTimeRemaining <= 5 && this.turnTimeRemaining > 0) {
                this.sound.playTick();
            }

            if (this.turnTimeRemaining <= 0) {
                clearInterval(this.turnInterval);
                this.handleTurnTimeout();
            }
        }, 1000);

        if (activePlayer.isBot && (this.network.isHost || this.network.mode !== 'ONLINE')) {
            setTimeout(() => {
                if (this.gameActive && !this.isRolling && this.diceVal === 0) {
                    this.rollDice();
                }
            }, 600);
        }
    }

    updateTurnUI() {
        const activePlayer = this.players[this.activePlayerIdx];
        if (!activePlayer) return;

        const isMe = this.isMyTurn();
        const turnPill = document.getElementById('turn-pill');
        if (turnPill) {
            turnPill.innerText = isMe ? 'Your Turn' : `${activePlayer.name}'s Turn`;
            turnPill.style.color = this.getReadableTeamColor(activePlayer.color);
        }

        this.updateDiceState();
        this.updateTurnTimerUI();
        this.renderPlayerStatusPanel();
    }

    updateDiceState() {
        const diceWrap = document.getElementById('diceWrap');
        const diceContainer = document.getElementById('diceContainer');
        const dicePrompt = document.getElementById('dicePrompt');
        if (!diceWrap) return;

        const isMe = this.isMyTurn();
        const activePlayer = this.players[this.activePlayerIdx];

        if (this.gameActive && isMe) {
            // My Turn -> Dice stays 100% bright until my turn ends
            diceWrap.classList.remove('dull', 'dice-disabled');
            if (diceContainer) diceContainer.classList.remove('dull');

            const canRoll = !this.isRolling && !this.isMoving && this.diceVal === 0;
            diceWrap.classList.toggle('dice-locked', !canRoll);

            if (dicePrompt) {
                dicePrompt.classList.remove('dull');
                if (this.isMoving) {
                    dicePrompt.innerText = 'Moving';
                    dicePrompt.className = 'dice-prompt moving';
                } else if (this.isRolling) {
                    dicePrompt.innerText = 'Rolling';
                    dicePrompt.className = 'dice-prompt rolling';
                } else if (this.diceVal > 0) {
                    dicePrompt.innerText = 'Select Token';
                    dicePrompt.className = 'dice-prompt select-pawn';
                } else {
                    dicePrompt.innerText = 'Roll Dice';
                    dicePrompt.className = 'dice-prompt ready';
                }
            }
        } else {
            // Opponents moving or waiting -> Dice looks dull
            diceWrap.classList.add('dull', 'dice-disabled');
            diceWrap.classList.remove('dice-locked');
            if (diceContainer) diceContainer.classList.add('dull');

            if (dicePrompt) {
                dicePrompt.className = 'dice-prompt dull';
                dicePrompt.innerText = activePlayer ? `${activePlayer.name}'s Turn` : 'Waiting';
            }
        }
    }

    updateTurnTimerUI() {
        const circle = document.getElementById('timerBar');
        if (circle) {
            const pct = (this.turnTimeRemaining / this.turnDuration) * 100;
            circle.style.strokeDashoffset = 100 - pct;
            if (this.turnTimeRemaining <= 5) {
                circle.style.stroke = '#D94343';
            } else if (this.turnTimeRemaining <= 10) {
                circle.style.stroke = '#D9A441';
            } else {
                circle.style.stroke = '#34A853';
            }
        }
    }

    renderPlayerStatusPanel() {
        const panel = document.getElementById('player-list-ui');
        if (!panel) return;

        panel.innerHTML = this.players.map((p, idx) => {
            const isActive = (idx === this.activePlayerIdx);
            const teamDotCol = this.renderer.colors[p.color];
            const teamTextCol = this.getReadableTeamColor(p.color);
            const finishedPieces = p.pieces.filter(pc => pc.finished).length;

            const pipsHtml = Array.from({ length: this.winTarget }, (_, i) => {
                const done = i < finishedPieces;
                return `<span class="token-pip ${done ? 'done' : ''}" style="${done ? `background: ${teamDotCol};` : ''}"></span>`;
            }).join('');

            return `
                <div class="player-status-card ${isActive ? 'active' : ''}">
                    <span class="player-color-dot" style="background: ${teamDotCol};"></span>
                    <div class="player-info">
                        <div class="player-name" style="color: ${teamTextCol}">${p.name}</div>
                        <div class="player-meta-row">
                            <div class="token-pips">${pipsHtml}</div>
                            <div class="player-stats">${finishedPieces}/${this.winTarget}</div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    isMyTurn() {
        const activePlayer = this.players[this.activePlayerIdx];
        if (!activePlayer) return false;
        if (this.network.mode !== 'ONLINE') return !activePlayer.isBot;
        return activePlayer.peerId === this.network.myPeerId;
    }

    rollDice() {
        if (!this.gameActive || this.isRolling || this.isMoving || this.diceVal > 0) return;
        const activePlayer = this.players[this.activePlayerIdx];
        if (!activePlayer) return;

        if (!this.isMyTurn() && !(activePlayer.isBot && (this.network.isHost || this.network.mode !== 'ONLINE'))) return;

        const val = Math.floor(Math.random() * 6) + 1;

        if (this.network.mode === 'ONLINE') {
            this.network.broadcast({ type: 'SYNC_ROLL', val });
        }

        this.applyDiceRoll(val);
    }

    applyDiceRoll(val) {
        this.isRolling = true;
        this.updateDiceState();
        this.sound.playRoll();

        const wrap = document.getElementById('diceWrap');
        const cube = document.getElementById('cubeDice');

        const targetRots = {
            1: { rx: 0, ry: 0 },
            2: { rx: 0, ry: -90 },
            3: { rx: 0, ry: -180 },
            4: { rx: 0, ry: 90 },
            5: { rx: -90, ry: 0 },
            6: { rx: 90, ry: 0 }
        };

        const target = targetRots[val] || { rx: 0, ry: 0 };
        const spinsX = (Math.floor(Math.random() * 2) + 2) * 360;
        const spinsY = (Math.floor(Math.random() * 2) + 2) * 360;
        this.diceRotX = (Math.round(this.diceRotX / 360) * 360) + spinsX + target.rx;
        this.diceRotY = (Math.round(this.diceRotY / 360) * 360) + spinsY + target.ry;

        if (wrap) wrap.classList.add('dice-throwing');
        if (cube) {
            cube.style.transition = 'transform 0.75s cubic-bezier(0.2, 0.9, 0.3, 1.1)';
            cube.style.transform = `translateZ(calc(var(--dice-half) * -1)) rotateX(${this.diceRotX}deg) rotateY(${this.diceRotY}deg)`;
        }

        setTimeout(() => {
            if (wrap) wrap.classList.remove('dice-throwing');
            this.sound.playDiceLand();
            this.diceVal = val;
            this.isRolling = false;
            this.updateDiceState();

            if (val === 6) {
                this.sound.playSix();
                this.consecutiveSixes++;
            } else {
                this.consecutiveSixes = 0;
            }

            if (this.consecutiveSixes === 3) {
                this.showMessage('Three consecutive sixes. Turn forfeited.', '#E04F4F');
                this.consecutiveSixes = 0;
                setTimeout(() => this.passTurn(), 1200);
                return;
            }

            this.evaluatePostRoll();
        }, 750);
    }

    evaluatePostRoll() {
        const player = this.players[this.activePlayerIdx];
        const movable = player.pieces.filter(pc => !pc.finished && (
            (pc.p === -1 && this.diceVal === 6) ||
            (pc.p >= 0 && pc.p + this.diceVal <= 56)
        ));

        if (movable.length === 0) {
            this.showMessage('No valid moves', 'rgba(250, 246, 238, 0.85)');
            setTimeout(() => this.passTurn(), 1000);
            return;
        }

        if (movable.length === 1 && this.isMyTurn()) {
            setTimeout(() => {
                this.selectPiece(this.activePlayerIdx, player.pieces.indexOf(movable[0]));
            }, 300);
            return;
        }

        if (player.isBot && (this.network.isHost || this.network.mode !== 'ONLINE')) {
            const bestPieceIdx = this.bot.pickBestMove(player, this.diceVal, this.players, this.winTarget);
            if (bestPieceIdx !== null) {
                setTimeout(() => {
                    this.selectPiece(this.activePlayerIdx, bestPieceIdx);
                }, 600);
            }
        }
    }

    selectPiece(playerIdx, pieceIdx) {
        if (!this.gameActive || this.isMoving || this.isRolling || this.diceVal === 0) return;
        if (playerIdx !== this.activePlayerIdx) return;

        const player = this.players[playerIdx];
        const piece = player.pieces[pieceIdx];

        if (piece.finished) return;
        if (piece.p === -1 && this.diceVal !== 6) return;
        if (piece.p >= 0 && piece.p + this.diceVal > 56) return;

        if (this.network.mode === 'ONLINE') {
            this.network.broadcast({
                type: 'SYNC_MOVE',
                plIdx: playerIdx,
                pcIdx: pieceIdx,
                val: this.diceVal
            });
        }

        this.executeMove(playerIdx, pieceIdx, this.diceVal);
    }

    async executeMove(playerIdx, pieceIdx, val) {
        this.isMoving = true;
        this.updateDiceState();
        clearInterval(this.turnInterval);

        const player = this.players[playerIdx];
        const piece = player.pieces[pieceIdx];
        const startPos = piece.p;
        const totalSteps = startPos === -1 ? 1 : val;

        const hopDuration = this.fastMode ? 75 : 135;

        for (let i = 1; i <= totalSteps; i++) {
            piece.p = (startPos === -1) ? 0 : piece.p + 1;
            this.sound.playStep(piece.p);

            const hopStart = Date.now();
            while (Date.now() - hopStart < hopDuration) {
                const progress = (Date.now() - hopStart) / hopDuration;
                piece.jumpAlt = Math.sin(progress * Math.PI) * 30;
                piece.squash = progress > 0.85 ? 0.86 : 1.09;
                await new Promise(r => requestAnimationFrame(r));
            }

            piece.jumpAlt = 0;
            piece.squash = 1;
        }

        const captured = this.checkCapture(player, piece);
        let bonusRoll = (val === 6 || captured);

        if (piece.p === 56) {
            piece.finished = true;
            this.sound.playHome();
            this.showMessage('Token reached home', this.getReadableTeamColor(player.color));
            bonusRoll = true;
            const won = this.checkGameWin();
            if (won) return;
        }

        this.isMoving = false;
        this.updateDiceState();

        if (bonusRoll && this.gameActive) {
            this.showMessage('Bonus roll', this.getReadableTeamColor(player.color));
            this.diceVal = 0;
            this.updateTurnUI();
            this.startTurn();
        } else {
            this.passTurn();
        }
    }

    checkCapture(mover, piece) {
        if (piece.p < 0 || piece.p > 50 || this.renderer.STARS.includes(piece.p)) return false;

        const moverGlobal = (piece.p + this.renderer.COLOR_OFFSETS[mover.color]) % 52;
        let captured = false;

        this.players.forEach(op => {
            if (op.color === mover.color) return;
            op.pieces.forEach(opPiece => {
                if (!opPiece.finished && opPiece.p >= 0 && opPiece.p <= 50) {
                    const opGlobal = (opPiece.p + this.renderer.COLOR_OFFSETS[op.color]) % 52;
                    if (opGlobal === moverGlobal) {
                        opPiece.p = -1;
                        captured = true;
                        this.sound.playCapture();
                        this.renderer.spawnCaptureBurst(opPiece.x, opPiece.y, this.renderer.colors[op.color]);
                        this.showMessage(`Captured ${op.name}`, this.getReadableTeamColor(mover.color));
                    }
                }
            });
        });

        return captured;
    }

    handleTurnTimeout() {
        if (!this.gameActive) return;
        const player = this.players[this.activePlayerIdx];

        if (this.network.isHost || this.isMyTurn() || this.network.mode !== 'ONLINE') {
            if (this.diceVal === 0) {
                this.rollDice();
            } else {
                const bestIdx = this.bot.pickBestMove(player, this.diceVal, this.players, this.winTarget);
                if (bestIdx !== null) {
                    this.selectPiece(this.activePlayerIdx, bestIdx);
                } else {
                    this.passTurn();
                }
            }
        }
    }

    passTurn() {
        if (!this.gameActive) return;
        this.consecutiveSixes = 0;
        this.activePlayerIdx = (this.activePlayerIdx + 1) % this.players.length;

        if (this.network.isHost && this.network.mode === 'ONLINE') {
            this.network.broadcast({
                type: 'SYNC_TURN',
                activePlayerIdx: this.activePlayerIdx
            });
        }

        this.startTurn();
    }

    checkGameWin() {
        const rankings = this.players.map(p => {
            const finishedCount = p.pieces.filter(pc => pc.finished).length;
            return {
                name: p.name,
                color: p.color,
                finished: finishedCount,
                pct: Math.round((finishedCount / this.winTarget) * 100)
            };
        }).sort((a, b) => b.finished - a.finished);

        if (rankings[0].finished >= this.winTarget) {
            this.gameActive = false;
            clearInterval(this.turnInterval);
            this.renderPlayerStatusPanel();
            this.sound.playVictory();
            this.renderer.spawnVictoryConfetti();

            document.getElementById('win-status-text').innerText = `${rankings[0].name} Wins`;
            document.getElementById('leaderboard').innerHTML = rankings.map((r, i) => `
                <div class="leaderboard-row" style="animation-delay:${i * 0.15}s">
                    <div class="leaderboard-card">
                        <div class="leaderboard-left">
                            <span class="leaderboard-rank">#${i + 1}</span>
                            <span class="leaderboard-dot" style="background:${this.renderer.colors[r.color]}"></span>
                            <span class="leaderboard-name" style="color:${this.getReadableTeamColor(r.color)}">${r.name}</span>
                        </div>
                        <span class="leaderboard-pct">${r.pct}%</span>
                    </div>
                </div>
            `).join('');

            document.getElementById('win-overlay').style.display = 'flex';
            return true;
        }
        return false;
    }

    showMessage(text, color = '#FAF6EE') {
        const el = document.getElementById('msg-overlay');
        if (!el) return;
        el.innerText = text;
        el.style.color = color;
        el.classList.remove('pop-toast');
        void el.offsetWidth;
        el.classList.add('pop-toast');
    }

    runLoop() {
        if (this.loopRunning) return;
        this.loopRunning = true;

        const loop = () => {
            const hasFX = this.renderer.particles.length > 0 || this.renderer.confetti.length > 0;
            if (!this.gameActive && !hasFX) {
                this.loopRunning = false;
                return;
            }

            this.renderer.drawBoard();
            if (this.gameActive) {
                const activePlayer = this.players[this.activePlayerIdx];
                if (activePlayer) {
                    this.renderer.drawActiveYardHighlight(activePlayer.color);
                }
            }
            this.renderer.drawPawns(
                this.players,
                this.activePlayerIdx,
                this.diceVal,
                this.isMyTurn()
            );
            this.renderer.updateAndRenderFX();
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }
}

window.LudoGame = LudoGame;
