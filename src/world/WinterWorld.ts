import * as THREE from 'three';
import { WORLD_CONFIG } from '../core/Config';
import { HeroTree } from './HeroTree';

interface SnowParticleData {
  x: number;
  y: number;
  z: number;
  speed: number;
  driftPhase: number;
  scale: number;
}

/**
 * The magical North Pole snowy clearing:
 * - Animated Aurora Borealis sky dome + glowing moon + twinkling stars
 * - Sculpted snowy clearing with rolling winter hills
 * - Instanced low-poly snow-dusted pine forest (minimal draw calls for Quest 3)
 * - Hero decorated Christmas tree with glowing star and ornaments
 * - Instanced falling snowflakes
 */
export class WinterWorld {
  public readonly group: THREE.Group;
  public readonly backdropGroup: THREE.Group;

  private auroraMaterial!: THREE.ShaderMaterial;
  private readonly heroTree = new HeroTree();
  private snowMesh!: THREE.InstancedMesh;
  private readonly snowData: SnowParticleData[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = 'WinterWorld';
    scene.add(this.group);

    this.backdropGroup = new THREE.Group();
    this.backdropGroup.name = 'WinterWorldBackdrop';

    this.setupLighting(scene);
    this.buildSkyAndAurora();
    this.buildMoonAndStars();
    this.buildSnowGround();
    this.buildInstancedForest();
    this.group.add(this.heroTree.group);

    // Move all opaque VR environment elements into backdropGroup so Mixed Reality hides them cleanly
    while (this.group.children.length > 0) {
      this.backdropGroup.add(this.group.children[0]);
    }
    this.group.add(this.backdropGroup);

    // Falling snow stays outside backdropGroup so it still snows in the real living room!
    this.buildFallingSnow();
  }

  public update(dt: number, elapsed: number): void {
    if (this.auroraMaterial) {
      this.auroraMaterial.uniforms.uTime.value = elapsed;
    }

    this.heroTree.update(elapsed);

    // Update falling snow instances
    for (let i = 0; i < this.snowData.length; i++) {
      const p = this.snowData[i];
      p.y -= p.speed * dt;
      if (p.y < 0.05) {
        p.y = 14 + Math.random() * 4;
      }
      const swayX = Math.sin(elapsed * 0.9 + p.driftPhase) * 0.45;
      const swayZ = Math.cos(elapsed * 0.7 + p.driftPhase) * 0.35;

      this.dummy.position.set(p.x + swayX, p.y, p.z + swayZ);
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;
  }

  private setupLighting(scene: THREE.Scene): void {
    // Cozy winter twilight ambient hemisphere light
    const hemi = new THREE.HemisphereLight(0x9bd0ff, 0x22385c, 1.05);
    scene.add(hemi);

    // Crisp moonlight directional light with Quest-friendly shadow map
    const moonLight = new THREE.DirectionalLight(0xd7ecff, 1.45);
    moonLight.position.set(-14, 24, -18);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.near = 2;
    moonLight.shadow.camera.far = 55;
    const d = 18;
    moonLight.shadow.camera.left = -d;
    moonLight.shadow.camera.right = d;
    moonLight.shadow.camera.top = d;
    moonLight.shadow.camera.bottom = -d;
    moonLight.shadow.bias = -0.0008;
    scene.add(moonLight);

    // Subtle warm front fill so gifts & goblins read crisply
    const warmFill = new THREE.DirectionalLight(0xffd9a0, 0.45);
    warmFill.position.set(8, 7, 10);
    scene.add(warmFill);
  }

  private buildSkyAndAurora(): void {
    const skyGeo = new THREE.SphereGeometry(92, 28, 18);
    this.auroraMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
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

          col += auroraCol * bandHeight * curtain * shimmer * 0.55;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const skyDome = new THREE.Mesh(skyGeo, this.auroraMaterial);
    this.group.add(skyDome);
  }

  private buildMoonAndStars(): void {
    // Glowing full winter moon
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff8de })
    );
    moon.position.set(-22, 30, -56);
    this.group.add(moon);

    const moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xa6dcff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    moonHalo.position.copy(moon.position);
    this.group.add(moonHalo);

    // Crisp winter starfield
    const starCount = 340;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.18 + Math.random() * 0.82);
      const r = 82;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.45,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    this.group.add(stars);
  }

  private buildSnowGround(): void {
    const geo = new THREE.PlaneGeometry(110, 110, 48, 48);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);

      // Keep the central playable clearing flat; gently roll into hills outside
      let y = 0;
      if (dist > 11) {
        const factor = Math.min((dist - 11) / 18, 1);
        const hills =
          Math.sin(x * 0.14) * Math.cos(z * 0.14) * 1.4 +
          Math.sin(dist * 0.2) * 0.45 +
          factor * 2.1;
        y = Math.max(0, hills * factor);
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xe9f3ff,
      roughness: 0.88,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(geo, snowMat);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Subtle frosted golden play-area carpet ring around the player's feet
    const standingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 0.94, 32),
      new THREE.MeshBasicMaterial({
        color: 0x8ae9ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
      })
    );
    standingRing.rotation.x = -Math.PI / 2;
    standingRing.position.y = 0.015;
    this.group.add(standingRing);
  }

  private buildInstancedForest(): void {
    const count = WORLD_CONFIG.treeCount;

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.3, 7);
    const tier1Geo = new THREE.ConeGeometry(1.55, 2.3, 8);
    const tier2Geo = new THREE.ConeGeometry(1.22, 2.0, 8);
    const snowCapGeo = new THREE.ConeGeometry(0.82, 1.5, 8);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x54341e, roughness: 0.9 });
    const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x164a38, roughness: 0.82 });
    const pineMidMat = new THREE.MeshStandardMaterial({ color: 0x1d6149, roughness: 0.8 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xedf6ff, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const tier1 = new THREE.InstancedMesh(tier1Geo, pineDarkMat, count);
    const tier2 = new THREE.InstancedMesh(tier2Geo, pineMidMat, count);
    const caps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, count);

    trunks.castShadow = false;
    tier1.castShadow = true;
    tier1.receiveShadow = true;
    tier2.castShadow = true;

    const dummy = new THREE.Object3D();
    // Deterministic pseudo-random so clearing sightlines always look balanced
    let seed = 4219;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const radius =
        WORLD_CONFIG.clearingRadius +
        rand() * (WORLD_CONFIG.forestOuterRadius - WORLD_CONFIG.clearingRadius);

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const scale = 0.85 + rand() * 0.9;
      const rotY = rand() * Math.PI * 2;
      const baseY = Math.max(0, (radius - WORLD_CONFIG.clearingRadius) * 0.08);

      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(scale);

      dummy.position.set(x, baseY + 0.65 * scale, z);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, baseY + 2.05 * scale, z);
      dummy.updateMatrix();
      tier1.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, baseY + 3.25 * scale, z);
      dummy.updateMatrix();
      tier2.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, baseY + 4.25 * scale, z);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }

    this.group.add(trunks, tier1, tier2, caps);
  }

  private buildFallingSnow(): void {
    const count = WORLD_CONFIG.snowParticleCount;
    const flakeGeo = new THREE.OctahedronGeometry(0.04, 0);
    const flakeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
    });
    this.snowMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, count);
    this.snowMesh.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 24;
      this.snowData.push({
        x: Math.cos(angle) * radius,
        y: Math.random() * 16,
        z: Math.sin(angle) * radius,
        speed: 0.85 + Math.random() * 1.15,
        driftPhase: Math.random() * Math.PI * 2,
        scale: 0.55 + Math.random() * 1.05,
      });
    }

    this.group.add(this.snowMesh);
  }
}
