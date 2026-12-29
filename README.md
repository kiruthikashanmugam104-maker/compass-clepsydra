# Compass Clepsydra

A browser-based nautical navigation game developed as a college project. Compass Clepsydra combines compass-based navigation, water-level control, temperature cycles, timing, and hazard avoidance in a responsive canvas experience.

## Project Description

Compass Clepsydra places the player in charge of charting a safe voyage through increasingly challenging sea conditions. The player controls a vessel, adjusts a compass needle to match a target azimuth, and maintains the required clepsydra water level. Completing the objectives opens the navigation gate and advances the expedition.

The game uses a single-page HTML interface and the HTML5 Canvas API for its game environment, with JavaScript managing gameplay logic and CSS providing the nautical instrument styling.

## Game Objective

Complete both levels by matching the required compass azimuth and water-level objectives before the timer expires.

- Collect chronometers to increase the score and replenish time and water.
- Avoid storm hazards that reduce time and water.
- Use the compass needle and clepsydra instruments to meet the gate conditions.
- Clear Level 1 to unlock the more challenging Level 2.
- Complete both Level 2 lane targets and the shifting azimuth to win.

## Technologies Used

- **HTML5** - Page structure and Canvas element
- **CSS3** - Responsive nautical interface and instrument styling
- **JavaScript (ES6+)** - Game loop, controls, collisions, state management, canvas rendering
- **HTML5 Canvas API** - Sea chart, vessels, hazards, particles, and visual effects
- **Web Audio API** - Optional in-game sound effects
- **Local Storage** - Best-score persistence

## Gameplay Features

- Responsive HTML5 Canvas game environment
- Compass azimuth and heading displays
- Water-level and temperature instruments
- Score, best score, timer, and gate-status indicators
- Collectible chronometers and score bonuses
- Storm hazard collisions and invulnerability periods
- Particle effects and vessel wake effects
- Optional sound effects
- Persistent best-score storage
- Level transition with instructions and objectives
- Persistent Level 2 unlocking after Level 1 completion
- Pause/resume with the Pause button or Escape key
- Dual water-vessel reserves in Level 2
- Victory and game-over screens
- Keyboard, mouse, and touch-control support

## Levels

### Level 1 - The Meridian

Level 1 is a guided starter stage with a calm cartographer sea chart.

- One vessel
- 90-second timer
- Target azimuth: **225 degrees**
- Target water level: **65 percent**
- Slower water changes
- No storm hazards
- Wide beginner-friendly matching tolerances

Complete the azimuth and water objectives to open the gate and transition to Level 2.

### Level 2 - The Veiled Current

Level 2 is a dual-target challenge with two vessel lanes.

- North and south vessel lanes
- 50-second timer
- Two water targets: **35 percent** in the north lane and **75 percent** in the south lane
- Shifting declination azimuth
- Faster temperature expansion/contraction cycles
- Storm hazards that reduce water and shift the target azimuth
- Vessel switching between lanes

Complete both water targets and align the compass with the shifting azimuth to win.

## Controls

### Desktop

| Action | Control |
|---|---|
| Move vessel | **W, A, S, D** or **Arrow keys** |
| Turn compass needle | **Left/Right Arrow** or **mouse/touch drag** on the sea chart |
| Switch vessels in Level 2 | **Q** for north lane, **E** for south lane |
| Start game | **Start game** button |
| Restart game | **Restart** button |
| Pause/resume | **Pause** button or **Escape** |
| Toggle sound | Sound button |

> On the sea chart, **WASD** and the arrow keys control vessel movement. The left/right arrow keys adjust the compass needle.

### Touch Devices

- Use the on-screen movement buttons to steer.
- Drag on the sea chart to adjust the compass needle.
- Use the North lane and South lane buttons to switch vessels in Level 2.

## Testing

The game was tested in a normal desktop browser using its file-based page and normal Start, Restart, Pause, and Resume interactions.

Tested areas include:

- Initial page load and Canvas rendering
- Start game button
- Restart reset behavior
- Pause and resume behavior
- Timer and score updates
- Compass keyboard and pointer movement
- Level 1 objective matching
- Level 1 to Level 2 transition
- Level 2 vessel switching
- Independent north/south water reserves
- Storm hazard collisions and declination shifts
- Level 2 victory condition
- Timer-expiration game-over condition
- Local best-score and unlocked-level persistence
- JavaScript console error monitoring

Static checks also covered JavaScript syntax, HTML structure, DOM bindings, CSS rule structure, and Git whitespace.

## Browser Compatibility

Compass Clepsydra is intended for current desktop browsers, including Chromium-based browsers, Firefox, and Microsoft Edge. JavaScript, Canvas 2D, CSS animations, Web Audio, and Local Storage support are required.

## Installation

### Prerequisites

- A modern desktop or mobile browser
- Git, if cloning from GitHub
- A local web server is recommended for consistent browser behavior

### Clone the Repository

```bash
git clone https://github.com/kiruthikashanmugam104-maker/compass-clepsydra.git
cd compass-clepsydra
```

If Git is unavailable, download the repository as a ZIP file from GitHub and extract it.

## Run Locally

### Option 1: VS Code Live Server

1. Open the project folder in Visual Studio Code.
2. Install the **Live Server** extension.
3. Open `index.html`.
4. Select **Open with Live Server**.

### Option 2: Python Local Server

From the project directory, run:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

### Option 3: Direct Browser Opening

Open `index.html` directly in a modern browser. A local server is recommended when testing browser storage and audio behavior.

## Project Structure

```text
compass-clepsydra/
├── index.html      # Page structure and game interface
├── style.css       # Responsive nautical interface styling
├── script.js       # Game loop, levels, controls, collision and state logic
└── README.md       # Project documentation
```

## GitHub Repository

- **Repository:** [kiruthikashanmugam104-maker/compass-clepsydra](https://github.com/kiruthikashanmugam104-maker/compass-clepsydra)
- **Main project files:** `index.html`, `style.css`, `script.js`

To contribute:

```bash
git add .
git commit -m "Update Compass Clepsydra"
git push origin main
```

## Project Status

Compass Clepsydra is a complete two-level browser game suitable for demonstration and academic evaluation.

## License

This project was created for academic use. Add a license file if the project is intended for public reuse or distribution.
