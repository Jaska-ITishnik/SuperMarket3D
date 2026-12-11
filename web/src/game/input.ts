/**
 * Keyboard + mouse (Pointer Lock, with drag-to-look fallback) and touch (left-half joystick,
 * right-half look). Movement is read by the player each frame; actions fire callbacks.
 */
export class Input {
  readonly keys = new Set<string>();
  lookX = 0;
  lookY = 0;
  stickX = 0;
  stickY = 0;
  enabled = false;
  touch = matchMedia('(pointer: coarse)').matches;

  private dragging = false;
  private stickId: number | null = null;
  private lookId: number | null = null;
  private stickOrigin = [0, 0];
  private lastLook = [0, 0];
  private readonly joy: HTMLElement;
  private readonly knob: HTMLElement;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sens: () => number,
    private readonly onTake: () => void,
  ) {
    this.joy = document.createElement('div');
    this.joy.className = 'joy';
    this.joy.hidden = true;
    this.knob = document.createElement('div');
    this.knob.className = 'joy-knob';
    this.joy.append(this.knob);
    document.body.append(this.joy);

    addEventListener('keydown', (e) => {
      if (!this.enabled || (e.target as HTMLElement).closest?.('input,select,textarea')) return;
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      if (this.locked) this.onTake();
      else this.lock();
      this.dragging = true;
      this.lastLook = [e.clientX, e.clientY];
    });
    addEventListener('mouseup', () => (this.dragging = false));
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked) this.look(e.movementX, e.movementY);
      else if (this.dragging && !this.touch) {
        this.look(e.clientX - this.lastLook[0], e.clientY - this.lastLook[1]);
        this.lastLook = [e.clientX, e.clientY];
      }
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || !this.enabled) return;
      this.touch = true;
      if (e.clientX < innerWidth * 0.45 && this.stickId === null) {
        this.stickId = e.pointerId;
        this.stickOrigin = [e.clientX, e.clientY];
        this.joy.hidden = false;
        this.joy.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        this.knob.style.transform = '';
      } else if (this.lookId === null) {
        this.lookId = e.pointerId;
        this.lastLook = [e.clientX, e.clientY];
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) {
        const R = 56;
        let dx = e.clientX - this.stickOrigin[0];
        let dy = e.clientY - this.stickOrigin[1];
        const L = Math.hypot(dx, dy);
        if (L > R) {
          dx *= R / L;
          dy *= R / L;
        }
        this.stickX = dx / R;
        this.stickY = -dy / R;
        this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      } else if (e.pointerId === this.lookId) {
        this.look((e.clientX - this.lastLook[0]) * 1.6, (e.clientY - this.lastLook[1]) * 1.6);
        this.lastLook = [e.clientX, e.clientY];
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.stickId) {
        this.stickId = null;
        this.stickX = this.stickY = 0;
        this.joy.hidden = true;
      }
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  lock() {
    if (this.touch || !this.canvas.requestPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {
        /* not allowed here (e.g. iframe): drag-to-look still works */
      });
    } catch {
      /* ignore */
    }
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) {
      this.keys.clear();
      this.stickX = this.stickY = 0;
      this.stickId = this.lookId = null;
      this.joy.hidden = true;
      this.unlock();
    }
  }

  private look(dx: number, dy: number) {
    const s = 0.0022 * this.sens();
    this.lookX += dx * s;
    this.lookY += dy * s;
  }

  /** Forward / strafe in -1..1 and whether running. */
  move(): { f: number; s: number; run: boolean } {
    const k = this.keys;
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stickY;
    let s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stickX;
    const L = Math.hypot(f, s);
    if (L > 1) {
      f /= L;
      s /= L;
    }
    return { f, s, run: k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.stickX, this.stickY) > 0.95 };
  }

  consumeLook(): [number, number] {
    const r: [number, number] = [this.lookX, this.lookY];
    this.lookX = this.lookY = 0;
    return r;
  }
}
