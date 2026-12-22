import * as THREE from 'three';
import { buildGiftMesh, GiftVisualPalette } from './Gift';
import type { GoblinKind } from './goblinPaths';

const HAT_COLORS = [0xe63946, 0x9b5de5, 0xff5ca8, 0x2a9d8f, 0xf77f00];
const TUNIC_COLORS = [0x2ec4b6, 0x38b6ff, 0x5c7cfa, 0x4cc9f0];

/** The parts of a goblin that move on their own. */
export interface GoblinVisual {
  hatTipGroup: THREE.Group;
  carriedGiftGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
}

/** Builds the goblin's look below `parent`: feet at y = 0, face towards +z. */
export function buildGoblinVisual(
  parent: THREE.Object3D,
  kind: GoblinKind,
  isGolden: boolean,
  giftPalette: GiftVisualPalette
): GoblinVisual {
  const hatColor = isGolden
    ? 0xffcf40
    : HAT_COLORS[Math.floor(Math.random() * HAT_COLORS.length)];
  const tunicColor = isGolden
    ? 0x2ec4b6
    : TUNIC_COLORS[Math.floor(Math.random() * TUNIC_COLORS.length)];

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xbef0ff, roughness: 0.55 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.7 });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: tunicColor,
    roughness: 0.65,
    emissive: isGolden ? 0x3b2d00 : 0x061f33,
    emissiveIntensity: isGolden ? 0.35 : 0.2,
  });
  const fluffMat = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.9 });
  const hatMat = new THREE.MeshStandardMaterial({
    color: hatColor,
    roughness: 0.5,
    emissive: isGolden ? 0xffb703 : 0x000000,
    emissiveIntensity: isGolden ? 0.35 : 0,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x101828 });

  // Optional silver baking tray ("Backblech") for sledders!
  if (kind === 'sledder') {
    const trayMat = new THREE.MeshStandardMaterial({
      color: 0xd0dce8,
      roughness: 0.25,
      metalness: 0.78,
    });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.96), trayMat);
    tray.position.set(0, 0.06, 0);
    tray.castShadow = true;
    parent.add(tray);

    const frontLip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.05), trayMat);
    frontLip.position.set(0, 0.12, 0.48);
    frontLip.rotation.x = 0.35;
    parent.add(frontLip);
  }

  const baseLift = kind === 'sledder' ? 0.09 : 0;

  // Stubby boots
  const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bootMat);
  leftFoot.scale.set(0.9, 0.7, 1.35);
  leftFoot.position.set(-0.14, baseLift + 0.09, 0.04);
  parent.add(leftFoot);

  const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bootMat);
  rightFoot.scale.set(0.9, 0.7, 1.35);
  rightFoot.position.set(0.14, baseLift + 0.09, 0.04);
  parent.add(rightFoot);

  // Plump winter tunic body
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 12), tunicMat);
  body.position.y = baseLift + 0.42;
  body.castShadow = true;
  parent.add(body);

  // Fluffy white hem & collar
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 7, 14), fluffMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = baseLift + 0.14;
  parent.add(hem);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.048, 7, 14), fluffMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = baseLift + 0.67;
  parent.add(collar);

  // Cute icy round head
  const headY = baseLift + 0.88;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
  head.position.y = headY;
  head.castShadow = true;
  parent.add(head);

  // Pointy elf ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), skinMat);
    ear.position.set(side * 0.25, headY + 0.02, -0.02);
    ear.rotation.z = -side * 1.25;
    parent.add(ear);
  }

  // Big expressive cartoon eyes + rosy cheeks + cheeky button nose
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), eyeWhiteMat);
    eye.position.set(side * 0.088, headY + 0.04, 0.195);
    parent.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pupilMat);
    pupil.position.set(side * 0.088, headY + 0.04, 0.245);
    parent.add(pupil);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), cheekMat);
    cheek.position.set(side * 0.145, headY - 0.045, 0.18);
    parent.add(cheek);
  }

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), cheekMat);
  nose.position.set(0, headY - 0.015, 0.24);
  parent.add(nose);

  // Oversized floppy elf hat (tilted back slightly so the overhead gift sits clearly!)
  const hatBase = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.052, 8, 14), fluffMat);
  hatBase.rotation.x = Math.PI / 2;
  hatBase.position.set(0, headY + 0.16, -0.02);
  parent.add(hatBase);

  const hatTipGroup = new THREE.Group();
  hatTipGroup.position.set(0, headY + 0.18, -0.04);
  hatTipGroup.rotation.x = -0.35;
  parent.add(hatTipGroup);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.54, 10), hatMat);
  hatCone.position.set(0, 0.25, -0.05);
  hatCone.rotation.x = -0.25;
  hatCone.castShadow = true;
  hatTipGroup.add(hatCone);

  const pomPom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), fluffMat);
  pomPom.position.set(0, 0.51, -0.18);
  hatTipGroup.add(pomPom);

  // Raised little arms holding the stolen present overhead!
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.42, 8), tunicMat);
    arm.position.set(side * 0.26, baseLift + 0.84, 0.12);
    arm.rotation.z = side * 0.35;
    arm.rotation.x = -0.22;
    parent.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), fluffMat);
    hand.position.set(side * 0.21, baseLift + 1.05, 0.18);
    parent.add(hand);
  }

  // Stolen Christmas present carried proudly above head!
  const giftSize = isGolden ? 0.36 : 0.32;
  const carriedGiftGroup = buildGiftMesh(
    giftPalette.boxColor,
    giftPalette.ribbonColor,
    giftSize,
    isGolden ? 0.5 : 0.1
  );
  carriedGiftGroup.position.set(0, baseLift + 1.24, 0.18);
  parent.add(carriedGiftGroup);

  return { hatTipGroup, carriedGiftGroup, leftFoot, rightFoot };
}
