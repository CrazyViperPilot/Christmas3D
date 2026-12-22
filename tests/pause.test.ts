import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GameState } from '../src/core/StateMachine';
import { PauseLogic } from '../src/features/pause/PauseLogic';
import { XRControllers } from '../src/input/XRControllers';
import { VRPanel } from '../src/ui/VRPanel';

function createLogic(state: GameState = 'PLAYING') {
  const onChange = vi.fn();
  const logic = new PauseLogic(onChange);
  logic.setState(state);
  return { logic, onChange };
}

describe('Wann das Spiel pausiert', () => {
  it.each(['PLAYING', 'BOSS'] as const)('die Taste hält die Runde an (%s)', (state) => {
    const { logic, onChange } = createLogic(state);
    logic.pressButton();
    expect(logic.isPaused).toBe(true);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it.each(['MENU', 'ROUND_END', 'PASS_HEADSET'] as const)(
    'außerhalb einer Runde passiert nichts (%s)',
    (state) => {
      const { logic, onChange } = createLogic(state);
      logic.pressButton();
      logic.reportVisibility('hidden', true);
      expect(logic.isPaused).toBe(false);
      expect(onChange).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['Brille abgesetzt', 'hidden', false],
    ['Quest-Menü offen', 'visible-blurred', false],
    ['Browser-Tab verdeckt', null, true],
    ['Seite in der Brille verdeckt', 'visible', true],
  ] as const)('hält von selbst an: %s', (_name, session, documentHidden) => {
    const { logic, onChange } = createLogic();
    logic.reportVisibility(session, documentHidden);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it.each(['visible', null] as const)('läuft weiter, solange alles zu sehen ist (%s)', (session) => {
    const { logic, onChange } = createLogic();
    logic.reportVisibility(session, false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('wartet nach dem Aufsetzen auf „Weiter“', () => {
    const { logic, onChange } = createLogic();
    logic.reportVisibility('hidden', false);
    logic.reportVisibility('visible', false);
    logic.pressButton();
    expect(logic.isPaused).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();

    logic.resume();
    logic.resume();
    expect(logic.isPaused).toBe(false);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  it('bleibt beim Wechsel zum Boss angehalten und endet mit der Runde', () => {
    const { logic, onChange } = createLogic();
    logic.pressButton();
    logic.setState('BOSS');
    expect(logic.isPaused).toBe(true);
    logic.setState('MENU');
    expect(logic.isPaused).toBe(false);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });
});

function createControllers() {
  const slots = [new THREE.Group(), new THREE.Group()];
  const grips = [new THREE.Group(), new THREE.Group()];
  const renderer = {
    xr: { getController: (i: number) => slots[i], getControllerGrip: (i: number) => grips[i] },
  } as unknown as THREE.WebGLRenderer;
  const ignore = () => undefined;
  const controllers = new XRControllers(renderer, new THREE.Group(), {
    onFireLauncher: ignore,
    onLassoStart: ignore,
    onLassoEnd: ignore,
    onRolesChanged: ignore,
  });
  const onPause = vi.fn();
  controllers.onPauseButton = onPause;
  return { controllers, slots, onPause };
}

function connectGamepad(slot: THREE.Group, handedness: 'left' | 'right', buttonCount = 6) {
  const buttons = Array.from({ length: buttonCount }, () => ({ pressed: false }));
  slot.dispatchEvent({ type: 'connected', data: { handedness, gamepad: { buttons } } } as never);
  return buttons;
}

describe('Pausentaste am Controller', () => {
  it.each([
    ['X', 'left'],
    ['A', 'right'],
  ] as const)('Taste %s meldet sich einmal pro Druck', (_name, hand) => {
    const { controllers, slots, onPause } = createControllers();
    const buttons = connectGamepad(slots[0], hand);
    controllers.pollPauseButton();
    expect(onPause).not.toHaveBeenCalled();

    buttons[4].pressed = true;
    for (let i = 0; i < 5; i++) controllers.pollPauseButton();
    expect(onPause).toHaveBeenCalledTimes(1);

    buttons[4].pressed = false;
    controllers.pollPauseButton();
    buttons[4].pressed = true;
    controllers.pollPauseButton();
    expect(onPause).toHaveBeenCalledTimes(2);
  });

  it('achtet nur auf A und X', () => {
    const { controllers, slots, onPause } = createControllers();
    const buttons = connectGamepad(slots[0], 'right');
    for (const i of [0, 1, 2, 3, 5]) buttons[i].pressed = true;
    controllers.pollPauseButton();
    expect(onPause).not.toHaveBeenCalled();
  });

  it('zählt eine beim Verbinden schon gehaltene Taste nicht als Druck', () => {
    const { controllers, slots, onPause } = createControllers();
    const buttons = connectGamepad(slots[0], 'right');
    buttons[4].pressed = true;
    controllers.pollPauseButton();
    slots[0].dispatchEvent({ type: 'disconnected' } as never);
    controllers.pollPauseButton();
    const gamepad = { buttons };
    slots[0].dispatchEvent({ type: 'connected', data: { handedness: 'right', gamepad } } as never);
    controllers.pollPauseButton();
    expect(onPause).toHaveBeenCalledOnce();
  });

  it('kommt mit Händen ohne Tasten zurecht', () => {
    const { controllers, slots, onPause } = createControllers();
    connectGamepad(slots[0], 'left', 1);
    slots[1].dispatchEvent({ type: 'connected', data: { handedness: 'right' } } as never);
    controllers.pollPauseButton();
    expect(onPause).not.toHaveBeenCalled();
  });
});

describe('Tafelhöhe', () => {
  it.each([
    [0.8, 1.0],
    [1.25, 1.2],
    [1.9, 1.6],
  ])('Augen auf %f m ergeben die Tafelmitte auf %f m', (eyeY, centerY) => {
    const position = new THREE.Vector3(0.3, 1.48, -2);
    const panel = new VRPanel({ name: 'Test', widthMeters: 1, heightMeters: 1, position });
    panel.alignToEyeHeight(eyeY);
    expect(panel.group.position.x).toBe(0.3);
    expect(panel.group.position.y).toBeCloseTo(centerY);
    expect(panel.group.position.z).toBe(-2);
  });
});
