// Advanced Multi-Tier Ludo AI Engine (EASY, SMART, MASTER)

class LudoBot {
    constructor() {
        this.difficulty = 'SMART'; // 'EASY' | 'SMART' | 'MASTER'
        this.STARS = [0, 8, 13, 21, 26, 34, 39, 47];
        this.COLOR_OFFSETS = { RED: 0, GREEN: 13, YELLOW: 26, BLUE: 39 };
    }

    setDifficulty(diff) {
        if (['EASY', 'SMART', 'MASTER'].includes(diff)) {
            this.difficulty = diff;
        }
    }

    toGlobal(color, pos) {
        if (pos < 0 || pos > 50) return -1;
        return (pos + this.COLOR_OFFSETS[color]) % 52;
    }

    evaluatePiece(player, piece, dice, allPlayers, winTarget = 4) {
        let score = 0;
        const currentPos = piece.p;

        // If Easy, introduce noise/randomness
        if (this.difficulty === 'EASY') {
            return Math.random() * 100;
        }

        // Rule 1: Out of Yard
        if (currentPos === -1) {
            if (dice === 6) {
                const activePieces = player.pieces.filter(p => p.p >= 0 && !p.finished).length;
                score += (activePieces === 0 ? 110 : 70);

                // Check capture immediately upon deployment
                const startGlobal = this.COLOR_OFFSETS[player.color];
                for (const op of allPlayers) {
                    if (op.color === player.color) continue;
                    for (const opPiece of op.pieces) {
                        if (!opPiece.finished && opPiece.p >= 0 && opPiece.p <= 50) {
                            if (this.toGlobal(op.color, opPiece.p) === startGlobal) {
                                score += 160;
                            }
                        }
                    }
                }
            }
            return score;
        }

        const targetPos = currentPos + dice;
        if (targetPos > 56) return -999; // Illegal move

        // Rule 2: Reaching Home Goal
        if (targetPos === 56) {
            score += (winTarget === 1 ? 500 : 200); // Massive boost if Quick Mode (1 to win)
            return score;
        }

        // Rule 3: Entering Home Corridor (Safe from all captures)
        if (targetPos >= 51 && currentPos < 51) {
            score += 90;
        }

        const targetGlobal = this.toGlobal(player.color, targetPos);
        const currentGlobal = this.toGlobal(player.color, currentPos);

        // Rule 4: Capturing an opponent
        if (targetPos <= 50 && !this.STARS.includes(targetPos)) {
            for (const op of allPlayers) {
                if (op.color === player.color) continue;
                for (const opPiece of op.pieces) {
                    if (!opPiece.finished && opPiece.p >= 0 && opPiece.p <= 50) {
                        const opGlobal = this.toGlobal(op.color, opPiece.p);
                        if (opGlobal === targetGlobal) {
                            score += (this.difficulty === 'MASTER' ? 220 : 170);
                        }
                    }
                }
            }
        }

        // Rule 5: Reaching a Safe Star
        if (targetPos <= 50 && this.STARS.includes(targetPos)) {
            score += 65;
        }

        // Rule 6: Escaping danger from behind
        let isCurrentlyInDanger = false;
        if (currentPos <= 50 && !this.STARS.includes(currentPos)) {
            for (const op of allPlayers) {
                if (op.color === player.color) continue;
                for (const opPiece of op.pieces) {
                    if (!opPiece.finished && opPiece.p >= 0 && opPiece.p <= 50) {
                        const opGlobal = this.toGlobal(op.color, opPiece.p);
                        const distance = (currentGlobal - opGlobal + 52) % 52;
                        if (distance >= 1 && distance <= 6) {
                            isCurrentlyInDanger = true;
                            break;
                        }
                    }
                }
                if (isCurrentlyInDanger) break;
            }
        }

        if (isCurrentlyInDanger) {
            score += (this.difficulty === 'MASTER' ? 120 : 80);
        }

        // Rule 7: Danger at Target Position
        if (targetPos <= 50 && !this.STARS.includes(targetPos)) {
            for (const op of allPlayers) {
                if (op.color === player.color) continue;
                for (const opPiece of op.pieces) {
                    if (!opPiece.finished && opPiece.p >= 0 && opPiece.p <= 50) {
                        const opGlobal = this.toGlobal(op.color, opPiece.p);
                        const distToTarget = (targetGlobal - opGlobal + 52) % 52;
                        if (distToTarget >= 1 && distToTarget <= 6) {
                            score -= (this.difficulty === 'MASTER' ? 70 : 45);
                        }
                    }
                }
            }
        }

        // Rule 8: Distance progress towards victory
        score += Math.floor(targetPos * 1.2);

        return score;
    }

    pickBestMove(player, dice, allPlayers, winTarget = 4) {
        const movable = player.pieces
            .map((pc, idx) => ({ pc, idx }))
            .filter(({ pc }) => {
                if (pc.finished) return false;
                if (pc.p === -1) return dice === 6;
                return pc.p + dice <= 56;
            });

        if (movable.length === 0) return null;
        if (movable.length === 1) return movable[0].idx;

        let bestScore = -Infinity;
        let bestIndex = movable[0].idx;

        for (const item of movable) {
            const score = this.evaluatePiece(player, item.pc, dice, allPlayers, winTarget);
            if (score > bestScore) {
                bestScore = score;
                bestIndex = item.idx;
            }
        }

        return bestIndex;
    }
}

window.ludoBot = new LudoBot();
