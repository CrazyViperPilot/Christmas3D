import * as THREE from 'three';

export interface DiegeticHUDState {
  title: string;
  playerName?: string;
  goblinsHit: number;
  giftsInSnow: number;
  giftsSaved: number;
  score: number;
  combo: number;
  timeRemainingSec?: number;
  statusHint: string;
}

/**
 * Cozy wooden North Pole sign standing beside the clearing.
 * Renders crisp live round stats directly in 3D space (zero face-HUD nausea on Quest 3).
 */
export class DiegeticHUD {
  public readonly group: THREE.Group;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;

  private state: DiegeticHUDState = {
    title: 'OPERATION NORDPOL',
    goblinsHit: 0,
    giftsInSnow: 0,
    giftsSaved: 0,
    score: 0,
    combo: 0,
    timeRemainingSec: 170,
    statusHint: 'Bereit für die Geschenk-Rettung!',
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

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.24, 8), woodMat);
    post.position.set(0, 0.62, -0.05);
    post.castShadow = true;
    this.group.add(post);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.82, 0.08), woodMat);
    backing.position.set(0, 1.54, 0);
    backing.castShadow = true;
    this.group.add(backing);

    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.08, 0.12), snowMat);
    snowCap.position.set(0, 1.98, 0.01);
    this.group.add(snowCap);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldMat);
    finial.position.set(0, 2.09, 0.01);
    this.group.add(finial);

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

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0f2752');
    grad.addColorStop(1, '#07142b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Header wave/phase title
    ctx.fillStyle = '#6ef3d6';
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.state.title, w / 2, 58, w - 52);

    // Player name + countdown timer
    const metaParts: string[] = [];
    if (this.state.playerName) metaParts.push(this.state.playerName);
    if (this.state.timeRemainingSec !== undefined) {
      const total = Math.max(0, Math.ceil(this.state.timeRemainingSec));
      const mins = Math.floor(total / 60);
      const secs = total % 60;
      metaParts.push(`Zeit ${mins}:${secs.toString().padStart(2, '0')}`);
    }
    if (metaParts.length > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.fillText(metaParts.join('  •  '), w / 2, 100, w - 52);
    }

    // Three stat columns: Punkte | Im Schlitten | Kombo
    const colY = 196;
    ctx.strokeStyle = 'rgba(138, 233, 255, 0.25)';
    ctx.lineWidth = 3;
    for (const xFrac of [0.36, 0.68]) {
      ctx.beginPath();
      ctx.moveTo(w * xFrac, 128);
      ctx.lineTo(w * xFrac, 254);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText(`${this.state.score}`, w * 0.18, colY, 195);

    ctx.fillStyle = '#ffd166';
    ctx.fillText(`${this.state.giftsSaved}`, w * 0.52, colY, 165);

    ctx.fillStyle = this.state.combo >= 3 ? '#ff8fab' : '#8ae9ff';
    ctx.fillText(this.state.combo > 1 ? `x${this.state.combo}` : '-', w * 0.84, colY, 155);

    ctx.fillStyle = '#b9d4ee';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('Punkte', w * 0.18, colY + 40);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('Im Schlitten', w * 0.52, colY + 40);
    ctx.fillStyle = '#8ae9ff';
    ctx.fillText('Kombo', w * 0.84, colY + 40);

    // Bottom hint line
    ctx.fillStyle = '#6ef3d6';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText(this.state.statusHint, w / 2, 316, w - 56);

    this.texture.needsUpdate = true;
  }
}
