import { beforeEach } from 'vitest';

// happy-dom has no 2D canvas context; panels and textures only need calls not to crash.
HTMLCanvasElement.prototype.getContext = (() =>
  new Proxy(
    {},
    {
      get: (_target, key) =>
        key === 'createLinearGradient' || key === 'createRadialGradient'
          ? () => ({ addColorStop() {} })
          : key === 'measureText'
            ? () => ({ width: 10 })
            : () => undefined,
      set: () => true,
    }
  )) as never;

beforeEach(() => localStorage.clear());
