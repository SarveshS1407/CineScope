import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface SculptedSeatGeometries {
  upholstery: THREE.BufferGeometry;
  structure: THREE.BufferGeometry;
  metalAccents: THREE.BufferGeometry;
  reclinerUpholstery: THREE.BufferGeometry;
  reclinerStructure: THREE.BufferGeometry;
  reclinerMetalAccents: THREE.BufferGeometry;
  contactShadow: THREE.BufferGeometry;
  selectionAccent: THREE.BufferGeometry;
  hitBox: THREE.BufferGeometry;
  dispose: () => void;
}

/**
 * Normalizes a BufferGeometry to non-indexed with guaranteed position, normal, and uv
 * attributes so mergeGeometries never throws attribute mismatch errors.
 */
function normalizeGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  const posAttr = nonIndexed.getAttribute('position');
  if (!nonIndexed.getAttribute('uv')) {
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvs[i * 2] = posAttr.getX(i) * 1.4 + 0.5;
      uvs[i * 2 + 1] = posAttr.getY(i) * 1.4 + 0.5;
    }
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Keep only position, normal, uv
  for (const attrName of Object.keys(nonIndexed.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      nonIndexed.deleteAttribute(attrName);
    }
  }
  geo.dispose();
  return nonIndexed;
}

function mergeClean(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeGeometry);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge sculpted cinema seat geometries.');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Applies a subtle concave ergonomic cradle curve along the X axis so the backrest,
 * headrest, and cushion gently wrap around a seated viewer rather than looking flat.
 */
function applyErgonomicCradleCurve(
  geo: THREE.BufferGeometry,
  halfWidth: number,
  wrapDepthZ: number,
  crownLiftY: number = 0,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const normX = Math.min(1, Math.abs(x) / Math.max(0.01, halfWidth));
    const curveFactor = normX * normX;
    // Curve outer edges slightly forward (-Z is toward the cinema screen)
    const nextZ = z - wrapDepthZ * curveFactor;
    const nextY = y + crownLiftY * (1 - curveFactor);
    pos.setXYZ(i, x, nextY, nextZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an extruded shape centered along X (so X = seat width, Y = height, Z = front-to-back).
 * The 2D shape lives in (Z, Y) side-profile space, then is rotated so extrusion spans width X.
 */
function extrudeSideProfileAlongX(
  sideShape: THREE.Shape,
  width: number,
  bevelSize: number,
  bevelThickness: number,
  bevelSegments: number = 1,
  steps: number = 2,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(sideShape, {
    depth: width,
    steps,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 5,
  });
  // ExtrudeGeometry extrudes along +Z from 0..width.
  // Center extrusion around Z=0, then rotateY(-PI/2) so shape X -> +Z, shape Y -> +Y, depth -> X.
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function buildSeatVariant(isRecliner: boolean): {
  upholstery: THREE.BufferGeometry;
  structure: THREE.BufferGeometry;
  metalAccents: THREE.BufferGeometry;
} {
  // Proportions tuned so seatSpacing (0.84 - 0.86m) always leaves clean visible seat separation
  const seatWidth = isRecliner ? 0.54 : 0.45;
  const halfW = seatWidth / 2;
  const armCenterX = halfW + (isRecliner ? 0.072 : 0.062);

  const upholsteryParts: THREE.BufferGeometry[] = [];
  const structureParts: THREE.BufferGeometry[] = [];
  const metalParts: THREE.BufferGeometry[] = [];

  // -------------------------------------------------------------------------
  // 1. PLUSH CONTOURED SEAT CUSHION (side profile in (z, y), -z faces screen)
  // -------------------------------------------------------------------------
  const cushionDepthFront = isRecliner ? -0.31 : -0.26;
  const cushionDepthBack = 0.21;
  const cushionShape = new THREE.Shape();
  cushionShape.moveTo(cushionDepthFront + 0.04, 0.34);
  cushionShape.quadraticCurveTo(cushionDepthFront - 0.02, 0.39, cushionDepthFront + 0.02, 0.445);
  cushionShape.quadraticCurveTo(-0.04, 0.465, cushionDepthBack - 0.02, 0.425);
  cushionShape.quadraticCurveTo(cushionDepthBack + 0.02, 0.38, cushionDepthBack - 0.01, 0.335);
  cushionShape.lineTo(cushionDepthFront + 0.04, 0.34);

  const cushionGeo = extrudeSideProfileAlongX(cushionShape, seatWidth, 0.024, 0.026, 1, 2);
  applyErgonomicCradleCurve(cushionGeo, halfW + 0.02, -0.012, -0.012);
  upholsteryParts.push(cushionGeo);

  // Subtle side thigh bolsters on left & right of seat cushion
  for (const side of [-1, 1]) {
    const bolster = new THREE.CapsuleGeometry(0.036, isRecliner ? 0.34 : 0.3, 2, 6);
    bolster.rotateX(Math.PI / 2 - 0.06);
    bolster.scale(0.85, 0.72, 1);
    bolster.translate(side * (halfW - 0.018), 0.445, -0.02);
    upholsteryParts.push(bolster);
  }

  // -------------------------------------------------------------------------
  // 2. ERGONOMIC CURVED S-BACKREST WITH LUMBAR SUPPORT & SHOULDER WINGS
  // -------------------------------------------------------------------------
  const reclineBack = isRecliner ? 0.06 : 0.0;
  const backrestHeight = isRecliner ? 1.07 : 1.01;
  const backShape = new THREE.Shape();
  // Front upholstered face (facing -Z toward screen), starting from lumbar base up to top
  backShape.moveTo(0.14, 0.42);
  backShape.bezierCurveTo(
    0.11, 0.56,
    0.13 + reclineBack * 0.4, 0.74,
    0.19 + reclineBack, backrestHeight - 0.06,
  );
  // Top rounded crown
  backShape.quadraticCurveTo(
    0.24 + reclineBack, backrestHeight + 0.02,
    0.28 + reclineBack, backrestHeight - 0.05,
  );
  // Back edge down to lower lumbar
  backShape.bezierCurveTo(
    0.27 + reclineBack * 0.7, 0.74,
    0.24, 0.55,
    0.22, 0.41,
  );
  backShape.closePath();

  const backrestGeo = extrudeSideProfileAlongX(backShape, seatWidth - 0.01, 0.026, 0.03, 1, 2);
  applyErgonomicCradleCurve(backrestGeo, halfW + 0.02, 0.044, 0.015);
  upholsteryParts.push(backrestGeo);

  // Sculpted side shoulder/torso bolsters along backrest edges for plush cinema silhouette
  for (const side of [-1, 1]) {
    const wing = new THREE.CapsuleGeometry(isRecliner ? 0.042 : 0.034, isRecliner ? 0.44 : 0.39, 3, 7);
    wing.rotateX(isRecliner ? 0.16 : 0.09);
    wing.scale(0.82, 1, 0.72);
    wing.translate(side * (halfW - 0.025), 0.71, 0.145 + reclineBack * 0.45);
    upholsteryParts.push(wing);
  }

  // Horizontal quilted lumbar & mid-back bolster ribs (catch specular cinema lighting)
  const ribHeights = isRecliner ? [0.55, 0.71, 0.86] : [0.57, 0.75];
  for (const ry of ribHeights) {
    const t = (ry - 0.42) / Math.max(0.1, backrestHeight - 0.42);
    const rz = 0.12 + t * (0.06 + reclineBack * 0.85);
    const rib = new THREE.CapsuleGeometry(0.021, seatWidth - 0.12, 2, 6);
    rib.rotateZ(Math.PI / 2);
    rib.scale(1, 0.88, 0.56);
    rib.translate(0, ry, rz);
    upholsteryParts.push(rib);
  }

  // -------------------------------------------------------------------------
  // 3. PLUSH CONTOURED HEADREST PILLOW BOLSTER
  // -------------------------------------------------------------------------
  const headShape = new THREE.Shape();
  const hy = backrestHeight - 0.05;
  const hz = 0.17 + reclineBack;
  headShape.moveTo(hz - 0.035, hy - 0.07);
  headShape.quadraticCurveTo(hz - 0.065, hy + 0.01, hz - 0.02, hy + 0.085);
  headShape.quadraticCurveTo(hz + 0.04, hy + 0.11, hz + 0.075, hy + 0.055);
  headShape.quadraticCurveTo(hz + 0.085, hy - 0.02, hz + 0.045, hy - 0.075);
  headShape.closePath();

  const headrestGeo = extrudeSideProfileAlongX(headShape, seatWidth - 0.06, 0.02, 0.024, 1, 2);
  applyErgonomicCradleCurve(headrestGeo, halfW, 0.032, 0.01);
  upholsteryParts.push(headrestGeo);

  // -------------------------------------------------------------------------
  // 4. RECLINER LUXURY EXTENDED FOOTREST OTTOMAN
  // -------------------------------------------------------------------------
  if (isRecliner) {
    const footShape = new THREE.Shape();
    footShape.moveTo(-0.32, 0.34);
    footShape.lineTo(-0.42, 0.16);
    footShape.quadraticCurveTo(-0.43, 0.12, -0.38, 0.11);
    footShape.lineTo(-0.26, 0.29);
    footShape.closePath();
    const footGeo = extrudeSideProfileAlongX(footShape, seatWidth - 0.04, 0.018, 0.02, 1, 1);
    upholsteryParts.push(footGeo);
  }

  // -------------------------------------------------------------------------
  // 5. STRUCTURAL COMPONENTS (MATTE BLACK POLYMER SHELL, ARMRESTS & STEEL BASE)
  // -------------------------------------------------------------------------
  // Rear protective moulded backrest shell (curved to match backrest exterior)
  const shellShape = new THREE.Shape();
  shellShape.moveTo(0.225, 0.42);
  shellShape.bezierCurveTo(
    0.25, 0.56,
    0.28 + reclineBack * 0.7, 0.74,
    0.29 + reclineBack, backrestHeight - 0.04,
  );
  shellShape.lineTo(0.312 + reclineBack, backrestHeight - 0.06);
  shellShape.bezierCurveTo(
    0.305 + reclineBack * 0.7, 0.73,
    0.275, 0.55,
    0.252, 0.41,
  );
  shellShape.closePath();
  const shellGeo = extrudeSideProfileAlongX(shellShape, seatWidth + 0.01, 0.012, 0.014, 1, 2);
  applyErgonomicCradleCurve(shellGeo, halfW + 0.02, 0.036, 0.01);
  structureParts.push(shellGeo);

  // Under-seat protective pan shroud
  const underPan = new THREE.BoxGeometry(seatWidth - 0.02, 0.045, 0.42);
  underPan.translate(0, 0.325, -0.03);
  structureParts.push(underPan);

  // Left and right sculpted side armrest stanchions + padded elbow rests
  for (const side of [-1, 1]) {
    const ax = side * armCenterX;

    // Tapered architectural side wing stanchion extending down to floor riser
    const stanchionShape = new THREE.Shape();
    stanchionShape.moveTo(-0.15, 0.0);
    stanchionShape.lineTo(0.16, 0.0);
    stanchionShape.lineTo(0.19, 0.56);
    stanchionShape.quadraticCurveTo(0.17, 0.61, 0.11, 0.61);
    stanchionShape.lineTo(-0.21, 0.595);
    stanchionShape.quadraticCurveTo(-0.25, 0.585, -0.24, 0.52);
    stanchionShape.lineTo(-0.16, 0.24);
    stanchionShape.closePath();

    const stanchionGeo = extrudeSideProfileAlongX(stanchionShape, 0.042, 0.01, 0.01, 1, 1);
    stanchionGeo.translate(ax, 0, 0);
    structureParts.push(stanchionGeo);

    // Contoured padded top armrest pad (matte dark leatherette)
    const armPadShape = new THREE.Shape();
    armPadShape.moveTo(-0.27, 0.585);
    armPadShape.quadraticCurveTo(-0.29, 0.63, -0.22, 0.642);
    armPadShape.lineTo(0.17, 0.65);
    armPadShape.quadraticCurveTo(0.22, 0.64, 0.21, 0.595);
    armPadShape.lineTo(-0.27, 0.585);
    const armPadGeo = extrudeSideProfileAlongX(
      armPadShape,
      isRecliner ? 0.072 : 0.058,
      0.014,
      0.014,
      1,
      1,
    );
    armPadGeo.translate(ax, 0, 0);
    structureParts.push(armPadGeo);

    // Recessed cup-holder well cylinder inside front armrest tip
    const cupWell = new THREE.CylinderGeometry(0.036, 0.03, 0.085, 8);
    cupWell.translate(ax, 0.605, -0.235);
    structureParts.push(cupWell);

    // Bolted steel floor mounting foot plate sitting flush at y = 0
    const footPlate = new THREE.BoxGeometry(0.09, 0.022, 0.34);
    footPlate.translate(ax, 0.011, 0.0);
    structureParts.push(footPlate);
  }

  // Central steel support crossbar + floor stabilizer spine
  const centerBeam = new THREE.BoxGeometry(seatWidth + 0.08, 0.055, 0.075);
  centerBeam.translate(0, 0.29, 0.04);
  structureParts.push(centerBeam);

  const centerColumn = new THREE.BoxGeometry(0.07, 0.28, 0.09);
  centerColumn.translate(0, 0.145, 0.06);
  structureParts.push(centerColumn);

  const centerFoot = new THREE.BoxGeometry(0.22, 0.02, 0.24);
  centerFoot.translate(0, 0.01, 0.05);
  structureParts.push(centerFoot);

  // -------------------------------------------------------------------------
  // 6. SUBTLE METALLIC ACCENTS (CUP-HOLDER RIMS, PIVOT BOSSES, SHELL TRIM)
  // -------------------------------------------------------------------------
  for (const side of [-1, 1]) {
    const ax = side * armCenterX;
    // Brushed metallic cup-holder rim bezel
    const cupRim = new THREE.TorusGeometry(0.036, 0.0065, 5, 10);
    cupRim.rotateX(Math.PI / 2);
    cupRim.translate(ax, 0.654, -0.235);
    metalParts.push(cupRim);

    // Outer armrest pivot hinge boss
    const hingeCap = new THREE.CylinderGeometry(0.022, 0.022, 0.018, 8);
    hingeCap.rotateZ(Math.PI / 2);
    hingeCap.translate(ax + side * 0.034, 0.37, 0.06);
    metalParts.push(hingeCap);
  }

  // Slender brushed metallic accent bar across upper rear shell (luxury multiplex detail)
  const rearTrim = new THREE.BoxGeometry(seatWidth * 0.62, 0.018, 0.012);
  rearTrim.translate(0, backrestHeight - 0.14, 0.314 + reclineBack);
  metalParts.push(rearTrim);

  return {
    upholstery: mergeClean(upholsteryParts),
    structure: mergeClean(structureParts),
    metalAccents: mergeClean(metalParts),
  };
}

export function createSculptedSeatGeometries(): SculptedSeatGeometries {
  const standard = buildSeatVariant(false);
  const recliner = buildSeatVariant(true);

  // Grounding ambient-occlusion contact shadow disc directly beneath each seat
  const contactShadow = new THREE.PlaneGeometry(0.84, 0.86);
  contactShadow.rotateX(-Math.PI / 2);
  contactShadow.translate(0, 0.014, 0.0);

  // Crisp subtle floor ring for selected / AI-recommended / previewed seats
  const selectionAccent = new THREE.RingGeometry(0.36, 0.43, 28);
  selectionAccent.rotateX(-Math.PI / 2);
  selectionAccent.translate(0, 0.02, -0.02);

  // Simplified invisible picking box matching seat envelope for fast raycasting
  const hitBox = new THREE.BoxGeometry(0.72, 1.06, 0.74);
  hitBox.translate(0, 0.54, 0.02);

  return {
    upholstery: standard.upholstery,
    structure: standard.structure,
    metalAccents: standard.metalAccents,
    reclinerUpholstery: recliner.upholstery,
    reclinerStructure: recliner.structure,
    reclinerMetalAccents: recliner.metalAccents,
    contactShadow,
    selectionAccent,
    hitBox,
    dispose: () => {
      standard.upholstery.dispose();
      standard.structure.dispose();
      standard.metalAccents.dispose();
      recliner.upholstery.dispose();
      recliner.structure.dispose();
      recliner.metalAccents.dispose();
      contactShadow.dispose();
      selectionAccent.dispose();
      hitBox.dispose();
    },
  };
}
