import * as THREE from 'three';
import type { SkateboardConfig, SkateboardId } from './types';

export interface SkateboardRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  thrusters: THREE.Object3D[];
  boardType: 'wheeled' | 'hover';
  trailColor: number;
  dispose: () => void;
}

function createDeckGraphicTexture(
  id: SkateboardId,
  cfg: SkateboardConfig,
  maxAniso: number,
): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, cfg.primaryHex);
  grad.addColorStop(0.5, cfg.secondaryHex);
  grad.addColorStop(1, cfg.primaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle surface grain
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 650; i++) {
    ctx.fillRect((i * 97) % w, (i * 193) % h, 3, 3);
  }

  ctx.save();
  if (id === 'lofi_classic') {
    // OG Lofi Glacier Street: slate grip deck, frost-blue fur border & crisp SUI/LOFI stripe
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, 28, w - 56, h - 56);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 14;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(w * 0.4, 36, w * 0.2, h - 72);

    // Snowflake motifs nose & tail
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 6;
    for (const cy of [175, h - 175]) {
      for (let a = 0; a < 3; a++) {
        ctx.save();
        ctx.translate(w / 2, cy);
        ctx.rotate((a * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(-42, 0);
        ctx.lineTo(42, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 84px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('LOFI', 0, 0);
  } else if (id === 'glacier_carver') {
    // Glacier Summit Carver: faceted alpine ice crystals & deep cobalt spine
    const iceGrad = ctx.createLinearGradient(0, 0, w, h);
    iceGrad.addColorStop(0, '#e0f2fe');
    iceGrad.addColorStop(0.5, '#38bdf8');
    iceGrad.addColorStop(1, '#0284c7');
    ctx.fillStyle = iceGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 10;
    for (let y = 90; y < h - 60; y += 135) {
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(w / 2, y - 52);
      ctx.lineTo(w - 46, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#075985';
    ctx.fillRect(w * 0.45, 48, w * 0.1, h - 96);
  } else if (id === 'ember_shredder') {
    // Blaze Ember Shredder: charred basalt & glowing magma cracks + fiery mane chevrons
    ctx.fillStyle = '#180c08';
    ctx.fillRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 22;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(85, 60);
    ctx.lineTo(w - 115, 280);
    ctx.lineTo(95, 512);
    ctx.lineTo(w - 95, 740);
    ctx.lineTo(140, 960);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, w - 48, h - 48);
  } else if (id === 'sui_wave_longboard') {
    // Caldera Magma Longboard: obsidian volcanic rock with parallel glowing magma rivers
    ctx.fillStyle = '#1c100d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ea580c';
    for (let y = 90; y < h - 70; y += 140) {
      ctx.beginPath();
      ctx.moveTo(30, y);
      ctx.quadraticCurveTo(w * 0.35, y - 48, w * 0.5, y);
      ctx.quadraticCurveTo(w * 0.65, y + 48, w - 30, y);
      ctx.lineTo(w - 30, y + 32);
      ctx.quadraticCurveTo(w * 0.65, y + 80, w * 0.5, y + 32);
      ctx.quadraticCurveTo(w * 0.35, y - 16, 30, y + 32);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fde047';
    ctx.fillRect(w * 0.46, 55, w * 0.08, h - 110);
  } else if (id === 'slime_hover') {
    // Ectoplasm Bone Hover: deep emerald bio-fluid bubbles & luminous skeletal ribcage print
    ctx.fillStyle = '#052e16';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#16a34a';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.arc((i * 113) % (w - 80) + 40, (i * 179) % (h - 80) + 40, 26 + (i % 4) * 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ecfccb';
    ctx.fillRect(w * 0.44, 90, w * 0.12, h - 180);
    for (let ry = 220; ry <= 760; ry += 110) {
      ctx.fillRect(w * 0.18, ry, w * 0.64, 24);
    }
  } else if (id === 'buzzsaw_rig') {
    // Lab Hazard Sawboard: Ectoplasm Lab industrial hazard stripes + toxic conduit center
    ctx.fillStyle = '#0f2419';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    for (let y = -180; y < h + 180; y += 96) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + 110);
      ctx.lineTo(w, y + 156);
      ctx.lineTo(0, y + 46);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#07140d';
    ctx.fillRect(68, 68, w - 136, h - 136);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 10;
    ctx.strokeRect(72, 72, w - 144, h - 144);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(w * 0.44, 96, w * 0.12, h - 192);
  } else if (id === 'cyber_blade') {
    // Half-Cyborg 50/50 Mech: LEFT = Organic Glacier Wood, RIGHT = Titanium Cyborg Circuitry!
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(34, 48, w / 2 - 58, h - 96);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w / 2, 0, w / 2, h);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 7;
    for (let cy = 120; cy < h - 80; cy += 120) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + 12, cy);
      ctx.lineTo(w * 0.78, cy);
      ctx.lineTo(w - 40, cy + 48);
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(w * 0.78, cy, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    // Center seam
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(w / 2 - 8, 0, 16, h);
  } else if (id === 'plasma_splitboard') {
    // Foundry Reactor Split: carbon stealth rails with cyan & magenta vector strips
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(28, 36, 72, h - 72);
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(w - 100, 36, 72, h - 72);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, w - 36, h - 36);
  } else if (id === 'void_crescent') {
    // Void Shadow Horned: stitched midnight obsidian & astral constellation crest
    ctx.fillStyle = '#120d21';
    ctx.fillRect(0, 0, w, h);
    // Stitched seams along edges matching Void Shadow's body
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 7;
    for (let sy = 80; sy < h - 60; sy += 64) {
      ctx.beginPath();
      ctx.moveTo(28, sy);
      ctx.lineTo(74, sy + 18);
      ctx.moveTo(w - 28, sy);
      ctx.lineTo(w - 74, sy + 18);
      ctx.stroke();
    }
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // gold_royale: Astral Sovereign 24K obsidian marble + 24K diamond filigree
    ctx.fillStyle = '#161124';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    for (let y = -w; y < h + w; y += 84) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + w);
      ctx.moveTo(w, y);
      ctx.lineTo(0, y + w);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 22;
    ctx.strokeRect(24, 24, w - 48, h - 48);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

function makeRoundedDeckShape(halfW: number, halfL: number, taperNose = 1, taperTail = 1): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW * taperTail, halfL * 0.68);
  s.lineTo(-halfW, halfL * 0.25);
  s.lineTo(-halfW, -halfL * 0.35);
  s.lineTo(-halfW * taperNose, -halfL * 0.72);
  s.quadraticCurveTo(0, -halfL * 1.06, halfW * taperNose, -halfL * 0.72);
  s.lineTo(halfW, -halfL * 0.35);
  s.lineTo(halfW, halfL * 0.25);
  s.lineTo(halfW * taperTail, halfL * 0.68);
  s.quadraticCurveTo(0, halfL * 1.02, -halfW * taperTail, halfL * 0.68);
  return s;
}

function makeSwallowtailShape(halfW: number, halfL: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW * 0.9, halfL * 0.88);
  s.lineTo(-halfW, halfL * 0.2);
  s.lineTo(-halfW * 0.92, -halfL * 0.58);
  s.lineTo(0, -halfL);
  s.lineTo(halfW * 0.92, -halfL * 0.58);
  s.lineTo(halfW, halfL * 0.2);
  s.lineTo(halfW * 0.9, halfL * 0.88);
  s.lineTo(halfW * 0.34, halfL * 0.68);
  s.lineTo(0, halfL * 0.78);
  s.lineTo(-halfW * 0.34, halfL * 0.68);
  s.closePath();
  return s;
}

function makeJaggedDeckShape(halfW: number, halfL: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -halfL);
  s.lineTo(halfW * 0.86, -halfL * 0.65);
  s.lineTo(halfW * 0.74, -halfL * 0.32);
  s.lineTo(halfW * 1.05, 0);
  s.lineTo(halfW * 0.88, halfL * 0.55);
  s.lineTo(halfW * 0.58, halfL * 0.98);
  s.lineTo(0, halfL * 0.76);
  s.lineTo(-halfW * 0.58, halfL * 0.98);
  s.lineTo(-halfW * 0.88, halfL * 0.55);
  s.lineTo(-halfW * 1.05, 0);
  s.lineTo(-halfW * 0.74, -halfL * 0.32);
  s.lineTo(-halfW * 0.86, -halfL * 0.65);
  s.closePath();
  return s;
}

export function buildSkateboardMesh(
  id: SkateboardId,
  cfg: SkateboardConfig,
  maxAniso = 4,
): SkateboardRig {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const thrusters: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const outlineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x060a14,
      side: THREE.BackSide,
    }),
  );

  const graphicTex = track(createDeckGraphicTexture(id, cfg, maxAniso));
  const isTranslucent = id === 'glacier_carver' || id === 'slime_hover';
  const deckTopMat = track(
    isTranslucent
      ? new THREE.MeshStandardMaterial({
          map: graphicTex,
          color: id === 'glacier_carver' ? 0xbae6fd : 0x4ade80,
          emissive: id === 'slime_hover' ? 0x16a34a : 0x0284c7,
          emissiveIntensity: id === 'slime_hover' ? 0.38 : 0.24,
          roughness: 0.14,
          metalness: 0.12,
          transparent: true,
          opacity: id === 'slime_hover' ? 0.74 : 0.86,
        })
      : new THREE.MeshStandardMaterial({
          map: graphicTex,
          roughness: id === 'gold_royale' || id === 'cyber_blade' ? 0.24 : 0.56,
          metalness: id === 'gold_royale' ? 0.78 : id === 'cyber_blade' ? 0.52 : 0.16,
        }),
  );

  const primaryColor = new THREE.Color(cfg.primaryHex).getHex();
  const secondaryColor = new THREE.Color(cfg.secondaryHex).getHex();
  const accentColor = new THREE.Color(cfg.accentHex).getHex();

  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: secondaryColor,
      roughness: 0.28,
      metalness: id === 'gold_royale' ? 0.9 : 0.48,
    }),
  );
  const truckMat = track(
    new THREE.MeshStandardMaterial({
      color:
        id === 'gold_royale' || id === 'void_crescent'
          ? 0xfacc15
          : id === 'ember_shredder' || id === 'sui_wave_longboard'
            ? 0xb45309
            : 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.86,
    }),
  );
  const glowMat = track(
    new THREE.MeshBasicMaterial({
      color: accentColor,
    }),
  );
  const secondaryGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: id === 'slime_hover' ? 0xecfccb : id === 'gold_royale' ? 0xfacc15 : secondaryColor,
    }),
  );
  const wheelMat = track(
    new THREE.MeshStandardMaterial({
      color: id === 'gold_royale' ? 0xf8fafc : accentColor,
      emissive: accentColor,
      emissiveIntensity: id === 'lofi_classic' ? 0.14 : 0.42,
      roughness: 0.26,
      metalness: 0.28,
    }),
  );
  const hubMat = track(
    new THREE.MeshStandardMaterial({
      color: primaryColor,
      roughness: 0.24,
      metalness: 0.82,
    }),
  );

  const addBoardPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    withOutline = true,
  ): THREE.Mesh => {
    track(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    if (withOutline) {
      const outline = new THREE.Mesh(geo, outlineMat);
      outline.scale.set(1.06, 1.15, 1.04);
      mesh.add(outline);
    }
    root.add(mesh);
    return mesh;
  };

  const deckY = cfg.boardType === 'hover' ? 0.145 : 0.13;

  // 1. Character & World Matched Deck Architectures
  if (id === 'plasma_splitboard') {
    // Half-Cyborg / Mecha Foundry Twin-Reactor Splitboard
    const skiShape = new THREE.Shape();
    skiShape.moveTo(-0.085, -0.94);
    skiShape.lineTo(0.095, -0.78);
    skiShape.lineTo(0.095, 0.86);
    skiShape.lineTo(-0.085, 0.94);
    skiShape.closePath();

    const skiGeo = new THREE.ExtrudeGeometry(skiShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    skiGeo.rotateX(Math.PI / 2);

    addBoardPart(skiGeo, deckTopMat, [-0.19, deckY, 0]);
    addBoardPart(skiGeo.clone(), trimMat, [0.19, deckY, 0]);

    // Forged titanium cross-bridges & spinning central plasma reactor ring
    addBoardPart(new THREE.BoxGeometry(0.48, 0.048, 0.14), truckMat, [0, deckY - 0.01, -0.48]);
    addBoardPart(new THREE.BoxGeometry(0.48, 0.048, 0.14), truckMat, [0, deckY - 0.01, 0.48]);

    const coreBar = addBoardPart(
      new THREE.CylinderGeometry(0.044, 0.044, 0.78, 12),
      glowMat,
      [0, deckY - 0.012, 0],
      [Math.PI / 2, 0, 0],
      false,
    );
    const reactorRing = addBoardPart(
      new THREE.TorusGeometry(0.14, 0.028, 8, 20),
      secondaryGlowMat,
      [0, deckY - 0.012, 0],
      [Math.PI / 2, 0, 0],
      false,
    );
    wheels.push(reactorRing);
    thrusters.push(coreBar);

    for (const sx of [-0.19, 0.19]) {
      addBoardPart(
        new THREE.CylinderGeometry(0.056, 0.076, 0.2, 10),
        truckMat,
        [sx, deckY - 0.01, 0.9],
        [Math.PI / 2, 0, 0],
      );
      const flame = addBoardPart(
        new THREE.ConeGeometry(0.058, 0.28, 10),
        glowMat,
        [sx, deckY - 0.01, 1.08],
        [Math.PI / 2, 0, 0],
        false,
      );
      thrusters.push(flame);
    }
  } else {
    let deckShape: THREE.Shape;
    if (id === 'glacier_carver') {
      deckShape = makeSwallowtailShape(0.29, 0.95);
    } else if (id === 'ember_shredder') {
      deckShape = makeJaggedDeckShape(0.3, 0.92);
    } else if (id === 'sui_wave_longboard') {
      deckShape = makeRoundedDeckShape(0.28, 1.04, 0.7, 0.54);
    } else if (id === 'void_crescent') {
      deckShape = makeSwallowtailShape(0.31, 0.9);
    } else if (id === 'cyber_blade') {
      deckShape = makeRoundedDeckShape(0.29, 0.94, 0.65, 0.86);
    } else {
      deckShape = makeRoundedDeckShape(0.29, 0.9, 0.88, 0.88);
    }

    const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.013,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    deckGeo.rotateX(Math.PI / 2);
    addBoardPart(deckGeo, deckTopMat, [0, deckY, 0], [0, 0, 0], !isTranslucent);

    // Character & World Signature 3D Deck Accents
    if (id === 'lofi_classic') {
      // OG Lofi Street: upturned snow-blue kicktails + SUI nose medallion emblem
      const kick = new THREE.BoxGeometry(0.46, 0.042, 0.24);
      addBoardPart(kick, trimMat, [0, deckY + 0.025, 0.76], [0.22, 0, 0]);
      addBoardPart(kick.clone(), trimMat, [0, deckY + 0.025, -0.76], [-0.22, 0, 0]);
      addBoardPart(
        new THREE.OctahedronGeometry(0.06, 0),
        glowMat,
        [0, deckY + 0.045, -0.82],
        [0, 0, 0],
        false,
      );
    } else if (id === 'glacier_carver') {
      // Glacier Summit Carver: glowing internal frost spine + twin alpine crystal stabilizer fins
      addBoardPart(new THREE.BoxGeometry(0.07, 0.028, 1.55), glowMat, [0, deckY - 0.022, -0.04], [0, 0, 0], false);
      for (const sx of [-0.16, 0.16]) {
        const fin = addBoardPart(
          new THREE.ConeGeometry(0.062, 0.28, 4),
          glowMat,
          [sx, deckY + 0.06, 0.82],
          [-Math.PI * 0.3, 0, 0],
          false,
        );
        thrusters.push(fin);
      }
    } else if (id === 'ember_shredder') {
      // Blaze Ember Shredder: forged iron bash guard nose + twin molten brass exhaust thrusters
      addBoardPart(new THREE.BoxGeometry(0.48, 0.06, 0.14), truckMat, [0, deckY + 0.01, -0.8]);
      for (const sx of [-0.17, 0.17]) {
        addBoardPart(
          new THREE.CylinderGeometry(0.05, 0.068, 0.24, 10),
          truckMat,
          [sx, deckY + 0.025, 0.72],
          [Math.PI / 2.2, 0, 0],
        );
        const exhaust = addBoardPart(
          new THREE.ConeGeometry(0.056, 0.26, 10),
          glowMat,
          [sx, deckY + 0.045, 0.92],
          [Math.PI / 2, 0, 0],
          false,
        );
        thrusters.push(exhaust);
      }
    } else if (id === 'sui_wave_longboard') {
      // Caldera Magma Longboard: raised volcanic lava spine conduit & forged bronze nose/tail plates
      addBoardPart(new THREE.BoxGeometry(0.07, 0.055, 1.85), glowMat, [0, deckY - 0.005, 0], [0, 0, 0], false);
      addBoardPart(new THREE.BoxGeometry(0.38, 0.04, 0.16), truckMat, [0, deckY + 0.015, -0.88]);
      addBoardPart(new THREE.BoxGeometry(0.32, 0.04, 0.16), truckMat, [0, deckY + 0.015, 0.88]);
    } else if (id === 'slime_hover') {
      // Ectoplasm Bone Hover: glowing internal lime rib-spine suspended inside translucent slime deck!
      addBoardPart(new THREE.BoxGeometry(0.065, 0.026, 1.38), secondaryGlowMat, [0, deckY - 0.02, 0], [0, 0, 0], false);
      for (const rz of [-0.42, -0.14, 0.14, 0.42]) {
        addBoardPart(
          new THREE.BoxGeometry(0.36, 0.022, 0.048),
          secondaryGlowMat,
          [0, deckY - 0.02, rz],
          [0, 0, 0],
          false,
        );
      }
    } else if (id === 'buzzsaw_rig') {
      // Lab Hazard Sawboard: armored yellow hazard bumpers, pressurized green bio-rails & spinning side buzzsaws
      addBoardPart(new THREE.BoxGeometry(0.62, 0.06, 0.13), trimMat, [0, deckY, -0.82]);
      addBoardPart(new THREE.BoxGeometry(0.62, 0.06, 0.13), trimMat, [0, deckY, 0.82]);
      for (const sx of [-0.25, 0.25]) {
        addBoardPart(
          new THREE.CylinderGeometry(0.036, 0.036, 1.12, 10),
          glowMat,
          [sx, deckY + 0.025, 0],
          [Math.PI / 2, 0, 0],
          false,
        );
      }
      const sawGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.024, 12);
      sawGeo.rotateZ(Math.PI / 2);
      for (const sx of [-0.32, 0.32]) {
        const disc = addBoardPart(sawGeo.clone(), glowMat, [sx, deckY - 0.02, 0], [0, 0, 0], false);
        wheels.push(disc);
      }
    } else if (id === 'cyber_blade') {
      // Half-Cyborg 50/50 Mech: organic frost trim left, armored titanium + spinning exposed gears & cyan optic right!
      addBoardPart(new THREE.BoxGeometry(0.04, 0.045, 1.35), trimMat, [-0.27, deckY - 0.01, 0], [0, 0, 0], false);
      addBoardPart(new THREE.BoxGeometry(0.04, 0.045, 1.35), glowMat, [0.27, deckY - 0.01, 0], [0, 0, 0], false);
      // Glowing cyan optic sensor pod at nose
      addBoardPart(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), glowMat, [0.1, deckY + 0.02, -0.78], [0, 0, 0], false);
      // Spinning bronze/chrome mechanical gear discs along the cyborg right edge
      const gearGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.026, 8);
      gearGeo.rotateZ(Math.PI / 2);
      for (const gz of [-0.28, 0.24]) {
        const gear = addBoardPart(gearGeo.clone(), truckMat, [0.3, deckY - 0.015, gz], [0, 0, 0], false);
        wheels.push(gear);
      }
    } else if (id === 'void_crescent') {
      // Void Shadow Horned Hover: twin forward-curving cyan Void Horns + 24K gold tail plates & astral crest
      for (const sx of [-0.15, 0.15]) {
        const horn = addBoardPart(
          new THREE.ConeGeometry(0.055, 0.28, 8),
          secondaryGlowMat,
          [sx, deckY + 0.09, -0.82],
          [-Math.PI * 0.26, 0, sx < 0 ? 0.2 : -0.2],
          false,
        );
        thrusters.push(horn);
      }
      addBoardPart(new THREE.BoxGeometry(0.48, 0.04, 0.14), truckMat, [0, deckY + 0.01, -0.62]);
      addBoardPart(new THREE.BoxGeometry(0.05, 0.16, 0.26), truckMat, [0, deckY + 0.07, 0.74]);
    } else if (id === 'gold_royale') {
      // Astral Sovereign 24K: faceted crimson ruby nose gem, twin gold crown tail fins & brushed gold bezel rails
      addBoardPart(new THREE.OctahedronGeometry(0.075, 0), glowMat, [0, deckY + 0.038, -0.84], [0, 0, 0], false);
      for (const sx of [-0.18, 0.18]) {
        addBoardPart(
          new THREE.ConeGeometry(0.048, 0.2, 4),
          truckMat,
          [sx, deckY + 0.06, 0.78],
          [-Math.PI * 0.2, 0, 0],
        );
      }
      for (const sx of [-0.28, 0.28]) {
        addBoardPart(new THREE.BoxGeometry(0.036, 0.045, 1.48), truckMat, [sx, deckY - 0.01, 0], [0, 0, 0], false);
      }
    }

    // 2. Undercarriage: Hover Repulsors OR Steered Skateboard Trucks + Wheels
    if (cfg.boardType === 'hover') {
      if (id === 'slime_hover') {
        for (const pz of [-0.52, 0.52]) {
          addBoardPart(new THREE.CylinderGeometry(0.165, 0.125, 0.068, 12), truckMat, [0, 0.058, pz]);
          const glowRing = addBoardPart(
            new THREE.TorusGeometry(0.15, 0.03, 6, 18),
            glowMat,
            [0, 0.032, pz],
            [Math.PI / 2, 0, 0],
            false,
          );
          thrusters.push(glowRing);
        }
      } else {
        // void_crescent floating violet astral eclipse rings
        for (const pz of [-0.48, 0.48]) {
          const ring = addBoardPart(
            new THREE.TorusGeometry(0.18, 0.034, 8, 22),
            glowMat,
            [0, 0.04, pz],
            [Math.PI / 2, 0, 0],
            false,
          );
          thrusters.push(ring);
        }
      }
    } else {
      const axleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.54, 8);
      axleGeo.rotateZ(Math.PI / 2);
      const hangerGeo = new THREE.BoxGeometry(0.15, 0.06, 0.085);
      const wheelRadius =
        id === 'sui_wave_longboard' || id === 'buzzsaw_rig' ? 0.068 : 0.058;
      const wheelWidth = id === 'sui_wave_longboard' ? 0.066 : 0.052;
      const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 14);
      tireGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(wheelRadius * 0.54, wheelRadius * 0.54, wheelWidth + 0.008, 10);
      hubGeo.rotateZ(Math.PI / 2);
      track(tireGeo);
      track(hubGeo);

      for (const pz of [-0.52, 0.52]) {
        addBoardPart(axleGeo.clone(), truckMat, [0, wheelRadius, pz], [0, 0, 0], false);
        addBoardPart(hangerGeo.clone(), truckMat, [0, wheelRadius + 0.034, pz], [0, 0, 0], false);
        for (const sx of [-0.26, 0.26]) {
          const wheelGroup = new THREE.Group();
          wheelGroup.position.set(sx, wheelRadius, pz);
          const tire = new THREE.Mesh(tireGeo, wheelMat);
          tire.castShadow = true;
          const hub = new THREE.Mesh(hubGeo, hubMat);
          wheelGroup.add(tire, hub);
          root.add(wheelGroup);
          wheels.push(wheelGroup);
        }
      }
    }
  }

  return {
    root,
    wheels,
    thrusters,
    boardType: cfg.boardType,
    trailColor: accentColor,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
