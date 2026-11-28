// Keyboard and mouse for a first-person game: WASD walks, Shift sprints, Space jumps, the mouse turns
// the head under pointer lock, the left button keeps breaking the aimed block and the right button keeps
// placing the carried one, and 1 to 5 pick a block. Loss of pointer lock is what pauses the run.
export function createInput(canvas) {
  const held = new Set();
  const look = { x: 0, y: 0 };
  const mouse = { dig: false, place: false };
  let slot = -1;
  let started = false;
  let locked = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    if (/^Digit[1-5]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    if (event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.dig = false;
    mouse.place = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    if (!locked) return;
    if (event.button === 0) mouse.dig = true;
    if (event.button === 2) mouse.place = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.dig = false;
    if (event.button === 2) mouse.place = false;
  });
  window.addEventListener('mousemove', (event) => {
    if (!locked) return;
    look.x += event.movementX;
    look.y += event.movementY;
  });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (locked) started = true;
    else {
      mouse.dig = false;
      mouse.place = false;
      held.clear();
    }
  });

  function requestLock() {
    if (locked) return;
    const request = canvas.requestPointerLock();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  return {
    get locked() {
      return locked;
    },
    get started() {
      return started;
    },
    requestLock,
    /** The mouse movement since the last step, in pixels. */
    takeLook() {
      const taken = { x: look.x, y: look.y };
      look.x = 0;
      look.y = 0;
      return taken;
    },
    /** What the body is being told to do right now. */
    move() {
      const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return {
        forward,
        strafe,
        jump: held.has('Space'),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        dig: mouse.dig,
        place: mouse.place,
      };
    },
    /** The block key pressed since the last step, or -1. */
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
  };
}
