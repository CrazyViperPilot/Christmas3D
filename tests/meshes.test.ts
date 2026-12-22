import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { disposeOwned, sharedGeometry, sharedMaterial } from '../src/gameplay/meshCache';
import type { GoblinKind } from '../src/gameplay/Goblin';
import { Sleigh } from '../src/world/Sleigh';
import { createRound } from './helpers/round';

const KINDS: GoblinKind[] = ['runner', 'sledder', 'peeker'];

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  return meshes;
}

function geometriesOf(root: THREE.Object3D): Set<THREE.BufferGeometry> {
  return new Set(meshesOf(root).map((m) => m.geometry));
}

it('gibt zu einem Schlüssel immer dasselbe Teil zurück', () => {
  const makeBox = vi.fn(() => new THREE.BoxGeometry());
  const makeSnow = vi.fn(() => new THREE.MeshBasicMaterial());
  expect(sharedGeometry('test-box', makeBox)).toBe(sharedGeometry('test-box', makeBox));
  expect(sharedMaterial('test-snow', makeSnow)).toBe(sharedMaterial('test-snow', makeSnow));
  expect(makeBox).toHaveBeenCalledTimes(1);
  expect(makeSnow).toHaveBeenCalledTimes(1);
});

it('gibt nur frei, was nicht geteilt ist', () => {
  const freed: string[] = [];
  const watch = <T extends THREE.BufferGeometry | THREE.Material>(name: string, part: T): T => {
    (part as THREE.EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => freed.push(name));
    return part;
  };
  const root = new THREE.Group();
  const child = new THREE.Mesh(
    watch('eigene Geometrie', new THREE.BoxGeometry()),
    [
      watch('eigenes Material', new THREE.MeshBasicMaterial()),
      sharedMaterial('test-keep-mat', () => watch('geteiltes Material', new THREE.MeshBasicMaterial())),
    ]
  );
  root.add(new THREE.Group().add(child));
  root.add(
    new THREE.Mesh(
      sharedGeometry('test-keep-geo', () => watch('geteilte Geometrie', new THREE.BoxGeometry())),
      watch('zweites Material', new THREE.MeshBasicMaterial())
    )
  );
  disposeOwned(root);
  expect(freed.sort()).toEqual(['eigene Geometrie', 'eigenes Material', 'zweites Material']);
});

it.each(KINDS)('zwei Kobolde der Art %s teilen alle Geometrien', (kind) => {
  const { goblins } = createRound();
  const first = geometriesOf(goblins.spawnGoblin(kind).group);
  const second = geometriesOf(goblins.spawnGoblin(kind, true).group);
  expect(second.size).toBe(first.size);
  for (const geometry of second) expect(first.has(geometry)).toBe(true);
});

it.each(KINDS)('ein Kobold der Art %s besteht aus höchstens 12 Teilen', (kind) => {
  const { goblins } = createRound();
  expect(meshesOf(goblins.spawnGoblin(kind).group).length).toBeLessThanOrEqual(12);
});

it('gleich bunte Kobolde teilen auch die Materialien', () => {
  const { goblins } = createRound();
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.3);
  const [a, b] = [goblins.spawnGoblin('runner'), goblins.spawnGoblin('runner')];
  random.mockRestore();
  const materials = (root: THREE.Object3D) => meshesOf(root).map((m) => m.material);
  materials(b.group).forEach((material, i) => expect(material).toBe(materials(a.group)[i]));
});

it('Geschenke in allen Größen teilen ihre Geometrien', () => {
  const { gifts } = createRound();
  const palette = { boxColor: 0xff0000, ribbonColor: 0xffffff };
  const drop = (type: 'normal' | 'mega') => gifts.spawnDroppedGift(type, palette, new THREE.Vector3(0, 1, -5));
  const normal = geometriesOf(drop('normal').group);
  for (const geometry of geometriesOf(drop('mega').group)) expect(normal.has(geometry)).toBe(true);
});

it('rührt die Geometrie nicht an, die three.js für alle Sprites gemeinsam nutzt', () => {
  const [sprite, other] = [new THREE.Sprite(), new THREE.Sprite()];
  const geometryFreed = vi.fn();
  const materialFreed = vi.fn();
  other.geometry.addEventListener('dispose', geometryFreed);
  sprite.material.addEventListener('dispose', materialFreed);
  disposeOwned(new THREE.Group().add(sprite));
  expect(geometryFreed).not.toHaveBeenCalled();
  expect(materialFreed).toHaveBeenCalledTimes(1);
});

it('gibt eigene Teile frei, sobald Kobold oder Geschenk verschwinden', () => {
  const { goblins, gifts } = createRound();
  const palette = { boxColor: 0xff0000, ribbonColor: 0xffffff };
  const drop = () => gifts.spawnDroppedGift('normal', palette, new THREE.Vector3(0, 1, -5));
  const freed: string[] = [];
  const addOwnPart = (name: string, group: THREE.Group): void => {
    const part = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    part.geometry.addEventListener('dispose', () => freed.push(name));
    group.add(part);
  };

  addOwnPart('Kobold', goblins.spawnGoblin('runner').group);
  goblins.clearAll();
  const saved = drop();
  addOwnPart('gerettetes Geschenk', saved.group);
  gifts.removeGift(saved);
  const expired = drop();
  addOwnPart('verfallenes Geschenk', expired.group);
  expired.state = 'saved';
  gifts.update(0.05, 0);
  addOwnPart('weggeräumtes Geschenk', drop().group);
  gifts.clearAll();

  expect(freed).toEqual([
    'Kobold',
    'gerettetes Geschenk',
    'verfallenes Geschenk',
    'weggeräumtes Geschenk',
  ]);
});

it('weggesprengte Boss-Teile lassen das Aussehen des nächsten Bosses unberührt', () => {
  const r = createRound();
  const freed = vi.fn();
  for (const mesh of meshesOf(r.boss.group)) {
    mesh.geometry.addEventListener('dispose', freed);
    (mesh.material as THREE.Material).addEventListener('dispose', freed);
  }
  r.director.startNewRound();
  r.director.skipToBoss();
  r.step(3);
  r.hitBoss(20);
  r.step(2);
  expect(r.boss.isDefeated()).toBe(true);
  expect(freed).not.toHaveBeenCalled();
});

describe('eigene Teile an weggesprengten Boss-Stücken', () => {
  /** Pops the boss's head off and hangs an own part onto the flying piece. */
  function popHead() {
    const r = createRound();
    const scene = r.boss.group.parent as THREE.Object3D;
    r.director.startNewRound();
    r.director.skipToBoss();
    r.step(3);
    const before = new Set(scene.children);
    r.hitBoss(3);
    const flying = scene.children.filter((o) => o instanceof THREE.Group && !before.has(o));
    expect(flying).toHaveLength(1);

    const own = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const freed: string[] = [];
    own.geometry.addEventListener('dispose', () => freed.push('Geometrie'));
    own.material.addEventListener('dispose', () => freed.push('Material'));
    flying[0].add(own);
    return { r, freed, inScene: () => flying[0].parent === scene };
  }

  it('werden frei, wenn das Stück gelandet ist', () => {
    const { r, freed, inScene } = popHead();
    r.step(0.5);
    expect(inScene()).toBe(true);
    expect(freed).toEqual([]);
    r.step(1);
    expect(inScene()).toBe(false);
    expect(freed).toEqual(['Geometrie', 'Material']);
  });

  it('werden frei, wenn die Runde mitten im Flug endet', () => {
    const { r, freed, inScene } = popHead();
    r.director.stopRound();
    expect(inScene()).toBe(false);
    expect(freed).toEqual(['Geometrie', 'Material']);
  });
});

it('der leere Schlitten kennt schon Farben, damit das erste Geschenk keinen Shader nachlädt', () => {
  const cargo = meshesOf(new Sleigh().group).filter((m) => m instanceof THREE.InstancedMesh);
  expect(cargo.length).toBe(2);
  for (const mesh of cargo) expect((mesh as THREE.InstancedMesh).instanceColor).not.toBeNull();
});

it('der Schlitten braucht für 60 Geschenke nicht mehr Teile als für eines', () => {
  const sleigh = new Sleigh();
  sleigh.addSavedGiftVisual(0xff4d6d, 0xffd166);
  const withOne = meshesOf(sleigh.group).length;
  for (let i = 0; i < 59; i++) sleigh.addSavedGiftVisual(0x38b6ff, 0xffffff, 0.28);
  expect(meshesOf(sleigh.group).length).toBe(withOne);

  const boxes = meshesOf(sleigh.group).filter((m) => m instanceof THREE.InstancedMesh);
  expect(boxes.map((m) => m.count)).toEqual(boxes.map(() => 60));
  sleigh.clearSavedGifts();
  expect(boxes.every((m) => m.count === 0)).toBe(true);
});

it('stapelt jedes Geschenk an seinen eigenen Platz, auch über den ersten Vorrat hinaus', () => {
  const sleigh = new Sleigh();
  const color = new THREE.Color();
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 150; i++) sleigh.addSavedGiftVisual(i === 0 ? 0xff0000 : 0x00ff00, 0xffffff);

  const boxes = meshesOf(sleigh.group).find((m) => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  const places = new Set<string>();
  for (let i = 0; i < boxes.count; i++) {
    boxes.getMatrixAt(i, matrix);
    places.add(matrix.elements.slice(12, 15).map((n) => n.toFixed(3)).join());
  }
  expect(places.size).toBe(150);
  boxes.getColorAt(0, color);
  expect(color.getHex()).toBe(0xff0000);
  boxes.getColorAt(149, color);
  expect(color.getHex()).toBe(0x00ff00);
});
