// =====================
// Screens
// =====================
const homeScreen = document.getElementById("home");
const loadingScreen = document.getElementById("loading");
const gameScreen = document.getElementById("game");

const startBtn = document.getElementById("startBtn");
const homeBtn = document.getElementById("homeBtn");

const storyBtn = document.getElementById("storyBtn");
const closeStoryBtn = document.getElementById("closeStoryBtn");

function showScreen(name){
  homeScreen.classList.remove("active");
  loadingScreen.classList.remove("active");
  gameScreen.classList.remove("active");

  if(name === "home") homeScreen.classList.add("active");
  if(name === "loading") loadingScreen.classList.add("active");
  if(name === "game") gameScreen.classList.add("active");
}

// =====================
// HUD
// =====================
const timeText = document.getElementById("timeText");
const livesText = document.getElementById("livesText");
const countText = document.getElementById("countText");
const totalText = document.getElementById("totalText");

// =====================
// World
// =====================
const viewport = document.getElementById("viewport");
const world = document.getElementById("world");
const turtleEl = document.getElementById("turtle");

// =====================
// Modal
// =====================
const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const modalActions = document.getElementById("modalActions");
const storyModal = document.getElementById("storyModal");

let paused = false;

// =====================
// Game config
// =====================
const GAME_TIME = 45;         // seconds
const START_LIVES = 3;
const speed = 12;

// Collision feel tuning (fixes “invisible border” feeling)
const PLAYER_R = 24;   // turtle collision radius
const TREASURE_R = 18; // smaller treasure radius = feels like real touch

const TREASURES = [
  { src: "assets/strawberry.png", title: "Strawberry found! 🍓", text: "A sweet little treasure for your turtle boo ♡" },
  { src: "assets/pink-cherry.png", title: "Cherries found! 🍒", text: "Two little hearts on a stem… keep going!" },
  { src: "assets/leaf.png", title: "Leaf found! 🍃", text: "A soft leaf for the trail—almost there!" },
];

const OBSTACLES = [
  { src: "assets/rock.png", name: "rock" },
];

const BIRD = { src: "assets/bird.png", name: "bird" };
const GOAL_SRC = "assets/turtle-boo.png"; // your turtle boo

// State
let player = { x: 0, y: 0 };
let treasures = [];   // {el, data, x, y, r}
let obstacles = [];   // {el, data, x, y, r}
let goal = null;      // {el, x, y, locked, r}
let collected = 0;

// Bird state
let birds = []; // { el, x, y, speed, r }
let lastBirdSpawn = 0;

const BIRD_SPAWN_EVERY_MS = 1200;
const BIRD_SPEED_MIN = 3.2;
const BIRD_SPEED_MAX = 5.2;
const MAX_BIRDS = 3;

let timeLeft = GAME_TIME;
let lives = START_LIVES;
let timerId = null;

let warned = false;

// =====================
// Story Modal
// =====================
function openStory(){
  storyModal.classList.add("show");
  storyModal.setAttribute("aria-hidden", "false");
}

function closeStory(){
  storyModal.classList.remove("show");
  storyModal.setAttribute("aria-hidden", "true");
}

storyBtn.addEventListener("click", openStory);
closeStoryBtn.addEventListener("click", closeStory);

// click backdrop closes
storyModal.addEventListener("click", (e) => {
  if (e.target === storyModal) closeStory();
});


// =====================
// Helpers
// =====================
function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function overlaps(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.hypot(dx, dy) < (ar + br);
}

function rand(min, max){ return Math.random() * (max - min) + min; }

function openModal(title, text, buttons = null) {
  paused = true;
  modalTitle.textContent = title;
  modalBody.textContent = text;
  modalActions.innerHTML = "";

  const makeBtn = (label, type = "primary", onClick = () => closeModal()) => {
    const btn = document.createElement("button");
    btn.className = "btn" + (type === "ghost" ? " ghost" : "");
    btn.textContent = label;
    btn.addEventListener("click", onClick, { once: true });
    return btn;
  };

  if (!buttons){
    modalActions.appendChild(makeBtn("Continue"));
  } else {
    buttons.forEach(b => {
      modalActions.appendChild(makeBtn(b.label, b.type, b.onClick));
    });
  }

  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
}

function closeModal(){
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
  paused = false;
}

modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

function render(){
  turtleEl.style.left = player.x + "px";
  turtleEl.style.top = player.y + "px";
}

// Remove spawned elements
function clearWorld(){
  treasures.forEach(t => t.el.remove());
  obstacles.forEach(o => o.el.remove());
  birds.forEach(b => b.el.remove());
  if (goal?.el) goal.el.remove();

  treasures = [];
  obstacles = [];
  birds = [];
  goal = null;

  collected = 0;
  countText.textContent = "0";
}

// =====================
// Spawning
// =====================
function spawnPoint(margin = 60){
  const w = viewport.clientWidth;
  const h = viewport.clientHeight;
  return {
    x: rand(margin, w - margin),
    y: rand(margin, h - margin)
  };
}

function spawnTreasure(data){
  const p = spawnPoint(70);

  const el = document.createElement("div");
  el.className = "item";
  el.style.left = p.x + "px";
  el.style.top = p.y + "px";

  const img = document.createElement("img");
  img.src = data.src;
  img.alt = "treasure";
  img.draggable = false;

  el.appendChild(img);
  world.appendChild(el);

  treasures.push({ el, data, x: p.x, y: p.y, r: TREASURE_R });
}

function spawnObstacleAt(data, x, y){
  const el = document.createElement("div");
  el.className = "obstacle";
  el.style.left = x + "px";
  el.style.top = y + "px";

  const img = document.createElement("img");
  img.src = data.src;
  img.alt = data.name;
  img.draggable = false;

  el.appendChild(img);
  world.appendChild(el);

  obstacles.push({ el, data, x, y, r: 24 });
}

function spawnGoal(){
  const p = spawnPoint(80);

  const el = document.createElement("div");
  el.className = "goal locked";
  el.style.left = p.x + "px";
  el.style.top = p.y + "px";

  const img = document.createElement("img");
  img.src = GOAL_SRC;
  img.alt = "turtle boo";
  img.draggable = false;

  el.appendChild(img);
  world.appendChild(el);

  goal = { el, x: p.x, y: p.y, locked: true, r: 40 };
}

// =====================
// Bird Spawning
// =====================
function spawnBird(){
  const w = viewport.clientWidth;

  let x = rand(70, w - 70);
  if (Math.abs(x - player.x) < 90) {
    x = clamp(x + (Math.random() < 0.5 ? -120 : 120), 70, w - 70);
  }

  const y = -40;

  const el = document.createElement("div");
  el.className = "obstacle";
  el.style.left = x + "px";
  el.style.top = y + "px";

  const img = document.createElement("img");
  img.src = BIRD.src;
  img.alt = "bird";
  img.draggable = false;

  el.appendChild(img);
  world.appendChild(el);

  const speed = rand(BIRD_SPEED_MIN, BIRD_SPEED_MAX);

  birds.push({ el, x, y, speed, r: 45 });
}

// =====================
// Game lifecycle
// =====================
function resetHUD(){
  timeLeft = GAME_TIME;
  lives = START_LIVES;

  timeText.textContent = String(timeLeft);
  livesText.textContent = String(lives);
}

function stopTimer(){
  if (timerId) clearInterval(timerId);
  timerId = null;
}

function startTimer(){
  stopTimer();
  timerId = setInterval(() => {
    if (!gameScreen.classList.contains("active")) return;
    if (paused) return;

    timeLeft--;
    timeText.textContent = String(timeLeft);

    if (!warned && timeLeft === 10){
      warned = true;
      openModal("Hurry… 🫧", "Your turtle boo is about to leave… you only have 10 seconds!");
    }

    if (timeLeft <= 0){
      stopTimer();
      gameOver("Too late… 💔", "Your turtle boo left before you could make it in time. Want to try again?");
    }
  }, 1000);
}

function startGame(){
  clearWorld();
  resetHUD();
  warned = false;

  // Reset bird loop timing each new game
  lastBirdSpawn = 0;
  lastFrame = 0;

  // player starts near left-middle
  const h = viewport.clientHeight;
  player.x = 70;
  player.y = h / 2;
  render();

  // treasures
  const treasureCount = 6;
  totalText.textContent = String(treasureCount);

  for (let i = 0; i < treasureCount; i++){
    const t = TREASURES[Math.floor(Math.random() * TREASURES.length)];
    spawnTreasure(t);
  }

  // obstacles (rocks) — place around middle/right-middle for fairness
  const w = viewport.clientWidth;
  const hh = viewport.clientHeight;

  const rockXMin = w * 0.45;
  const rockXMax = w * 0.78;
  const rockYMin = hh * 0.25;
  const rockYMax = hh * 0.75;

  spawnObstacleAt(
    OBSTACLES[0],
    rand(rockXMin, rockXMax),
    rand(rockYMin, rockYMax)
  );

  spawnObstacleAt(
    OBSTACLES[0],
    rand(rockXMin, rockXMax),
    rand(rockYMin, rockYMax)
  );

  // boo goal (locked until all collected)
  spawnGoal();

  startTimer();
}

function gameOver(title, text){
  paused = true;
  openModal(title, text, [
    {
      label: "Restart",
      type: "primary",
      onClick: () => {
        closeModal();
        startGame();
      }
    },
    {
      label: "Back to Home",
      type: "ghost",
      onClick: () => {
        closeModal();
        showScreen("home");
      }
    }
  ]);
}

function winGame(){
  stopTimer();
  paused = true;
  openModal("You made it! ♡", "You reached your turtle boo just in time! Want to play again?", [
    {
      label: "Play again",
      type: "primary",
      onClick: () => {
        closeModal();
        startGame();
      }
    },
    {
      label: "Back to Home",
      type: "ghost",
      onClick: () => {
        closeModal();
        showScreen("home");
      }
    }
  ]);
}

// =====================
// Bird movement loop
// =====================
let rafId = null;
let lastFrame = 0;

function gameLoop(ts){
  if (!lastFrame) lastFrame = ts;
  const dt = ts - lastFrame;
  lastFrame = ts;

  if (gameScreen.classList.contains("active") && !paused){
    let birdHitThisFrame = false;

    // spawn birds over time
    lastBirdSpawn += dt;
    while (lastBirdSpawn >= BIRD_SPAWN_EVERY_MS){
      lastBirdSpawn -= BIRD_SPAWN_EVERY_MS;
      if (birds.length < MAX_BIRDS){
        spawnBird();
      }
    }

    // move birds
    const h = viewport.clientHeight;
    for (let i = birds.length - 1; i >= 0; i--){
      const b = birds[i];

      b.y += b.speed * (dt / 16.67);
      b.x += Math.sin((ts + i * 200) / 250) * 0.6;

      b.el.style.top = b.y + "px";
      b.el.style.left = b.x + "px";

      // collision with turtle
      if (overlaps(player.x, player.y, PLAYER_R, b.x, b.y, b.r)){
        lives--;
        livesText.textContent = String(lives);

        b.el.remove();
        birds.splice(i, 1);

        player.x = 70;
        player.y = viewport.clientHeight / 2;
        render();

        openModal("Oh no!", "The bird swooped down and caught you! Be careful!");

        if (lives <= 0){
          stopTimer();
          gameOver("Game over 💔", "You ran out of lives before reaching your turtle boo. Try again?");
        }

        birdHitThisFrame = true;
        break; // IMPORTANT: break (not return) so birds keep spawning later
      }

      if (b.y > h + 80){
        b.el.remove();
        birds.splice(i, 1);
      }
    }

    // If hit happened, we stop processing this frame (modal already paused)
    if (birdHitThisFrame) {
      // no-op
    }
  }

  rafId = requestAnimationFrame(gameLoop);
}

// =====================
// Collisions
// =====================
function tryCollect(){
  for (let i = treasures.length - 1; i >= 0; i--){
    const t = treasures[i];
    if (overlaps(player.x, player.y, PLAYER_R, t.x, t.y, t.r)){
      t.el.remove();
      treasures.splice(i, 1);

      collected++;
      countText.textContent = String(collected);

      if (collected === Number(totalText.textContent) && goal){
        goal.locked = false;
        goal.el.classList.remove("locked");

        setTimeout(() => {
          openModal("Go! 💘", "You got everything—your boo is waiting at the end of the trail!");
        }, 250);
      }

      openModal(t.data.title, t.data.text);
      break;
    }
  }
}

function hitObstacle(){
  for (let i = 0; i < obstacles.length; i++){
    const o = obstacles[i];
    if (overlaps(player.x, player.y, PLAYER_R, o.x, o.y, o.r)){
      lives--;
      livesText.textContent = String(lives);

      player.x = 70;
      player.y = viewport.clientHeight / 2;
      render();

      openModal("Ouch! 😵‍💫", "You bumped into a rock! Watch your steps and keep going!");

      if (lives <= 0){
        stopTimer();
        gameOver("Game over 💔", "Your turtle ran out of lives… and couldn’t reach their boo. Try again?");
      }
      break;
    }
  }
}

function tryGoal(){
  if (!goal) return;
  if (goal.locked) return;

  if (overlaps(player.x, player.y, PLAYER_R, goal.x, goal.y, goal.r)){
    winGame();
  }
}

// =====================
// Movement (Arrow keys)
// =====================
document.addEventListener("keydown", (e) => {
  if (!gameScreen.classList.contains("active")) return;
  if (paused) return;

  let moved = false;

  if (e.key === "ArrowUp")    { player.y -= speed; moved = true; }
  if (e.key === "ArrowDown")  { player.y += speed; moved = true; }
  if (e.key === "ArrowLeft")  { player.x -= speed; moved = true; }
  if (e.key === "ArrowRight") { player.x += speed; moved = true; }

  if (!moved) return;

  // Pad should match your bigger turtle sprite
  const pad = 40;
  player.x = clamp(player.x, pad, viewport.clientWidth - pad);
  player.y = clamp(player.y, pad, viewport.clientHeight - pad);

  render();
  tryCollect();
  hitObstacle();
  tryGoal();
});

// =====================
// Workflow: Home -> Loading -> Game
// =====================
startBtn.addEventListener("click", () => {
  showScreen("loading");

  const loadingText = document.getElementById("loadingText");
  const msgs = [
    "Hiding treasures on the trail ✨",
    "Placing strawberries 🍓",
    "Scattering cherries 🍒",
    "Dropping soft little leaves 🍃",
    "Waking up the bird… (uh oh) 🐦"
  ];
  loadingText.textContent = msgs[Math.floor(Math.random() * msgs.length)];

  setTimeout(() => {
    showScreen("game");
    paused = false;
    startGame();
  }, 1600);
});

homeBtn.addEventListener("click", () => {
  stopTimer();
  showScreen("home");
});

// Start on Home
showScreen("home");

// Start the animation loop once
requestAnimationFrame(gameLoop);
