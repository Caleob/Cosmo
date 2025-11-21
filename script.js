// --- CONFIGURATION & VARIABLES ---
const player = document.getElementById('player');
const gameContainer = document.getElementById('game-container');
const scoreDisplay = document.getElementById('score');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const cloudsContainer = document.getElementById('clouds-container');
const livesContainer = document.getElementById('lives-container');
const coinCountDisplay = document.getElementById('coin-count');
const musicBtn = document.getElementById('music-btn');
const sfxBtn = document.getElementById('sfx-btn');
const pauseBtn = document.getElementById('pause-btn');
const pauseScreen = document.getElementById('pause-screen');

// Ensure Game Over screen is hidden on load
gameOverScreen.style.display = 'none';

let gameRunning = false;
let isPaused = false;
let score = 0;
let lives = 3;
let coins = 0;

// Audio States: 1.0 (Full), 0.5 (Half), 0.0 (Muted)
let musicVolume = 0.4; // Default starting volume (considered "Full" for music relative to max)
let sfxVolume = 1.0;
let musicState = 1; // 0: Mute, 1: Half, 2: Full
let sfxState = 2;   // 0: Mute, 1: Half, 2: Full

let lastObstacleTime = 0;
let lastPowerupTime = 0;
let lastCoinTime = 0;
let animationFrameId;

// INVINCIBILITY STATE
let isInvincible = false;
const INVINCIBILITY_DURATION = 4000; // Powerup duration
const HIT_INVINCIBILITY_DURATION = 2000; // Post-hit duration
let invincibilityEndTime = 0;

// PHYSICS VARIABLES
let playerY = 60;
let playerX = 100;
let velocityY = 0;
let velocityX = 0;
let isJumping = false;
let jumpCount = 0;
let facingDirection = 1;

// MOVEMENT KEYS
const keys = {
    right: false,
    left: false,
    space: false,
    down: false
};

// --- TWEAKABLE PARAMETERS ---
const BASE_CONFIG = {
    gravity: 1.2,
    jumpPower: 22,
    doubleJumpPower: 18,
    minJumpPower: 10,
    moveSpeed: 8,
    scrollSpeed: 5,
    groundHeight: 60,
    bad1JumpHeight: 150,
    bad2SwoopChance: 0.005,
    bombDropChance: 0.002, // Even lower start
    spawnRateMin: 2000, // Much slower start (was 1500)
    spawnRateMax: 4000, // Much slower start (was 3000)
    powerupSpawnChance: 0.001,
    powerupSpawnIntervalMin: 15000,
    powerupSpawnIntervalMax: 30000,
    powerupMoveAmplitude: 15,
    powerupMoveFrequency: 0.005,
    coinSpawnIntervalMin: 2000,
    coinSpawnIntervalMax: 5000
};

// Current Config (Mutable)
let CONFIG = { ...BASE_CONFIG };

// --- SOUND ENGINE ---
const sounds = {
    jump: new Audio('sound/jump.mp3'),
    music: new Audio('sound/music.mp3'),
    swoop: new Audio('sound/swoop.mp3'),
    badjump: new Audio('sound/badjump.mp3'),
    bomb: new Audio('sound/bomb.mp3'),
    powerup: new Audio('sound/powerup.mp3'),
    stomp: new Audio('sound/bomb.mp3'),
    coin: new Audio('sound/powerup.mp3'),
    life: new Audio('sound/powerup.mp3')
};

sounds.music.loop = true;
sounds.music.volume = musicVolume;

function playSound(name) {
    if (name === 'music') return; // Handled separately

    if (sfxVolume > 0 && sounds[name]) {
        sounds[name].volume = sfxVolume;
        sounds[name].currentTime = 0;
        sounds[name].play().catch(e => console.log("Audio play error:", e));
    }
}

function toggleMusic() {
    musicState = (musicState + 1) % 3; // Cycle 0 -> 1 -> 2 -> 0

    let icon = "🎵";
    let vol = 0;

    if (musicState === 0) {
        icon = "🔇";
        vol = 0;
    } else if (musicState === 1) {
        icon = "🔉";
        vol = 0.1; // Quiet mode (was 0.2)
    } else {
        icon = "🔊";
        vol = 0.4; // Full
    }

    musicBtn.innerText = icon;
    sounds.music.volume = vol;

    if (vol > 0 && gameRunning && sounds.music.paused) {
        sounds.music.play();
    } else if (vol === 0) {
        sounds.music.pause();
    }
    musicBtn.blur();
}

function toggleSFX() {
    sfxState = (sfxState + 1) % 3;

    let icon = "🔊";

    if (sfxState === 0) {
        icon = "🔇";
        sfxVolume = 0;
    } else if (sfxState === 1) {
        icon = "🔉";
        sfxVolume = 0.2; // Quiet mode (was 0.5)
    } else {
        icon = "🔊";
        sfxVolume = 1.0;
    }

    sfxBtn.innerText = icon;
    sfxBtn.blur();
}

// --- UI UPDATES ---
function updateLivesUI() {
    livesContainer.innerHTML = '';
    for (let i = 0; i < lives; i++) {
        const life = document.createElement('div');
        life.classList.add('life-icon');
        livesContainer.appendChild(life);
    }
}

function updateCoinsUI() {
    coinCountDisplay.innerText = coins;
}

// --- DIFFICULTY SCALING ---
function updateDifficulty() {
    // Scale every 500 points
    const difficultyLevel = Math.floor(score / 500);

    // Cap difficulty at level 15 (extended scaling)
    const level = Math.min(difficultyLevel, 15);

    // Increase Scroll Speed (5 -> 12.5)
    CONFIG.scrollSpeed = BASE_CONFIG.scrollSpeed + (level * 0.5);

    // Decrease Spawn Rate (Faster spawns)
    // Start: 2000-4000
    // End (Lvl 15): 500-1000 (Very thick)
    CONFIG.spawnRateMin = Math.max(500, BASE_CONFIG.spawnRateMin - (level * 100));
    CONFIG.spawnRateMax = Math.max(1000, BASE_CONFIG.spawnRateMax - (level * 200));

    // Increase Bomb Chance
    CONFIG.bombDropChance = BASE_CONFIG.bombDropChance + (level * 0.003);
}

// --- CLOUD PARALLAX SYSTEM ---
function createCloud() {
    const cloud = document.createElement('div');
    cloud.classList.add('cloud');
    const scale = Math.random() * 0.5 + 0.5;
    cloud.style.transform = `scale(${scale})`;
    cloud.style.width = '100px';
    cloud.style.height = '60px';
    cloud.style.left = window.innerWidth + 'px';
    cloud.style.top = Math.random() * (window.innerHeight * 0.5) + 'px';
    cloud.dataset.speed = (Math.random() * 2 + 1) * scale;
    cloudsContainer.appendChild(cloud);
}

function manageClouds() {
    if (Math.random() < 0.01) createCloud();
    const clouds = document.querySelectorAll('.cloud');
    clouds.forEach(cloud => {
        let currentLeft = parseFloat(cloud.style.left);
        const speed = parseFloat(cloud.dataset.speed);
        currentLeft -= speed;
        cloud.style.left = currentLeft + 'px';
        if (currentLeft < -150) cloud.remove();
    });
}

// --- INPUT HANDLING ---

function startGame() {
    if (gameRunning) return;
    startScreen.style.display = 'none';
    gameOverScreen.style.display = 'none';
    gameRunning = true;

    // Reset Game State
    score = 0;
    lives = 3;
    coins = 0;
    CONFIG = { ...BASE_CONFIG }; // Reset difficulty

    scoreDisplay.innerText = "Score: 0";
    updateLivesUI();
    updateCoinsUI();

    playerX = 100;
    playerY = CONFIG.groundHeight;
    velocityY = 0;
    velocityX = 0;
    jumpCount = 0;
    facingDirection = 1;
    isInvincible = false;
    player.classList.remove('flashing');

    document.querySelectorAll('.obstacle').forEach(e => e.remove());
    document.querySelectorAll('.powerup').forEach(e => e.remove());
    document.querySelectorAll('.coin').forEach(e => e.remove());

    if (musicState > 0) sounds.music.play().catch(e => console.log("Music blocked"));

    lastPowerupTime = performance.now();
    lastCoinTime = performance.now();

    requestAnimationFrame(gameLoop);
}

window.addEventListener('keydown', (e) => {
    if (!gameRunning && (e.code === 'Space' || e.code === 'Enter')) {
        if (gameOverScreen.style.display === 'flex' || startScreen.style.display !== 'none') {
            startGame();
        }
        return;
    }

    if (e.code === 'Enter' && gameRunning) {
        togglePause();
        return;
    }

    if (!gameRunning || isPaused) return;

    switch (e.code) {
        case 'Space':
            keys.space = true;
            doJump();
            break;
        case 'ArrowRight':
            keys.right = true;
            break;
        case 'ArrowLeft':
            keys.left = true;
            break;
        case 'ArrowDown':
            keys.down = true;
            break;
    }
});

window.addEventListener('keyup', (e) => {
    switch (e.code) {
        case 'Space':
            keys.space = false;
            if (velocityY > 0 && jumpCount === 1) velocityY *= 0.5;
            break;
        case 'ArrowRight':
            keys.right = false;
            break;
        case 'ArrowLeft':
            keys.left = false;
            break;
        case 'ArrowDown':
            keys.down = false;
            break;
    }
});

function doJump() {
    if (jumpCount < 2) {
        velocityY = (jumpCount === 0) ? CONFIG.jumpPower : CONFIG.doubleJumpPower;
        jumpCount++;
        playSound('jump');
    }
}

// --- POWER-UP & COIN MECHANICS ---

function activateInvincibility(duration = INVINCIBILITY_DURATION, isHit = false) {
    isInvincible = true;
    invincibilityEndTime = performance.now() + duration;
    if (!isHit) {
        player.style.backgroundImage = "url('images/player_powerup.png')";
        playSound('powerup');
    } else {
        player.classList.add('flashing');
    }
}

function checkInvincibility(timestamp) {
    if (isInvincible) {
        if (timestamp > invincibilityEndTime) {
            isInvincible = false;
            player.style.backgroundImage = "url('images/player.png')";
            player.classList.remove('flashing');
        }
    }
}

function createCoin() {
    const coin = document.createElement('div');
    coin.classList.add('coin');
    coin.style.right = '-50px';
    const baseHeight = CONFIG.groundHeight + Math.floor(Math.random() * 150 + 50); // Random height
    coin.dataset.baseY = baseHeight;
    coin.style.bottom = baseHeight + 'px';
    gameContainer.appendChild(coin);
}

function manageCoins(timestamp) {
    if (timestamp - lastCoinTime > (Math.random() * (CONFIG.coinSpawnIntervalMax - CONFIG.coinSpawnIntervalMin) + CONFIG.coinSpawnIntervalMin)) {
        createCoin();
        lastCoinTime = timestamp;
    }

    const coins = document.querySelectorAll('.coin');
    coins.forEach(c => {
        let currentRight = parseFloat(c.style.right || -50);
        currentRight += CONFIG.scrollSpeed;
        c.style.right = currentRight + 'px';
        if (currentRight > window.innerWidth + 50) c.remove();
    });
}

// --- MAIN GAME LOOP ---

function gameLoop(timestamp) {
    if (!gameRunning) return;
    if (isPaused) {
        // Keep requesting frames but don't update game state
        // Update last times to prevent huge jumps when resuming
        lastObstacleTime = timestamp - (lastObstacleTime - (timestamp - 16)); // Hacky fix or just pause?
        // Better: just don't update state. But timers (performance.now) will keep running.
        // We need to adjust "last...Time" variables when resuming.
        // For simplicity in this loop, we just return.
        // BUT: We need to handle the time delta on resume.
        // Let's handle that in togglePause.
        animationFrameId = requestAnimationFrame(gameLoop);
        return;
    }

    checkInvincibility(timestamp);
    updatePlayer();
    manageObstacles(timestamp);
    managePowerups(timestamp);
    manageCoins(timestamp);
    manageClouds();
    checkCollisions(timestamp);
    updateDifficulty(); // Check if things need to get harder

    score++;
    scoreDisplay.innerText = "Score: " + Math.floor(score / 10);

    animationFrameId = requestAnimationFrame(gameLoop);
}

// --- PLAYER PHYSICS & MOVEMENT ---

function updatePlayer() {
    velocityY -= CONFIG.gravity;
    playerY += velocityY;

    if (playerY < CONFIG.groundHeight) {
        playerY = CONFIG.groundHeight;
        velocityY = 0;
        jumpCount = 0;
    }

    if (playerY === CONFIG.groundHeight) {
        if (keys.right) velocityX = CONFIG.moveSpeed;
        else if (keys.left) velocityX = -CONFIG.moveSpeed;
        else velocityX = 0;
    }

    playerX += velocityX;

    const maxForward = window.innerWidth * 0.6;
    const maxBack = 10;

    if (playerX > maxForward) playerX = maxForward;
    if (playerX < maxBack) playerX = maxBack;

    player.style.bottom = playerY + 'px';
    player.style.left = playerX + 'px';

    // --- PLAYER VISUALS (Flip, Jump, Crouch) ---

    // Update Facing Direction
    if (keys.left) facingDirection = -1;
    else if (keys.right) facingDirection = 1;

    let currentScale = 1;

    // Sprites & Scale
    if (keys.down && playerY === CONFIG.groundHeight) {
        // Crouch - 30% smaller
        player.style.backgroundImage = "url('images/player_crouch.png')";
        currentScale = 0.7;
    } else if (playerY > CONFIG.groundHeight) {
        // Jump - 26% bigger
        player.style.backgroundImage = "url('images/player_jump.png')";
        currentScale = 1.26;
    } else {
        // Run/Idle
        if (!isInvincible || (isInvincible && !player.style.backgroundImage.includes('powerup'))) {
            player.style.backgroundImage = "url('images/player.png')";
        }
        currentScale = 1;
    }

    // Apply Transform (Flip + Scale)
    player.style.transform = `scaleX(${facingDirection * currentScale}) scaleY(${currentScale})`;
}

// --- OBSTACLE LOGIC ---

function createObstacle(type) {
    const obs = document.createElement('div');
    obs.classList.add('obstacle', type);
    obs.style.right = '-100px';

    let startY = CONFIG.groundHeight;

    if (type === 'bad2') {
        const minFly = 150;
        const maxFly = window.innerHeight * 0.6;
        startY = Math.floor(Math.random() * (maxFly - minFly) + minFly);
        obs.dataset.initialY = startY;
    }

    obs.style.bottom = startY + 'px';

    if (type === 'bad1') {
        obs.dataset.state = 'walking';
        obs.dataset.timer = 0;
        obs.dataset.moveDir = -1;
        obs.dataset.jumpVelocity = 0;
        obs.dataset.y = startY;
    }

    gameContainer.appendChild(obs);
}

function manageObstacles(timestamp) {
    if (timestamp - lastObstacleTime > (Math.random() * (CONFIG.spawnRateMax - CONFIG.spawnRateMin) + CONFIG.spawnRateMin)) {
        const type = Math.random() < 0.5 ? 'bad1' : 'bad2';
        createObstacle(type);
        lastObstacleTime = timestamp;
    }

    const obstacles = document.querySelectorAll('.obstacle');

    obstacles.forEach(obs => {
        let currentRight = parseFloat(obs.style.right || -100);

        if (obs.classList.contains('bad1')) {
            let state = obs.dataset.state;
            let timer = parseInt(obs.dataset.timer || 0);
            let moveDir = parseInt(obs.dataset.moveDir || -1);
            let y = parseFloat(obs.dataset.y);
            let jumpVel = parseFloat(obs.dataset.jumpVelocity || 0);

            if (state === 'walking') {
                currentRight += CONFIG.scrollSpeed;
                currentRight -= (moveDir * 2);
                if (Math.random() < 0.01) {
                    state = 'shaking';
                    timer = 60;
                    obs.classList.add('shaking');
                }
            } else if (state === 'shaking') {
                currentRight += CONFIG.scrollSpeed;
                timer--;
                if (timer <= 0) {
                    state = 'jumping';
                    obs.classList.remove('shaking');
                    jumpVel = 25;
                    playSound('badjump');
                }
            } else if (state === 'jumping') {
                currentRight += CONFIG.scrollSpeed;
                jumpVel -= 1.5;
                y += jumpVel;
                if (y <= CONFIG.groundHeight) {
                    y = CONFIG.groundHeight;
                    state = 'walking';
                    moveDir = Math.random() < 0.5 ? -1 : 1;
                }
            }

            obs.dataset.state = state;
            obs.dataset.timer = timer;
            obs.dataset.moveDir = moveDir;
            obs.dataset.y = y;
            obs.dataset.jumpVelocity = jumpVel;
            obs.style.bottom = y + 'px';

        } else {
            currentRight += CONFIG.scrollSpeed;
        }

        obs.style.right = currentRight + 'px';

        if (currentRight > window.innerWidth + 100) obs.remove();

        if (obs.classList.contains('bad2')) {
            if (Math.random() < CONFIG.bombDropChance) dropBomb(obs);
            if (Math.random() < CONFIG.bad2SwoopChance && !obs.classList.contains('swooping')) {
                obs.classList.add('swooping');
                playSound('swoop');
                let startY = obs.dataset.initialY;
                obs.animate([
                    { bottom: startY + 'px' },
                    { bottom: (CONFIG.groundHeight + 20) + 'px', offset: 0.5 },
                    { bottom: startY + 'px' }
                ], { duration: 1200 });
                setTimeout(() => { obs.classList.remove('swooping') }, 1200);
            }
        }
    });

    const bombs = document.querySelectorAll('.bomb');
    bombs.forEach(b => {
        let r = parseFloat(b.style.right);
        let bottom = parseFloat(b.style.bottom);
        r += CONFIG.scrollSpeed;
        bottom -= 6;
        b.style.right = r + 'px';
        b.style.bottom = bottom + 'px';
        if (bottom < 0) b.remove();
    });
}

function dropBomb(parent) {
    const bomb = document.createElement('div');
    bomb.classList.add('obstacle', 'bomb');
    bomb.style.right = parent.style.right;
    bomb.style.bottom = (parseFloat(parent.style.bottom) - 20) + 'px';
    gameContainer.appendChild(bomb);
    playSound('bomb');
}

// --- POWERUP LOGIC ---
function createPowerup() {
    const pu = document.createElement('div');
    pu.classList.add('powerup');
    pu.style.right = '-100px';
    const baseHeight = CONFIG.groundHeight + Math.floor(Math.random() * 100 + 100);
    pu.dataset.baseY = baseHeight;
    pu.style.bottom = baseHeight + 'px';
    pu.style.width = '40px';
    pu.style.height = '40px';
    pu.style.backgroundImage = "url('images/powerup.png')";
    pu.style.backgroundSize = 'contain';
    pu.style.position = 'absolute';
    gameContainer.appendChild(pu);
}

function managePowerups(timestamp) {
    if (timestamp - lastPowerupTime > CONFIG.powerupSpawnIntervalMin) {
        if (Math.random() < 0.1 || timestamp - lastPowerupTime > CONFIG.powerupSpawnIntervalMax) {
            createPowerup();
            lastPowerupTime = timestamp;
        }
    }

    const powerups = document.querySelectorAll('.powerup');
    powerups.forEach(pu => {
        let currentRight = parseFloat(pu.style.right || -100);
        currentRight += CONFIG.scrollSpeed;
        pu.style.right = currentRight + 'px';
        if (currentRight > window.innerWidth + 100) {
            pu.remove();
            return;
        }
        const baseY = parseFloat(pu.dataset.baseY);
        const cycle = Math.sin(timestamp * CONFIG.powerupMoveFrequency);
        const newBottom = baseY + (cycle * CONFIG.powerupMoveAmplitude);
        pu.style.bottom = newBottom + 'px';
    });
}
// --- COLLISION DETECTION ---

function checkCollisions(timestamp) {
    const playerRect = player.getBoundingClientRect();

    // Default Hitbox
    let hitBox = {
        left: playerRect.left + 15,
        right: playerRect.right - 15,
        top: playerRect.top + 10,
        bottom: playerRect.bottom - 10
    };

    // Crouch Hitbox Reduction
    if (keys.down && playerY === CONFIG.groundHeight) {
        hitBox.top += 30; // Lower the top of the hitbox significantly
    }

    const obstacles = document.querySelectorAll('.obstacle');
    const powerups = document.querySelectorAll('.powerup');
    const coinsList = document.querySelectorAll('.coin');

    // Obstacles
    obstacles.forEach(obs => {
        const obsRect = obs.getBoundingClientRect();
        const obsHitBox = {
            left: obsRect.left + 10,
            right: obsRect.right - 10,
            top: obsRect.top + 10,
            bottom: obsRect.bottom - 10
        };

        if (
            hitBox.right > obsHitBox.left &&
            hitBox.left < obsHitBox.right &&
            hitBox.bottom > obsHitBox.top &&
            hitBox.top < obsHitBox.bottom
        ) {
            const isBad1 = obs.classList.contains('bad1');
            const isBad2 = obs.classList.contains('bad2');
            const isBomb = obs.classList.contains('bomb');
            const isJumping = obs.dataset.state === 'jumping';
            const isFalling = velocityY < 0;
            // Increased tolerance for top hit (was +20)
            const hitTop = (hitBox.bottom - velocityY) <= (obsHitBox.top + 40);

            // Allow stomping Bad1 (if not jumping) AND Bad2 (always, unless it's a bomb)
            // Bomb is NOT stompable
            if ((isBad1 && !isJumping || isBad2) && !isBomb && isFalling && hitTop) {
                obs.remove();
                velocityY = 15;
                score += 50;
                playSound('stomp');
            } else {
                if (!isInvincible) {
                    // LOSE A LIFE
                    lives--;
                    updateLivesUI();
                    if (lives <= 0) {
                        gameOver();
                    } else {
                        activateInvincibility(HIT_INVINCIBILITY_DURATION, true);
                        playSound('bomb'); // Ouch sound
                    }
                } else {
                    // If invincible from powerup (not hit), destroy obstacle
                    // If invincible from hit, just ignore collision (pass through)
                    if (player.style.backgroundImage.includes('powerup')) {
                        obs.remove();
                    }
                }
            }
        }
    });

    // Powerups
    powerups.forEach(pu => {
        const puRect = pu.getBoundingClientRect();
        if (
            hitBox.right > puRect.left &&
            hitBox.left < puRect.right &&
            hitBox.bottom > puRect.top &&
            hitBox.top < puRect.bottom
        ) {
            pu.remove();
            activateInvincibility();
        }
    });

    // Coins
    coinsList.forEach(c => {
        const cRect = c.getBoundingClientRect();
        if (
            hitBox.right > cRect.left &&
            hitBox.left < cRect.right &&
            hitBox.bottom > cRect.top &&
            hitBox.top < cRect.bottom
        ) {
            c.remove();
            coins++;
            playSound('coin');

            if (coins >= 10) {
                coins -= 10;
                lives++;
                updateLivesUI();
                playSound('life');
            }
            updateCoinsUI();
        }
    });
}

function gameOver() {
    gameRunning = false;
    sounds.music.pause();
    cancelAnimationFrame(animationFrameId);
    gameOverScreen.style.display = 'flex';
}

function togglePause() {
    if (!gameRunning) return;

    isPaused = !isPaused;

    if (isPaused) {
        pauseScreen.style.display = 'flex';
        sounds.music.pause();
        pauseBtn.innerText = "▶️";
        // We don't cancel animation frame so the loop keeps running (but doing nothing)
        // This keeps the "timestamp" in requestAnimationFrame flowing, but we might need to adjust timers.
        // Actually, it's better to cancel it or handle time drift. 
        // Simple approach: On resume, we just let it continue. 
        // The spawn timers use (timestamp - lastTime). If we pause for 10s, timestamp increases by 10000.
        // So immediately after resume, (timestamp - lastTime) will be huge, triggering spawns.
        // We need to record WHEN we paused.
        pauseStartTime = performance.now();
    } else {
        pauseScreen.style.display = 'none';
        if (musicState > 0) sounds.music.play();
        pauseBtn.innerText = "⏸️";

        // Adjust timers for the duration we were paused
        const pauseDuration = performance.now() - pauseStartTime;
        lastObstacleTime += pauseDuration;
        lastPowerupTime += pauseDuration;
        lastCoinTime += pauseDuration;
        invincibilityEndTime += pauseDuration;
    }
    pauseBtn.blur();
}

let pauseStartTime = 0;
