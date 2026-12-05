import * as THREE from 'three';
import type { GhostSample } from './types';

/**
 * Holographic 3D Ghost Rival Runner!
 * Plays back recorded player best-run path samples (or a competitive #1 Rival pace)
 * along the track in real time so players can physically race and overtake their Ghost!
 */
export class GhostRivalController {
  public readonly root = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private holoMat: THREE.MeshBasicMaterial;
  private accentMat: THREE.MeshBasicMaterial;
  private labelCanvas: HTMLCanvasElement;
  private labelCtx: CanvasRenderingContext2D;
  private labelTex: THREE.CanvasTexture;
  private labelMat: THREE.MeshBasicMaterial;

  private path: GhostSample[] = [];
  private targetDistance = 0;
  private active = false;
  private overtaken = false;

  constructor(maxAniso = 4) {
    this.root.visible = false;

    this.holoMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.accentMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Multi-part translucent hologram Yeti silhouette
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 0.65), this.holoMat);
    torso.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.68), this.holoMat);
    head.position.y = 1.92;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.12), this.accentMat);
    visor.position.set(0, 1.94, -0.34);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), this.accentMat);
    hornL.position.set(-0.34, 2.34, 0);
    const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), this.accentMat);
    hornR.position.set(0.34, 2.34, 0);
    const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.78, 20), this.accentMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.05;

    this.bodyGroup.add(torso, head, visor, hornL, hornR, baseRing);
    this.root.add(this.bodyGroup);

    // Floating holographic Ghost Rival nameplate
    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 256;
    this.labelCanvas.height = 64;
    this.labelCtx = this.labelCanvas.getContext('2d')!;
    this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTex.colorSpace = THREE.SRGBColorSpace;
    this.labelTex.anisotropy = Math.min(4, maxAniso);
    this.labelMat = new THREE.MeshBasicMaterial({
      map: this.labelTex,
      transparent: true,
      depthWrite: false,
    });
    const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), this.labelMat);
    labelPlane.position.set(0, 2.9, 0);
    this.bodyGroup.add(labelPlane);
  }

  private renderLabel(text: string): void {
    const ctx = this.labelCtx;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(8, 22, 46, 0.78)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 48, 12);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 22px "Bricolage Grotesque", sans-serif';
    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);
    this.labelTex.needsUpdate = true;
  }

  public startRun(path: GhostSample[] | undefined, targetDist: number, label = 'GHOST RIVAL'): void {
    const cleanTarget = Math.max(250, targetDist || 650);
    this.targetDistance = cleanTarget;
    this.overtaken = false;

    if (path && path.length >= 3) {
      this.path = path;
    } else {
      // Build a smooth synthetic rival weave path up to cleanTarget when no recorded run exists yet
      const generated: GhostSample[] = [];
      const lanes = [-2.6, 0, 2.6];
      for (let d = 0; d <= cleanTarget; d += 35) {
        const lane = lanes[Math.floor((d / 70 + 1) % 3)];
        const hop = d % 140 === 0 ? 1.6 : 0;
        generated.push({ d, x: lane, y: hop });
      }
      this.path = generated;
    }

    this.active = true;
    this.renderLabel(label);
    this.root.visible = false;
  }

  public hide(): void {
    this.active = false;
    this.root.visible = false;
  }

  public update(
    elapsed: number,
    playerDistance: number,
  ): { gapMeters: number | null; justOvertaken: boolean } {
    if (!this.active || this.path.length === 0) {
      return { gapMeters: null, justOvertaken: false };
    }

    // Ghost advances at a steady competitive pace targeting targetDistance
    // Compare playerDistance against ghost pacing anchored to elapsed * 33m/s or sample d
    const ghostDist = Math.min(this.targetDistance, playerDistance * 0.96 + 22);
    const gapMeters = Math.round(playerDistance - this.targetDistance);
    let justOvertaken = false;

    if (!this.overtaken && playerDistance >= this.targetDistance) {
      this.overtaken = true;
      justOvertaken = true;
      this.root.visible = false;
      return { gapMeters, justOvertaken };
    }

    if (this.overtaken) {
      this.root.visible = false;
      return { gapMeters, justOvertaken: false };
    }

    // Interpolate ghost X/Y at ghostDist
    let x = 0;
    let y = 0;
    const pts = this.path;
    if (ghostDist <= pts[0].d) {
      x = pts[0].x;
      y = pts[0].y;
    } else if (ghostDist >= pts[pts.length - 1].d) {
      x = pts[pts.length - 1].x;
      y = pts[pts.length - 1].y;
    } else {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (ghostDist >= a.d && ghostDist <= b.d) {
          const alpha = (ghostDist - a.d) / Math.max(0.01, b.d - a.d);
          x = THREE.MathUtils.lerp(a.x, b.x, alpha);
          y = THREE.MathUtils.lerp(a.y, b.y, alpha);
          break;
        }
      }
    }

    // Relative Z on track: negative means ahead of the player!
    const relZ = -(this.targetDistance - playerDistance > 28
      ? Math.min(24, Math.max(5.5, (this.targetDistance - playerDistance) * 0.12))
      : Math.max(-4, this.targetDistance - playerDistance));

    if (relZ < -95 || relZ > 10) {
      this.root.visible = false;
    } else {
      this.root.visible = true;
      this.bodyGroup.position.set(x, y + Math.abs(Math.sin(elapsed * 9)) * 0.14, relZ);
      this.holoMat.opacity = 0.28 + Math.sin(elapsed * 5) * 0.08;
    }

    return { gapMeters, justOvertaken: false };
  }

  public dispose(): void {
    this.labelTex.dispose();
    this.labelMat.dispose();
    this.holoMat.dispose();
    this.accentMat.dispose();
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
