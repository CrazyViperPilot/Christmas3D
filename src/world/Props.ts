import * as THREE from 'three';

export interface SpawnPoint {
  position: THREE.Vector3;
  facingAngle: number;
  kind: 'igloo' | 'snowdrift' | 'snowman';
}

/**
 * Interactive & decorative props ringing the clearing:
 * igloos (future goblin spawns), friendly snowmen (hiding spots),
 * snowdrifts, glowing North Pole lanterns, and candy-cane posts.
 */
export class WorldProps {
  public readonly group: THREE.Group;
  public readonly spawnPoints: SpawnPoint[] = [];
  public readonly hidingSpots: THREE.Vector3[] = [];

  private readonly lanternLights: THREE.PointLight[] = [];
  private readonly snowmenGroups: THREE.Group[] = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'WorldProps';

    this.buildIgloos();
    this.buildSnowmen();
    this.buildLanterns();
    this.buildSnowdrifts();
    this.buildCandyCanePosts();
  }

  public update(_dt: number, elapsed: number): void {
    // Gentle warm flicker on clearing lanterns
    for (let i = 0; i < this.lanternLights.length; i++) {
      this.lanternLights[i].intensity = 1.9 + Math.sin(elapsed * 4.1 + i * 1.9) * 0.18;
    }

    // Subtle cheerful sway on snowmen
    for (let i = 0; i < this.snowmenGroups.length; i++) {
      this.snowmenGroups[i].rotation.z = Math.sin(elapsed * 1.3 + i * 2.1) * 0.025;
    }
  }

  private buildIgloos(): void {
    const configs = [
      { pos: new THREE.Vector3(-8.5, 0, -9.2), rotY: 0.65 },
      { pos: new THREE.Vector3(7.6, 0, -10.0), rotY: -0.62 },
      { pos: new THREE.Vector3(0.4, 0, -13.2), rotY: 0.02 },
    ];

    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xdff4ff,
      roughness: 0.65,
      metalness: 0.05,
    });
    const innerGlowMat = new THREE.MeshBasicMaterial({ color: 0x79e6ff });

    for (const cfg of configs) {
      const igloo = new THREE.Group();
      igloo.position.copy(cfg.pos);
      igloo.rotation.y = cfg.rotY;

      // Igloo dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        iceMat
      );
      dome.castShadow = true;
      dome.receiveShadow = true;
      igloo.add(dome);

      // Arched entrance tunnel
      const tunnel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.92, 1.35, 12, 1, false, 0, Math.PI),
        iceMat
      );
      tunnel.rotation.z = Math.PI / 2;
      tunnel.rotation.y = Math.PI / 2;
      tunnel.position.set(0, 0.02, 1.75);
      tunnel.castShadow = true;
      igloo.add(tunnel);

      // Magical ice-blue portal glow inside the igloo entrance
      const portal = new THREE.Mesh(new THREE.CircleGeometry(0.72, 14), innerGlowMat);
      portal.position.set(0, 0.55, 2.38);
      igloo.add(portal);

      this.group.add(igloo);

      // Register goblin spawn point right in front of the entrance
      const spawnWorld = new THREE.Vector3(0, 0, 2.65).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        cfg.rotY
      );
      spawnWorld.add(cfg.pos);
      this.spawnPoints.push({
        position: spawnWorld,
        facingAngle: cfg.rotY,
        kind: 'igloo',
      });
    }
  }

  private buildSnowmen(): void {
    const configs = [
      { pos: new THREE.Vector3(-5.8, 0, -5.2), rotY: 0.72, scarfColor: 0xff5964, hatColor: 0x223866 },
      { pos: new THREE.Vector3(5.8, 0, -6.4), rotY: -0.78, scarfColor: 0x38b6ff, hatColor: 0x7b2cbf },
      { pos: new THREE.Vector3(-1.4, 0, -9.8), rotY: 0.14, scarfColor: 0x2ec4b6, hatColor: 0xd90429 },
    ];

    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.7 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xff7b00, roughness: 0.5 });

    for (const cfg of configs) {
      const sm = new THREE.Group();
      sm.position.copy(cfg.pos);
      sm.rotation.y = cfg.rotY;

      const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), snowMat);
      bottom.position.y = 0.58;
      bottom.castShadow = true;
      bottom.receiveShadow = true;
      sm.add(bottom);

      const middle = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), snowMat);
      middle.position.y = 1.48;
      middle.castShadow = true;
      sm.add(middle);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), snowMat);
      head.position.y = 2.15;
      head.castShadow = true;
      sm.add(head);

      // Carrot nose
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), carrotMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 2.14, 0.42);
      sm.add(nose);

      // Coal eyes & buttons
      for (const ex of [-0.11, 0.11]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), coalMat);
        eye.position.set(ex, 2.24, 0.3);
        sm.add(eye);
      }
      for (const by of [1.34, 1.52, 1.68]) {
        const button = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), coalMat);
        button.position.set(0, by, 0.46);
        sm.add(button);
      }

      // Cozy scarf
      const scarfMat = new THREE.MeshStandardMaterial({ color: cfg.scarfColor, roughness: 0.75 });
      const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.075, 8, 16), scarfMat);
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.y = 1.86;
      sm.add(scarfRing);

      const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.06), scarfMat);
      scarfTail.position.set(0.24, 1.66, 0.25);
      scarfTail.rotation.z = -0.22;
      sm.add(scarfTail);

      // Cute winter hat
      const hatMat = new THREE.MeshStandardMaterial({ color: cfg.hatColor, roughness: 0.7 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 14), hatMat);
      brim.position.y = 2.43;
      sm.add(brim);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.38, 14), hatMat);
      crown.position.y = 2.64;
      sm.add(crown);

      this.group.add(sm);
      this.snowmenGroups.push(sm);
      this.hidingSpots.push(cfg.pos.clone());
      this.spawnPoints.push({
        position: cfg.pos.clone(),
        facingAngle: cfg.rotY,
        kind: 'snowman',
      });
    }
  }

  private buildLanterns(): void {
    const positions = [
      new THREE.Vector3(-4.2, 0, -3.4),
      new THREE.Vector3(4.6, 0, -4.0),
      new THREE.Vector3(-6.4, 0, -9.2),
      new THREE.Vector3(6.8, 0, -9.4),
    ];

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.4, metalness: 0.6 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffdf8e });

    for (let i = 0; i < positions.length; i++) {
      const post = new THREE.Group();
      post.position.copy(positions[i]);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 2.35, 8), woodMat);
      pole.position.y = 1.175;
      pole.castShadow = true;
      post.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.08), woodMat);
      arm.position.set(0.18, 2.22, 0);
      post.add(arm);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 6), metalMat);
      cap.position.set(0.34, 2.08, 0);
      post.add(cap);

      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 6), glowMat);
      bulb.position.set(0.34, 1.9, 0);
      post.add(bulb);

      // Keep active point lights low (only front two lanterns) for Quest 3 GPU budget
      if (i < 2) {
        const light = new THREE.PointLight(0xffbe6b, 2.0, 9.5, 1.5);
        light.position.set(0.34, 1.88, 0);
        post.add(light);
        this.lanternLights.push(light);
      }

      this.group.add(post);
    }
  }

  private buildSnowdrifts(): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf4ff, roughness: 0.9 });
    const drifts = [
      { pos: new THREE.Vector3(-9.5, -0.35, -3.5), sx: 3.4, sy: 1.25, sz: 2.3 },
      { pos: new THREE.Vector3(9.2, -0.35, -3.2), sx: 3.1, sy: 1.15, sz: 2.4 },
      { pos: new THREE.Vector3(-4.2, -0.4, -12.6), sx: 4.0, sy: 1.4, sz: 2.6 },
      { pos: new THREE.Vector3(4.5, -0.4, -12.4), sx: 3.8, sy: 1.35, sz: 2.5 },
    ];

    for (const d of drifts) {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), snowMat);
      mound.scale.set(d.sx, d.sy, d.sz);
      mound.position.copy(d.pos);
      mound.receiveShadow = true;
      this.group.add(mound);

      this.spawnPoints.push({
        position: new THREE.Vector3(d.pos.x, 0, d.pos.z + d.sz * 0.7),
        facingAngle: Math.atan2(-d.pos.x, -d.pos.z),
        kind: 'snowdrift',
      });
    }
  }

  private buildCandyCanePosts(): void {
    const positions = [
      new THREE.Vector3(-2.6, 0, -1.8),
      new THREE.Vector3(4.1, 0, -1.3),
    ];

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 });

    for (const pos of positions) {
      const cane = new THREE.Group();
      cane.position.copy(pos);

      // Alternating candy stripes
      for (let s = 0; s < 6; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10),
          s % 2 === 0 ? whiteMat : redMat
        );
        seg.position.y = 0.09 + s * 0.18;
        seg.castShadow = true;
        cane.add(seg);
      }

      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.065, 8, 14, Math.PI), redMat);
      hook.position.set(0.16, 1.17, 0);
      cane.add(hook);

      this.group.add(cane);
    }
  }
}
