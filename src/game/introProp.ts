import * as THREE from 'three';

/**
 * 3D Street-Art Graffiti Wall prop placed right beside the starting lane
 * for the live in-game Subway-Surfers-style Yeti spray-paint intro.
 */
export class IntroGraffitiWall {
  public readonly root = new THREE.Group();
  private muralCanvas: HTMLCanvasElement;
  private muralCtx: CanvasRenderingContext2D;
  private muralTex: THREE.CanvasTexture;
  private muralMat: THREE.MeshBasicMaterial;
  private neonBarMat: THREE.MeshBasicMaterial;
  private splashGlowMesh: THREE.Mesh;
  private splashGlowMat: THREE.MeshBasicMaterial;

  private lastPaintStep = -1;
  private currentAccentHex = '#38bdf8';
  private tagHeadline = 'LOFI';
  private tagSubline = 'YETI WAS HERE';
  private tagSecondaryHex = '#fde047';
  private passingOut = false;

  constructor(maxAniso = 4) {
    this.muralCanvas = document.createElement('canvas');
    this.muralCanvas.width = 512;
    this.muralCanvas.height = 384;
    const ctx = this.muralCanvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable for graffiti wall');
    this.muralCtx = ctx;

    this.muralTex = new THREE.CanvasTexture(this.muralCanvas);
    this.muralTex.colorSpace = THREE.SRGBColorSpace;
    this.muralTex.anisotropy = Math.min(4, maxAniso);

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
      metalness: 0.12,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.3,
      metalness: 0.78,
    });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x050811,
      side: THREE.BackSide,
    });

    // 1. Concrete curb base
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.34, 0.56), concreteMat);
    base.position.set(0, 0.17, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    this.root.add(base);

    // 2. Left & right structural steel posts + bolted caps
    for (const sx of [-1.62, 1.62]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 2.7, 10), steelMat);
      post.position.set(sx, 1.4, 0);
      post.castShadow = true;
      const postOut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 2.7, 10), outlineMat);
      postOut.scale.setScalar(1.08);
      post.add(postOut);
      this.root.add(post);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), steelMat);
      cap.position.set(sx, 2.76, 0);
      this.root.add(cap);
    }

    // 3. Heavy billboard backing frame
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.08, 2.28, 0.18), concreteMat);
    board.position.set(0, 1.56, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    const boardOut = new THREE.Mesh(new THREE.BoxGeometry(3.08, 2.28, 0.18), outlineMat);
    boardOut.scale.set(1.025, 1.03, 1.12);
    board.add(boardOut);
    this.root.add(board);

    // 4. Front graffiti canvas surface
    this.muralMat = new THREE.MeshBasicMaterial({
      map: this.muralTex,
    });
    const muralPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.92, 2.12), this.muralMat);
    muralPlane.position.set(0, 1.56, 0.098);
    this.root.add(muralPlane);

    // 5. Top neon tube accent bar
    this.neonBarMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const neonBar = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.09, 0.24), this.neonBarMat);
    neonBar.position.set(0, 2.73, 0.02);
    this.root.add(neonBar);

    // 6. Fresh wet-paint spray bloom decal that tracks the nozzle sweep
    this.splashGlowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.splashGlowMesh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), this.splashGlowMat);
    this.splashGlowMesh.position.set(0, 1.56, 0.115);
    this.root.add(this.splashGlowMesh);

    this.root.visible = false;
  }

  public showAtStart(
    accentHex: string,
    tagConfig?: { headline: string; subline: string; primaryHex: string; secondaryHex: string },
  ): void {
    this.currentAccentHex = tagConfig?.primaryHex ?? accentHex;
    this.tagHeadline = tagConfig?.headline ?? 'LOFI';
    this.tagSubline = tagConfig?.subline ?? 'YETI WAS HERE';
    this.tagSecondaryHex = tagConfig?.secondaryHex ?? '#fde047';
    this.neonBarMat.color.set(this.currentAccentHex);
    this.splashGlowMat.color.set(this.currentAccentHex);
    this.splashGlowMat.opacity = 0;
    this.passingOut = false;
    this.lastPaintStep = -1;

    // Position neatly along left side of starting track angled toward Yeti & camera
    this.root.position.set(-2.95, 0, -1.75);
    this.root.rotation.set(0, 0.62, 0);
    this.root.visible = true;
    this.drawGraffiti(0);
  }

  public beginPassBy(): void {
    this.passingOut = true;
    this.splashGlowMat.opacity = 0;
  }

  public setSprayProgress(progress: number, nozzleSweepX = 0, nozzleSweepY = 0): void {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const step = Math.floor(p * 18);
    if (step !== this.lastPaintStep) {
      this.lastPaintStep = step;
      this.drawGraffiti(p);
    }

    if (p > 0.02 && p < 0.98) {
      this.splashGlowMat.opacity = 0.42;
      this.splashGlowMesh.position.set(nozzleSweepX * 0.95, 1.55 + nozzleSweepY * 0.45, 0.115);
      const s = 0.72 + Math.sin(p * 34) * 0.18;
      this.splashGlowMesh.scale.setScalar(s);
    } else {
      this.splashGlowMat.opacity = 0;
    }
  }

  public updatePassBy(dt: number, speed: number): void {
    if (!this.root.visible || !this.passingOut) return;
    this.root.position.z += speed * dt;
    if (this.root.position.z > 14) {
      this.root.visible = false;
      this.passingOut = false;
    }
  }

  public hide(): void {
    this.root.visible = false;
    this.passingOut = false;
    this.splashGlowMat.opacity = 0;
  }

  private drawGraffiti(progress: number): void {
    const ctx = this.muralCtx;
    const w = this.muralCanvas.width;
    const h = this.muralCanvas.height;

    // Dark urban concrete texture backdrop
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Subtle brick / concrete grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 2;
    for (let y = 32; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 40; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Faded background skate/street stencils
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.font = '900 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SUI // CITY', w * 0.5, 72);

    if (progress <= 0.02) {
      this.muralTex.needsUpdate = true;
      return;
    }

    ctx.save();
    // Progressive left-to-right + diagonal graffiti wipe clip
    const revealW = w * Math.min(1, progress * 1.08);
    ctx.beginPath();
    ctx.rect(0, 0, revealW, h);
    ctx.clip();

    // Vibrant spray-paint splat halo
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.54, 18, w * 0.5, h * 0.54, 210);
    grad.addColorStop(0, this.currentAccentHex);
    grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.35)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bold graffiti drips
    ctx.fillStyle = this.currentAccentHex;
    const drips = [
      [115, 245, 11, 58],
      [178, 250, 9, 44],
      [252, 248, 13, 72],
      [332, 246, 10, 52],
      [396, 242, 9, 38],
    ];
    for (const [dx, dy, dw, dh] of drips) {
      ctx.beginPath();
      ctx.roundRect(dx, dy, dw, dh * Math.min(1, progress * 1.2), 5);
      ctx.fill();
    }

    // Thick black street-art outline + bright player-equipped Graffiti Tag!
    ctx.translate(w * 0.5, h * 0.52);
    ctx.rotate(-0.07);
    ctx.font = '900 104px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#040711';
    ctx.strokeText(this.tagHeadline, 0, -24);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(this.tagHeadline, 0, -24);

    ctx.font = '900 42px Impact, "Arial Black", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#040711';
    ctx.strokeText(this.tagSubline, 0, 58);
    ctx.fillStyle = this.tagSecondaryHex;
    ctx.fillText(this.tagSubline, 0, 58);

    ctx.restore();
    this.muralTex.needsUpdate = true;
  }

  public dispose(): void {
    this.muralTex.dispose();
    this.muralMat.dispose();
    this.neonBarMat.dispose();
    this.splashGlowMat.dispose();
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    });
  }
}
