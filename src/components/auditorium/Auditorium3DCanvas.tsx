import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AuditoriumSpec,
  Seat3D,
  SeatCategory,
  SeatCategorySection,
} from '../../domain/types';
import {
  computeAuditoriumDimensions,
  computeFirstPersonCameraPose,
} from '../../engine/auditoriumGeometry';
import {
  LIGHTING_PRESETS,
  type LightingPresetId,
  type VisualAssetRecord,
} from '../../engine/visualVariationEngine';
import {
  AUDITORIUM_DESIGN_TEMPLATES,
  type AuditoriumDesignTemplate,
} from '../../engine/auditoriumDesignTemplates';
import { buildAuditoriumArchitecture } from './auditoriumArchitecture';
import {
  createCalibrationScreenTexture,
  createCinematicScreenTexture,
  createContactShadowTexture,
  createVelvetStitchBumpTexture,
  type ScreeningScreenMeta,
} from './auditoriumTextures';
import { getOrCreateVisualVariantTexture } from './visualVariationTextures';
import { createSculptedSeatGeometries } from './seatGeometry';

export type CameraPreset = 'overview' | 'rear' | 'side' | 'first_person' | 'immersive_360';

interface Auditorium3DCanvasProps {
  spec: AuditoriumSpec;
  movieTitle: string;
  movieTagline?: string;
  movieBackdrop?: string;
  moviePosterUrl?: string | null;
  screeningMeta?: Omit<ScreeningScreenMeta, 'posterUrl' | 'designTemplate'>;
  designTemplate?: AuditoriumDesignTemplate;
  calibrationMode: boolean;
  activeVisualAsset?: VisualAssetRecord | null;
  lightingPreset?: LightingPresetId;
  gyroEnabled?: boolean;
  seats: Seat3D[];
  selectedSeatIds: string[];
  recommendedSeatIds: string[];
  categorySections: SeatCategorySection[];
  highlightedCategory: SeatCategory | null;
  showCategoryLabels: boolean;
  cameraPreset: CameraPreset;
  previewSeatId: string | null;
  cameraResetNonce: number;
  isImaxPresentation?: boolean;
  onSeatToggle: (seat: Seat3D) => void;
  onSeatHover: (seat: Seat3D | null) => void;
  onCategoryLabelClick?: (category: SeatCategory) => void;
  onCameraReset?: () => void;
  onSwitchTo2D?: () => void;
}

// Refined cinema velvet & leatherette seating palette with crisp status clarity
const SEAT_STATE_COLORS = {
  AVAILABLE: new THREE.Color(0x228b68), // Plush deep cinema emerald velvet
  AVAILABLE_DIM: new THREE.Color(0x164a38), // Subtly dimmed when another category is highlighted
  AVAILABLE_HIGHLIGHT: new THREE.Color(0x3ec496), // Highlighted available tier
  PREMIUM: new THREE.Color(0x286b94), // Distinct luxury recliner sapphire-teal leatherette
  PREMIUM_DIM: new THREE.Color(0x183d54), // Dimmed recliner when another category is highlighted
  PREMIUM_HIGHLIGHT: new THREE.Color(0x4ba0d1), // Highlighted recliner tier
  SELECTED: new THREE.Color(0xf2be54), // Luminous champagne gold (Selected)
  OCCUPIED: new THREE.Color(0x343844), // Receded matte charcoal slate (Occupied)
  RESTRICTED: new THREE.Color(0x24262e), // Dark neutral (Unavailable)
  HELD: new THREE.Color(0xc98232), // Temporary hold amber
  HOVER: new THREE.Color(0x69eab9), // Crisp illuminated hover highlight
};

const HALO_SELECTED_COLOR = new THREE.Color(0xf2be54);
const HALO_HOVER_COLOR = new THREE.Color(0x69eab9);
const HALO_RECOMMENDED_COLOR = new THREE.Color(0x3ec496);

// Module-scope scratch math helpers (zero GC allocations inside render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _baseLookDir = new THREE.Vector3();
const _rotatedLookDir = new THREE.Vector3();
const _finalLookPoint = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _liftedMatrix = new THREE.Matrix4();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _projVec = new THREE.Vector3();
const _targetColorA = new THREE.Color();
const _targetColorB = new THREE.Color();
const _targetColorC = new THREE.Color();
const _targetColorD = new THREE.Color();
const _targetColorE = new THREE.Color();
const _targetBgColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Auditorium3DCanvas: React.FC<Auditorium3DCanvasProps> = ({
  spec,
  movieTitle,
  movieTagline,
  movieBackdrop,
  moviePosterUrl = null,
  screeningMeta,
  designTemplate,
  calibrationMode,
  activeVisualAsset = null,
  lightingPreset = 'PRE_SHOW',
  gyroEnabled = false,
  seats,
  selectedSeatIds,
  recommendedSeatIds,
  categorySections,
  highlightedCategory,
  showCategoryLabels,
  cameraPreset,
  previewSeatId,
  cameraResetNonce,
  isImaxPresentation,
  onSeatToggle,
  onSeatHover,
  onCategoryLabelClick,
  onCameraReset,
  onSwitchTo2D,
}) => {
  const effectiveIsImax =
    isImaxPresentation ?? (spec.format === 'IMAX 2D' || spec.format === 'IMAX 3D');
  const activeDesignTemplate = designTemplate ?? AUDITORIUM_DESIGN_TEMPLATES[0];
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const [webglError, setWebglError] = useState<string | null>(null);
  const [rendererReady, setRendererReady] = useState<boolean>(false);
  const [posterLoaded, setPosterLoaded] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [drawCallCount, setDrawCallCount] = useState<number>(0);

  // Rebuild Three.js buffers cleanly whenever the physical screen, seat inventory shape, or hall design template changes
  const geometryKey = `${spec.id}|${spec.rows}x${spec.seatsPerRow}|${seats.length}|${seats[0]?.id ?? ''}|${seats[seats.length - 1]?.id ?? ''}|${activeDesignTemplate.id}|${retryNonce}`;

  // Store latest callbacks & state in refs so WebGL never tears down on UI updates
  const seatsRef = useRef<Seat3D[]>(seats);
  const selectedIdsRef = useRef<string[]>(selectedSeatIds);
  const recommendedIdsRef = useRef<string[]>(recommendedSeatIds);
  const categorySectionsRef = useRef<SeatCategorySection[]>(categorySections);
  const highlightedCategoryRef = useRef<SeatCategory | null>(highlightedCategory);
  const showCategoryLabelsRef = useRef<boolean>(showCategoryLabels);
  const calibrationModeRef = useRef<boolean>(calibrationMode);
  const activeVisualAssetRef = useRef<VisualAssetRecord | null>(activeVisualAsset);
  const lightingPresetRef = useRef<LightingPresetId>(lightingPreset);
  const gyroEnabledRef = useRef<boolean>(gyroEnabled);
  const cameraPresetRef = useRef<CameraPreset>(cameraPreset);
  const previewSeatIdRef = useRef<string | null>(previewSeatId);
  const onSeatToggleRef = useRef(onSeatToggle);
  const onSeatHoverRef = useRef(onSeatHover);
  const onCameraResetRef = useRef(onCameraReset);

  seatsRef.current = seats;
  selectedIdsRef.current = selectedSeatIds;
  recommendedIdsRef.current = recommendedSeatIds;
  categorySectionsRef.current = categorySections;
  highlightedCategoryRef.current = highlightedCategory;
  showCategoryLabelsRef.current = showCategoryLabels;
  calibrationModeRef.current = calibrationMode;
  activeVisualAssetRef.current = activeVisualAsset;
  lightingPresetRef.current = lightingPreset;
  gyroEnabledRef.current = gyroEnabled;
  cameraPresetRef.current = cameraPreset;
  previewSeatIdRef.current = previewSeatId;
  onSeatToggleRef.current = onSeatToggle;
  onSeatHoverRef.current = onSeatHover;
  onCameraResetRef.current = onCameraReset;

  const sceneApiRef = useRef<{
    updateSeatVisuals: () => void;
    transitionCamera: (preset: CameraPreset, seatId: string | null) => void;
    setScreenAppearance: (enabledCalibration: boolean, visualAsset: VisualAssetRecord | null) => void;
    setLightingPreset: (presetId: LightingPresetId) => void;
    updateProjectedLabels: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setWebglError(null);
    setRendererReady(false);

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareWebGL();
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable on this device. You can continue using the 2D Seat Map.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 520);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const dims = computeAuditoriumDimensions(spec);
    const halfW = dims.width / 2;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06070a);
    scene.fog = new THREE.Fog(0x06070a, dims.depth * 1.15, dims.depth * 2.55);

    // Mandatory studio environment reflection map (PMREM + RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.38;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      50,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 520),
      0.1,
      120,
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.rotateSpeed = 0.72;
    controls.panSpeed = 0.65;
    controls.zoomSpeed = 0.9;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minPolarAngle = 0.16;
    controls.minDistance = 2.6;
    controls.maxDistance = Math.max(21, dims.depth * 1.12);
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // -----------------------------------------------------------------------
    // Procedural Textures (Cinematic Poster + Screening Info Default + Optional Calibration)
    // -----------------------------------------------------------------------
    setPosterLoaded(false);
    let requestRenderRef = () => {};
    const cinematicScreenTex = createCinematicScreenTexture(
      movieTitle,
      movieTagline,
      spec,
      movieBackdrop,
      maxAnisotropy,
      (loaded) => {
        setPosterLoaded(loaded);
        requestRenderRef();
      },
      {
        ...screeningMeta,
        posterUrl: moviePosterUrl ?? movieBackdrop ?? null,
        designTemplate: activeDesignTemplate,
      },
    );
    const calibrationScreenTex = createCalibrationScreenTexture(movieTitle, spec, maxAnisotropy);
    const velvetBumpTex = createVelvetStitchBumpTexture();
    velvetBumpTex.anisotropy = maxAnisotropy;
    const contactShadowTex = createContactShadowTexture();

    // -----------------------------------------------------------------------
    // Modular Architectural Multiplex Environment (6 Distinct Design Templates)
    // -----------------------------------------------------------------------
    const arch = buildAuditoriumArchitecture({
      spec,
      dims,
      initialScreenTexture: calibrationModeRef.current ? calibrationScreenTex : cinematicScreenTex,
      maxAnisotropy,
      isSoftwareGl,
      designTemplate: activeDesignTemplate,
    });
    scene.add(arch.group);

    const { backWallZ, centerZ, maxRiserY } = arch;

    // -----------------------------------------------------------------------
    // Moody Pre-Show Cinema Lighting Rig (5 lights, 1 tight shadow caster)
    // -----------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(
      effectiveIsImax ? 0x89a9d6 : 0x7488b5,
      effectiveIsImax ? 0x11151e : 0x1a1316,
      effectiveIsImax ? 0.64 : 0.56,
    );
    scene.add(hemiLight);

    const houseKeyLight = new THREE.DirectionalLight(
      effectiveIsImax ? 0xf2f6ff : 0xffe6c4,
      effectiveIsImax ? 1.24 : 1.18,
    );
    houseKeyLight.position.set(3.8, dims.ceilingHeight - 0.6, centerZ + 3.2);
    houseKeyLight.target.position.set(0, maxRiserY * 0.35, centerZ - 1.2);
    scene.add(houseKeyLight.target);
    houseKeyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      houseKeyLight.shadow.mapSize.set(1024, 1024);
      houseKeyLight.shadow.camera.left = -halfW;
      houseKeyLight.shadow.camera.right = halfW;
      houseKeyLight.shadow.camera.top = dims.depth * 0.72;
      houseKeyLight.shadow.camera.bottom = -dims.depth * 0.72;
      houseKeyLight.shadow.camera.near = 1;
      houseKeyLight.shadow.camera.far = dims.depth + dims.ceilingHeight + 4;
      houseKeyLight.shadow.bias = -0.0005;
      houseKeyLight.shadow.normalBias = 0.025;
    }
    scene.add(houseKeyLight);

    // Projection screen ambient bounce illuminating front/mid rows
    const screenBounceLight = new THREE.PointLight(0xd9e6ff, 11.2, dims.depth * 1.25, 1.45);
    screenBounceLight.position.set(0, dims.screenCenterY, spec.screenZ + 2.1);
    scene.add(screenBounceLight);

    // Architectural wall sconce washes left & right tinted to active design template
    const leftSconceLight = new THREE.PointLight(activeDesignTemplate.sconceLightHex, 5.4, 15, 1.55);
    leftSconceLight.position.set(-halfW + 1.2, dims.ceilingHeight * 0.54, centerZ);
    scene.add(leftSconceLight);

    const rightSconceLight = new THREE.PointLight(activeDesignTemplate.sconceLightHex, 5.4, 15, 1.55);
    rightSconceLight.position.set(halfW - 1.2, dims.ceilingHeight * 0.54, centerZ);
    scene.add(rightSconceLight);

    // -----------------------------------------------------------------------
    // Sculpted Instanced Cinema Seats (~6 draw calls total for entire hall!)
    // -----------------------------------------------------------------------
    const seatGeos = createSculptedSeatGeometries();

    const standardUpholsteryMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.06,
      bumpMap: velvetBumpTex,
      bumpScale: 0.026,
    });
    const reclinerUpholsteryMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.16,
      bumpMap: velvetBumpTex,
      bumpScale: 0.018,
    });
    const structureMat = new THREE.MeshStandardMaterial({
      color: 0x15171e,
      roughness: 0.46,
      metalness: 0.28,
    });
    const metalAccentMat = new THREE.MeshStandardMaterial({
      color: activeDesignTemplate.seatAccentMetalHex,
      roughness: 0.24,
      metalness: 0.88,
    });
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const hitBoxMat = new THREE.MeshBasicMaterial({ visible: false });

    const allSeats = seatsRef.current;
    const standardIndices: number[] = [];
    const reclinerIndices: number[] = [];
    const seatBucketMap = new Map<
      string,
      { globalIdx: number; isRecliner: boolean; bucketIdx: number; baseMatrix: THREE.Matrix4 }
    >();

    allSeats.forEach((seat, globalIdx) => {
      const isRecliner = seat.category === 'RECLINER';
      const bucketIdx = isRecliner ? reclinerIndices.length : standardIndices.length;
      if (isRecliner) reclinerIndices.push(globalIdx);
      else standardIndices.push(globalIdx);

      _dummy.position.set(seat.x, seat.y, seat.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();

      seatBucketMap.set(seat.id, {
        globalIdx,
        isRecliner,
        bucketIdx,
        baseMatrix: _dummy.matrix.clone(),
      });
    });

    const seatsGroup = new THREE.Group();
    scene.add(seatsGroup);

    const buildBucketInstanced = (
      indices: number[],
      upGeo: THREE.BufferGeometry,
      strGeo: THREE.BufferGeometry,
      metGeo: THREE.BufferGeometry,
      upMat: THREE.MeshStandardMaterial,
    ) => {
      if (indices.length === 0) return null;
      const upholstery = new THREE.InstancedMesh(upGeo, upMat, indices.length);
      const structure = new THREE.InstancedMesh(strGeo, structureMat, indices.length);
      const metal = new THREE.InstancedMesh(metGeo, metalAccentMat, indices.length);

      upholstery.castShadow = !isSoftwareGl;
      upholstery.receiveShadow = true;
      structure.castShadow = !isSoftwareGl;
      structure.receiveShadow = true;

      upholstery.frustumCulled = false;
      structure.frustumCulled = false;
      metal.frustumCulled = false;

      indices.forEach((globalIdx, i) => {
        const s = allSeats[globalIdx];
        const info = seatBucketMap.get(s.id)!;
        upholstery.setMatrixAt(i, info.baseMatrix);
        structure.setMatrixAt(i, info.baseMatrix);
        metal.setMatrixAt(i, info.baseMatrix);
        upholstery.setColorAt(i, SEAT_STATE_COLORS.AVAILABLE);
      });

      upholstery.instanceMatrix.needsUpdate = true;
      structure.instanceMatrix.needsUpdate = true;
      metal.instanceMatrix.needsUpdate = true;
      if (upholstery.instanceColor) upholstery.instanceColor.needsUpdate = true;

      seatsGroup.add(upholstery, structure, metal);
      return { upholstery, structure, metal };
    };

    const standardBucket = buildBucketInstanced(
      standardIndices,
      seatGeos.upholstery,
      seatGeos.structure,
      seatGeos.metalAccents,
      standardUpholsteryMat,
    );
    const reclinerBucket = buildBucketInstanced(
      reclinerIndices,
      seatGeos.reclinerUpholstery,
      seatGeos.reclinerStructure,
      seatGeos.reclinerMetalAccents,
      reclinerUpholsteryMat,
    );

    // Contact shadow discs, selection rings, and single instanced raycast proxy
    const seatCount = Math.max(1, allSeats.length);
    const contactShadows = new THREE.InstancedMesh(
      seatGeos.contactShadow,
      contactShadowMat,
      seatCount,
    );
    const selectionRings = new THREE.InstancedMesh(
      seatGeos.selectionAccent,
      selectionRingMat,
      seatCount,
    );
    const hitProxyInstanced = new THREE.InstancedMesh(seatGeos.hitBox, hitBoxMat, seatCount);

    contactShadows.frustumCulled = false;
    selectionRings.frustumCulled = false;
    hitProxyInstanced.frustumCulled = false;

    allSeats.forEach((seat, i) => {
      const info = seatBucketMap.get(seat.id)!;
      contactShadows.setMatrixAt(i, info.baseMatrix);
      selectionRings.setMatrixAt(i, _zeroMatrix);
      selectionRings.setColorAt(i, HALO_SELECTED_COLOR);
      hitProxyInstanced.setMatrixAt(i, info.baseMatrix);
    });
    contactShadows.instanceMatrix.needsUpdate = true;
    selectionRings.instanceMatrix.needsUpdate = true;
    if (selectionRings.instanceColor) selectionRings.instanceColor.needsUpdate = true;
    hitProxyInstanced.instanceMatrix.needsUpdate = true;

    seatsGroup.add(contactShadows, selectionRings, hitProxyInstanced);

    // -----------------------------------------------------------------------
    // Camera Presets, First-Person Gaze State & On-Demand Render Loop
    // -----------------------------------------------------------------------
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let transitionActive = false;
    let lastClockMs = performance.now();
    let hoveredSeatId: string | null = null;
    let currentPreviewSeatId: string | null = null;
    let currentCameraMode: CameraPreset = 'overview';

    // Seated head-look offsets (radians) used only in first_person mode
    let headYaw = 0;
    let headPitch = 0;
    let targetHeadYaw = 0;
    let targetHeadPitch = 0;

    const adaptFovForAspect = (baseFov: number): number => {
      const aspect = camera.aspect || 1;
      if (aspect >= 1.0) return baseFov;
      // Preserve wide horizontal comprehension on narrow portrait mobile screens
      return Math.min(76, baseFov / Math.pow(Math.max(0.42, aspect), 0.36));
    };

    const isSeatedMode = (mode: CameraPreset) =>
      mode === 'first_person' || mode === 'immersive_360';

    let activeLightingTarget = LIGHTING_PRESETS[lightingPresetRef.current] ?? LIGHTING_PRESETS.PRE_SHOW;
    let lightingTransitionActive = false;
    let baseScreenEmissive = activeVisualAssetRef.current?.visualParams.emissiveIntensity ?? 0.72;

    const getPresetTargets = (preset: CameraPreset, seatId: string | null) => {
      const isPortrait = (camera.aspect || 1) < 0.85;
      // Keep every elevated camera strictly beneath the 0.36m ceiling baffle beams & rear speakers
      const maxSafeCamY = dims.ceilingHeight - 1.1;

      if (isSeatedMode(preset) && seatId) {
        const seat = seatsRef.current.find((s) => s.id === seatId);
        if (seat) {
          const pose = computeFirstPersonCameraPose(seat, spec);
          const baseFov = preset === 'immersive_360' ? Math.max(58, pose.recommendedFovDeg + 6) : pose.recommendedFovDeg;
          return {
            pos: new THREE.Vector3(pose.eyePosition.x, pose.eyePosition.y, pose.eyePosition.z),
            look: new THREE.Vector3(pose.screenTarget.x, pose.screenTarget.y, pose.screenTarget.z),
            fov: adaptFovForAspect(baseFov),
          };
        }
      }
      if (preset === 'rear') {
        return {
          pos: new THREE.Vector3(0, Math.min(maxSafeCamY, maxRiserY + 2.75), backWallZ - 1.15),
          look: new THREE.Vector3(0, dims.screenCenterY * 0.72, spec.screenZ + 2.5),
          fov: adaptFovForAspect(56),
        };
      }
      if (preset === 'side') {
        return {
          pos: new THREE.Vector3(
            halfW - 1.0,
            Math.min(maxSafeCamY, maxRiserY + 2.65),
            backWallZ - 1.35,
          ),
          look: new THREE.Vector3(-0.5, maxRiserY * 0.38 + 0.85, centerZ - 1.8),
          fov: adaptFovForAspect(52),
        };
      }
      // Elevated architectural 3/4 overview strictly below ceiling baffles showing full screen, stage, seating tiers & recliners
      return {
        pos: new THREE.Vector3(
          isPortrait ? halfW * 0.24 : halfW * 0.42,
          Math.min(maxSafeCamY, maxRiserY + (isPortrait ? 3.05 : 2.85)),
          backWallZ - 1.05,
        ),
        look: new THREE.Vector3(0, dims.screenCenterY * 0.68, centerZ - 2.4),
        fov: adaptFovForAspect(56),
      };
    };

    currentCameraMode = cameraPresetRef.current;
    currentPreviewSeatId = previewSeatIdRef.current;
    const initialCam = getPresetTargets(currentCameraMode, currentPreviewSeatId);
    camera.position.copy(initialCam.pos);
    controls.target.copy(initialCam.look);
    _targetPos.copy(initialCam.pos);
    _targetLook.copy(initialCam.look);
    camera.fov = initialCam.fov;
    camera.updateProjectionMatrix();
    if (isSeatedMode(currentCameraMode)) {
      controls.enabled = false;
      camera.lookAt(initialCam.look);
    } else {
      controls.enabled = true;
      controls.update();
    }

    let desiredFov = initialCam.fov;

    let afterDrawTimerId = 0;
    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && polls < 10) {
          polls += 1;
          gl.flush();
          afterDrawTimerId = window.setTimeout(poll, 12);
        } else {
          if (sync) gl.deleteSync(sync);
          afterDrawTimerId = window.setTimeout(cb, 32);
        }
      };
      afterDrawTimerId = window.setTimeout(poll, 10);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.08, (now - lastClockMs) / 1000);
        lastClockMs = now;

        let needsFollowup = false;

        if (transitionActive) {
          const factor = isSoftwareGl ? 1 : 1 - Math.exp(-8.5 * dt);
          camera.position.lerp(_targetPos, factor);
          controls.target.lerp(_targetLook, factor);
          camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, factor);
          camera.updateProjectionMatrix();

          const posDist = camera.position.distanceTo(_targetPos);
          const lookDist = controls.target.distanceTo(_targetLook);
          if (isSoftwareGl || (posDist < 0.05 && lookDist < 0.05)) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            camera.fov = desiredFov;
            camera.updateProjectionMatrix();
            transitionActive = false;
          } else {
            needsFollowup = true;
          }
        }

        if (lightingTransitionActive) {
          const lf = isSoftwareGl ? 0.9 : 1 - Math.exp(-6.5 * dt);
          const lp = activeLightingTarget;
          _targetBgColor.setHex(lp.bgHex);
          _targetColorA.setHex(lp.hemiSkyHex);
          _targetColorB.setHex(lp.hemiGroundHex);
          _targetColorC.setHex(lp.keyHex);
          _targetColorD.setHex(lp.screenBounceHex);
          _targetColorE.setHex(lp.sconceLightHex);

          if (scene.background instanceof THREE.Color) {
            scene.background.lerp(_targetBgColor, lf);
          }
          if (scene.fog instanceof THREE.Fog) {
            scene.fog.color.lerp(_targetBgColor, lf);
          }
          renderer.toneMappingExposure = THREE.MathUtils.lerp(
            renderer.toneMappingExposure,
            lp.exposure,
            lf,
          );
          hemiLight.color.lerp(_targetColorA, lf);
          hemiLight.groundColor.lerp(_targetColorB, lf);
          hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, lp.hemiIntensity, lf);

          houseKeyLight.color.lerp(_targetColorC, lf);
          houseKeyLight.intensity = THREE.MathUtils.lerp(houseKeyLight.intensity, lp.keyIntensity, lf);

          screenBounceLight.color.lerp(_targetColorD, lf);
          screenBounceLight.intensity = THREE.MathUtils.lerp(
            screenBounceLight.intensity,
            lp.screenBounceIntensity * 12,
            lf,
          );

          leftSconceLight.color.lerp(_targetColorE, lf);
          rightSconceLight.color.lerp(_targetColorE, lf);
          leftSconceLight.intensity = THREE.MathUtils.lerp(
            leftSconceLight.intensity,
            lp.sconceLightIntensity * 4.2,
            lf,
          );
          rightSconceLight.intensity = THREE.MathUtils.lerp(
            rightSconceLight.intensity,
            lp.sconceLightIntensity * 4.2,
            lf,
          );

          arch.lightingRefs.stepLedMat.emissiveIntensity = THREE.MathUtils.lerp(
            arch.lightingRefs.stepLedMat.emissiveIntensity,
            lp.stepLedEmissive,
            lf,
          );
          arch.lightingRefs.sconceGlowMat.emissiveIntensity = THREE.MathUtils.lerp(
            arch.lightingRefs.sconceGlowMat.emissiveIntensity,
            lp.sconceGlowEmissive,
            lf,
          );
          arch.lightingRefs.recessedBulbMat.emissiveIntensity = THREE.MathUtils.lerp(
            arch.lightingRefs.recessedBulbMat.emissiveIntensity,
            lp.recessedBulbEmissive,
            lf,
          );
          arch.screenMaterial.emissiveIntensity = THREE.MathUtils.lerp(
            arch.screenMaterial.emissiveIntensity,
            baseScreenEmissive * lp.screenEmissiveMultiplier,
            lf,
          );
          const targetBeamOpacity =
            lp.id === 'INSPECTION' || lp.id === 'INTERMISSION'
              ? 0.032
              : lp.id === 'CINEMA_DARK' || lp.id === 'IMMERSIVE_PREVIEW'
                ? 0.125
                : 0.075;
          arch.lightingRefs.projectorBeamMat.opacity = THREE.MathUtils.lerp(
            arch.lightingRefs.projectorBeamMat.opacity,
            targetBeamOpacity,
            lf,
          );

          if (
            Math.abs(renderer.toneMappingExposure - lp.exposure) < 0.008 &&
            Math.abs(houseKeyLight.intensity - lp.keyIntensity) < 0.015
          ) {
            lightingTransitionActive = false;
          } else {
            needsFollowup = true;
          }
        }

        if (isSeatedMode(currentCameraMode)) {
          // Smoothly damp seated head-look orientation while keeping eye strictly anchored to seat coordinates
          const headFactor = isSoftwareGl ? 0.65 : 1 - Math.exp(-10 * dt);
          headYaw = THREE.MathUtils.lerp(headYaw, targetHeadYaw, headFactor);
          headPitch = THREE.MathUtils.lerp(headPitch, targetHeadPitch, headFactor);
          if (
            Math.abs(headYaw - targetHeadYaw) > 0.002 ||
            Math.abs(headPitch - targetHeadPitch) > 0.002
          ) {
            needsFollowup = true;
          } else {
            headYaw = targetHeadYaw;
            headPitch = targetHeadPitch;
          }

          // Compute screen-centered forward vector rotated by yaw/pitch (gentle glance in Screen View, full 360° in Immersive 360°)
          _baseLookDir.subVectors(controls.target, camera.position);
          const dist = Math.max(0.5, _baseLookDir.length());
          _baseLookDir.normalize();
          _euler.set(headPitch, headYaw, 0, 'YXZ');
          _rotatedLookDir.copy(_baseLookDir).applyEuler(_euler);
          _finalLookPoint.copy(camera.position).addScaledVector(_rotatedLookDir, dist);
          camera.lookAt(_finalLookPoint);
        } else {
          const didDamp = controls.update();
          if (didDamp && !isSoftwareGl) {
            needsFollowup = true;
          }
        }

        renderer.render(scene, camera);
        updateProjectedLabels();

        const calls = renderer.info.render.calls;
        if (calls > 0) {
          setDrawCallCount((prev) => (prev === calls ? prev : calls));
          setRendererReady((prev) => (prev ? prev : true));
        }

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || needsFollowup)) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }
    requestRenderRef = requestRender;

    const updateSeatVisuals = () => {
      const selectedSet = new Set(selectedIdsRef.current);
      const recommendedSet = new Set(recommendedIdsRef.current);

      let stdMatrixDirty = false;
      let recMatrixDirty = false;
      let stdColorDirty = false;
      let recColorDirty = false;

      const activeHighlight = highlightedCategoryRef.current;

      for (const seat of seatsRef.current) {
        const info = seatBucketMap.get(seat.id);
        if (!info) continue;

        let color: THREE.Color;
        if (seat.status === 'OCCUPIED') {
          color = SEAT_STATE_COLORS.OCCUPIED;
        } else if (selectedSet.has(seat.id)) {
          color = SEAT_STATE_COLORS.SELECTED;
        } else if (seat.status === 'HELD') {
          color = SEAT_STATE_COLORS.HELD;
        } else if (seat.status === 'RESTRICTED') {
          color = SEAT_STATE_COLORS.RESTRICTED;
        } else if (hoveredSeatId === seat.id) {
          color = SEAT_STATE_COLORS.HOVER;
        } else if (seat.category === 'RECLINER') {
          color =
            activeHighlight === 'RECLINER'
              ? SEAT_STATE_COLORS.PREMIUM_HIGHLIGHT
              : activeHighlight
                ? SEAT_STATE_COLORS.PREMIUM_DIM
                : SEAT_STATE_COLORS.PREMIUM;
        } else {
          color =
            activeHighlight === seat.category
              ? SEAT_STATE_COLORS.AVAILABLE_HIGHLIGHT
              : activeHighlight
                ? SEAT_STATE_COLORS.AVAILABLE_DIM
                : SEAT_STATE_COLORS.AVAILABLE;
        }

        const isPreviewSeat =
          isSeatedMode(currentCameraMode) && currentPreviewSeatId === seat.id;
        const isSelected = selectedSet.has(seat.id);
        const isHovered = hoveredSeatId === seat.id && seat.status !== 'OCCUPIED' && seat.status !== 'RESTRICTED';
        const isRecommended = recommendedSet.has(seat.id);

        let targetMat4: THREE.Matrix4;
        if (isPreviewSeat) {
          targetMat4 = _zeroMatrix;
        } else if (isHovered || isSelected) {
          // Subtle tactile upward elevation for hovered/selected chairs
          _liftedMatrix.copy(info.baseMatrix);
          _liftedMatrix.elements[13] += isHovered ? 0.048 : 0.026;
          targetMat4 = _liftedMatrix;
        } else {
          targetMat4 = info.baseMatrix;
        }

        if (info.isRecliner && reclinerBucket) {
          reclinerBucket.upholstery.setColorAt(info.bucketIdx, color);
          reclinerBucket.upholstery.setMatrixAt(info.bucketIdx, targetMat4);
          reclinerBucket.structure.setMatrixAt(info.bucketIdx, targetMat4);
          reclinerBucket.metal.setMatrixAt(info.bucketIdx, targetMat4);
          recColorDirty = true;
          recMatrixDirty = true;
        } else if (!info.isRecliner && standardBucket) {
          standardBucket.upholstery.setColorAt(info.bucketIdx, color);
          standardBucket.upholstery.setMatrixAt(info.bucketIdx, targetMat4);
          standardBucket.structure.setMatrixAt(info.bucketIdx, targetMat4);
          standardBucket.metal.setMatrixAt(info.bucketIdx, targetMat4);
          stdColorDirty = true;
          stdMatrixDirty = true;
        }

        if (!isPreviewSeat && (isSelected || isHovered || isRecommended)) {
          selectionRings.setMatrixAt(info.globalIdx, info.baseMatrix);
          selectionRings.setColorAt(
            info.globalIdx,
            isSelected
              ? HALO_SELECTED_COLOR
              : isHovered
                ? HALO_HOVER_COLOR
                : HALO_RECOMMENDED_COLOR,
          );
        } else {
          selectionRings.setMatrixAt(info.globalIdx, _zeroMatrix);
        }
      }

      if (standardBucket) {
        if (stdMatrixDirty) {
          standardBucket.upholstery.instanceMatrix.needsUpdate = true;
          standardBucket.structure.instanceMatrix.needsUpdate = true;
          standardBucket.metal.instanceMatrix.needsUpdate = true;
        }
        if (stdColorDirty && standardBucket.upholstery.instanceColor) {
          standardBucket.upholstery.instanceColor.needsUpdate = true;
        }
      }
      if (reclinerBucket) {
        if (recMatrixDirty) {
          reclinerBucket.upholstery.instanceMatrix.needsUpdate = true;
          reclinerBucket.structure.instanceMatrix.needsUpdate = true;
          reclinerBucket.metal.instanceMatrix.needsUpdate = true;
        }
        if (recColorDirty && reclinerBucket.upholstery.instanceColor) {
          reclinerBucket.upholstery.instanceColor.needsUpdate = true;
        }
      }
      selectionRings.instanceMatrix.needsUpdate = true;
      if (selectionRings.instanceColor) selectionRings.instanceColor.needsUpdate = true;

      requestRender();
    };

    const transitionCamera = (preset: CameraPreset, seatId: string | null) => {
      currentCameraMode = preset;
      currentPreviewSeatId = seatId;
      const goal = getPresetTargets(preset, seatId);
      _targetPos.copy(goal.pos);
      _targetLook.copy(goal.look);
      desiredFov = goal.fov;
      targetHeadYaw = 0;
      targetHeadPitch = 0;

      if (isSeatedMode(preset)) {
        controls.enabled = false;
      } else {
        controls.enabled = true;
        controls.enablePan = true;
        controls.enableZoom = true;
      }

      transitionActive = true;
      updateSeatVisuals();
      requestRender();
    };

    const setScreenAppearance = (
      enabledCalibration: boolean,
      visualAsset: VisualAssetRecord | null,
    ) => {
      if (enabledCalibration) {
        arch.screenMaterial.map = calibrationScreenTex;
        arch.screenMaterial.emissiveMap = calibrationScreenTex;
        arch.screenMaterial.roughness = 0.78;
        arch.screenMaterial.metalness = 0.02;
        baseScreenEmissive = 0.78;
      } else if (visualAsset) {
        const variantTex = getOrCreateVisualVariantTexture(
          visualAsset,
          spec,
          movieTitle,
          maxAnisotropy,
        );
        arch.screenMaterial.map = variantTex;
        arch.screenMaterial.emissiveMap = variantTex;
        arch.screenMaterial.roughness = visualAsset.visualParams.roughness;
        arch.screenMaterial.metalness = visualAsset.visualParams.metalness;
        baseScreenEmissive = visualAsset.visualParams.emissiveIntensity;
      } else {
        arch.screenMaterial.map = cinematicScreenTex;
        arch.screenMaterial.emissiveMap = cinematicScreenTex;
        arch.screenMaterial.roughness = 0.78;
        arch.screenMaterial.metalness = 0.02;
        baseScreenEmissive = 0.66;
      }
      arch.screenMaterial.emissiveIntensity =
        baseScreenEmissive * activeLightingTarget.screenEmissiveMultiplier;
      arch.screenMaterial.needsUpdate = true;
      requestRender();
    };

    const setLightingPreset = (presetId: LightingPresetId) => {
      activeLightingTarget = LIGHTING_PRESETS[presetId] ?? LIGHTING_PRESETS.PRE_SHOW;
      lightingTransitionActive = true;
      requestRender();
    };

    const updateProjectedLabels = () => {
      const sections = categorySectionsRef.current;
      const shouldShow =
        showCategoryLabelsRef.current && !isSeatedMode(currentCameraMode) && sections.length > 0;

      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;

      if (!shouldShow) {
        for (const sec of sections) {
          const el = labelElsRef.current[sec.category];
          if (el) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
        return;
      }

      camera.updateMatrixWorld();

      // Project cinema screen's 4 corners to 2D so floating category labels NEVER obscure the screen
      const sw = spec.screenWidth / 2;
      const sh = spec.screenHeight / 2;
      const scy = dims.screenCenterY;
      const sz = spec.screenZ;
      const screenCorners = [
        [-sw, scy - sh, sz],
        [sw, scy - sh, sz],
        [-sw, scy + sh, sz],
        [sw, scy + sh, sz],
      ];
      let screenMaxY = 0;
      let screenMinX = w;
      let screenMaxX = 0;
      for (const [cx, cy, cz] of screenCorners) {
        _projVec.set(cx, cy, cz).project(camera);
        if (_projVec.z < 1) {
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          screenMaxY = Math.max(screenMaxY, sy);
          screenMinX = Math.min(screenMinX, sx);
          screenMaxX = Math.max(screenMaxX, sx);
        }
      }

      const projected: Array<{
        category: SeatCategory;
        x: number;
        y: number;
        depth: number;
        visible: boolean;
      }> = [];

      const topSafeMinY = Math.max(58, Math.min(h * 0.55, screenMaxY + 20));
      const bottomSafeMaxY = Math.max(topSafeMinY + 60, h - (w < 640 ? 175 : 148));

      for (const sec of sections) {
        _projVec.set(sec.anchor3D.x, sec.anchor3D.y, sec.anchor3D.z).project(camera);
        const inFront = _projVec.z >= -1 && _projVec.z <= 1;
        const px = (_projVec.x * 0.5 + 0.5) * w;
        const py = (-_projVec.y * 0.5 + 0.5) * h;

        const clampedX = Math.max(82, Math.min(w - 82, px));
        // If projected pill would overlap the screen horizontally, guarantee it sits cleanly below screenMaxY
        const overlapsScreenX = clampedX > screenMinX - 60 && clampedX < screenMaxX + 60;
        const minAllowedY = overlapsScreenX ? topSafeMinY : 58;
        const clampedY = Math.max(minAllowedY, Math.min(bottomSafeMaxY, py));

        projected.push({
          category: sec.category,
          x: clampedX,
          y: clampedY,
          depth: _projVec.z,
          visible: inFront,
        });
      }

      // Vertical collision/overlap avoidance between pills (sort top-to-bottom and separate by >= 36px)
      projected.sort((a, b) => a.y - b.y);
      const minGap = 36;
      for (let i = 1; i < projected.length; i++) {
        if (
          Math.abs(projected[i].x - projected[i - 1].x) < 170 &&
          projected[i].y - projected[i - 1].y < minGap
        ) {
          projected[i].y = Math.min(bottomSafeMaxY, projected[i - 1].y + minGap);
        }
      }

      for (const item of projected) {
        const el = labelElsRef.current[item.category];
        if (!el) continue;
        if (!item.visible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.zIndex = String(Math.round(20 - item.depth * 10));
      }
    };

    sceneApiRef.current = {
      updateSeatVisuals,
      transitionCamera,
      setScreenAppearance,
      setLightingPreset,
      updateProjectedLabels,
    };

    const onControlStart = () => {
      transitionActive = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // -----------------------------------------------------------------------
    // Touch/Mouse Interaction: Tap vs Drag/Pinch Discrimination + Double-Tap Reset
    // + Seated First-Person Head Look
    // -----------------------------------------------------------------------
    const activePointers = new Set<number>();
    let maxPointersInGesture = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastDragX = 0;
    let lastDragY = 0;
    let isFpDragging = false;
    let lastHoverTime = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    const raycastSeat = (clientX: number, clientY: number): Seat3D | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObject(hitProxyInstanced, false);
      if (hits.length === 0) return null;
      const instanceId = hits[0].instanceId;
      if (instanceId === undefined) return null;
      const seat = seatsRef.current[instanceId] ?? null;
      // Ignore own hidden seat when in seated modes
      if (seat && isSeatedMode(currentCameraMode) && seat.id === currentPreviewSeatId) {
        return null;
      }
      return seat;
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.add(e.pointerId);
      maxPointersInGesture = Math.max(maxPointersInGesture, activePointers.size);
      if (activePointers.size === 1) {
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        if (isSeatedMode(currentCameraMode)) {
          isFpDragging = true;
        }
      } else {
        isFpDragging = false;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // Seated gaze drag: gentle clamp in Screen View; full unclamped 360° yaw & ±78° pitch in 360° Immersive mode
      if (isFpDragging && isSeatedMode(currentCameraMode) && activePointers.size === 1) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        if (currentCameraMode === 'immersive_360') {
          targetHeadYaw += dx * 0.0055;
          targetHeadPitch = THREE.MathUtils.clamp(targetHeadPitch + dy * 0.0042, -1.36, 1.36);
        } else {
          targetHeadYaw = THREE.MathUtils.clamp(targetHeadYaw + dx * 0.0032, -0.59, 0.59);
          targetHeadPitch = THREE.MathUtils.clamp(targetHeadPitch + dy * 0.0024, -0.28, 0.28);
        }
        requestRender();
        return;
      }

      if (activePointers.size > 0) return; // Don't hover-raycast while orbiting/panning

      const now = performance.now();
      if (now - lastHoverTime < 65) return;
      lastHoverTime = now;
      const hitSeat = raycastSeat(e.clientX, e.clientY);
      const nextId = hitSeat ? hitSeat.id : null;
      if (nextId !== hoveredSeatId) {
        hoveredSeatId = nextId;
        renderer.domElement.style.cursor =
          hitSeat && hitSeat.status !== 'OCCUPIED' ? 'pointer' : 'grab';
        onSeatHoverRef.current(hitSeat);
        updateSeatVisuals();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      isFpDragging = false;
      const wasMultiTouch = maxPointersInGesture > 1;
      if (activePointers.size === 0) {
        maxPointersInGesture = 0;
      }
      if (wasMultiTouch) return;

      const moveDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moveDist > 7) return; // Dragged camera — never toggle seat

      const hitSeat = raycastSeat(e.clientX, e.clientY);
      const now = performance.now();
      const isDoubleTap =
        now - lastTapTime < 340 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 28;

      if (hitSeat && !isSeatedMode(currentCameraMode)) {
        lastTapTime = 0;
        onSeatToggleRef.current(hitSeat);
        return;
      }

      if (isDoubleTap) {
        lastTapTime = 0;
        if (isSeatedMode(currentCameraMode)) {
          targetHeadYaw = 0;
          targetHeadPitch = 0;
          requestRender();
        } else {
          transitionCamera('overview', null);
          onCameraResetRef.current?.();
        }
      } else {
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        maxPointersInGesture = 0;
        isFpDragging = false;
      }
    };

    const onPointerLeave = () => {
      isFpDragging = false;
      if (hoveredSeatId !== null) {
        hoveredSeatId = null;
        onSeatHoverRef.current(null);
        updateSeatVisuals();
      }
    };

    // Optional mobile gyroscope look in 360° Immersive mode
    let initialGyroAlpha: number | null = null;
    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (!gyroEnabledRef.current || currentCameraMode !== 'immersive_360') return;
      if (typeof e.alpha !== 'number' || typeof e.beta !== 'number') return;
      if (initialGyroAlpha === null) initialGyroAlpha = e.alpha;
      const deltaAlphaRad = THREE.MathUtils.degToRad(e.alpha - initialGyroAlpha);
      const pitchRad = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(e.beta - 75), -1.15, 1.15);
      targetHeadYaw = deltaAlphaRad;
      targetHeadPitch = pitchRad;
      requestRender();
    };

    // Keyboard controls for accessible camera navigation & reset
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        if (isSeatedMode(currentCameraMode)) {
          targetHeadYaw = 0;
          targetHeadPitch = 0;
          requestRender();
        } else {
          transitionCamera('overview', null);
          onCameraResetRef.current?.();
        }
      } else if (isSeatedMode(currentCameraMode)) {
        const is360 = currentCameraMode === 'immersive_360';
        if (e.key === 'ArrowLeft' || e.key === 'a') {
          targetHeadYaw = is360
            ? targetHeadYaw + 0.28
            : THREE.MathUtils.clamp(targetHeadYaw + 0.14, -0.59, 0.59);
          requestRender();
        } else if (e.key === 'ArrowRight' || e.key === 'd') {
          targetHeadYaw = is360
            ? targetHeadYaw - 0.28
            : THREE.MathUtils.clamp(targetHeadYaw - 0.14, -0.59, 0.59);
          requestRender();
        } else if (is360 && (e.key === 'ArrowUp' || e.key === 'w')) {
          targetHeadPitch = THREE.MathUtils.clamp(targetHeadPitch + 0.18, -1.36, 1.36);
          requestRender();
        } else if (is360 && (e.key === 'ArrowDown' || e.key === 's')) {
          targetHeadPitch = THREE.MathUtils.clamp(targetHeadPitch - 0.18, -1.36, 1.36);
          requestRender();
        }
      } else {
        if (e.key === 'ArrowLeft' || e.key === 'a') {
          camera.position.x = Math.max(-halfW + 1, camera.position.x - 0.65);
          requestRender();
        } else if (e.key === 'ArrowRight' || e.key === 'd') {
          camera.position.x = Math.min(halfW - 1, camera.position.x + 0.65);
          requestRender();
        } else if (e.key === 'ArrowUp' || e.key === 'w') {
          camera.position.z = Math.max(spec.firstRowZ, camera.position.z - 0.65);
          requestRender();
        } else if (e.key === 'ArrowDown' || e.key === 's') {
          camera.position.z = Math.min(backWallZ - 0.35, camera.position.z + 0.65);
          requestRender();
        }
      }
    };

    const canvasEl = renderer.domElement;
    canvasEl.style.touchAction = 'none';
    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerCancel);
    canvasEl.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('deviceorientation', onDeviceOrientation);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setRendererReady(false);
      setWebglError('3D graphics context was interrupted. Tap Retry 3D View or use the 2D Seat Map.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);
    canvasEl.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      const goal = getPresetTargets(currentCameraMode, currentPreviewSeatId);
      desiredFov = goal.fov;
      if (!transitionActive) {
        camera.fov = desiredFov;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Apply initial visual appearance & lighting preset cleanly
    setScreenAppearance(calibrationModeRef.current, activeVisualAssetRef.current);
    setLightingPreset(lightingPresetRef.current);
    updateSeatVisuals();
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(afterDrawTimerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointercancel', onPointerCancel);
      canvasEl.removeEventListener('pointerleave', onPointerLeave);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('deviceorientation', onDeviceOrientation);

      arch.dispose();
      seatGeos.dispose();
      standardUpholsteryMat.dispose();
      reclinerUpholsteryMat.dispose();
      structureMat.dispose();
      metalAccentMat.dispose();
      contactShadowMat.dispose();
      selectionRingMat.dispose();
      hitBoxMat.dispose();
      cinematicScreenTex.dispose();
      calibrationScreenTex.dispose();
      velvetBumpTex.dispose();
      contactShadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      sceneApiRef.current = null;
    };
  }, [geometryKey, movieTitle, movieTagline, movieBackdrop, moviePosterUrl]);

  // Sync seat visual states (per-instance color & visibility) without tearing down WebGL
  useEffect(() => {
    sceneApiRef.current?.updateSeatVisuals();
  }, [seats, selectedSeatIds, recommendedSeatIds, highlightedCategory]);

  // Sync camera preset / seated Screen View / 360° Immersive transition
  useEffect(() => {
    sceneApiRef.current?.transitionCamera(cameraPreset, previewSeatId);
  }, [cameraPreset, previewSeatId, cameraResetNonce]);

  // Zero-reload swap between visual screen appearances and calibration grid
  useEffect(() => {
    sceneApiRef.current?.setScreenAppearance(calibrationMode, activeVisualAsset);
  }, [calibrationMode, activeVisualAsset]);

  // Smooth 5-preset lighting engine interpolation
  useEffect(() => {
    sceneApiRef.current?.setLightingPreset(lightingPreset);
  }, [lightingPreset]);

  // Sync floating category label visibility/sections immediately
  useEffect(() => {
    sceneApiRef.current?.updateProjectedLabels();
  }, [showCategoryLabels, categorySections, cameraPreset]);

  if (webglError) {
    return (
      <div
        data-testid="auditorium-3d-webgl-fallback"
        className="w-full h-full flex items-center justify-center bg-[#111111] text-[#F5F2ED] p-6 text-center"
      >
        <div className="max-w-sm space-y-4">
          <div className="space-y-1.5">
            <p className="font-display text-lg font-semibold text-[#F5F2ED]">
              3D Auditorium Unavailable
            </p>
            <p className="text-xs text-[#A5A5A5] leading-relaxed">{webglError}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setWebglError(null);
                setRetryNonce((n) => n + 1);
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[#8F303B] hover:bg-[#A63A47] text-[#F5F2ED] text-xs font-semibold transition-colors"
            >
              Retry 3D View
            </button>
            {onSwitchTo2D && (
              <button
                type="button"
                onClick={onSwitchTo2D}
                className="min-h-[38px] px-4 rounded-xl bg-[#242424] border border-white/15 text-[#F5F2ED] text-xs font-medium"
              >
                Use 2D Seat Map
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative outline-none select-none overflow-hidden">
      <div
        ref={mountRef}
        data-testid="auditorium-3d-canvas"
        data-auditorium-id={spec.id}
        data-renderer-ready={rendererReady ? 'true' : 'false'}
        data-design-template={activeDesignTemplate.id}
        data-poster-loaded={posterLoaded ? 'true' : 'false'}
        data-camera-mode={cameraPreset}
        data-calibration-mode={calibrationMode ? 'on' : 'off'}
        data-lighting-preset={lightingPreset}
        data-visual-variant={activeVisualAsset?.id ?? 'default'}
        data-selected-count={selectedSeatIds.length}
        data-seat-count={seats.length}
        data-draw-calls={drawCallCount}
        data-preview-seat={previewSeatId ?? ''}
        data-is-imax={effectiveIsImax ? 'true' : 'false'}
        className="w-full h-full relative outline-none select-none"
        aria-label={`Interactive 3D auditorium for ${spec.name}`}
      />

      {/* 3D-Projected Floating Seat Category Row Pills (Screen-Avoiding, Tap-to-Highlight) */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
        aria-label="Seat category section labels"
      >
        {categorySections.map((sec) => {
          const isHighlighted = highlightedCategory === sec.category;
          const dotColor =
            sec.category === 'RECLINER'
              ? 'bg-[#D4A24E]'
              : sec.category === 'PRIME'
                ? 'bg-[#C82834]'
                : 'bg-[#8A2433]';

          return (
            <button
              key={sec.category}
              ref={(el) => {
                labelElsRef.current[sec.category] = el;
              }}
              type="button"
              data-testid={`floating-category-${sec.category.toLowerCase()}`}
              onClick={() => onCategoryLabelClick?.(sec.category)}
              style={{ opacity: 0, left: 0, top: 0 }}
              className={`absolute rounded-full px-3 py-1.5 text-[11px] font-medium tracking-wide border shadow-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                isHighlighted
                  ? 'bg-[#C82834] border-[#FF6B78] text-white'
                  : 'bg-[#111219]/92 hover:bg-[#1C1F2B]/96 border-white/18 text-zinc-100'
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
              <span className="font-mono font-semibold">{sec.label}</span>
              <span className="text-zinc-300/90">· {sec.rowRangeText}</span>
              <span className="hidden sm:inline font-mono text-[#E8C073]">
                ₹{sec.minPrice}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
