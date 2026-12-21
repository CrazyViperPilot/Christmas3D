import * as THREE from 'three';

export interface DiegeticHUDState {
  title: string;
  playerName?: string;
  goblinsHit: number;
  giftsInSnow: number;
  giftsSaved: number;
  score: number;
  timeRemainingSec?: number;
  statusHint: string;
}

/**
 * Cozy wooden North Pole sign standing beside the clearing.
 * Renders crisp live game stats directly in 3D space (zero face-HUD nausea on Quest 3).
 */
export class DiegeticHUD {
  public readonly group: THREE.Group;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;

  private state: DiegeticHUDState = {
    title: 'KOBOLD-ALARM!',
    goblinsHit: 0,
    giftsInSnow: 0,
    giftsSaved: 0,
    score: 0,
    statusHint: 'Triff die frechen Eis-Kobolde!',
  };

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'DiegeticNorthPoleHUD';
    this.group.position.set(-2.15, 0, -3.7);
    this.group.rotation.y = 0.46;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 360;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas Context konnte nicht erstellt werden.');
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.buildSignMesh();
    this.redraw();
  }

  public updateState(partial: Partial<DiegeticHUDState>): void {
    this.state = { ...this.state, ...partial };
    this.redraw();
  }

  private buildSignMesh(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.88 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      roughness: 0.3,
      metalness: 0.6,
    });

    // Post anchored cleanly behind/below the sign backing
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.24, 8), woodMat);
    post.position.set(0, 0.62, -0.05);
    post.castShadow = true;
    this.group.add(post);

    // Wooden sign frame
    const backing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.82, 0.08), woodMat);
    backing.position.set(0, 1.54, 0);
    backing.castShadow = true;
    this.group.add(backing);

    // Cute snow cap sitting on top of the wooden sign
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.08, 0.12), snowMat);
    snowCap.position.set(0, 1.98, 0.01);
    this.group.add(snowCap);

    // Tiny golden star finial on top
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldMat);
    finial.position.set(0, 2.09, 0.01);
    this.group.add(finial);

    // Crisp canvas display face
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.74),
      new THREE.MeshBasicMaterial({ map: this.texture })
    );
    face.position.set(0, 1.54, 0.045);
    this.group.add(face);
  }

  private redraw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Deep midnight arctic gradient background
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0f2752');
    grad.addColorStop(1, '#07142b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Golden festive border
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Header title
    ctx.fillStyle = '#6ef3d6';
    ctx.font = '800 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.state.title, w / 2, 64);

    // Optional player name + timer row
    if (this.state.playerName || this.state.timeRemainingSec !== undefined) {
      const parts: string[] = [];
      if (this.state.playerName) parts.push(this.state.playerName);
      if (this.state.timeRemainingSec !== undefined) {
        const mins = Math.floor(this.state.timeRemainingSec / 60);
        const secs = Math.floor(this.state.timeRemainingSec % 60);
        parts.push(`${mins}:${secs.toString().padStart(2, '0')}`);
      }
      ctx.fillStyle = '#ffd166';
      ctx.font = '700 28px system-ui, sans-serif';
      ctx.fillText(parts.join('  •  '), w / 2, 106);
    }

    // Three clear stat columns with subtle dividers
    const colY = 192;
    ctx.strokeStyle = 'rgba(138, 233, 255, 0.25)';
    ctx.lineWidth = 3;
    for (const xFrac of [0.34, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(w * xFrac, 128);
      ctx.lineTo(w * xFrac, 252);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 62px system-ui, sans-serif';
    ctx.fillText(`${this.state.goblinsHit}`, w * 0.17, colY);
    ctx.fillText(`${this.state.giftsInSnow}`, w * 0.5, colY);

    ctx.fillStyle = '#ffd166';
    ctx.fillText(`${this.state.giftsSaved}`, w * 0.83, colY);

    ctx.fillStyle = '#b9d4ee';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('Kobolde', w * 0.17, colY + 42);
    ctx.fillText('Im Schnee', w * 0.5, colY + 42);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('Im Schlitten', w * 0.83, colY + 42);

    // Bottom hint line (clamped inside golden frame)
    ctx.fillStyle = '#6ef3d6';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText(this.state.statusHint, w / 2, 316, w - 56);

    this.texture.needsUpdate = true;
  }
}
