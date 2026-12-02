// Keyboard and mouse, in one place. The race reads `state` every step;
// the menu reads clicks through `consumeClick()`. Keys are tracked by
// `code` so WASD and the arrows both drive.
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
};

export function createInput(canvas) {
  const held = new Set();
  const state = {
    up: false, down: false, left: false, right: false, drift: false,
    mouseX: 0, mouseY: 0, mouseInside: false,
  };
  const clicks = [];
  let pressed = new Set();

  function keyState(code) {
    return held.has(code);
  }

  function refresh() {
    state.up = keyState('ArrowUp') || keyState('KeyW');
    state.down = keyState('ArrowDown') || keyState('KeyS');
    state.left = keyState('ArrowLeft') || keyState('KeyA');
    state.right = keyState('ArrowRight') || keyState('KeyD');
    state.drift = keyState('Space');
  }

  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) {
      e.preventDefault();
      if (!held.has(e.code)) pressed.add(e.code);
      held.add(e.code);
    } else if (e.code === 'KeyP' || e.code === 'KeyM' || e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Escape') {
      if (!held.has(e.code)) pressed.add(e.code);
      held.add(e.code);
    }
    refresh();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    refresh();
  });
  window.addEventListener('blur', () => {
    held.clear();
    refresh();
  });

  function trackMouse(e) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    state.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
    state.mouseInside = true;
  }
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mouseleave', () => { state.mouseInside = false; });
  canvas.addEventListener('mousedown', (e) => {
    trackMouse(e);
    clicks.push({ x: state.mouseX, y: state.mouseY });
  });
  // No context menu over the game: a right-click is just a click.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    state,
    /** Was this action key tapped since the last frame? Consumes it. */
    wasPressed(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    /** The oldest unhandled click, or null. */
    consumeClick() {
      return clicks.shift() || null;
    },
    /** Clear per-frame edge state after the frame is handled. */
    endFrame() {
      pressed.clear();
    },
  };
}
