import * as THREE from 'three';

const POINT_COUNT = 120;
const INNER_RADIUS = 1.6;
const OUTER_RADIUS = 9.5;

/** Tiny star-shaped sparkles just above the snow, each lighting up briefly every few seconds. */
export class SnowGlitter {
  public readonly points: THREE.Points;

  private readonly time = { value: 0 };

  constructor() {
    const positions = new Float32Array(POINT_COUNT * 3);
    const colors = new Float32Array(POINT_COUNT * 3);
    // x: phase, y: flashes per second (far below 3 Hz)
    const rhythm = new Float32Array(POINT_COUNT * 2);
    const palette = [0xffffff, 0xffffff, 0xbdf0ff, 0xffe9a8, 0xffd0ee].map((c) => new THREE.Color(c));

    for (let i = 0; i < POINT_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = THREE.MathUtils.lerp(INNER_RADIUS, OUTER_RADIUS, Math.random());
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0.03 + Math.random() * 0.05;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
      palette[i % palette.length].toArray(colors, i * 3);
      rhythm[i * 2] = Math.random();
      rhythm[i * 2 + 1] = 0.16 + Math.random() * 0.2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aRhythm', new THREE.BufferAttribute(rhythm, 2));

    this.points = new THREE.Points(geometry, this.buildMaterial());
    this.points.name = 'SnowGlitter';
  }

  public update(elapsed: number): void {
    this.time.value = elapsed;
  }

  /**
   * Extends the stock point material, which already handles fog and shrinking with distance.
   * It scales points by the height of the drawing buffer (in VR: of one eye) but ignores the
   * field of view, so `size` is not exact metres and has to be judged by eye.
   */
  private buildMaterial(): THREE.PointsMaterial {
    const material = new THREE.PointsMaterial({
      size: 0.19,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uGlitterTime = this.time;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uGlitterTime;
          attribute vec2 aRhythm;
          varying float vSparkle;`
        )
        .replace(
          'gl_PointSize = size;',
          `float wave = 0.5 + 0.5 * sin(6.2832 * (uGlitterTime * aRhythm.y + aRhythm.x));
          vSparkle = pow(wave, 5.0);
          gl_PointSize = size * (0.4 + 0.6 * vSparkle);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSparkle;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 arm = abs(gl_PointCoord - 0.5) * 2.0;
          float glow = 0.4 * pow(max(0.0, 1.0 - length(arm)), 2.0);
          float rays = max(0.0, 1.0 - max(arm.x, arm.y)) * smoothstep(0.14, 0.0, min(arm.x, arm.y));
          diffuseColor.a *= (glow + rays) * vSparkle;`
        );
    };
    return material;
  }
}
