// Luxury Physical Board Canvas Renderer for Ludoverse
// Framed Hardwood Board, Offscreen Cache, Precision Vector Geometry & Classic Turned Pawns

class LudoRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.virtualSize = 1200;
        this.framePad = 48;
        this.S = (this.virtualSize - 2 * this.framePad) / 15; // 73.6px per grid cell
        this.theme = 'classic';

        // Offscreen static board cache
        this.boardCacheCanvas = document.createElement('canvas');
        this.boardCacheValid = false;

        // 3 Luxury Classic Tabletop Themes (Zero neon, zero harsh primaries)
        this.THEMES = {
            classic: {
                bg: '#1A110B',
                frameOuter: '#4A2B18',
                frameMid: '#633B22',
                frameInner: '#361E10',
                grain: 'rgba(22, 10, 4, 0.24)',
                brassLight: '#F3D27A',
                brassMid: '#C8983E',
                brassDark: '#7C581B',
                boardBg: '#FAF6EE',
                path: '#FCF9F2',
                pathAlt: '#F5EFE3',
                pathBorder: '#CFC6B8',
                safe: '#F6E8C8',
                safeBorder: '#D2BC8E',
                safeStar: '#B87D1E',
                yardInner: '#FCF8F0',
                yardBorder: '#3B281D',
                RED: '#C62828',
                RED_DARK: '#8E1919',
                RED_LIGHT: '#E04F4F',
                GREEN: '#26732B',
                GREEN_DARK: '#174D1A',
                GREEN_LIGHT: '#47944D',
                YELLOW: '#E5A919',
                YELLOW_DARK: '#AE7B08',
                YELLOW_LIGHT: '#F4C94E',
                BLUE: '#1B65B8',
                BLUE_DARK: '#104480',
                BLUE_LIGHT: '#448AE0'
            },
            royalWood: {
                bg: '#120C08',
                frameOuter: '#2E1B10',
                frameMid: '#432818',
                frameInner: '#1E1109',
                grain: 'rgba(12, 6, 3, 0.3)',
                brassLight: '#ECC76D',
                brassMid: '#B98A32',
                brassDark: '#6A4B14',
                boardBg: '#F4ECDC',
                path: '#F9F3E6',
                pathAlt: '#EFE6D5',
                pathBorder: '#C7BDB0',
                safe: '#EEDAB3',
                safeBorder: '#C7AA77',
                safeStar: '#9E6514',
                yardInner: '#F9F3E7',
                yardBorder: '#2D1D14',
                RED: '#B02323',
                RED_DARK: '#7A1515',
                RED_LIGHT: '#CE4747',
                GREEN: '#1D5E22',
                GREEN_DARK: '#113E15',
                GREEN_LIGHT: '#3A803F',
                YELLOW: '#D69712',
                YELLOW_DARK: '#9C6B05',
                YELLOW_LIGHT: '#EAB844',
                BLUE: '#155299',
                BLUE_DARK: '#0B3569',
                BLUE_LIGHT: '#3675BD'
            },
            emeraldParlor: {
                bg: '#0B1D16',
                frameOuter: '#14382B',
                frameMid: '#1F523F',
                frameInner: '#0C251C',
                grain: 'rgba(6, 22, 16, 0.28)',
                brassLight: '#F4D582',
                brassMid: '#CAA045',
                brassDark: '#7C5B1D',
                boardBg: '#FAF8F2',
                path: '#FCFBF7',
                pathAlt: '#F2EFE6',
                pathBorder: '#C8C5BA',
                safe: '#E7EFE6',
                safeBorder: '#B1C7B0',
                safeStar: '#9A6F1C',
                yardInner: '#FCFBF7',
                yardBorder: '#1B3027',
                RED: '#B8292F',
                RED_DARK: '#82191E',
                RED_LIGHT: '#D44D52',
                GREEN: '#1F6E43',
                GREEN_DARK: '#12492B',
                GREEN_LIGHT: '#3C9162',
                YELLOW: '#DDA31A',
                YELLOW_DARK: '#A37408',
                YELLOW_LIGHT: '#EEC24D',
                BLUE: '#1C5B9E',
                BLUE_DARK: '#113C6B',
                BLUE_LIGHT: '#4280C2'
            }
        };

        // Standard 52-step clockwise perimeter path coordinates [col, row]
        this.PATH = [
            [6,13],[6,12],[6,11],[6,10],[6,9],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8],[0,7],
            [0,6],[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],
            [7,0],[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[9,6],[10,6],[11,6],[12,6],[13,6],[14,6],[14,7],
            [14,8],[13,8],[12,8],[11,8],[10,8],[9,8],[8,9],[8,10],[8,11],[8,12],[8,13],[8,14],[7,14],[6,14]
        ];

        this.STARS = [0, 8, 13, 21, 26, 34, 39, 47];
        this.COLOR_OFFSETS = { RED: 0, GREEN: 13, YELLOW: 26, BLUE: 39 };

        // Home bases [col, row]
        this.BASES = {
            GREEN: [0, 0],
            YELLOW: [9, 0],
            BLUE: [9, 9],
            RED: [0, 9]
        };

        // Home run corridors [startCol, startRow, deltaCol, deltaRow]
        this.HOME_RUNS = {
            RED: [7, 13, 0, -1],
            GREEN: [1, 7, 1, 0],
            YELLOW: [7, 1, 0, 1],
            BLUE: [13, 7, -1, 0]
        };

        // Corridor-entrance outer perimeter indices & vector arrow direction
        this.CORRIDOR_ENTRIES = {
            50: { team: 'RED', dx: 0, dy: -1 },
            11: { team: 'GREEN', dx: 1, dy: 0 },
            24: { team: 'YELLOW', dx: 0, dy: 1 },
            37: { team: 'BLUE', dx: -1, dy: 0 }
        };

        this.particles = [];
        this.confetti = [];
        this.hoverPiece = null;

        this.setupHiDPI();
    }

    setupHiDPI() {
        const updateDpr = () => {
            this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
            this.canvas.width = Math.round(this.virtualSize * this.dpr);
            this.canvas.height = Math.round(this.virtualSize * this.dpr);
            this.invalidateBoardCache();
        };
        updateDpr();
        window.addEventListener('resize', updateDpr);
    }

    invalidateBoardCache() {
        this.boardCacheValid = false;
    }

    setTheme(themeName) {
        if (this.THEMES[themeName]) {
            this.theme = themeName;
            this.invalidateBoardCache();
        }
    }

    get colors() {
        return this.THEMES[this.theme] || this.THEMES.classic;
    }

    // Convert grid column/row into canvas virtual pixel coordinate
    gx(col) {
        return this.framePad + col * this.S;
    }

    gy(row) {
        return this.framePad + row * this.S;
    }

    // Convert piece progress into [x, y] virtual coordinates
    getPieceTargetCoords(color, progress, pieceIndex) {
        const S = this.S;
        if (progress === -1) {
            const b = this.BASES[color];
            const yardOffsets = [
                [2.05, 2.05], [3.95, 2.05],
                [2.05, 3.95], [3.95, 3.95]
            ];
            const [ox, oy] = yardOffsets[pieceIndex] || yardOffsets[0];
            return { x: this.gx(b[0] + ox), y: this.gy(b[1] + oy) };
        } else if (progress <= 50) {
            const globalIdx = (progress + this.COLOR_OFFSETS[color]) % 52;
            const [c, r] = this.PATH[globalIdx];
            return { x: this.gx(c + 0.5), y: this.gy(r + 0.5) };
        } else if (progress < 56) {
            const lane = progress - 51;
            const [sc, sr, dc, dr] = this.HOME_RUNS[color];
            return { x: this.gx(sc + dc * lane + 0.5), y: this.gy(sr + dr * lane + 0.5) };
        } else {
            // Distribute finished pieces neatly inside their matching home triangle
            const slot = pieceIndex % 4;
            const triangleSlots = {
                RED: [
                    [7.16, 8.62], [7.84, 8.62],
                    [7.32, 8.20], [7.68, 8.20]
                ],
                GREEN: [
                    [6.38, 7.16], [6.38, 7.84],
                    [6.80, 7.32], [6.80, 7.68]
                ],
                YELLOW: [
                    [7.16, 6.38], [7.84, 6.38],
                    [7.32, 6.80], [7.68, 6.80]
                ],
                BLUE: [
                    [8.62, 7.16], [8.62, 7.84],
                    [8.20, 7.32], [8.20, 7.68]
                ]
            };
            const [col, row] = (triangleSlots[color] && triangleSlots[color][slot]) || [7.5, 7.5];
            return { x: this.gx(col), y: this.gy(row) };
        }
    }

    ensureBoardCache() {
        const targetW = Math.round(this.virtualSize * this.dpr);
        const targetH = Math.round(this.virtualSize * this.dpr);

        if (
            this.boardCacheValid &&
            this.boardCacheCanvas.width === targetW &&
            this.boardCacheCanvas.height === targetH
        ) {
            return;
        }

        this.boardCacheCanvas.width = targetW;
        this.boardCacheCanvas.height = targetH;

        const ctx = this.boardCacheCanvas.getContext('2d');
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.renderStaticBoard(ctx);
        this.boardCacheValid = true;
    }

    renderStaticBoard(ctx) {
        const S = this.S;
        const P = this.framePad;
        const boardSpan = 15 * S;
        const c = this.colors;

        // 1. Physical Hardwood / Baize Outer Frame
        const frameGrad = ctx.createLinearGradient(0, 0, this.virtualSize, this.virtualSize);
        frameGrad.addColorStop(0, c.frameMid);
        frameGrad.addColorStop(0.5, c.frameOuter);
        frameGrad.addColorStop(1, c.frameInner);
        ctx.fillStyle = frameGrad;
        ctx.fillRect(0, 0, this.virtualSize, this.virtualSize);

        // Subtle organic wood-grain texture across the frame
        ctx.save();
        ctx.strokeStyle = c.grain;
        ctx.lineWidth = 2;
        for (let y = 8; y < this.virtualSize; y += 14) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.bezierCurveTo(
                this.virtualSize * 0.33, y + Math.sin(y * 0.04) * 5,
                this.virtualSize * 0.66, y - Math.cos(y * 0.03) * 5,
                this.virtualSize, y
            );
            ctx.stroke();
        }
        ctx.restore();

        // Outer beveled brass inlay trim
        const brassGrad = ctx.createLinearGradient(16, 16, this.virtualSize - 16, this.virtualSize - 16);
        brassGrad.addColorStop(0, c.brassLight);
        brassGrad.addColorStop(0.5, c.brassMid);
        brassGrad.addColorStop(1, c.brassDark);
        ctx.strokeStyle = brassGrad;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(18, 18, this.virtualSize - 36, this.virtualSize - 36, 26);
        ctx.stroke();

        // Corner brass rivets
        const rivetOffset = 30;
        const rivets = [
            [rivetOffset, rivetOffset],
            [this.virtualSize - rivetOffset, rivetOffset],
            [rivetOffset, this.virtualSize - rivetOffset],
            [this.virtualSize - rivetOffset, this.virtualSize - rivetOffset]
        ];
        rivets.forEach(([rx, ry]) => {
            ctx.beginPath();
            ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
            const rGrad = ctx.createRadialGradient(rx - 1.5, ry - 1.5, 1, rx, ry, 5.5);
            rGrad.addColorStop(0, '#FFF5D6');
            rGrad.addColorStop(0.5, c.brassMid);
            rGrad.addColorStop(1, c.brassDark);
            ctx.fillStyle = rGrad;
            ctx.fill();
        });

        // Inner frame shadow onto the playing board
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = c.boardBg;
        ctx.beginPath();
        ctx.roundRect(P - 4, P - 4, boardSpan + 8, boardSpan + 8, 14);
        ctx.fill();
        ctx.restore();

        // Clip crisp interior board surface
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(P, P, boardSpan, boardSpan, 10);
        ctx.clip();

        ctx.fillStyle = c.boardBg;
        ctx.fillRect(P, P, boardSpan, boardSpan);

        // 2. Draw 52 Perimeter Path Squares
        this.PATH.forEach(([col, row], idx) => {
            const x = this.gx(col);
            const y = this.gy(row);
            const isStar = this.STARS.includes(idx);

            let startColor = null;
            Object.entries(this.COLOR_OFFSETS).forEach(([team, off]) => {
                if (off === idx) startColor = team;
            });

            if (startColor) {
                const startGrad = ctx.createLinearGradient(x, y, x + S, y + S);
                startGrad.addColorStop(0, c[startColor + '_LIGHT']);
                startGrad.addColorStop(0.55, c[startColor]);
                startGrad.addColorStop(1, c[startColor + '_DARK']);
                ctx.fillStyle = startGrad;
            } else if (isStar) {
                ctx.fillStyle = c.safe;
            } else {
                ctx.fillStyle = (idx % 2 === 0) ? c.path : c.pathAlt;
            }
            ctx.fillRect(x, y, S, S);

            // Subtle inner tile top highlight
            if (!startColor) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.fillRect(x + 1, y + 1, S - 2, 2);
            }

            // Crisp warm grid hairline
            ctx.strokeStyle = isStar && !startColor ? c.safeBorder : c.pathBorder;
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x, y, S, S);

            // Safe stars (embossed vector star; NO overlapping arrow)
            if (isStar) {
                this.drawClassicStar(
                    ctx,
                    x + S / 2,
                    y + S / 2,
                    startColor ? '#FAF6EE' : c.safeStar,
                    startColor ? 'rgba(0,0,0,0.28)' : 'rgba(120, 75, 10, 0.28)'
                );
            }

            // Corridor-entrance outer directional arrows (vector only)
            const entry = this.CORRIDOR_ENTRIES[idx];
            if (entry) {
                this.drawEntryArrow(ctx, x + S / 2, y + S / 2, entry.dx, entry.dy, c[entry.team]);
            }
        });

        // 3. Draw 4 Home Run Corridors
        Object.entries(this.HOME_RUNS).forEach(([team, [sc, sr, dc, dr]]) => {
            for (let i = 0; i < 5; i++) {
                const tx = this.gx(sc + dc * i);
                const ty = this.gy(sr + dr * i);

                const tileGrad = ctx.createLinearGradient(tx, ty, tx + S, ty + S);
                tileGrad.addColorStop(0, c[team + '_LIGHT']);
                tileGrad.addColorStop(0.6, c[team]);
                tileGrad.addColorStop(1, c[team + '_DARK']);
                ctx.fillStyle = tileGrad;
                ctx.fillRect(tx, ty, S, S);

                ctx.strokeStyle = 'rgba(24, 15, 10, 0.25)';
                ctx.lineWidth = 1.6;
                ctx.strokeRect(tx, ty, S, S);

                this.drawChevron(ctx, tx + S / 2, ty + S / 2, dc, dr, 'rgba(255, 250, 240, 0.88)');
            }
        });

        // 4. Draw 4 Luxury Corner Home Yards
        Object.entries(this.BASES).forEach(([colorName, [bx, by]]) => {
            const x = this.gx(bx);
            const y = this.gy(by);
            const size = 6 * S;

            // Rich satin corner base gradient
            const yardGrad = ctx.createLinearGradient(x, y, x + size, y + size);
            yardGrad.addColorStop(0, c[colorName + '_LIGHT']);
            yardGrad.addColorStop(0.5, c[colorName]);
            yardGrad.addColorStop(1, c[colorName + '_DARK']);
            ctx.fillStyle = yardGrad;
            ctx.fillRect(x, y, size, size);

            // Subtle corner border
            ctx.strokeStyle = c.yardBorder;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(x, y, size, size);

            // Double-framed ivory courtyard card
            const pad = 0.88 * S;
            const innerSize = 4.24 * S;

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
            ctx.shadowBlur = 12;
            ctx.shadowOffsetY = 3;
            ctx.fillStyle = c.yardInner;
            ctx.beginPath();
            ctx.roundRect(x + pad, y + pad, innerSize, innerSize, 22);
            ctx.fill();
            ctx.restore();

            ctx.strokeStyle = 'rgba(40, 26, 18, 0.22)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x + pad, y + pad, innerSize, innerSize, 22);
            ctx.stroke();

            // Delicate inner hairline
            ctx.strokeStyle = c[colorName];
            ctx.globalAlpha = 0.22;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(x + pad + 9, y + pad + 9, innerSize - 18, innerSize - 18, 16);
            ctx.stroke();
            ctx.globalAlpha = 1;

            // 4 Sculpted Recessed Circular Token Wells
            const docks = [
                [2.05, 2.05], [3.95, 2.05],
                [2.05, 3.95], [3.95, 3.95]
            ];
            docks.forEach(([dx, dy]) => {
                const cx = this.gx(bx + dx);
                const cy = this.gy(by + dy);
                const r = 27;

                // Outer subtle rim
                ctx.beginPath();
                ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(20, 12, 8, 0.08)';
                ctx.fill();

                // Main colored well with recessed radial depth
                const dockGrad = ctx.createRadialGradient(cx + 4, cy + 4, 2, cx, cy, r);
                dockGrad.addColorStop(0, c[colorName + '_DARK']);
                dockGrad.addColorStop(0.75, c[colorName]);
                dockGrad.addColorStop(1, c[colorName + '_LIGHT']);
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fillStyle = dockGrad;
                ctx.fill();

                ctx.strokeStyle = 'rgba(24, 15, 10, 0.35)';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                // Crisp inner ivory ring
                ctx.beginPath();
                ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 252, 245, 0.72)';
                ctx.lineWidth = 1.8;
                ctx.stroke();
            });
        });

        // 5. Draw Central Home Goal (Fixed orientation matching incoming corridors)
        const cx = this.gx(7.5);
        const cy = this.gy(7.5);
        const cLeft = this.gx(6);
        const cTop = this.gy(6);
        const cRight = this.gx(9);
        const cBottom = this.gy(9);

        const triangles = [
            { team: 'YELLOW', p1: [cLeft, cTop], p2: [cRight, cTop] },      // Top (Yellow corridor from top)
            { team: 'BLUE', p1: [cRight, cTop], p2: [cRight, cBottom] },   // Right (Blue corridor from right)
            { team: 'RED', p1: [cRight, cBottom], p2: [cLeft, cBottom] },  // Bottom (Red corridor from bottom)
            { team: 'GREEN', p1: [cLeft, cBottom], p2: [cLeft, cTop] }     // Left (Green corridor from left)
        ];

        triangles.forEach(({ team, p1, p2 }) => {
            const midX = (p1[0] + p2[0]) / 2;
            const midY = (p1[1] + p2[1]) / 2;
            const triGrad = ctx.createLinearGradient(midX, midY, cx, cy);
            triGrad.addColorStop(0, c[team + '_LIGHT']);
            triGrad.addColorStop(0.55, c[team]);
            triGrad.addColorStop(1, c[team + '_DARK']);

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.closePath();
            ctx.fillStyle = triGrad;
            ctx.fill();

            ctx.strokeStyle = 'rgba(24, 15, 10, 0.4)';
            ctx.lineWidth = 2;
            ctx.stroke();
        });

        // Center Square Frame
        ctx.strokeStyle = c.yardBorder;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cLeft, cTop, 3 * S, 3 * S);

        // Precision Vector Brass-and-Ivory Medallion Rosette at Center
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        const medGrad = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 24);
        medGrad.addColorStop(0, '#FFFDF7');
        medGrad.addColorStop(0.65, '#F5E7C4');
        medGrad.addColorStop(1, c.brassMid);
        ctx.fillStyle = medGrad;
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.strokeStyle = c.brassDark;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 8-point compass rosette inside center medallion
        ctx.save();
        ctx.beginPath();
        const pts = 8;
        const rOut = 14;
        const rIn = 5.5;
        for (let i = 0; i < pts * 2; i++) {
            const rad = i % 2 === 0 ? rOut : rIn;
            const ang = (i * Math.PI) / pts - Math.PI / 2;
            const px = cx + Math.cos(ang) * rad;
            const py = cy + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = c.brassDark;
        ctx.fill();
        ctx.restore();

        ctx.restore(); // End board interior clip

        // Crisp inner brass fillet around the playing surface
        ctx.strokeStyle = 'rgba(200, 152, 62, 0.48)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(P, P, boardSpan, boardSpan, 10);
        ctx.stroke();
    }

    drawBoard() {
        this.ensureBoardCache();
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this.boardCacheCanvas, 0, 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // Subtle pulsing warm gold sheen around the active player's corner yard
    drawActiveYardHighlight(activeColor) {
        if (!activeColor || !this.BASES[activeColor]) return;
        const [bx, by] = this.BASES[activeColor];
        const x = this.gx(bx);
        const y = this.gy(by);
        const size = 6 * this.S;
        const pulse = (Math.sin(Date.now() / 320) + 1) * 0.5;

        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = `rgba(243, 210, 122, ${0.42 + pulse * 0.45})`;
        ctx.lineWidth = 4 + pulse * 2;
        ctx.shadowColor = 'rgba(229, 185, 92, 0.55)';
        ctx.shadowBlur = 14 + pulse * 8;
        ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
        ctx.restore();
    }

    drawClassicStar(ctx, cx, cy, fillCol, strokeCol) {
        const spikes = 5;
        const outer = 16;
        const inner = 6.8;
        let rot = (Math.PI / 2) * 3;
        const step = Math.PI / spikes;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy - outer);
        for (let i = 0; i < spikes; i++) {
            ctx.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer);
            rot += step;
            ctx.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner);
            rot += step;
        }
        ctx.closePath();
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
    }

    // Refined vector entry arrow pointing from outer corridor entrance into colored home lane
    drawEntryArrow(ctx, cx, cy, dx, dy, color) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(dy, dx));

        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(1, -11);
        ctx.lineTo(1, -4.5);
        ctx.lineTo(-14, -4.5);
        ctx.lineTo(-14, 4.5);
        ctx.lineTo(1, 4.5);
        ctx.lineTo(1, 11);
        ctx.closePath();

        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 15, 10, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
    }

    drawChevron(ctx, cx, cy, dc, dr, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const size = 8.5;
        ctx.beginPath();
        if (dc > 0) {
            ctx.moveTo(cx - size / 2, cy - size);
            ctx.lineTo(cx + size / 2, cy);
            ctx.lineTo(cx - size / 2, cy + size);
        } else if (dc < 0) {
            ctx.moveTo(cx + size / 2, cy - size);
            ctx.lineTo(cx - size / 2, cy);
            ctx.lineTo(cx + size / 2, cy + size);
        } else if (dr > 0) {
            ctx.moveTo(cx - size, cy - size / 2);
            ctx.lineTo(cx, cy + size / 2);
            ctx.lineTo(cx + size, cy - size / 2);
        } else {
            ctx.moveTo(cx - size, cy + size / 2);
            ctx.lineTo(cx, cy - size / 2);
            ctx.lineTo(cx + size, cy + size / 2);
        }
        ctx.stroke();
        ctx.restore();
    }

    // Refined brass/team target reticle when hovering a movable piece
    drawTrajectory(color, startProgress, dice) {
        if (dice <= 0 || startProgress + dice > 56) return;
        const ctx = this.ctx;
        const c = this.colors[color];

        const targetProgress = startProgress === -1 ? 0 : startProgress + dice;
        const targetCoords = this.getPieceTargetCoords(color, targetProgress, 0);
        const pulse = (Math.sin(Date.now() / 180) + 1) * 0.5;

        ctx.save();
        ctx.beginPath();
        ctx.arc(targetCoords.x, targetCoords.y, 26 + pulse * 3, 0, Math.PI * 2);
        ctx.fillStyle = c + '24';
        ctx.fill();
        ctx.strokeStyle = '#E5B95C';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 5]);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(targetCoords.x, targetCoords.y, 11 + pulse * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = c + 'AA';
        ctx.fill();
        ctx.strokeStyle = '#FAF6EE';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
    }

    // Render classic turned tabletop pawns with stable symmetric stacking
    drawPawns(players, activePlayer, dice, isMyTurn) {
        const colors = this.colors;
        const stacks = {};

        if (this.hoverPiece && isMyTurn && dice > 0) {
            this.drawTrajectory(this.hoverPiece.color, this.hoverPiece.p, dice);
        }

        // Group pieces by physical tile so stacked tokens form neat formations
        players.forEach((pl, plIdx) => {
            const teamCol = colors[pl.color];
            const isTurn = (plIdx === activePlayer);

            pl.pieces.forEach((pc, pcIdx) => {
                const target = this.getPieceTargetCoords(pl.color, pc.p, pcIdx);
                let key;
                if (pc.p === -1) {
                    key = `yard-${pl.color}-${pcIdx}`;
                } else if (pc.p >= 56) {
                    key = `home-${pl.color}-${pcIdx}`;
                } else if (pc.p <= 50) {
                    const globalIdx = (pc.p + this.COLOR_OFFSETS[pl.color]) % 52;
                    key = `global-${globalIdx}`;
                } else {
                    key = `lane-${pl.color}-${pc.p}`;
                }

                if (!stacks[key]) stacks[key] = [];
                stacks[key].push({
                    piece: pc,
                    player: pl,
                    plIdx,
                    pcIdx,
                    teamCol,
                    tx: target.x,
                    ty: target.y,
                    isTurn
                });
            });
        });

        // Deterministic symmetric stack offsets (never dizzy orbiting)
        const getStackOffset = (idx, num) => {
            if (num <= 1) return [0, 0];
            if (num === 2) return idx === 0 ? [-12, 0] : [12, 0];
            if (num === 3) {
                return [
                    [0, -11],
                    [-12, 9],
                    [12, 9]
                ][idx] || [0, 0];
            }
            const grid = [
                [-12, -10], [12, -10],
                [-12, 10], [12, 10]
            ];
            return grid[idx % 4];
        };

        // Flatten and sort back-to-front by Y so lower tokens cleanly overlap upper ones
        const renderList = [];
        Object.values(stacks).forEach(stack => {
            const num = stack.length;
            stack.forEach((item, idx) => {
                const pc = item.piece;
                const [ox, oy] = (pc.p >= 0 && pc.p < 56) ? getStackOffset(idx, num) : [0, 0];

                if (pc.x === undefined || (pc.x === 0 && pc.y === 0)) pc.x = item.tx;
                if (pc.y === undefined || (pc.x === 0 && pc.y === 0)) pc.y = item.ty;
                pc.x += (item.tx + ox - pc.x) * 0.28;
                pc.y += (item.ty + oy - pc.y) * 0.28;

                let scale = 1;
                if (pc.p >= 56) scale = 0.72;
                else if (num > 1 && pc.p >= 0) scale = 0.84;

                renderList.push({ ...item, scale });
            });
        });

        renderList.sort((a, b) => {
            if (a.isTurn !== b.isTurn) return a.isTurn ? 1 : -1;
            return a.piece.y - b.piece.y;
        });

        const ctx = this.ctx;
        const now = Date.now();

        renderList.forEach(item => {
            const pc = item.piece;
            const canMove = item.isTurn && !pc.finished && dice > 0 && (
                (pc.p === -1 && dice === 6) ||
                (pc.p >= 0 && pc.p + dice <= 56)
            );

            const floatCue = (canMove && isMyTurn && !pc.jumpAlt)
                ? (Math.sin(now / 240) + 1) * 1.4
                : 0;
            const jumpAlt = (pc.jumpAlt || 0) + floatCue;
            const renderY = pc.y - jumpAlt;

            // 1. Soft Multi-layer Contact Shadow
            const shadowScale = Math.max(0.55, 1 - (jumpAlt / 65)) * item.scale;
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(pc.x, pc.y + 12 * item.scale, 21 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(14, 8, 4, ${0.28 * shadowScale})`;
            ctx.fill();

            ctx.beginPath();
            ctx.ellipse(pc.x, pc.y + 11 * item.scale, 15 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(10, 5, 2, ${0.32 * shadowScale})`;
            ctx.fill();
            ctx.restore();

            // 2. Smooth Pulsing Champagne-Gold Halo on Movable Pieces
            if (canMove && isMyTurn) {
                const pulse = (Math.sin(now / 170) + 1) * 0.5;
                ctx.save();
                ctx.beginPath();
                ctx.ellipse(
                    pc.x,
                    pc.y + 11 * item.scale,
                    (23 + pulse * 3.5) * item.scale,
                    (10 + pulse * 1.6) * item.scale,
                    0, 0, Math.PI * 2
                );
                ctx.strokeStyle = `rgba(243, 210, 122, ${0.65 + pulse * 0.35})`;
                ctx.lineWidth = 2.8 * item.scale;
                ctx.shadowColor = 'rgba(229, 185, 92, 0.7)';
                ctx.shadowBlur = 10;
                ctx.stroke();
                ctx.restore();
            }

            // 3. Draw Classic Turned Pawn
            this.drawClassicPawn(pc.x, renderY, item.player.color, pc.squash || 1, item.scale);
        });
    }

    // Authentic classic turned Ludo pawn: stepped base, tapered conical waist, collar ring & glossy sphere head
    drawClassicPawn(x, y, colorOrTeam, squash = 1, pieceScale = 1) {
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(pieceScale / squash, pieceScale * squash);

        const c = this.colors;
        const palettes = {
            RED: {
                base: c.RED,
                light: '#EF6C6C',
                dark: c.RED_DARK,
                edge: 'rgba(65, 10, 10, 0.72)'
            },
            GREEN: {
                base: c.GREEN,
                light: '#64B56A',
                dark: c.GREEN_DARK,
                edge: 'rgba(10, 42, 14, 0.72)'
            },
            YELLOW: {
                base: c.YELLOW,
                light: '#FDE078',
                dark: '#A67205',
                edge: 'rgba(92, 58, 4, 0.72)'
            },
            BLUE: {
                base: c.BLUE,
                light: '#68A8F0',
                dark: c.BLUE_DARK,
                edge: 'rgba(10, 32, 68, 0.72)'
            }
        };

        const pal = palettes[colorOrTeam] || palettes.RED;

        // 1. Bottom Base Rim
        ctx.beginPath();
        ctx.ellipse(0, 10.5, 19.5, 7.5, 0, 0, Math.PI * 2);
        const baseGrad = ctx.createLinearGradient(-19.5, 0, 19.5, 0);
        baseGrad.addColorStop(0, pal.light);
        baseGrad.addColorStop(0.32, pal.base);
        baseGrad.addColorStop(0.85, pal.dark);
        baseGrad.addColorStop(1, pal.base); // Subtle bounced rim light
        ctx.fillStyle = baseGrad;
        ctx.fill();
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 2. Stepped Base Bevel Disc
        ctx.beginPath();
        ctx.ellipse(0, 6.5, 16.5, 6, 0, 0, Math.PI * 2);
        ctx.fillStyle = baseGrad;
        ctx.fill();
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 3. Conical Tapered Waist
        ctx.beginPath();
        ctx.moveTo(-15.5, 6.5);
        ctx.quadraticCurveTo(-10.5, -3.5, -6.2, -11);
        ctx.lineTo(6.2, -11);
        ctx.quadraticCurveTo(10.5, -3.5, 15.5, 6.5);
        ctx.closePath();

        const bodyGrad = ctx.createLinearGradient(-15.5, -11, 15.5, 6.5);
        bodyGrad.addColorStop(0, pal.light);
        bodyGrad.addColorStop(0.35, pal.base);
        bodyGrad.addColorStop(0.88, pal.dark);
        bodyGrad.addColorStop(1, pal.base);
        ctx.fillStyle = bodyGrad;
        ctx.fill();
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Subtle vertical specular ribbon along waist
        ctx.beginPath();
        ctx.moveTo(-9, 4.5);
        ctx.quadraticCurveTo(-6.5, -3, -3.8, -9.5);
        ctx.lineTo(-1.2, -9.5);
        ctx.quadraticCurveTo(-3.2, -3, -5, 4.5);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.fill();

        // 4. Turned Collar Ring
        ctx.beginPath();
        ctx.ellipse(0, -11, 8.2, 3.3, 0, 0, Math.PI * 2);
        const collarGrad = ctx.createLinearGradient(-8.2, -11, 8.2, -11);
        collarGrad.addColorStop(0, pal.light);
        collarGrad.addColorStop(0.45, pal.base);
        collarGrad.addColorStop(1, pal.dark);
        ctx.fillStyle = collarGrad;
        ctx.fill();
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 5. Spherical Head
        ctx.beginPath();
        ctx.arc(0, -21.5, 11.8, 0, Math.PI * 2);
        const headGrad = ctx.createRadialGradient(-3.8, -25.2, 1.2, 0, -21.5, 11.8);
        headGrad.addColorStop(0, '#FFFDF9');
        headGrad.addColorStop(0.22, pal.light);
        headGrad.addColorStop(0.68, pal.base);
        headGrad.addColorStop(1, pal.dark);
        ctx.fillStyle = headGrad;
        ctx.fill();
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 6. Crisp Lacquer Glint
        ctx.beginPath();
        ctx.ellipse(-3.6, -25.6, 3.2, 1.8, -Math.PI / 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fill();

        ctx.restore();
    }

    spawnCaptureBurst(x, y, color) {
        for (let i = 0; i < 24; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 3.5 + Math.random() * 5.5;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 2,
                color,
                size: 4 + Math.random() * 4,
                alpha: 1,
                decay: 0.022 + Math.random() * 0.02
            });
        }
    }

    spawnVictoryConfetti() {
        const c = this.colors;
        const colors = [c.RED, c.GREEN, c.YELLOW, c.BLUE, c.brassLight, '#FAF6EE'];
        for (let i = 0; i < 120; i++) {
            this.confetti.push({
                x: Math.random() * this.virtualSize,
                y: -20 - Math.random() * 200,
                vx: (Math.random() - 0.5) * 4.5,
                vy: 3 + Math.random() * 4.5,
                size: 7 + Math.random() * 7,
                color: colors[Math.floor(Math.random() * colors.length)],
                tilt: Math.random() * 10,
                tiltAngle: Math.random() * Math.PI,
                tiltSpeed: 0.05 + Math.random() * 0.08
            });
        }
    }

    updateAndRenderFX() {
        const ctx = this.ctx;

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.24;
            p.alpha -= p.decay;

            if (p.alpha <= 0) {
                this.particles.splice(i, 1);
                continue;
            }

            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        for (let i = this.confetti.length - 1; i >= 0; i--) {
            const cf = this.confetti[i];
            cf.y += cf.vy;
            cf.x += cf.vx;
            cf.tiltAngle += cf.tiltSpeed;
            cf.tilt = Math.sin(cf.tiltAngle) * 10;

            if (cf.y > this.virtualSize + 30) {
                this.confetti.splice(i, 1);
                continue;
            }

            ctx.save();
            ctx.fillStyle = cf.color;
            ctx.translate(cf.x, cf.y);
            ctx.beginPath();
            ctx.ellipse(0, 0, cf.size, Math.abs(cf.tilt), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
}

window.LudoRenderer = LudoRenderer;
