import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool';
import { UI_FONT } from '../core/theme';
import type { PlayLayout } from './PlayLayout';

const MAX_POPUPS = 20;
/** Texts kept as pictures. More than popups at once, so the oldest picture is never on screen. */
export const TEXT_SLOTS = 24;

interface TextSlot {
  key: string;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  lastUse: number;
}

interface PopupItem {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  age: number;
  lifetime: number;
  baseScaleX: number;
  baseScaleY: number;
  riseSpeed: number;
}

/**
 * Pooled floating 3D score & combo popups ("+100", "GOLD!", "GLITZER-TURBO!")
 * with a fixed set of text pictures: combos of any length need no further memory.
 */
export class ScorePopupPool {
  private readonly pool: ObjectPool<PopupItem>;
  private readonly slots: TextSlot[] = [];
  private uses = 0;
  private scale = 1;

  constructor(scene: THREE.Scene) {
    this.pool = new ObjectPool<PopupItem>(
      12,
      MAX_POPUPS,
      () => {
        const material = new THREE.SpriteMaterial({
          transparent: true,
          opacity: 1,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(material);
        sprite.visible = false;
        scene.add(sprite);
        return {
          sprite,
          material,
          age: 0,
          lifetime: 1.0,
          baseScaleX: 1.2,
          baseScaleY: 0.42,
          riseSpeed: 1.15,
        };
      },
      (item) => {
        item.sprite.visible = false;
        item.age = 0;
      }
    );
  }

  /** Close to the player, popups are smaller, just like the goblins. */
  public setLayout(layout: PlayLayout): void {
    this.scale = layout.goblinScale;
  }

  public spawn(
    worldPosition: THREE.Vector3,
    text: string,
    color = '#ffd166',
    scaleMultiplier = 1.0
  ): void {
    const item = this.pool.acquire();
    if (!item) return;

    item.material.map = this.getTexture(text, color);
    item.material.opacity = 1;
    item.material.needsUpdate = true;

    item.sprite.position.copy(worldPosition);
    item.sprite.position.y += 0.45 * this.scale;
    item.baseScaleX = 1.35 * scaleMultiplier * this.scale;
    item.baseScaleY = 0.46 * scaleMultiplier * this.scale;
    item.sprite.scale.set(item.baseScaleX, item.baseScaleY, 1);
    item.sprite.visible = true;
    item.age = 0;
    item.lifetime = 0.95;
    item.riseSpeed = 1.1 * this.scale;
  }

  public update(dt: number): void {
    this.pool.forEachActive((item) => {
      item.age += dt;
      if (item.age >= item.lifetime) {
        this.pool.release(item);
        return;
      }

      const progress = item.age / item.lifetime;
      item.sprite.position.y += item.riseSpeed * dt;

      // Pop-in scale bounce during the first 18% of lifetime
      const bounce =
        progress < 0.18 ? 0.75 + (progress / 0.18) * 0.4 : 1.15 - (progress - 0.18) * 0.2;
      item.sprite.scale.set(item.baseScaleX * bounce, item.baseScaleY * bounce, 1);

      item.material.opacity = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;
    });
  }

  private getTexture(text: string, color: string): THREE.CanvasTexture {
    const key = `${text}|${color}`;
    let slot = this.slots.find((s) => s.key === key);
    if (!slot) {
      slot = this.slots.length < TEXT_SLOTS ? this.addSlot() : this.oldestSlot();
      slot.key = key;
      drawText(slot.canvas, text, color);
      slot.texture.needsUpdate = true;
    }
    slot.lastUse = ++this.uses;
    return slot.texture;
  }

  private addSlot(): TextSlot {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 176;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const slot = { key: '', canvas, texture, lastUse: 0 };
    this.slots.push(slot);
    return slot;
  }

  private oldestSlot(): TextSlot {
    return this.slots.reduce((oldest, slot) => (slot.lastUse < oldest.lastUse ? slot : oldest));
  }
}

function drawText(canvas: HTMLCanvasElement, text: string, color: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 72px ${UI_FONT}`;

  // Crisp dark outline for instant readability against bright snow or sky
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(7, 18, 38, 0.9)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, 256, 88, 480);

  ctx.fillStyle = color;
  ctx.fillText(text, 256, 88, 480);
}
