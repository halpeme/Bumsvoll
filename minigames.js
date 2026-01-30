/**
 * Beer Jump Mini-Game for Bumsvoll
 * Doodle Jump-style game with highscores and progressive difficulty!
 * Uses delta-time for consistent speed across all devices.
 */

// ==================== MINI-GAME REGISTRY ====================
const MiniGameRegistry = {
    games: {},
    activeGame: null,

    register(name, GameClass) {
        this.games[name] = GameClass;
    },

    start(name, container) {
        if (this.activeGame) {
            this.activeGame.destroy();
            this.activeGame = null;
        }

        const GameClass = this.games[name];
        if (!GameClass) {
            console.error(`Game "${name}" not found in registry`);
            return null;
        }

        this.activeGame = new GameClass(container);
        this.activeGame.init();
        return this.activeGame;
    },

    stop() {
        if (this.activeGame) {
            this.activeGame.destroy();
            this.activeGame = null;
        }
    }
};

// ==================== DOODLE JUMP GAME ====================
class DoodleJumpGame {
    constructor(container) {
        this.container = container;
        this.canvas = null;
        this.ctx = null;
        this.animationId = null;
        this.gameOver = false;
        this.score = 0;
        this.maxHeight = 0;
        this.difficultyLevel = 0;

        // Delta time for consistent speed
        this.lastTime = 0;
        this.targetFPS = 60;
        this.targetFrameTime = 1000 / this.targetFPS;

        // Player properties (values calibrated for 60fps, will be scaled by delta)
        this.player = {
            x: 0,
            y: 0,
            width: 40,
            height: 40,
            vx: 0,
            vy: 0,
            speed: 480,        // pixels per second (was 8 per frame * 60)
            jumpForce: -900,   // pixels per second (was -15 per frame * 60)
            gravity: 1800,     // pixels per second squared (was 0.5 per frame * 60 * 60)
            rotation: 0,       // Current rotation in degrees
            targetRotation: 0  // Target rotation for spring flip
        };

        // Platform settings (base values)
        this.platforms = [];
        this.platformWidth = 70;
        this.platformHeight = 15;
        this.basePlatformGap = 80;
        this.platformGap = 80;

        // Difficulty settings
        this.breakingPlatformChance = 0.1;
        this.movingPlatformChance = 0.10;
        this.springPlatformChance = 0.05; // 5% chance
        this.fadingPlatformChance = 0.05;
        this.movingPlatformSpeed = 60; // pixels per second (was 1 per frame)

        // Camera
        this.cameraY = 0;

        // Input
        this.inputX = 0;
        this.pointerDown = false;
        this.pointerX = 0;

        // Beer image
        this.beerImage = new Image();
        this.beerImage.src = 'Beer.png';

        // UI elements
        this.scoreDisplay = null;
        this.gameOverUI = null;
        this.difficultyDisplay = null;

        // Highscore state
        this.highscores = [];
        this.recentScores = [];
        this.isNewHighscore = false;
        this.submittingScore = false;

        // Bound handlers
        this.boundHandlers = {};
    }

    init() {
        // Create canvas
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'minigame-canvas';
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.ctx = this.canvas.getContext('2d');
        this.container.appendChild(this.canvas);

        // Create player element (DOM-based for Safari-compatible rotation)
        this.playerElement = document.createElement('img');
        this.playerElement.src = 'Beer.png';
        this.playerElement.style.cssText = `
            position: fixed;
            width: ${this.player.width}px;
            height: ${this.player.height}px;
            z-index: 505;
            pointer-events: none;
            will-change: transform;
            -webkit-transform: translateZ(0);
            transform: translateZ(0);
            transform-origin: center center;
            -webkit-transform-origin: center center;
            -webkit-backface-visibility: hidden;
            backface-visibility: hidden;
            -webkit-transition: -webkit-transform 0.1s linear;
            transition: transform 0.1s linear;
        `;
        this.container.appendChild(this.playerElement);

        // Create score display
        this.scoreDisplay = document.createElement('div');
        this.scoreDisplay.className = 'minigame-score';
        this.scoreDisplay.textContent = '0';
        this.container.appendChild(this.scoreDisplay);

        // Create difficulty display
        this.difficultyDisplay = document.createElement('div');
        this.difficultyDisplay.className = 'minigame-difficulty';
        this.difficultyDisplay.style.cssText = `
            position: fixed;
            top: 60px;
            left: 50%;
            transform: translateX(-50%);
            font-size: 0.9rem;
            color: #ff9500;
            z-index: 510;
            font-family: 'Courier New', monospace;
        `;
        this.difficultyDisplay.textContent = 'Level 1';
        this.container.appendChild(this.difficultyDisplay);

        // Create game over UI
        this.createGameOverUI();

        // Initialize game state
        this.resetGame();

        // Bind event handlers
        this.boundHandlers = {
            pointerDown: this.onPointerDown.bind(this),
            pointerMove: this.onPointerMove.bind(this),
            pointerUp: this.onPointerUp.bind(this),
            resize: this.onResize.bind(this)
        };

        // Add event listeners
        this.canvas.addEventListener('pointerdown', this.boundHandlers.pointerDown);
        this.canvas.addEventListener('pointermove', this.boundHandlers.pointerMove);
        this.canvas.addEventListener('pointerup', this.boundHandlers.pointerUp);
        this.canvas.addEventListener('pointerleave', this.boundHandlers.pointerUp);
        window.addEventListener('resize', this.boundHandlers.resize);

        this.canvas.style.touchAction = 'none';

        // Enable zoom prevention for mobile
        this.enableZoomPrevention();

        // Fetch highscores
        this.fetchHighscores();

        // Start game loop with timestamp
        this.lastTime = performance.now();
        this.gameLoop(this.lastTime);
    }

    // ==================== ZOOM PREVENTION ====================
    // These handlers block pinch-to-zoom gestures during gameplay
    preventGestureStart(e) { e.preventDefault(); }
    preventGestureChange(e) { e.preventDefault(); }
    preventGestureEnd(e) { e.preventDefault(); }
    preventMultiTouch(e) {
        if (e.touches && e.touches.length > 1) {
            e.preventDefault();
        }
    }
    resetZoomOnClick() {
        if (window.visualViewport && window.visualViewport.scale > 1.05) {
            const viewport = document.querySelector('meta[name="viewport"]');
            if (viewport) {
                viewport.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
                window.scrollTo(0, 0);
            }
        }
    }

    enableZoomPrevention() {
        // Bind handlers to this instance
        this.boundZoomHandlers = {
            gestureStart: this.preventGestureStart.bind(this),
            gestureChange: this.preventGestureChange.bind(this),
            gestureEnd: this.preventGestureEnd.bind(this),
            multiTouch: this.preventMultiTouch.bind(this),
            resetZoom: this.resetZoomOnClick.bind(this)
        };
        document.addEventListener('gesturestart', this.boundZoomHandlers.gestureStart, { passive: false });
        document.addEventListener('gesturechange', this.boundZoomHandlers.gestureChange, { passive: false });
        document.addEventListener('gestureend', this.boundZoomHandlers.gestureEnd, { passive: false });
        document.addEventListener('touchmove', this.boundZoomHandlers.multiTouch, { passive: false });
        document.addEventListener('click', this.boundZoomHandlers.resetZoom, true);
        document.addEventListener('touchstart', this.boundZoomHandlers.resetZoom, true);
    }

    disableZoomPrevention() {
        if (this.boundZoomHandlers) {
            document.removeEventListener('gesturestart', this.boundZoomHandlers.gestureStart);
            document.removeEventListener('gesturechange', this.boundZoomHandlers.gestureChange);
            document.removeEventListener('gestureend', this.boundZoomHandlers.gestureEnd);
            document.removeEventListener('touchmove', this.boundZoomHandlers.multiTouch);
            document.removeEventListener('click', this.boundZoomHandlers.resetZoom, true);
            document.removeEventListener('touchstart', this.boundZoomHandlers.resetZoom, true);
        }
    }

    createGameOverUI() {
        this.gameOverUI = document.createElement('div');
        this.gameOverUI.className = 'game-overlay center hidden';
        this.gameOverUI.style.width = '90%';
        this.gameOverUI.style.maxWidth = '400px';
        this.gameOverUI.innerHTML = `
            <h3>Game Over!</h3>
            <p>Dein Score:</p>
            <div class="final-score">0</div>
            <div class="highscore-container" style="display: none;">
                <p style="color: #ffcc00; font-weight: bold;">🏆 Neuer Highscore! 🏆</p>
                <div class="highscore-input-group">
                    <input type="text" class="highscore-input" placeholder="Dein Name" maxlength="15">
                    <button class="highscore-submit-btn">OK</button>
                </div>
            </div>
            <div class="highscore-container" style="max-width: 500px;">
                <div style="display: flex; gap: 15px; justify-content: center;">
                    <div style="flex: 1; min-width: 130px;">
                        <h4 style="color: #ffcc00; margin: 10px 0 5px 0; font-size: 0.9em;">🏆 Alle Zeit</h4>
                        <table class="highscore-table"></table>
                    </div>
                    <div style="flex: 1; min-width: 130px;">
                        <h4 style="color: #ffcc00; margin: 10px 0 5px 0; font-size: 0.9em;">📅 Letzte 10</h4>
                        <table class="highscore-table-recent"></table>
                    </div>
                </div>
            </div>
            <button class="game-btn" style="margin-top: 10px;">Nochmal spielen</button>
        `;
        this.container.appendChild(this.gameOverUI);

        const submitBtn = this.gameOverUI.querySelector('.highscore-submit-btn');
        const nameInput = this.gameOverUI.querySelector('.highscore-input');
        const restartBtn = this.gameOverUI.querySelector('.game-btn');

        submitBtn.addEventListener('click', () => this.submitHighscore(nameInput.value));
        nameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.submitHighscore(nameInput.value);
        });
        restartBtn.addEventListener('click', () => this.reset());
    }

    async fetchHighscores(recent = false) {
        try {
            const url = recent
                ? 'highscore.php?game=beerjump&recent=true'
                : 'highscore.php?game=beerjump';
            const response = await fetch(url);
            return await response.json();
        } catch (e) {
            console.error('Error fetching highscores:', e);
            return [];
        }
    }

    async submitHighscore(name) {
        name = name.trim();
        if (!name || this.submittingScore) return;

        this.submittingScore = true;
        const submitBtn = this.gameOverUI.querySelector('.highscore-submit-btn');
        submitBtn.disabled = true;
        submitBtn.textContent = '...';

        try {
            const response = await fetch('highscore.php?game=beerjump', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, score: this.score })
            });
            const result = await response.json();

            if (result.profanity) {
                alert('Bitte wähle einen anderen Namen!');
                this.gameOverUI.querySelector('.highscore-input').value = '';
                this.gameOverUI.querySelector('.highscore-input').focus();
            } else if (result.scores) {
                // Refresh both lists
                const [allTimeScores, recentScores] = await Promise.all([
                    this.fetchHighscores(false),
                    this.fetchHighscores(true)
                ]);
                this.highscores = allTimeScores;
                this.recentScores = recentScores;

                const allTimeTable = this.gameOverUI.querySelector('.highscore-table');
                const recentTable = this.gameOverUI.querySelector('.highscore-table-recent');
                this.renderHighscores(allTimeScores, allTimeTable, false);
                this.renderHighscores(recentScores, recentTable, true);
                const forms = this.gameOverUI.querySelectorAll('.highscore-container');
                forms[0].style.display = 'none';
            }
        } catch (e) {
            console.error('Error submitting score:', e);
        }

        this.submittingScore = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'OK';
    }

    formatDate(dateString) {
        if (!dateString) return '';
        const [year, month, day] = dateString.split('-');
        return `${day}.${month}`;
    }

    renderHighscores(scores, tableElement, showDate = false) {
        if (!scores || scores.length === 0) {
            tableElement.innerHTML = `<tr><td colspan="${showDate ? 4 : 3}" style="color: #666;">Keine Einträge</td></tr>`;
            return;
        }

        tableElement.innerHTML = scores.slice(0, 10).map((entry, index) => `
            <tr>
                <td>${index + 1}.</td>
                <td>${entry.name}</td>
                <td>${entry.score}</td>
                ${showDate ? `<td>${this.formatDate(entry.date)}</td>` : ''}
            </tr>
        `).join('');
    }

    async showGameOver() {
        this.gameOverUI.classList.remove('hidden');
        this.gameOverUI.querySelector('.final-score').textContent = this.score;

        // Fetch both lists
        const [allTimeScores, recentScores] = await Promise.all([
            this.fetchHighscores(false),
            this.fetchHighscores(true)
        ]);
        this.highscores = allTimeScores;
        this.recentScores = recentScores;

        const lowestScore = this.highscores.length < 10 ? 0 : this.highscores[this.highscores.length - 1].score;
        this.isNewHighscore = this.score > lowestScore;

        const forms = this.gameOverUI.querySelectorAll('.highscore-container');
        const form = forms[0]; // First container is the form
        if (this.isNewHighscore) {
            form.style.display = 'block';
            this.gameOverUI.querySelector('.highscore-input').value = '';
            this.gameOverUI.querySelector('.highscore-input').focus();
        } else {
            form.style.display = 'none';
        }

        const allTimeTable = this.gameOverUI.querySelector('.highscore-table');
        const recentTable = this.gameOverUI.querySelector('.highscore-table-recent');
        this.renderHighscores(allTimeScores, allTimeTable, false);
        this.renderHighscores(recentScores, recentTable, true);
    }

    hideGameOver() {
        this.gameOverUI.classList.add('hidden');
    }

    updateDifficulty() {
        const newLevel = Math.floor(this.score / 500) + 1;

        if (newLevel !== this.difficultyLevel) {
            this.difficultyLevel = newLevel;

            // Increase difficulty
            this.platformGap = this.basePlatformGap + (this.difficultyLevel - 1) * 10;
            this.breakingPlatformChance = Math.min(0.4, 0.1 + (this.difficultyLevel - 1) * 0.06);
            this.movingPlatformChance = Math.min(0.25, 0.05 + (this.difficultyLevel - 1) * 0.04);
            this.springPlatformChance = Math.min(0.15, 0.05 + (this.difficultyLevel - 1) * 0.02);
            this.fadingPlatformChance = Math.min(0.2, 0.05 + (this.difficultyLevel - 1) * 0.03);
            this.movingPlatformSpeed = 60 + (this.difficultyLevel - 1) * 18; // pixels per second

            // Update display
            if (this.difficultyDisplay) {
                this.difficultyDisplay.textContent = `Level ${this.difficultyLevel}`;
                this.difficultyDisplay.style.color = '#ffcc00';
                this.difficultyDisplay.style.transform = 'translateX(-50%) scale(1.3)';
                setTimeout(() => {
                    this.difficultyDisplay.style.color = '#ff9500';
                    this.difficultyDisplay.style.transform = 'translateX(-50%) scale(1)';
                }, 300);
            }
        }
    }

    resetGame() {
        this.gameOver = false;
        this.score = 0;
        this.maxHeight = 0;
        this.cameraY = 0;
        this.difficultyLevel = 1;

        // Reset difficulty
        this.platformGap = this.basePlatformGap;
        this.breakingPlatformChance = 0.1;
        this.movingPlatformChance = 0.10;
        this.springPlatformChance = 0.05;
        this.fadingPlatformChance = 0.05;
        this.movingPlatformSpeed = 60;

        this.player.x = this.canvas.width / 2 - this.player.width / 2;
        this.player.y = this.canvas.height - 150;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.rotation = 0;
        this.player.targetRotation = 0;

        this.platforms = [];
        this.generateInitialPlatforms();

        if (this.scoreDisplay) {
            this.scoreDisplay.textContent = '0';
        }
        if (this.difficultyDisplay) {
            this.difficultyDisplay.textContent = 'Level 1';
        }

        this.hideGameOver();
        this.fetchHighscores();
        this.lastTime = performance.now();
    }

    createPlatform(x, y, forceNormal = false) {
        const platform = {
            x: x,
            y: y,
            width: this.platformWidth,
            height: this.platformHeight,
            type: 'normal',
            broken: false,
            moveDirection: 1,
            moveOffset: 0,
            originalX: x,
            fadeAlpha: 1,
            fadeTimer: 0,
            fadeDuration: 3000, // 3 seconds in milliseconds
            springCompressed: 0 // 0-1 compression for spring animation
        };

        if (!forceNormal) {
            const rand = Math.random();
            let threshold = 0;

            threshold += this.breakingPlatformChance;
            if (rand < threshold) {
                platform.type = 'breaking';
            } else {
                threshold += this.movingPlatformChance;
                if (rand < threshold) {
                    platform.type = 'moving';
                    platform.moveDirection = Math.random() < 0.5 ? -1 : 1;
                } else {
                    // Check for spring platforms
                    threshold += this.springPlatformChance;
                    if (rand < threshold) {
                        platform.type = 'spring';
                    } else {
                        threshold += this.fadingPlatformChance;
                        if (rand < threshold) {
                            platform.type = 'fading';
                        }
                    }
                }
            }
        }

        return platform;
    }

    generateInitialPlatforms() {
        // Starting platform - always normal
        this.platforms.push(this.createPlatform(
            this.player.x - 15,
            this.player.y + this.player.height + 10,
            true
        ));

        // Generate platforms going up - allow special types early!
        let y = this.player.y;
        let count = 0;
        while (y > -this.canvas.height) {
            y -= this.platformGap + Math.random() * 30;
            count++;
            // Only force first jump platform to be normal
            this.platforms.push(this.createPlatform(
                Math.random() * (this.canvas.width - this.platformWidth),
                y,
                count === 1  // Only first platform after start is forced normal
            ));
        }
    }

    generatePlatform(maxY) {
        return this.createPlatform(
            Math.random() * (this.canvas.width - this.platformWidth),
            maxY - this.platformGap - Math.random() * 30
        );
    }

    onPointerDown(e) {
        this.pointerDown = true;
        this.pointerX = e.clientX;
        this.updateInput();
    }

    onPointerMove(e) {
        if (this.pointerDown) {
            this.pointerX = e.clientX;
            this.updateInput();
        }
    }

    onPointerUp() {
        this.pointerDown = false;
        this.inputX = 0;
    }

    updateInput() {
        const centerX = this.canvas.width / 2;
        const deadzone = 50;

        if (this.pointerX < centerX - deadzone) {
            this.inputX = -1;
        } else if (this.pointerX > centerX + deadzone) {
            this.inputX = 1;
        } else {
            this.inputX = 0;
        }
    }

    onResize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    update(dt) {
        if (this.gameOver) return;

        const player = this.player;

        // Apply physics with delta time (dt is in seconds)
        player.vx = this.inputX * player.speed;
        player.vy += player.gravity * dt;

        player.x += player.vx * dt;
        player.y += player.vy * dt;

        // Screen wrap
        if (player.x + player.width < 0) {
            player.x = this.canvas.width;
        } else if (player.x > this.canvas.width) {
            player.x = -player.width;
        }

        // Update moving platforms and fading platforms
        for (const platform of this.platforms) {
            if (platform.type === 'moving' && !platform.broken) {
                platform.moveOffset += this.movingPlatformSpeed * platform.moveDirection * dt;

                // Bounce at edges
                const newX = platform.originalX + platform.moveOffset;
                if (newX < 0 || newX + platform.width > this.canvas.width) {
                    platform.moveDirection *= -1;
                }

                platform.x = Math.max(0, Math.min(this.canvas.width - platform.width, newX));
            }

            // Update fading platforms
            if (platform.type === 'fading' && !platform.broken) {
                // Only start fading when platform is visible on screen
                if (platform.y > this.cameraY && platform.y < this.cameraY + this.canvas.height) {
                    platform.fadeTimer += dt * 1000; // Convert to milliseconds
                    platform.fadeAlpha = Math.max(0, 1 - (platform.fadeTimer / platform.fadeDuration));

                    if (platform.fadeAlpha <= 0) {
                        platform.broken = true;
                    }
                }
            }

            // Update spring compression animation
            if (platform.type === 'spring' && platform.springCompressed > 0) {
                platform.springCompressed = Math.max(0, platform.springCompressed - dt * 5);
            }
        }

        // Check platform collisions (only when falling)
        if (player.vy > 0) {
            for (const platform of this.platforms) {
                if (platform.broken) continue;
                if (platform.type === 'fading' && platform.fadeAlpha <= 0) continue;

                if (this.checkPlatformCollision(player, platform)) {
                    // Handle different platform types
                    if (platform.type === 'breaking') {
                        platform.broken = true;
                        player.vy = player.jumpForce;
                    } else if (platform.type === 'spring') {
                        // Super high jump with spring!
                        player.vy = player.jumpForce * 2.5;
                        platform.springCompressed = 1; // Trigger compression animation
                        player.targetRotation += 179.99; // Trigger 180° flip (179.99 to avoid Safari 90° multiple bug)
                    } else {
                        player.vy = player.jumpForce;
                    }
                    break;
                }
            }
        }

        // Camera follow
        const cameraTarget = this.canvas.height / 3;
        if (player.y < cameraTarget + this.cameraY) {
            this.cameraY = player.y - cameraTarget;
        }

        // Update score and difficulty
        const currentHeight = -player.y;
        if (currentHeight > this.maxHeight) {
            this.maxHeight = currentHeight;
            this.score = Math.floor(this.maxHeight / 10);
            if (this.scoreDisplay) {
                this.scoreDisplay.textContent = this.score;
            }
            this.updateDifficulty();
        }

        // Generate new platforms
        const highestPlatform = Math.min(...this.platforms.map(p => p.y));
        while (highestPlatform > this.cameraY - 100) {
            this.platforms.push(this.generatePlatform(highestPlatform));
            break;
        }

        // Remove platforms below screen
        this.platforms = this.platforms.filter(p => p.y < this.cameraY + this.canvas.height + 100);

        // Game over check
        if (player.y > this.cameraY + this.canvas.height + 100) {
            this.gameOver = true;
            this.showGameOver();
        }
    }

    checkPlatformCollision(player, platform) {
        const playerBottom = player.y + player.height;
        const playerCenterX = player.x + player.width / 2;

        // Larger collision buffer for high velocities to prevent tunneling
        // After spring jump, velocity can be very high when falling back down
        const velocity = Math.abs(player.vy);
        const collisionBuffer = Math.max(velocity * 0.05, 5);

        if (playerBottom >= platform.y - collisionBuffer &&
            playerBottom <= platform.y + platform.height + collisionBuffer &&
            playerCenterX >= platform.x &&
            playerCenterX <= platform.x + platform.width) {
            return true;
        }
        return false;
    }

    render() {
        const ctx = this.ctx;

        // Background
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        ctx.save();
        ctx.translate(0, -this.cameraY);

        // Draw platforms
        for (const platform of this.platforms) {
            if (platform.broken && platform.type !== 'fading') {
                ctx.globalAlpha = 0.5;
                ctx.fillStyle = '#8B4513';
                ctx.fillRect(platform.x, platform.y + 10, platform.width / 3, platform.height);
                ctx.fillRect(platform.x + platform.width * 0.6, platform.y + 20, platform.width / 3, platform.height);
                ctx.globalAlpha = 1;
                continue;
            }

            if (platform.broken) continue;

            if (platform.type === 'fading') {
                ctx.globalAlpha = platform.fadeAlpha;
            }

            let gradient;
            let shineColor = 'rgba(255,255,255,0.3)';

            switch (platform.type) {
                case 'breaking':
                    gradient = ctx.createLinearGradient(platform.x, platform.y, platform.x, platform.y + platform.height);
                    gradient.addColorStop(0, '#8B4513');
                    gradient.addColorStop(1, '#5D3A1A');
                    shineColor = 'rgba(255,255,255,0.15)';
                    break;

                case 'moving':
                    gradient = ctx.createLinearGradient(platform.x, platform.y, platform.x, platform.y + platform.height);
                    gradient.addColorStop(0, '#00ccff');
                    gradient.addColorStop(1, '#0099cc');
                    break;

                case 'spring':
                    gradient = ctx.createLinearGradient(platform.x, platform.y, platform.x, platform.y + platform.height);
                    gradient.addColorStop(0, '#00ff66');
                    gradient.addColorStop(1, '#00cc44');
                    break;

                case 'fading':
                    gradient = ctx.createLinearGradient(platform.x, platform.y, platform.x, platform.y + platform.height);
                    gradient.addColorStop(0, '#cc66ff');
                    gradient.addColorStop(1, '#9933cc');
                    break;

                default:
                    gradient = ctx.createLinearGradient(platform.x, platform.y, platform.x, platform.y + platform.height);
                    gradient.addColorStop(0, '#ffcc00');
                    gradient.addColorStop(1, '#cc9900');
            }

            ctx.fillStyle = gradient;
            // Using fillRect instead of roundRect for Safari compatibility
            ctx.fillRect(platform.x, platform.y, platform.width, platform.height);

            // Shine
            ctx.fillStyle = shineColor;
            ctx.fillRect(platform.x + 5, platform.y + 2, platform.width - 10, 3);

            // Platform type indicators
            if (platform.type === 'breaking') {
                ctx.strokeStyle = '#3D2817';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(platform.x + platform.width * 0.3, platform.y);
                ctx.lineTo(platform.x + platform.width * 0.4, platform.y + platform.height);
                ctx.moveTo(platform.x + platform.width * 0.7, platform.y);
                ctx.lineTo(platform.x + platform.width * 0.6, platform.y + platform.height);
                ctx.stroke();
            }

            if (platform.type === 'moving') {
                ctx.fillStyle = 'rgba(255,255,255,0.5)';
                ctx.font = '10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText('↔', platform.x + platform.width / 2, platform.y + platform.height - 3);
            }

            if (platform.type === 'spring') {
                // Mobile-safe spring rendering with integer coordinates
                const px = Math.round(platform.x);
                const py = Math.round(platform.y);
                const pw = Math.round(platform.width);
                const springX = Math.round(px + pw / 2);
                const compression = platform.springCompressed || 0;
                const springHeight = Math.round(20 * (1 - compression * 0.5));

                // Draw spring pole (simple rectangle)
                ctx.fillStyle = '#ffff00';
                ctx.fillRect(springX - 3, py - springHeight, 6, springHeight);

                // Draw spring coil lines
                ctx.strokeStyle = '#cccc00';
                ctx.lineWidth = 2;
                const coilSpacing = Math.round(springHeight / 4);
                for (let i = 1; i < 4; i++) {
                    const lineY = Math.round(py - i * coilSpacing);
                    ctx.beginPath();
                    ctx.moveTo(springX - 8, lineY);
                    ctx.lineTo(springX + 8, lineY);
                    ctx.stroke();
                }

                // Draw spring top (red circle)
                ctx.fillStyle = '#ff3300';
                ctx.beginPath();
                ctx.arc(springX, Math.round(py - springHeight), 7, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.globalAlpha = 1;
        }

        // Update player DOM element position and rotation (Safari-compatible)
        const player = this.player;

        // Smoothly animate rotation towards target
        if (player.rotation !== player.targetRotation) {
            const rotationSpeed = 8; // Degrees per frame
            const diff = player.targetRotation - player.rotation;
            if (Math.abs(diff) < rotationSpeed) {
                player.rotation = player.targetRotation;
            } else {
                player.rotation += Math.sign(diff) * rotationSpeed;
            }
        }

        // Position player element using CSS transform (works on Safari)
        if (this.playerElement) {
            const screenY = player.y - this.cameraY;
            this.playerElement.style.left = player.x + 'px';
            this.playerElement.style.top = screenY + 'px';
            // Apply both -webkit-transform and transform for Safari compatibility
            const rotateValue = `rotate(${player.rotation}deg) translateZ(0)`;
            this.playerElement.style.webkitTransform = rotateValue;
            this.playerElement.style.transform = rotateValue;
        }

        ctx.restore();
    }

    gameLoop(currentTime) {
        // Calculate delta time in seconds
        const deltaTime = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;

        // Cap delta time to prevent huge jumps (e.g., when tab is inactive)
        const dt = Math.min(deltaTime, 0.1);

        this.update(dt);
        this.render();
        this.animationId = requestAnimationFrame((time) => this.gameLoop(time));
    }

    reset() {
        this.resetGame();
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }

        if (this.canvas) {
            this.canvas.removeEventListener('pointerdown', this.boundHandlers.pointerDown);
            this.canvas.removeEventListener('pointermove', this.boundHandlers.pointerMove);
            this.canvas.removeEventListener('pointerup', this.boundHandlers.pointerUp);
            this.canvas.removeEventListener('pointerleave', this.boundHandlers.pointerUp);
        }
        window.removeEventListener('resize', this.boundHandlers.resize);

        // Disable zoom prevention
        this.disableZoomPrevention();

        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
        if (this.scoreDisplay && this.scoreDisplay.parentNode) {
            this.scoreDisplay.parentNode.removeChild(this.scoreDisplay);
        }
        if (this.difficultyDisplay && this.difficultyDisplay.parentNode) {
            this.difficultyDisplay.parentNode.removeChild(this.difficultyDisplay);
        }
        if (this.gameOverUI && this.gameOverUI.parentNode) {
            this.gameOverUI.parentNode.removeChild(this.gameOverUI);
        }
        if (this.playerElement && this.playerElement.parentNode) {
            this.playerElement.parentNode.removeChild(this.playerElement);
        }

        this.canvas = null;
        this.ctx = null;
        this.scoreDisplay = null;
        this.difficultyDisplay = null;
        this.gameOverUI = null;
        this.playerElement = null;
        this.boundHandlers = {};
    }
}

// ==================== REGISTER GAMES ====================
MiniGameRegistry.register('beer-jump', DoodleJumpGame);
