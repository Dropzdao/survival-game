// Ember Isle — input.js
// Keyboard and mouse state for the game: movement keys, action keys, and
// clicks translated to world coordinates through the camera.

export function createInput(canvas) {
  const input = {
    left: false, right: false, up: false, down: false,
    // Edge-triggered actions, consumed by main.js each frame.
    clicked: null, // {wx, wy} in world coordinates
    pressedKeys: [],
    mouseX: 0, mouseY: 0,
  };

  const keyMap = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
  };

  window.addEventListener('keydown', (e) => {
    const dir = keyMap[e.code];
    if (dir) {
      input[dir] = true;
      e.preventDefault();
    }
    if (['KeyE', 'KeyQ', 'KeyF', 'KeyC', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Escape', 'Enter', 'Space'].includes(e.code)) {
      if (!input.pressedKeys.includes(e.code)) input.pressedKeys.push(e.code);
      if (e.code === 'Space') e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    const dir = keyMap[e.code];
    if (dir) input[dir] = false;
  });
  window.addEventListener('blur', () => {
    input.left = input.right = input.up = input.down = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
    input.clicked = { cx: input.mouseX, cy: input.mouseY, button: e.button };
  });

  input.consumeKeys = () => {
    const keys = input.pressedKeys;
    input.pressedKeys = [];
    return keys;
  };
  input.consumeClick = () => {
    const c = input.clicked;
    input.clicked = null;
    return c;
  };
  return input;
}
