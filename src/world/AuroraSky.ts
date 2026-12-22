import * as THREE from 'three';

/** Aurora brightness on a normal night. */
const NORMAL_STRENGTH = 0.715;
const CELEBRATION_SECONDS = 8;

/** Night sky dome with flowing northern lights that can flare up for a celebration. */
export class AuroraSky {
  public readonly mesh: THREE.Mesh;

  private readonly material: THREE.ShaderMaterial;
  private elapsed = 0;
  private celebrateUntil = -Infinity;
  /** 1 on a normal night, 2 while celebrating. */
  private boost = 1;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uAuroraStrength: { value: NORMAL_STRENGTH },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAuroraStrength;
        varying vec3 vWorldPos;

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rich Arctic twilight night sky gradient
          vec3 horizon = vec3(0.07, 0.16, 0.34);
          vec3 zenith  = vec3(0.015, 0.035, 0.11);
          vec3 col = mix(horizon, zenith, pow(h, 0.65));

          // Flowing Aurora Borealis ribbons in the upper sky
          float bandHeight = smoothstep(0.14, 0.42, h) * (1.0 - smoothstep(0.55, 0.92, h));
          float wave1 = sin(dir.x * 5.0 + dir.z * 2.5 + uTime * 0.35);
          float wave2 = sin(dir.x * 9.5 - dir.z * 4.0 - uTime * 0.25) * 0.5;
          float curtain = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(dir.z * 4.2 + wave1 + wave2));
          float shimmer = 0.65 + 0.35 * sin(dir.x * 14.0 + uTime * 0.9);

          vec3 auroraMint   = vec3(0.18, 0.92, 0.68);
          vec3 auroraViolet = vec3(0.52, 0.32, 0.95);
          vec3 auroraCol = mix(auroraMint, auroraViolet, smoothstep(0.32, 0.68, h));

          col += auroraCol * bandHeight * curtain * shimmer * uAuroraStrength;

          // Bright ribbons roll off softly; clipping would turn them into flat cyan patches
          float peak = max(col.r, max(col.g, col.b));
          if (peak > 0.7) {
            col *= (0.7 + 0.3 * (1.0 - exp((0.7 - peak) / 0.3))) / peak;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(92, 28, 18), this.material);
  }

  public celebrate(): void {
    this.celebrateUntil = this.elapsed + CELEBRATION_SECONDS;
  }

  public update(dt: number, elapsed: number): void {
    this.elapsed = elapsed;
    // Swells within half a second and fades slowly: a sudden jump of the whole sky would be
    // unpleasant in VR
    if (elapsed < this.celebrateUntil) {
      this.boost = Math.min(2, this.boost + dt * 2);
    } else {
      this.boost = Math.max(1, this.boost - dt * 0.6);
    }
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uAuroraStrength.value = NORMAL_STRENGTH * this.boost;
  }
}
