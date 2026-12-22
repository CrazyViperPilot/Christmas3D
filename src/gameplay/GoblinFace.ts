import * as THREE from 'three';
import {
  dizzyStarsGeometry,
  faceGeometry,
  faceMaterial,
  pupilGeometry,
  type GoblinExpression,
  type GoblinMood,
} from './goblinFaceParts';
import type { GoblinVisual } from './goblinVisual';

const BLINK_MIN_PAUSE = 2;
const BLINK_MAX_PAUSE = 5;
const BLINK_SECONDS = 0.13;
/** The head turns this far (radians) towards the player; the eyes do the rest. */
const HEAD_TURN_MAX = 1.15;
const HEAD_TURN_SPEED = 7;
/** How far the pupils slide on the eyeball, in head units. */
const PUPIL_REACH = 0.024;
const HAT_JUMP = 0.09;

/** Brings a goblin's head to life: moods, blinking and a look that follows the player. */
export class GoblinFace {
  private readonly visual: GoblinVisual;
  /** Where the player's eyes are right now, in the world. */
  private readonly player: THREE.Vector3;
  private readonly hatY: number;
  private mood: GoblinMood = 'cheeky';
  private expression: GoblinExpression = 'cheeky';
  private moodAge = 0;
  private nextBlink = randomPause();
  private stars: THREE.Mesh | null = null;

  constructor(visual: GoblinVisual, player: THREE.Vector3) {
    this.visual = visual;
    this.player = player;
    this.hatY = visual.hatTipGroup.position.y;
  }

  public getMood(): GoblinMood {
    return this.mood;
  }

  public setMood(mood: GoblinMood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.moodAge = 0;
    this.nextBlink = randomPause();
    this.show(mood);
    this.visual.pupils.geometry = pupilGeometry(mood);
    this.visual.pupils.position.set(0, 0, 0);
    if (mood === 'dizzy') this.addStars();
    if (this.stars) this.stars.visible = mood === 'dizzy';
  }

  /** @param body the goblin's group: standing at `position`, front turned by `rotation.y` */
  public update(dt: number, elapsed: number, body: THREE.Object3D): void {
    this.moodAge += dt;
    const { hatTipGroup, pupils } = this.visual;

    // Wobbly oversized elf hat
    hatTipGroup.rotation.z = Math.sin(elapsed * 9.5) * 0.24;
    hatTipGroup.rotation.x = -0.2 + Math.cos(elapsed * 7.2) * 0.14;
    hatTipGroup.position.y = this.hatY;

    if (this.mood === 'dizzy') {
      // Eyes and head roll slowly, the stars circle
      pupils.position.set(Math.cos(this.moodAge * 9) * 0.012, Math.sin(this.moodAge * 9) * 0.012, 0);
      this.turnHead(Math.sin(this.moodAge * 6) * 0.25, dt);
      if (this.stars) this.stars.rotation.y = this.moodAge * 5;
      return;
    }

    this.lookAtPlayer(dt, body);
    if (this.mood === 'surprised') {
      hatTipGroup.position.y += HAT_JUMP * Math.max(0, Math.sin(Math.min(1, this.moodAge / 0.35) * Math.PI));
    }
    if (this.mood === 'cheeky') this.blink(dt);
  }

  private blink(dt: number): void {
    this.nextBlink -= dt;
    if (this.nextBlink <= -BLINK_SECONDS) {
      this.nextBlink = randomPause();
      this.show('cheeky');
    } else if (this.nextBlink <= 0) {
      this.show('blink');
    }
  }

  private show(expression: GoblinExpression): void {
    if (this.expression === expression) return;
    this.expression = expression;
    this.visual.face.geometry = faceGeometry(expression);
    this.visual.pupils.visible = expression !== 'blink' && expression !== 'laughing';
  }

  private lookAtPlayer(dt: number, body: THREE.Object3D): void {
    const towardsPlayer = wrapAngle(angleTowards(body.position, this.player) - body.rotation.y);
    this.turnHead(THREE.MathUtils.clamp(towardsPlayer, -HEAD_TURN_MAX, HEAD_TURN_MAX), dt);

    const rest = wrapAngle(towardsPlayer - this.visual.head.rotation.y);
    const { x, y, z } = body.position;
    const height = this.player.y - y - this.visual.head.position.y * body.scale.y;
    const up = Math.atan2(height, Math.hypot(this.player.x - x, this.player.z - z));
    const slideX = THREE.MathUtils.clamp(rest * 1.6, -1, 1) * PUPIL_REACH;
    const slideY = THREE.MathUtils.clamp(up * 2.5, -1, 1) * PUPIL_REACH;
    // Follow the round eyeball instead of floating beside it
    const back = (slideX * slideX + slideY * slideY) * 7;
    this.visual.pupils.position.set(slideX, slideY, -back);
  }

  private turnHead(angle: number, dt: number): void {
    const { head } = this.visual;
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, angle, Math.min(1, dt * HEAD_TURN_SPEED));
  }

  private addStars(): void {
    if (this.stars) return;
    this.stars = new THREE.Mesh(dizzyStarsGeometry(), faceMaterial());
    this.stars.position.y = 0.34;
    this.visual.head.add(this.stars);
  }
}

function randomPause(): number {
  return BLINK_MIN_PAUSE + Math.random() * (BLINK_MAX_PAUSE - BLINK_MIN_PAUSE);
}

/** Turn around the y axis with which something at `from` faces `to`. */
export function angleTowards(from: THREE.Vector3, to: THREE.Vector3): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Same direction, between -PI and PI. */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
