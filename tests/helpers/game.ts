import { readFileSync } from 'node:fs';
import { vi } from 'vitest';

/** No WebGL in the tests: a renderer that only knows what the game asks it for. */
class FakeRenderer {
  public readonly domElement = document.createElement('canvas');
  public readonly shadowMap = {};
  public readonly xr = Object.assign(new THREE.EventDispatcher(), {
    isPresenting: false,
    setReferenceSpaceType: () => undefined,
    getController: () => new THREE.Group(),
    getControllerGrip: () => new THREE.Group(),
    getSession: () => null,
  });
  public setPixelRatio(): void {}
  public setSize(): void {}
  public setClearAlpha(): void {}
  public setAnimationLoop(): void {}
  public render(): void {}
}

vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: vi.fn(function () {
    return new FakeRenderer();
  }),
}));

const THREE = await import('three');
const { createGame } = await import('../../src/app/createGame');
const { getDom } = await import('../../src/app/dom');

export interface TestGame {
  ctx: ReturnType<typeof createGame>;
  dom: ReturnType<typeof getDom>;
  /** Advances the game in 0.05 s steps through the real main loop. */
  step(seconds: number): void;
  /** Presses a button of a 3D panel by its id. */
  press(panel: { handleClick: unknown }, buttonId: string): void;
  has(panel: { handleClick: unknown }, buttonId: string): boolean;
}

interface Buttons {
  buttons: { id: string; onClick: () => void }[];
}

/**
 * The complete game on the real index.html, only without drawing. Import this file before
 * anything that imports three.js. To start with a save, fill `localStorage` first.
 * Rounds start at once, even for new players: the introduction stays closed unless asked for.
 */
export function createTestGame({ introduction = false } = {}): TestGame {
  document.body.innerHTML = readFileSync('index.html', 'utf8')
    .replace(/^[\s\S]*<body>|<\/body>[\s\S]*$/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '');
  const dom = getDom();
  const ctx = createGame(dom);
  if (!introduction) ctx.screens.setRoundGate(() => false);
  const find = (panel: unknown, id: string) =>
    (panel as Buttons).buttons.find((button) => button.id === id);
  return {
    ctx,
    dom,
    step(seconds) {
      for (let i = Math.round(seconds / 0.05); i > 0; i--) ctx.engine.step(0.05);
    },
    press(panel, buttonId) {
      const button = find(panel, buttonId);
      if (!button) throw new Error(`Knopf ${buttonId} ist nicht da`);
      button.onClick();
    },
    has: (panel, buttonId) => find(panel, buttonId) !== undefined,
  };
}
