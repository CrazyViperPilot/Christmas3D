import * as THREE from 'three';
import { expect, it } from 'vitest';
import { ScorePopupPool, TEXT_SLOTS } from '../src/gameplay/ScorePopupPool';

const AT = new THREE.Vector3(0, 1, -3);

function createPopups() {
  const scene = new THREE.Scene();
  const popups = new ScorePopupPool(scene);
  const visible = () => scene.children.filter((o) => o.visible) as THREE.Sprite[];
  return { popups, visible };
}

it('lange Kombos brauchen nicht für jede Zahl ein neues Bild', () => {
  const { popups, visible } = createPopups();
  const textures = new Set<THREE.Texture | null>();
  for (let combo = 1; combo <= 150; combo++) {
    popups.spawn(AT, `x${combo} KOMBO!`);
    visible().forEach((s) => textures.add(s.material.map));
    popups.update(0.3);
  }
  expect(textures.size).toBe(TEXT_SLOTS);
});

it('zeigt nie den Text eines anderen sichtbaren Popups', () => {
  const { popups, visible } = createPopups();
  let most = 0;
  for (let i = 0; i < 200; i++) {
    popups.spawn(AT, `+${i}`);
    const maps = visible().map((s) => s.material.map);
    expect(new Set(maps).size).toBe(maps.length);
    most = Math.max(most, maps.length);
    popups.update(0.02);
  }
  expect(most).toBe(20);
});

it('zeichnet einen Text, der noch da ist, nicht noch einmal', () => {
  const { popups, visible } = createPopups();
  popups.spawn(AT, '+100');
  const map = visible()[0].material.map as THREE.Texture;
  const { version } = map;
  popups.update(2);
  popups.spawn(AT, '+100');
  expect(visible()[0].material.map).toBe(map);
  expect(map.version).toBe(version);
});
