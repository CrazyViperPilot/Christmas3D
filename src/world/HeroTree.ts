import * as THREE from 'three';
import { mergeStaticMeshes } from './mergeStatic';

/** Where the decorated tree stands; other decoration is arranged around it. */
export const HERO_TREE_POSITION = new THREE.Vector3(-3.6, 0, -8.0);

const TIERS = [
  { y: 1.85, r: 1.85, h: 2.1, baubles: 8 },
  { y: 3.1, r: 1.42, h: 1.85, baubles: 7 },
  { y: 4.2, r: 0.98, h: 1.55, baubles: 5 },
  { y: 5.05, r: 0.56, h: 1.1, baubles: 4 },
];

/** The big decorated Christmas tree with its glowing star and twinkling baubles. */
export class HeroTree {
  public readonly group: THREE.Group;

  private readonly star: THREE.Mesh;
  private readonly twinkleTime = { value: 0 };

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'HeroChristmasTree';
    this.group.position.copy(HERO_TREE_POSITION);

    const wood = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.9 })
    );
    trunk.position.y = 0.55;
    trunk.castShadow = true;
    wood.add(trunk);

    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x166347, roughness: 0.78 });
    for (const t of TIERS) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 12), foliageMat);
      cone.position.y = t.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      wood.add(cone);
    }
    this.group.add(...mergeStaticMeshes(wood));

    // Glowing golden star topper
    this.star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: 0xffb703,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    this.star.position.y = 5.82;
    this.group.add(this.star);

    this.group.add(this.buildBaubles());

    // Warm festive tree glow
    const treeGlow = new THREE.PointLight(0xffcf70, 2.8, 11, 1.5);
    treeGlow.position.set(0, 3.2, 0.8);
    this.group.add(treeGlow);
  }

  public update(elapsed: number): void {
    this.twinkleTime.value = elapsed;
    this.star.rotation.y = elapsed * 0.9;
    this.star.scale.setScalar(1 + Math.sin(elapsed * 3.2) * 0.08);
  }

  /** Colorful baubles snapped accurately onto each cone tier slope. */
  private buildBaubles(): THREE.InstancedMesh {
    const material = new THREE.MeshStandardMaterial({
      emissive: 0xffffff,
      roughness: 0.25,
      metalness: 0.3,
    });
    // Each bauble glows in its own colour and rhythm; plain instancing only varies the base colour.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTwinkleTime = this.twinkleTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTwinkleTime;\nvarying float vGlow;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvGlow = 0.45 + sin(uTwinkleTime * 3.5 + float(gl_InstanceID) * 0.9) * 0.35;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor * vGlow;'
        );
    };

    const count = TIERS.reduce((sum, t) => sum + t.baubles, 0);
    const baubles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.105, 10, 8), material, count);
    const palette = [0xff4d6d, 0xffd166, 0x38b6ff, 0xff8fab, 0x6ef3d6].map((c) => new THREE.Color(c));
    const matrix = new THREE.Matrix4();
    let index = 0;

    TIERS.forEach((tier, ti) => {
      for (let b = 0; b < tier.baubles; b++) {
        // Place baubles at 16%–30% up each cone so they hug the lush outer branches
        const fracUp = 0.16 + (b % 2) * 0.14;
        const radius = tier.r * (1 - fracUp) - 0.02;
        const angle = (b / tier.baubles) * Math.PI * 2 + ti * 0.65;
        matrix.makeTranslation(
          Math.cos(angle) * radius,
          tier.y - tier.h / 2 + fracUp * tier.h,
          Math.sin(angle) * radius
        );
        baubles.setMatrixAt(index, matrix);
        baubles.setColorAt(index, palette[index % palette.length]);
        index++;
      }
    });
    return baubles;
  }
}
