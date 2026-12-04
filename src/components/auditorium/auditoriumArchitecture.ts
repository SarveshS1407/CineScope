import * as THREE from 'three';
import type { AuditoriumDimensions, AuditoriumSpec } from '../../domain/types';
import { ROW_LABELS } from '../../engine/auditoriumGeometry';
import {
  AUDITORIUM_DESIGN_TEMPLATES,
  type AuditoriumDesignTemplate,
} from '../../engine/auditoriumDesignTemplates';
import {
  createAcousticWallTexture,
  createCarpetTextures,
  createExitSignTexture,
  createRowMarkerTexture,
} from './auditoriumTextures';

export interface AuditoriumLightingRefs {
  stepLedMat: THREE.MeshStandardMaterial;
  sconceGlowMat: THREE.MeshStandardMaterial;
  recessedBulbMat: THREE.MeshStandardMaterial;
  exitSignMat: THREE.MeshStandardMaterial;
  projectorBeamMat: THREE.MeshBasicMaterial;
}

export interface AuditoriumArchitectureResult {
  group: THREE.Group;
  screenMaterial: THREE.MeshStandardMaterial;
  lightingRefs: AuditoriumLightingRefs;
  backWallZ: number;
  frontWallZ: number;
  centerZ: number;
  maxRiserY: number;
  dispose: () => void;
}

export function buildAuditoriumArchitecture(params: {
  spec: AuditoriumSpec;
  dims: AuditoriumDimensions;
  initialScreenTexture: THREE.Texture;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
  designTemplate?: AuditoriumDesignTemplate;
}): AuditoriumArchitectureResult {
  const { spec, dims, initialScreenTexture, maxAnisotropy } = params;
  const template = params.designTemplate ?? AUDITORIUM_DESIGN_TEMPLATES[0];

  const group = new THREE.Group();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTextures.push(t);
    return t;
  };

  const halfW = dims.width / 2;
  const backWallZ = spec.firstRowZ + (spec.rows - 1) * spec.rowSpacing + 2.6;
  const frontWallZ = spec.screenZ - 0.72;
  const totalDepth = backWallZ - frontWallZ;
  const centerZ = (frontWallZ + backWallZ) / 2;
  const slopeRad = (spec.floorSlopeDeg * Math.PI) / 180;
  const maxRiserY = (spec.rows - 1) * spec.rowSpacing * Math.tan(slopeRad);

  // -------------------------------------------------------------------------
  // Architectural PBR Textures & Materials (Driven by Active Design Template)
  // -------------------------------------------------------------------------
  const carpetTex = createCarpetTextures(maxAnisotropy, template);
  trackTex(carpetTex.map);
  trackTex(carpetTex.bumpMap);

  const acousticTex = createAcousticWallTexture(maxAnisotropy, template);
  trackTex(acousticTex.map);
  trackTex(acousticTex.bumpMap);

  const exitTex = trackTex(createExitSignTexture());

  const carpetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: carpetTex.map,
      bumpMap: carpetTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const aisleRunnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.aisleRunnerHex,
      bumpMap: carpetTex.bumpMap,
      bumpScale: 0.014,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );

  const riserShadowFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x09090c,
      roughness: 0.95,
      metalness: 0.04,
    }),
  );

  const wallBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.wallBaseHex,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );

  const acousticPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.wallPanelTintHex,
      map: acousticTex.map,
      bumpMap: acousticTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.84,
      metalness: 0.06,
    }),
  );

  const darkWoodDadoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.dadoWoodHex,
      roughness: 0.56,
      metalness: 0.14,
    }),
  );

  const bronzeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.trimMetalHex,
      roughness: template.trimRoughness,
      metalness: template.trimMetalness,
    }),
  );

  const stageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.stageHex,
      roughness: 0.74,
      metalness: 0.12,
    }),
  );

  const velvetCurtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.velvetCurtainHex,
      bumpMap: acousticTex.bumpMap,
      bumpScale: 0.032,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );

  const ceilingDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.ceilingDeckHex,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );

  const ceilingBeamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.ceilingBeamHex,
      roughness: 0.82,
      metalness: 0.12,
    }),
  );

  const stepLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.stepLedColorHex,
      emissive: template.stepLedEmissiveHex,
      emissiveIntensity: 1.55,
      roughness: 0.28,
    }),
  );

  const sconceHousingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16161b,
      roughness: 0.42,
      metalness: 0.62,
    }),
  );

  const sconceGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.sconceColorHex,
      emissive: template.sconceEmissiveHex,
      emissiveIntensity: 1.38,
      roughness: 0.2,
    }),
  );

  const recessedBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: template.recessedBulbColorHex,
      emissive: template.recessedBulbEmissiveHex,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    }),
  );

  const speakerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14151a,
      roughness: 0.65,
      metalness: 0.28,
    }),
  );

  // -------------------------------------------------------------------------
  // 1. BASE FLOOR, STEPPED TIERED RISERS, AISLES & INSTANCED LED NOSING
  // -------------------------------------------------------------------------
  const baseFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dims.width, 0.3, totalDepth)),
    carpetMat,
  );
  baseFloor.position.set(0, -0.15, centerZ);
  baseFloor.receiveShadow = true;
  group.add(baseFloor);

  // Compute aisle X centers for clean stair lighting & aisle runners
  const aisleWidth = 1.15;
  const centerAisleXs: number[] = [];
  if (spec.aisleAfterColumns.length > 0) {
    const totalRowW =
      (spec.seatsPerRow - 1) * spec.seatSpacing + spec.aisleAfterColumns.length * aisleWidth;
    let xCursor = -totalRowW / 2;
    for (let s = 1; s <= spec.seatsPerRow; s++) {
      if (spec.aisleAfterColumns.includes(s)) {
        centerAisleXs.push(xCursor + spec.seatSpacing / 2 + aisleWidth / 2);
        xCursor += spec.seatSpacing + aisleWidth;
      } else {
        xCursor += spec.seatSpacing;
      }
    }
  }
  const allAisleXs = [-halfW + 0.72, ...centerAisleXs, halfW - 0.72];

  const riserDepth = spec.rowSpacing;
  const stepLedTransforms: THREE.Matrix4[] = [];
  const stepNosingTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let r = 0; r < spec.rows; r++) {
    const riserTopY = r * spec.rowSpacing * Math.tan(slopeRad);
    const riserHeight = Math.max(0.08, riserTopY + 0.08);
    const riserZ = spec.firstRowZ + r * spec.rowSpacing;
    const frontEdgeZ = riserZ - riserDepth / 2;

    // Main carpeted tier deck
    const riserMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(dims.width - 0.12, riserHeight, riserDepth + 0.04)),
      carpetMat,
    );
    riserMesh.position.set(0, riserTopY - riserHeight / 2, riserZ);
    riserMesh.receiveShadow = true;
    group.add(riserMesh);

    // Darker recessed front riser kick-face (creates authentic ambient occlusion step separation)
    if (r > 0) {
      const stepDrop = spec.rowSpacing * Math.tan(slopeRad);
      const kickFace = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(dims.width - 0.14, stepDrop + 0.02, 0.03)),
        riserShadowFaceMat,
      );
      kickFace.position.set(0, riserTopY - stepDrop / 2, frontEdgeZ - 0.012);
      group.add(kickFace);
    }

    // Distinct slightly elevated aisle carpet runner + warm LED step nosing
    for (const ax of allAisleXs) {
      const runnerWidth = Math.abs(ax) > halfW - 1.2 ? 0.96 : aisleWidth - 0.14;
      const runner = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(runnerWidth, 0.016, riserDepth)),
        aisleRunnerMat,
      );
      runner.position.set(ax, riserTopY + 0.008, riserZ);
      runner.receiveShadow = true;
      group.add(runner);

      // Matte aluminum nosing profile + warm recessed amber LED strip
      dummy.position.set(ax, riserTopY + 0.018, frontEdgeZ + 0.024);
      dummy.scale.set(runnerWidth * 0.88, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stepNosingTransforms.push(dummy.matrix.clone());

      dummy.position.set(ax, riserTopY + 0.022, frontEdgeZ + 0.014);
      dummy.scale.set(runnerWidth * 0.82, 1, 1);
      dummy.updateMatrix();
      stepLedTransforms.push(dummy.matrix.clone());
    }

    // Subtle illuminated row-letter plaque along central aisle or side aisles
    const rowLetter = ROW_LABELS[r] ?? `${r + 1}`;
    const rowTex = trackTex(createRowMarkerTexture(rowLetter, template.accentHex));
    const rowPlaqueMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: rowTex,
        emissive: template.stepLedEmissiveHex,
        emissiveMap: rowTex,
        emissiveIntensity: 0.72,
        roughness: 0.4,
      }),
    );
    const plaqueGeo = trackGeo(new THREE.PlaneGeometry(0.19, 0.19));
    const markerAisles = centerAisleXs.length > 0 ? [centerAisleXs[0]] : [-halfW + 0.72];
    for (const mx of markerAisles) {
      const plaque = new THREE.Mesh(plaqueGeo, rowPlaqueMat);
      plaque.position.set(mx, riserTopY + 0.026, frontEdgeZ + 0.18);
      plaque.rotation.x = -Math.PI / 2;
      group.add(plaque);
    }
  }

  // Instanced stair nosing rails & amber LED strips
  const nosingBaseGeo = trackGeo(new THREE.BoxGeometry(1, 0.022, 0.05));
  const nosingInstanced = new THREE.InstancedMesh(
    nosingBaseGeo,
    sconceHousingMat,
    stepNosingTransforms.length,
  );
  stepNosingTransforms.forEach((m, i) => nosingInstanced.setMatrixAt(i, m));
  nosingInstanced.instanceMatrix.needsUpdate = true;
  nosingInstanced.computeBoundingSphere();
  group.add(nosingInstanced);

  const ledBaseGeo = trackGeo(new THREE.BoxGeometry(1, 0.014, 0.02));
  const ledInstanced = new THREE.InstancedMesh(ledBaseGeo, stepLedMat, stepLedTransforms.length);
  stepLedTransforms.forEach((m, i) => ledInstanced.setMatrixAt(i, m));
  ledInstanced.instanceMatrix.needsUpdate = true;
  ledInstanced.computeBoundingSphere();
  group.add(ledInstanced);

  // Rear elevated landing walkway & safety handrail divider behind last row
  const rearLandingZ =
    spec.firstRowZ + (spec.rows - 1) * spec.rowSpacing + spec.rowSpacing / 2 + 1.15;
  const rearPlatform = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dims.width - 0.1, maxRiserY + 0.08, 2.3)),
    carpetMat,
  );
  rearPlatform.position.set(0, maxRiserY / 2 - 0.04, rearLandingZ);
  rearPlatform.receiveShadow = true;
  group.add(rearPlatform);

  // -------------------------------------------------------------------------
  // 2. ARCHITECTURAL WALLS, ACOUSTIC BAYS, DADO RAIL & WALL SCONCES
  // -------------------------------------------------------------------------
  const frontWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dims.width + 0.4, dims.ceilingHeight, 0.34)),
    wallBaseMat,
  );
  frontWall.position.set(0, dims.ceilingHeight / 2, frontWallZ - 0.17);
  group.add(frontWall);

  const backWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dims.width + 0.4, dims.ceilingHeight, 0.34)),
    wallBaseMat,
  );
  backWall.position.set(0, dims.ceilingHeight / 2, backWallZ + 0.17);
  group.add(backWall);

  // Rear acoustic absorption wall panels
  const rearAcousticPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dims.width - 2.4, dims.ceilingHeight - maxRiserY - 1.4, 0.12)),
    acousticPanelMat,
  );
  rearAcousticPanel.position.set(
    0,
    maxRiserY + (dims.ceilingHeight - maxRiserY) / 2,
    backWallZ - 0.06,
  );
  group.add(rearAcousticPanel);

  // Rear Projection Booth Window + Twin Projector Lenses + Faint Volumetric Beam
  const boothY = Math.min(dims.ceilingHeight - 0.9, maxRiserY + 2.45);
  const boothFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.4, 1.05, 0.16)),
    sconceHousingMat,
  );
  boothFrame.position.set(0, boothY, backWallZ - 0.05);
  group.add(boothFrame);

  const boothGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.16, 0.82, 0.08)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161d2c,
        emissive: 0x2c426b,
        emissiveIntensity: 0.4,
        roughness: 0.1,
        metalness: 0.88,
      }),
    ),
  );
  boothGlass.position.set(0, boothY, backWallZ - 0.11);
  group.add(boothGlass);

  // Projector lens glow port
  const lensPort = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 14)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        emissive: 0x93c5fd,
        emissiveIntensity: 1.5,
        roughness: 0.15,
      }),
    ),
  );
  lensPort.rotation.x = Math.PI / 2;
  lensPort.position.set(0, boothY, backWallZ - 0.14);
  group.add(lensPort);

  // Atmospheric volumetric projector light cone stretching from lens port toward cinema screen
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 256;
  const bCtx = beamCanvas.getContext('2d');
  if (bCtx) {
    const grad = bCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(218, 232, 255, 0.92)');
    grad.addColorStop(0.28, 'rgba(210, 224, 250, 0.34)');
    grad.addColorStop(0.75, 'rgba(195, 214, 245, 0.08)');
    grad.addColorStop(1, 'rgba(195, 214, 245, 0.0)');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, 64, 256);
  }
  const beamTex = trackTex(new THREE.CanvasTexture(beamCanvas));
  const beamStart = new THREE.Vector3(0, boothY, backWallZ - 0.22);
  const beamEnd = new THREE.Vector3(0, dims.screenCenterY, spec.screenZ + 0.35);
  const beamVec = new THREE.Vector3().subVectors(beamEnd, beamStart);
  const beamLen = Math.max(2, beamVec.length());
  const projectorBeamGeo = trackGeo(
    new THREE.CylinderGeometry(0.16, Math.min(dims.width * 0.42, spec.screenWidth * 0.44), beamLen, 20, 1, true),
  );
  const projectorBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: beamTex,
      color: template.architecturalStyle === 'imax' ? 0xcbe0ff : 0xf4e4c8,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const beamMesh = new THREE.Mesh(projectorBeamGeo, projectorBeamMat);
  beamMesh.position.copy(beamStart).addScaledVector(beamVec, 0.5);
  beamMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamVec.clone().normalize());
  beamMesh.renderOrder = 3;
  group.add(beamMesh);

  // Side walls (FrontSide facing inward so outside camera views stay unobstructed)
  const sideWallGeo = trackGeo(new THREE.PlaneGeometry(totalDepth, dims.ceilingHeight));
  const leftWall = new THREE.Mesh(sideWallGeo, wallBaseMat);
  leftWall.position.set(-halfW, dims.ceilingHeight / 2, centerZ);
  leftWall.rotation.y = Math.PI / 2;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallBaseMat);
  rightWall.position.set(halfW, dims.ceilingHeight / 2, centerZ);
  rightWall.rotation.y = -Math.PI / 2;
  group.add(rightWall);

  // Layered acoustic side wall bays, angled bronze trim ribs, sculpted wall sconces & surround speakers
  const bayCount = 6;
  const baySpanZ = (totalDepth - 4.4) / bayCount;
  const panelGeo = trackGeo(new THREE.BoxGeometry(0.16, dims.ceilingHeight - 1.5, baySpanZ * 0.78));
  const trimRibGeo = trackGeo(new THREE.BoxGeometry(0.22, dims.ceilingHeight - 1.3, 0.055));
  const sconceBodyGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.86, 0.22));
  const sconceGlowGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.14, 0.18));
  const surroundSpeakerGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.56, 0.34));

  for (let i = 0; i < bayCount; i++) {
    const bz = frontWallZ + 2.8 + (i + 0.5) * baySpanZ;
    // Match wall elevation slope gently
    const localFloorY = Math.max(0, (bz - spec.firstRowZ) * Math.tan(slopeRad));
    const panelCenterY = (localFloorY + dims.ceilingHeight) / 2;

    for (const side of [-1, 1]) {
      const wallX = side * (halfW - 0.08);

      // Fluted acoustic absorption bay
      const bay = new THREE.Mesh(panelGeo, acousticPanelMat);
      bay.position.set(wallX, dims.ceilingHeight / 2 + 0.15, bz);
      group.add(bay);

      // Brushed bronze vertical divider rib
      const rib = new THREE.Mesh(trimRibGeo, bronzeTrimMat);
      rib.position.set(wallX - side * 0.02, dims.ceilingHeight / 2 + 0.15, bz - baySpanZ * 0.42);
      group.add(rib);

      // Architectural light treatment distinctive to each auditorium design template
      if (template.architecturalStyle === 'dolby' || template.architecturalStyle === 'minimalist') {
        // Tall recessed linear light blade embedded vertically between acoustic bays
        const bladeHeight = dims.ceilingHeight - 2.3;
        const blade = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.055, bladeHeight, 0.06)),
          sconceGlowMat,
        );
        blade.position.set(wallX - side * 0.11, dims.ceilingHeight / 2 + 0.15, bz - baySpanZ * 0.36);
        group.add(blade);
      } else if (template.architecturalStyle === 'luxury' || template.architecturalStyle === 'artdeco') {
        // Stepped illuminated pilaster column with warm crown accent
        const pilaster = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.18, dims.ceilingHeight - 1.4, 0.26)),
          bronzeTrimMat,
        );
        pilaster.position.set(wallX - side * 0.08, dims.ceilingHeight / 2 + 0.1, bz - baySpanZ * 0.42);
        group.add(pilaster);

        if (i % 2 === 0 || i === bayCount - 1) {
          const lightStrip = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.06, dims.ceilingHeight - 2.6, 0.06)),
            sconceGlowMat,
          );
          lightStrip.position.set(wallX - side * 0.18, dims.ceilingHeight / 2 + 0.2, bz - baySpanZ * 0.42);
          group.add(lightStrip);
        }
      } else if (i % 2 === 0 || i === bayCount - 1) {
        const sconceY = Math.min(dims.ceilingHeight - 1.5, Math.max(2.6, panelCenterY - 0.2));
        const sconceX = wallX - side * 0.12;
        const sconceBody = new THREE.Mesh(sconceBodyGeo, sconceHousingMat);
        sconceBody.position.set(sconceX, sconceY, bz);
        group.add(sconceBody);

        // Top & bottom light emitters inside the sconce shroud
        const topGlow = new THREE.Mesh(sconceGlowGeo, sconceGlowMat);
        topGlow.position.set(sconceX - side * 0.01, sconceY + 0.44, bz);
        group.add(topGlow);

        const botGlow = new THREE.Mesh(sconceGlowGeo, sconceGlowMat);
        botGlow.position.set(sconceX - side * 0.01, sconceY - 0.44, bz);
        group.add(botGlow);
      }

      // Wall-mounted surround cinema speakers tilted subtly toward the seating bowl
      if (i >= 1 && i <= 4) {
        const speaker = new THREE.Mesh(surroundSpeakerGeo, speakerMat);
        speaker.position.set(wallX - side * 0.16, dims.ceilingHeight - 1.15, bz);
        speaker.rotation.z = side * 0.24;
        group.add(speaker);
      }
    }
  }

  // Dark walnut/charcoal architectural dado wainscoting rail following the raked floor
  const dadoLen = Math.hypot(
    (spec.rows - 1) * spec.rowSpacing + 2.2,
    maxRiserY,
  );
  const dadoGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.05, dadoLen));
  for (const side of [-1, 1]) {
    const dado = new THREE.Mesh(dadoGeo, darkWoodDadoMat);
    dado.position.set(
      side * (halfW - 0.04),
      maxRiserY / 2 + 0.52,
      spec.firstRowZ + ((spec.rows - 1) * spec.rowSpacing) / 2 + 0.5,
    );
    dado.rotation.x = -slopeRad;
    group.add(dado);
  }

  // -------------------------------------------------------------------------
  // 3. COFFERED ACOUSTIC CEILING, RECESSED DOWNLIGHTS & ATMOS SPEAKERS
  // -------------------------------------------------------------------------
  const ceilingDeck = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(dims.width, totalDepth)),
    ceilingDeckMat,
  );
  ceilingDeck.position.set(0, dims.ceilingHeight, centerZ);
  ceilingDeck.rotation.x = Math.PI / 2;
  group.add(ceilingDeck);

  // Sculpted transverse acoustic ceiling baffle beams
  const ceilingBeamCount = 5;
  const beamGeo = trackGeo(new THREE.BoxGeometry(dims.width - 0.3, 0.36, 0.48));
  const beamCoveGeo = trackGeo(new THREE.BoxGeometry(dims.width - 1.4, 0.035, 0.06));
  const downlightTransforms: THREE.Matrix4[] = [];

  for (let i = 0; i < ceilingBeamCount; i++) {
    const cz = frontWallZ + 2.4 + (i / (ceilingBeamCount - 1)) * (totalDepth - 4.4);
    const beam = new THREE.Mesh(beamGeo, ceilingBeamMat);
    beam.position.set(0, dims.ceilingHeight - 0.18, cz);
    group.add(beam);

    // Subtle warm recessed cove strip tucked along the front underside edge of each beam
    const cove = new THREE.Mesh(beamCoveGeo, sconceGlowMat);
    cove.position.set(0, dims.ceilingHeight - 0.355, cz - 0.18);
    group.add(cove);

    // 4 recessed circular downlight cans per bay
    for (let k = -1.5; k <= 1.5; k += 1) {
      dummy.position.set(k * (dims.width / 4.8), dims.ceilingHeight - 0.03, cz + 0.72);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      downlightTransforms.push(dummy.matrix.clone());
    }
  }

  // Instanced recessed ceiling downlight bezels & dim pre-show bulbs
  const canRimGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 14));
  const canRimInstanced = new THREE.InstancedMesh(
    canRimGeo,
    sconceHousingMat,
    downlightTransforms.length,
  );
  const canBulbGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 12));
  const canBulbInstanced = new THREE.InstancedMesh(
    canBulbGeo,
    recessedBulbMat,
    downlightTransforms.length,
  );
  downlightTransforms.forEach((m, i) => {
    canRimInstanced.setMatrixAt(i, m);
    const bulbMat4 = m.clone();
    bulbMat4.elements[13] -= 0.02;
    canBulbInstanced.setMatrixAt(i, bulbMat4);
  });
  canRimInstanced.instanceMatrix.needsUpdate = true;
  canBulbInstanced.instanceMatrix.needsUpdate = true;
  canRimInstanced.computeBoundingSphere();
  canBulbInstanced.computeBoundingSphere();
  group.add(canRimInstanced, canBulbInstanced);

  // Overhead Atmos/IMAX speaker pods ONLY when auditorium audioSpec supports overhead channels
  const supportsOverheadAudio =
    spec.audioSpec.audioTechnology === 'Dolby Atmos' ||
    spec.audioSpec.audioTechnology === 'IMAX 12-Channel';
  if (supportsOverheadAudio) {
    const atmosGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.18, 0.54));
    for (const sx of [-dims.width * 0.24, dims.width * 0.24]) {
      for (let r = 0; r < 3; r++) {
        const az = spec.firstRowZ + 1.4 + r * ((backWallZ - spec.firstRowZ - 3.2) / 2);
        const pod = new THREE.Mesh(atmosGeo, speakerMat);
        pod.position.set(sx, dims.ceilingHeight - 0.24, az);
        group.add(pod);
      }
    }
  }

  // Rear wall surround speakers (present across standard 5.1 / 7.1 / Atmos / IMAX halls)
  const rearSurroundGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.52, 0.24));
  for (const rx of [-dims.width * 0.28, dims.width * 0.28]) {
    const rearSpk = new THREE.Mesh(rearSurroundGeo, speakerMat);
    rearSpk.position.set(rx, maxRiserY + 2.55, backWallZ - 0.16);
    rearSpk.rotation.x = 0.22;
    group.add(rearSpk);
  }

  // Front stage L / C / R speaker housings tucked cleanly beneath the screen edge
  const stageSpeakerGeo = trackGeo(new THREE.BoxGeometry(0.82, 0.34, 0.34));
  for (const fx of [-spec.screenWidth * 0.32, 0, spec.screenWidth * 0.32]) {
    const frontSpk = new THREE.Mesh(stageSpeakerGeo, speakerMat);
    frontSpk.position.set(fx, dims.stageHeight + 0.18, spec.screenZ + 0.35);
    group.add(frontSpk);
  }

  // -------------------------------------------------------------------------
  // 4. FRONT EXIT ALCOVES, REAR ENTRANCE DOORS, AISLE HANDRAILS & DUSTBINS
  // -------------------------------------------------------------------------
  const doorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0c0d12, roughness: 0.65, metalness: 0.22 }),
  );
  const pushBarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.28, metalness: 0.85 }),
  );
  const exitSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: exitTex,
      emissive: 0x10b981,
      emissiveMap: exitTex,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    }),
  );
  const binBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a1817, roughness: 0.56, metalness: 0.38 }),
  );

  const binBodyGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.15, 0.64, 14));
  const binRimGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.022, 8, 18));

  const placeCinemaDustbin = (x: number, y: number, z: number) => {
    const binGroup = new THREE.Group();
    const body = new THREE.Mesh(binBodyGeo, binBodyMat);
    body.position.y = 0.32;
    const rim = new THREE.Mesh(binRimGeo, bronzeTrimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.64;
    binGroup.add(body, rim);
    binGroup.position.set(x, y, z);
    group.add(binGroup);
  };

  for (const side of [-1, 1]) {
    // Front side emergency exit doorway with solid jambs & stainless push-bar
    const exitGroup = new THREE.Group();
    const jambL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 2.35, 0.12)), sconceHousingMat);
    jambL.position.set(0, 1.175, -0.58);
    const jambR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 2.35, 0.12)), sconceHousingMat);
    jambR.position.set(0, 1.175, 0.58);
    const header = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.14, 1.28)), sconceHousingMat);
    header.position.set(0, 2.32, 0);
    const doorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 2.25, 1.04)), doorMat);
    doorLeaf.position.set(0, 1.125, 0);
    const pushBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.07, 0.72)), pushBarMat);
    pushBar.position.set(-side * 0.08, 1.02, 0);
    const sign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.22, 0.62)), exitSignMat);
    sign.position.set(-side * 0.08, 2.54, 0);

    exitGroup.add(jambL, jambR, header, doorLeaf, pushBar, sign);
    exitGroup.position.set(side * (halfW - 0.06), 0, spec.screenZ + 2.15);
    group.add(exitGroup);

    // Sensible cinema dustbin placed beside front exit alcove (out of walkway)
    placeCinemaDustbin(side * (halfW - 0.36), 0, spec.screenZ + 3.05);

    // Rear entrance vestibule portal on back landing
    const entryDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 2.3, 1.25)), doorMat);
    entryDoor.position.set(side * (halfW - 0.07), maxRiserY + 1.15, rearLandingZ + 0.1);
    group.add(entryDoor);

    const entrySign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.2, 0.56)), exitSignMat);
    entrySign.position.set(side * (halfW - 0.12), maxRiserY + 2.48, rearLandingZ + 0.1);
    group.add(entrySign);

    // Sensible rear entrance dustbin beside vestibule doorway
    placeCinemaDustbin(side * (halfW - 0.38), maxRiserY, rearLandingZ - 0.68);

    // Sleek brass-trimmed aisle safety handrail along side wall stairway
    const railLength = Math.hypot(
      spec.rows * spec.rowSpacing,
      maxRiserY,
    );
    const handrail = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.022, railLength * 0.85, 8)),
      bronzeTrimMat,
    );
    handrail.rotation.x = Math.PI / 2 - slopeRad;
    handrail.position.set(
      side * (halfW - 0.22),
      maxRiserY * 0.5 + 0.92,
      spec.firstRowZ + (spec.rows * spec.rowSpacing) * 0.45,
    );
    group.add(handrail);
  }

  // -------------------------------------------------------------------------
  // 5. PROSCENIUM STAGE, VELVET SCREEN SURROUND & CURVED PROJECTION SCREEN
  // -------------------------------------------------------------------------
  // Two-tier front stage platform
  const stageMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dims.width - 0.3, dims.stageHeight, dims.stageDepth)),
    stageMat,
  );
  stageMesh.position.set(0, dims.stageHeight / 2, spec.screenZ + dims.stageDepth / 2 - 0.16);
  stageMesh.receiveShadow = true;
  group.add(stageMesh);

  // Subtle recessed stage apron footlight bar
  const stageEdgeLight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.screenWidth + 0.6, 0.028, 0.036)),
    stepLedMat,
  );
  stageEdgeLight.position.set(
    0,
    dims.stageHeight + 0.014,
    spec.screenZ + dims.stageDepth - 0.18,
  );
  group.add(stageEdgeLight);

  // Velvet proscenium masking pilasters flanking the screen left & right
  const sideWingWidth = Math.max(0.55, (dims.width - spec.screenWidth) / 2 - 0.25);
  const wingGeo = trackGeo(new THREE.BoxGeometry(sideWingWidth, dims.ceilingHeight - dims.stageHeight, 0.42));
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, velvetCurtainMat);
    wing.position.set(
      side * (spec.screenWidth / 2 + sideWingWidth / 2 + 0.18),
      dims.stageHeight + (dims.ceilingHeight - dims.stageHeight) / 2,
      spec.screenZ + 0.05,
    );
    group.add(wing);

    // Subtle vertical bronze proscenium accent strip
    const prosceniumTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.04, dims.ceilingHeight - dims.stageHeight - 0.3, 0.45)),
      bronzeTrimMat,
    );
    prosceniumTrim.position.set(
      side * (spec.screenWidth / 2 + 0.24),
      dims.stageHeight + (dims.ceilingHeight - dims.stageHeight) / 2,
      spec.screenZ + 0.06,
    );
    group.add(prosceniumTrim);
  }

  // Signature proscenium header crown for Art Deco / Luxury / IMAX templates
  if (
    template.architecturalStyle === 'artdeco' ||
    template.architecturalStyle === 'luxury' ||
    template.architecturalStyle === 'imax'
  ) {
    const crownBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.screenWidth + 1.1, 0.09, 0.34)),
      bronzeTrimMat,
    );
    crownBar.position.set(
      0,
      dims.screenCenterY + spec.screenHeight / 2 + 0.36,
      spec.screenZ + 0.04,
    );
    group.add(crownBar);
  }

  // Deep matte-black velvet screen masking surround frame
  const velvetFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x060609, roughness: 0.98, metalness: 0.02 }),
  );
  const frameDepth = 0.24;
  const screenOuterFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spec.screenWidth + 0.72, spec.screenHeight + 0.62, frameDepth)),
    velvetFrameMat,
  );
  screenOuterFrame.position.set(0, dims.screenCenterY, spec.screenZ - 0.14);
  group.add(screenOuterFrame);

  // Subtle curved cinema projection screen (gentle architectural curve matching IMAX/multiplex screens)
  const screenGeo = trackGeo(new THREE.PlaneGeometry(spec.screenWidth, spec.screenHeight, 24, 1));
  const curveDepth =
    spec.format === 'IMAX 2D' || spec.format === 'IMAX 3D' || template.architecturalStyle === 'imax'
      ? 0.36
      : 0.18;
  const sPos = screenGeo.getAttribute('position');
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const normX = x / (spec.screenWidth / 2);
    // Center rests at z = 0 (spec.screenZ), outer edges curve slightly toward audience (+Z)
    const zOffset = curveDepth * normX * normX;
    sPos.setZ(i, zOffset);
  }
  sPos.needsUpdate = true;
  screenGeo.computeVertexNormals();

  const screenMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: initialScreenTexture,
      emissive: 0xffffff,
      emissiveMap: initialScreenTexture,
      emissiveIntensity: 0.66,
      roughness: 0.58,
      metalness: 0.03,
    }),
  );

  const screenMesh = new THREE.Mesh(screenGeo, screenMaterial);
  screenMesh.position.set(0, dims.screenCenterY, spec.screenZ + 0.02);
  group.add(screenMesh);

  return {
    group,
    screenMaterial,
    lightingRefs: {
      stepLedMat,
      sconceGlowMat,
      recessedBulbMat,
      exitSignMat,
      projectorBeamMat,
    },
    backWallZ,
    frontWallZ,
    centerZ,
    maxRiserY,
    dispose: () => {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
