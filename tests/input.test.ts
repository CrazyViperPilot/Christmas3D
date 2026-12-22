import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Engine } from '../src/core/Engine';
import { EventBus } from '../src/core/EventBus';
import { InputManager } from '../src/input/InputManager';
import { VRKeyboard } from '../src/ui/VRKeyboard';

type Hand = 'left' | 'right' | 'none';

/** InputManager on a fake engine: two plain groups play the controller slots. */
function createInput(inXR: boolean) {
  const slots = [new THREE.Group(), new THREE.Group()];
  const grips = [new THREE.Group(), new THREE.Group()];
  const bus = new EventBus();
  const state = { inXR };
  const engine = {
    renderer: {
      xr: {
        getController: (i: number) => slots[i],
        getControllerGrip: (i: number) => grips[i],
      },
    },
    playerRig: new THREE.Group(),
    canvas: document.createElement('canvas'),
    camera: new THREE.PerspectiveCamera(),
    isInXR: () => state.inXR,
  } as unknown as Engine;
  const input = new InputManager(engine, bus);
  const launcherTool = new THREE.Group();
  const lassoTool = new THREE.Group();
  input.attachLauncherTool(launcherTool);
  input.attachLassoTool(lassoTool);
  return { input, bus, state, slots, launcherTool, lassoTool, camera: engine.camera };
}

const createXrInput = () => createInput(true);

function connect(slot: THREE.Group, handedness: Hand): void {
  slot.dispatchEvent({ type: 'connected', data: { handedness } } as never);
}

function disconnect(slot: THREE.Group): void {
  slot.dispatchEvent({ type: 'disconnected' } as never);
}

const press = (code: string, key = code): boolean =>
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key, cancelable: true }));
const release = (code: string): boolean =>
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));

describe('Werkzeuge in VR', () => {
  it.each([
    ['left', 'right'],
    ['right', 'left'],
  ] as const)('Werfer sitzt rechts bei Reihenfolge %s, %s', (first, second) => {
    const { slots, launcherTool, lassoTool } = createXrInput();
    connect(slots[0], first);
    connect(slots[1], second);
    const right = first === 'right' ? slots[0] : slots[1];
    const left = first === 'right' ? slots[1] : slots[0];
    expect(launcherTool.parent).toBe(right);
    expect(lassoTool.parent).toBe(left);
  });

  it.each(['left', 'right'] as const)(
    'ein einzelner Controller (%s) trägt nur sein eigenes Werkzeug',
    (hand) => {
      const { slots, launcherTool, lassoTool } = createXrInput();
      connect(slots[0], hand);
      const [held, waiting] =
        hand === 'right' ? [launcherTool, lassoTool] : [lassoTool, launcherTool];
      expect(held.parent).toBe(slots[0]);
      expect(waiting.parent).toBe(slots[1]);
    }
  );

  it('folgt den Controllern, wenn sie sich in anderer Reihenfolge neu verbinden', () => {
    const { slots, launcherTool, lassoTool } = createXrInput();
    connect(slots[0], 'right');
    connect(slots[1], 'left');
    disconnect(slots[0]);
    disconnect(slots[1]);
    connect(slots[0], 'left');
    connect(slots[1], 'right');
    expect(launcherTool.parent).toBe(slots[1]);
    expect(lassoTool.parent).toBe(slots[0]);
  });

  it('tauscht die Werkzeuge für Linkshänderinnen', () => {
    const { input, slots, launcherTool, lassoTool } = createXrInput();
    connect(slots[0], 'left');
    connect(slots[1], 'right');
    input.setHandedness('left');
    expect(launcherTool.parent).toBe(slots[0]);
    expect(lassoTool.parent).toBe(slots[1]);
  });

  it('zeigt mit dem verbundenen Controller auf Tafeln, auch wenn der Werfer fehlt', () => {
    const { input, slots } = createXrInput();
    connect(slots[0], 'left');
    slots[0].position.set(-0.4, 1.3, 0);
    expect(input.getUIRay().origin.toArray()).toEqual([
      expect.closeTo(-0.4),
      expect.closeTo(1.3),
      expect.closeTo(0),
    ]);
  });

  it('gibt die Werkzeuge nach der VR-Sitzung an den PC zurück', () => {
    const { bus, state, slots, launcherTool, lassoTool } = createXrInput();
    connect(slots[0], 'left');
    connect(slots[1], 'right');
    state.inXR = false;
    bus.emit('xr:session-end');
    expect(launcherTool.parent?.name).toBe('DesktopLauncherAnchor');
    expect(lassoTool.parent?.name).toBe('DesktopLassoAnchor');
  });
});

describe('Tippen am PC', () => {
  const codes = ['KeyA', 'KeyW', 'Space', 'KeyE'];
  let current: InputManager;
  const setup = () => {
    const created = createInput(false);
    current = created.input;
    const actions = vi.fn();
    created.input.onFire(actions);
    created.input.onLassoStart(actions);
    created.input.onLassoEnd(actions);
    created.input.setUIClickInterceptor(() => {
      actions();
      return true;
    });
    created.input.setDesktopEnabled(true);
    created.input.update(0.05, 0);
    return { ...created, actions, before: created.camera.rotation.clone() };
  };

  afterEach(() => {
    codes.forEach(release);
    current.setDesktopEnabled(false);
  });

  it('bewegt beim Tippen weder Kamera noch Werkzeuge', () => {
    const { input, camera, actions, before } = setup();
    input.setTextEntryActive(true);
    codes.forEach((code) => press(code));
    input.update(0.05, 0.05);
    expect(input.isLauncherTriggerHeld()).toBe(false);
    codes.forEach(release);
    expect(camera.rotation.equals(before)).toBe(true);
    expect(actions).not.toHaveBeenCalled();
  });

  it('dreht die Kamera nach dem Tippen wieder mit A', () => {
    const { input, camera, before } = setup();
    input.setTextEntryActive(true);
    input.setTextEntryActive(false);
    press('KeyA');
    input.update(0.05, 0.05);
    expect(camera.rotation.y).toBeGreaterThan(before.y);
  });

  it('lässt eine vor dem Öffnen gehaltene Taste nicht weiterdrehen', () => {
    const { input, camera, before } = setup();
    press('KeyA');
    input.setTextEntryActive(true);
    input.update(0.05, 0.05);
    expect(camera.rotation.equals(before)).toBe(true);
  });

  it('lässt das Lasso los, wenn E beim Öffnen noch gehalten wird', () => {
    const { input, actions } = setup();
    press('KeyE');
    actions.mockClear();
    input.setTextEntryActive(true);
    release('KeyE');
    expect(actions).toHaveBeenCalledOnce();
  });
});

describe('VR-Tastatur', () => {
  let keyboard: VRKeyboard;
  const onOpenChanged = vi.fn();
  const onSave = vi.fn();
  const onCancel = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    keyboard = new VRKeyboard(onOpenChanged);
    keyboard.open({ title: 'Test', onSave, onCancel });
  });
  afterEach(() => keyboard.close());

  it('meldet Öffnen und Schließen genau einmal', () => {
    expect(onOpenChanged.mock.calls).toEqual([[true]]);
    press('Escape');
    keyboard.close();
    expect(onOpenChanged.mock.calls).toEqual([[true], [false]]);
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('verbraucht getippte Zeichen, aber keine Browser-Kürzel', () => {
    // dispatchEvent returns false once a listener has called preventDefault.
    expect(press('KeyA', 'a')).toBe(false);
    expect(press('Space', ' ')).toBe(false);
    const reload = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, cancelable: true });
    expect(window.dispatchEvent(reload)).toBe(true);
    // Windows reports AltGr as Ctrl+Alt; Polish letters depend on it.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ą', ctrlKey: true, altKey: true }));
    press('Enter');
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'A Ą' }));
  });
});
