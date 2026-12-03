import { useFrame, extend, useThree, ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useRef, useMemo, useState, useLayoutEffect, useEffect } from 'react';
import { MapShaderMaterial, CoverShaderMaterial, FloatingBlockShaderMaterial } from './CustomShaderMaterial';
import { engine } from '../../lib/AudioEngine';
import { themes, type ThemeColors } from '../../lib/themes';
import {
  DEFAULT_FLOATING_BLOCK_INTENSITY,
  DEFAULT_FLOATING_BLOCKS_ENABLED,
  DEFAULT_FLOATING_BLOCK_MIN_SIZE,
  DEFAULT_FLOATING_BLOCK_MAX_SIZE,
  DEFAULT_FLOATING_BLOCK_SPEED,
  DEFAULT_FLOATING_BLOCK_COUNT,
  DEFAULT_GROUND_MOTION_SPEED,
  DEFAULT_TERRAIN_DENSITY,
  applyGroundEqBandValue,
  deriveTerrainGridSettings,
  readGroundEqSettingsStorage,
  type StoredGroundEqSettings,
} from '../../lib/groundEqSettings';
import { clampAnimationBlend, deriveKickFollowLowBands } from '../../lib/terrainResponse';
import { COVER_SCREEN_POSITION, COVER_SCREEN_ROTATION, SpatialLyrics3D } from './SpatialLyrics3D';
import { type LyricsSettings } from '../../lib/lyricsSettings';
import { CAMERA_STATE_STORAGE_KEY, DEFAULT_CAMERA_STATE, normalizeCameraState, type CameraState } from '../../lib/sceneDefaults';

extend({ MapShaderMaterial, CoverShaderMaterial, FloatingBlockShaderMaterial });

type MapShaderMaterialInstance = THREE.ShaderMaterial & {
  uTime: number;
  uSubBass: number;
  uBass: number;
  uLowMid: number;
  uMid: number;
  uHighMid: number;
  uPresence: number;
  uBrilliance: number;
  uAir: number;
  uWarmth: number;
  uBrightness: number;
  uSharpness: number;
  uSmoothness: number;
  uDensity: number;
  uSpectralCentroid: number;
  uEnergy: number;
  uAmplitude: number;
  uTreble: number;
  uRipples: unknown;
  uBaseColor1: THREE.Color;
  uBaseColor2: THREE.Color;
  uFogColor: THREE.Color;
  uCoolCore: THREE.Color;
  uCoolEdge: THREE.Color;
  uWarmCore: THREE.Color;
  uWarmEdge: THREE.Color;
  uRippleColor: THREE.Color;
  uGlowIntensity: number;
  uDispersion: number;
  uDispersionZone: number;
  uTopBlurZone: number;
  uBottomBlurZone: number;
};

type CoverShaderMaterialInstance = THREE.ShaderMaterial & {
  uTexture: THREE.Texture;
  uThemeColor: THREE.Color;
  uFogColor: THREE.Color;
  uTextureSize: THREE.Vector2;
  uTime: number;
  uPulse: number;
};

export function MapScene({
  themeColors = themes['ink-wash'],
  groundEqSettings = readGroundEqSettingsStorage(),
  rotationSpeed = 0.5,
  coverUrl = '',
  lyricsText = null,
  lyricsSettings = null,
  lyricsVisible = true,
  isPerspectiveEditMode = false,
  resetCameraTrigger = 0,
  cameraFov = 45,
  opticalDispersion = 0,
  opticalDispersionZone = 0.22,
  opticalTopZone = 0.36,
  opticalBottomZone = 0.30,
  externalCameraState = null,
  externalCameraVersion = 0,
  externalCameraAnimate = false,
  onCameraStateSync,
}: {
  themeColors?: ThemeColors;
  groundEqSettings?: StoredGroundEqSettings;
  rotationSpeed?: number;
  coverUrl?: string;
  lyricsText?: string | null;
  lyricsSettings?: LyricsSettings | null;
  lyricsVisible?: boolean;
  isPerspectiveEditMode?: boolean;
  resetCameraTrigger?: number;
  cameraFov?: number;
  opticalDispersion?: number;
  opticalDispersionZone?: number;
  opticalTopZone?: number;
  opticalBottomZone?: number;
  externalCameraState?: CameraState | null;
  externalCameraVersion?: number;
  externalCameraAnimate?: boolean;
  onCameraStateSync?: (state: CameraState) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const materialRef = useRef<MapShaderMaterialInstance>(null);
  const floatingBlockMeshRef = useRef<THREE.InstancedMesh>(null);
  const floatingBlockMatRef = useRef<any>(null);
  const visualPlatterRef = useRef<THREE.Group>(null);
  const platterRotationRef = useRef(0);
  const localPointRef = useRef(new THREE.Vector3());
  const coverMatRef = useRef<CoverShaderMaterialInstance>(null);
  const { clock, camera, gl } = useThree();
  const smoothedGroundAudioRef = useRef({
    subBass: 0,
    bass: 0,
    lowMid: 0,
    mid: 0,
    highMid: 0,
    presence: 0,
    brilliance: 0,
    air: 0,
  });
  const floatingBlockPulseRef = useRef<number>(0);
  
  const floatingBlockCount = groundEqSettings.floatingBlockCount ?? DEFAULT_FLOATING_BLOCK_COUNT;

  const terrainDensity = groundEqSettings.terrainDensity ?? DEFAULT_TERRAIN_DENSITY;
  const gridSettings = useMemo(() => deriveTerrainGridSettings(terrainDensity), [terrainDensity]);
  const { gridSize, spacing, boxWidth, instanceCount } = gridSettings;
  const floatingBlocksEnabled = groundEqSettings.floatingBlocksEnabled ?? DEFAULT_FLOATING_BLOCKS_ENABLED;
  const floatingBlockIntensity = Math.max(0, Math.min(100, groundEqSettings.floatingBlockIntensity ?? DEFAULT_FLOATING_BLOCK_INTENSITY));
  const floatingBlockMinSize = Math.max(0, Math.min(100, groundEqSettings.floatingBlockMinSize ?? DEFAULT_FLOATING_BLOCK_MIN_SIZE));
  const floatingBlockMaxSize = Math.max(floatingBlockMinSize, Math.min(100, groundEqSettings.floatingBlockMaxSize ?? DEFAULT_FLOATING_BLOCK_MAX_SIZE));
  const floatingBlockSpeed = Math.max(0, Math.min(100, groundEqSettings.floatingBlockSpeed ?? DEFAULT_FLOATING_BLOCK_SPEED));

  const controlsRef = useRef<any>(null);
  const prevFovRef = useRef<number>(45);
  const isApplyingExternalCameraRef = useRef(false);
  const cameraGlideRafRef = useRef<number | null>(null);

  const cancelCameraGlide = () => {
    if (cameraGlideRafRef.current !== null) {
      window.cancelAnimationFrame(cameraGlideRafRef.current);
      cameraGlideRafRef.current = null;
      isApplyingExternalCameraRef.current = false;
    }
  };

  // Apply parametric camera changes (instant on boot/sliders, smooth spherical glide on reset)
  useEffect(() => {
    if (!externalCameraState || externalCameraVersion === 0) return;
    cancelCameraGlide();

    const buildGoal = () => {
      const target = new THREE.Vector3(
        externalCameraState.target.x,
        externalCameraState.target.y,
        externalCameraState.target.z,
      );
      const offset = new THREE.Vector3(
        externalCameraState.position.x - target.x,
        externalCameraState.position.y - target.y,
        externalCameraState.position.z - target.z,
      );
      // Scale 45-deg reference distance to current Dolly-Zoom FOV
      if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - 45) > 0.01) {
        const refTan = Math.tan(THREE.MathUtils.degToRad(45) / 2);
        const curTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        offset.setLength(offset.length() * (refTan / curTan));
      }
      return { target, offset };
    };

    if (externalCameraAnimate && controlsRef.current) {
      const startTarget = controlsRef.current.target.clone();
      const startOffset = new THREE.Vector3().subVectors(camera.position, startTarget);
      const startSpherical = new THREE.Spherical().setFromVector3(startOffset);

      const { target: goalTarget, offset: goalOffset } = buildGoal();
      const goalSpherical = new THREE.Spherical().setFromVector3(goalOffset);

      // Wrap deltaTheta into [-PI, PI] so the camera always arcs along the shortest path
      let deltaTheta = goalSpherical.theta - startSpherical.theta;
      while (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2;
      while (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2;

      const durationMs = 680;
      const startTime = performance.now();
      const interpTarget = new THREE.Vector3();
      const interpOffset = new THREE.Vector3();
      const interpSpherical = new THREE.Spherical();

      isApplyingExternalCameraRef.current = true;
      localStorage.setItem(CAMERA_STATE_STORAGE_KEY, JSON.stringify(externalCameraState));

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        // Smooth cubic ease-out
        const ease = 1 - Math.pow(1 - rawT, 3);

        interpTarget.lerpVectors(startTarget, goalTarget, ease);
        interpSpherical.set(
          THREE.MathUtils.lerp(startSpherical.radius, goalSpherical.radius, ease),
          THREE.MathUtils.lerp(startSpherical.phi, goalSpherical.phi, ease),
          startSpherical.theta + deltaTheta * ease,
        );
        interpOffset.setFromSpherical(interpSpherical);

        camera.position.copy(interpTarget).add(interpOffset);
        if (controlsRef.current) {
          controlsRef.current.target.copy(interpTarget);
          controlsRef.current.update();
        }

        if (rawT < 1) {
          cameraGlideRafRef.current = window.requestAnimationFrame(step);
        } else {
          cameraGlideRafRef.current = null;
          window.setTimeout(() => {
            isApplyingExternalCameraRef.current = false;
          }, 0);
        }
      };

      cameraGlideRafRef.current = window.requestAnimationFrame(step);
      return () => cancelCameraGlide();
    }

    const applyCamera = () => {
      isApplyingExternalCameraRef.current = true;
      const { target, offset } = buildGoal();
      camera.position.copy(target).add(offset);
      if (controlsRef.current) {
        controlsRef.current.target.copy(target);
        controlsRef.current.update();
      }
      localStorage.setItem(CAMERA_STATE_STORAGE_KEY, JSON.stringify(externalCameraState));
      window.setTimeout(() => {
        isApplyingExternalCameraRef.current = false;
      }, 0);
    };
    applyCamera();
    // Re-sync once after OrbitControls finishes initial mount
    const timer = window.setTimeout(applyCamera, 30);
    return () => window.clearTimeout(timer);
  }, [externalCameraVersion, externalCameraState, externalCameraAnimate, camera]);

  // 3-Finger Touch Pan on mobile: drag camera + target horizontally (left/right) and vertically (up/down)
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return;

    let isThreeFingerPanning = false;
    let lastAvgX = 0;
    let lastAvgY = 0;
    const rightVec = new THREE.Vector3();
    const upVec = new THREE.Vector3();
    const panOffset = new THREE.Vector3();
    const offsetVec = new THREE.Vector3();

    const getCentroid = (touches: TouchList) => {
      let x = 0;
      let y = 0;
      const count = Math.min(3, touches.length);
      for (let i = 0; i < count; i++) {
        x += touches[i].clientX;
        y += touches[i].clientY;
      }
      return { x: x / count, y: y / count };
    };

    const endThreeFingerPan = () => {
      if (!isThreeFingerPanning) return;
      isThreeFingerPanning = false;
      if (controlsRef.current) {
        controlsRef.current.enabled = true;
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 3) {
        cancelCameraGlide();
        const c = getCentroid(e.touches);
        lastAvgX = c.x;
        lastAvgY = c.y;
        isThreeFingerPanning = true;
        if (controlsRef.current) {
          controlsRef.current.enabled = false;
        }
      } else if (isThreeFingerPanning && e.touches.length < 3) {
        endThreeFingerPan();
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 3 || !controlsRef.current) return;
      if (!isThreeFingerPanning) {
        const c = getCentroid(e.touches);
        lastAvgX = c.x;
        lastAvgY = c.y;
        isThreeFingerPanning = true;
        controlsRef.current.enabled = false;
        return;
      }

      e.preventDefault();
      const c = getCentroid(e.touches);
      const dx = c.x - lastAvgX;
      const dy = c.y - lastAvgY;
      lastAvgX = c.x;
      lastAvgY = c.y;

      if (!(camera instanceof THREE.PerspectiveCamera)) return;
      const target = controlsRef.current.target as THREE.Vector3;
      const distance = camera.position.distanceTo(target);
      const heightPx = Math.max(1, dom.clientHeight);
      const worldPerPx = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / heightPx;

      camera.updateMatrix();
      rightVec.setFromMatrixColumn(camera.matrix, 0);
      upVec.setFromMatrixColumn(camera.matrix, 1);

      panOffset
        .set(0, 0, 0)
        .addScaledVector(rightVec, -dx * worldPerPx)
        .addScaledVector(upVec, dy * worldPerPx);

      const nextTargetX = THREE.MathUtils.clamp(target.x + panOffset.x, -40, 40);
      const nextTargetY = THREE.MathUtils.clamp(target.y + panOffset.y, -25, 25);
      const nextTargetZ = THREE.MathUtils.clamp(target.z + panOffset.z, -40, 40);
      const appliedDx = nextTargetX - target.x;
      const appliedDy = nextTargetY - target.y;
      const appliedDz = nextTargetZ - target.z;

      target.set(nextTargetX, nextTargetY, nextTargetZ);
      camera.position.x += appliedDx;
      camera.position.y += appliedDy;
      camera.position.z += appliedDz;
      controlsRef.current.update();

      if (onCameraStateSync) {
        offsetVec.subVectors(camera.position, target);
        const currentTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        const refTan = Math.tan(THREE.MathUtils.degToRad(45) / 2);
        offsetVec.setLength(offsetVec.length() * (currentTan / refTan));
        const normPos = target.clone().add(offsetVec);
        onCameraStateSync({
          position: { x: normPos.x, y: normPos.y, z: normPos.z },
          target: { x: target.x, y: target.y, z: target.z },
        });
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 3) {
        endThreeFingerPan();
      }
    };

    dom.addEventListener('touchstart', handleTouchStart, { passive: true });
    dom.addEventListener('touchmove', handleTouchMove, { passive: false });
    dom.addEventListener('touchend', handleTouchEnd, { passive: true });
    dom.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      endThreeFingerPan();
      dom.removeEventListener('touchstart', handleTouchStart);
      dom.removeEventListener('touchmove', handleTouchMove);
      dom.removeEventListener('touchend', handleTouchEnd);
      dom.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [gl, camera, onCameraStateSync]);

  // Dolly-Zoom FOV compensation: changes perspective compression (wide <-> isometric)
  // while keeping the terrain's apparent size on screen constant.
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = Math.max(20, Math.min(55, cameraFov));
      const prevFov = prevFovRef.current;
      if (Math.abs(camera.fov - targetFov) > 0.01) {
        const target = controlsRef.current
          ? controlsRef.current.target
          : new THREE.Vector3(
              DEFAULT_CAMERA_STATE.target.x,
              DEFAULT_CAMERA_STATE.target.y,
              DEFAULT_CAMERA_STATE.target.z,
            );
        const offset = new THREE.Vector3().subVectors(camera.position, target);
        const oldDist = offset.length();
        if (oldDist > 0.001) {
          const oldTan = Math.tan(THREE.MathUtils.degToRad(prevFov) / 2);
          const newTan = Math.tan(THREE.MathUtils.degToRad(targetFov) / 2);
          const newDist = oldDist * (oldTan / newTan);
          offset.setLength(newDist);
          camera.position.copy(target).add(offset);
          if (fogRef.current) {
            const deltaDist = newDist - oldDist;
            fogRef.current.near = Math.max(10, fogRef.current.near + deltaDist);
            fogRef.current.far = Math.max(50, fogRef.current.far + deltaDist);
          }
        }
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
        controlsRef.current?.update();
        prevFovRef.current = targetFov;
      }
    }
  }, [camera, cameraFov]);
  
  const [coverTexture, setCoverTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (coverUrl) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        coverUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          setCoverTexture(tex);
        },
        undefined,
        (err) => {
          console.error("Failed to load cover texture for background:", err);
        }
      );
    } else {
      setCoverTexture(null);
    }
  }, [coverUrl]);

  useEffect(() => {
    // Restore on mount, falling back to the factory camera captured from the tuned Electron profile.
    const saved = localStorage.getItem(CAMERA_STATE_STORAGE_KEY);
    let cameraState = DEFAULT_CAMERA_STATE;
    if (saved) {
      try {
        cameraState = normalizeCameraState(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to restore camera state", e);
      }
    }
    camera.position.set(cameraState.position.x, cameraState.position.y, cameraState.position.z);
    // Use a timeout to ensure controls are fully initialized before applying target
    setTimeout(() => {
      if (controlsRef.current) {
        controlsRef.current.target.set(cameraState.target.x, cameraState.target.y, cameraState.target.z);
        controlsRef.current.update();
      }
    }, 0);

    const saveNormalizedCamera = () => {
      if (controlsRef.current && camera instanceof THREE.PerspectiveCamera) {
        const target = controlsRef.current.target;
        const offset = new THREE.Vector3().subVectors(camera.position, target);
        const currentTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        const refTan = Math.tan(THREE.MathUtils.degToRad(45) / 2);
        offset.setLength(offset.length() * (currentTan / refTan));
        const normalizedPos = new THREE.Vector3().copy(target).add(offset);
        localStorage.setItem(CAMERA_STATE_STORAGE_KEY, JSON.stringify({
          position: { x: normalizedPos.x, y: normalizedPos.y, z: normalizedPos.z },
          target: { x: target.x, y: target.y, z: target.z }
        }));
      }
    };

    const saveState = () => {
      saveNormalizedCamera();
    };

    window.addEventListener('beforeunload', saveState);

    return () => {
      saveState();
      window.removeEventListener('beforeunload', saveState);
    };
  }, [camera]);

  // Save camera when exiting edit mode
  useEffect(() => {
    if (!isPerspectiveEditMode && controlsRef.current && camera instanceof THREE.PerspectiveCamera) {
      const target = controlsRef.current.target;
      const offset = new THREE.Vector3().subVectors(camera.position, target);
      const currentTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const refTan = Math.tan(THREE.MathUtils.degToRad(45) / 2);
      offset.setLength(offset.length() * (currentTan / refTan));
      const normalizedPos = new THREE.Vector3().copy(target).add(offset);
      localStorage.setItem(CAMERA_STATE_STORAGE_KEY, JSON.stringify({
        position: { x: normalizedPos.x, y: normalizedPos.y, z: normalizedPos.z },
        target: { x: target.x, y: target.y, z: target.z }
      }));
    }
  }, [isPerspectiveEditMode, camera]);

  // Handle reset camera trigger
  useEffect(() => {
    if (resetCameraTrigger > 0 && controlsRef.current) {
      controlsRef.current.target.set(DEFAULT_CAMERA_STATE.target.x, DEFAULT_CAMERA_STATE.target.y, DEFAULT_CAMERA_STATE.target.z);
      camera.position.set(DEFAULT_CAMERA_STATE.position.x, DEFAULT_CAMERA_STATE.position.y, DEFAULT_CAMERA_STATE.position.z);
      if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - 45) > 0.01) {
        const target = controlsRef.current.target;
        const offset = new THREE.Vector3().subVectors(camera.position, target);
        const refTan = Math.tan(THREE.MathUtils.degToRad(45) / 2);
        const curTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        offset.setLength(offset.length() * (refTan / curTan));
        camera.position.copy(target).add(offset);
      }
      controlsRef.current.update();
      localStorage.removeItem(CAMERA_STATE_STORAGE_KEY);
    }
  }, [resetCameraTrigger, camera]);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    const tempMatrix = new THREE.Matrix4();
    const offset = (gridSize * spacing) / 2;

    let i = 0;
    for (let x = 0; x < gridSize; x++) {
      for (let z = 0; z < gridSize; z++) {
        const px = x * spacing - offset;
        const pz = z * spacing - offset;
        tempMatrix.makeTranslation(px, 0.5, pz);
        meshRef.current.setMatrixAt(i, tempMatrix);
        i++;
      }
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [gridSize, spacing]);

  // Ripples logic
  // We keep a ring buffer of 10 ripples
  const ripplesRef = useRef(new Array(10).fill(null).map(() => ({
    pos: new THREE.Vector2(),
    time: -100,
    strength: 0,
    isActive: 0
  })));
  const rippleIndex = useRef(0);

  const addRipple = (x: number, y: number, strength: number, isWhite: boolean = false) => {
    const idx = rippleIndex.current;
    ripplesRef.current[idx] = {
      pos: new THREE.Vector2(x, y),
      time: clock.getElapsedTime(),
      strength,
      isActive: 1,
      rippleType: isWhite ? 1 : 0
    } as any;
    rippleIndex.current = (idx + 1) % 10;
  };

  const fogRef = useRef<THREE.Fog>(null);
  
  // Meteors logic
  const MAX_METEORS = 20;
  const meteorMeshRef = useRef<THREE.InstancedMesh>(null);
  const meteorMatRef = useRef<THREE.MeshBasicMaterial>(null);
  
  // Particles for meteor trails
  const MAX_PARTICLES = 200;
  const particleMeshRef = useRef<THREE.InstancedMesh>(null);
  const particleMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const particlesRef = useRef(new Array(MAX_PARTICLES).fill(null).map(() => ({
    active: false,
    x: 0, y: -1000, z: 0,
    vx: 0, vy: 0, vz: 0,
    life: 0, maxLife: 1, scale: 1
  })));
  const particleIndex = useRef(0);
  const spawnParticle = (x: number, y: number, z: number, speedMultiplier: number) => {
     const idx = particleIndex.current;
     const p = particlesRef.current[idx];
     p.active = true;
     p.x = x + (Math.random() - 0.5) * 1.5;
     p.y = y + (Math.random() - 0.5) * 1.5;
     p.z = z + (Math.random() - 0.5) * 1.5;
     p.vx = (Math.random() - 0.5) * 2.0;
     p.vy = Math.random() * 2.0 + speedMultiplier * 10.0;
     p.vz = (Math.random() - 0.5) * 2.0;
     p.life = 0;
     p.maxLife = 0.5 + Math.random() * 0.5;
     p.scale = Math.random() * 0.6 + 0.2;
     particleIndex.current = (idx + 1) % MAX_PARTICLES;
  };
  
  const dummyMatrix = useMemo(() => new THREE.Matrix4(), []);
  const dummyPosition = useMemo(() => new THREE.Vector3(), []);
  const dummyRotation = useMemo(() => new THREE.Quaternion(), []);
  const dummyScale = useMemo(() => new THREE.Vector3(), []);
  const floatingBlockRotation = useMemo(() => new THREE.Quaternion(), []);
  const floatingBlockEuler = useMemo(() => new THREE.Euler(), []);
  const floatingBlocks = useMemo(() => {
    const count = floatingBlockCount;
    return Array.from({ length: count }, (_, index) => {
      const ring = index / count;
      const angle = ring * Math.PI * 2 * 5.0 + Math.sin(index * 12.9898) * 0.7;
      const radius = 14 + ((index * 37) % 62);
      const height = 6 + ((index * 17) % 19);
      return {
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        y: height,
        baseScale: 0.75 + ((index * 11) % 9) * 0.05,
        phase: index * 0.73,
        rotationSpeed: 0.18 + ((index * 7) % 10) * 0.035,
      };
    });
  }, [floatingBlockCount]);
  
  const meteorsRef = useRef(new Array(MAX_METEORS).fill(null).map(() => ({
    active: false,
    x: 0,
    y: -1000,
    z: 0,
    speed: 0,
    strength: 0,
  })));
  const meteorIndex = useRef(0);
  const lastMeteorSpawnTime = useRef(-Infinity);

  const addMeteor = (strength: number) => {
     const now = clock.getElapsedTime();
     const cooldownSeconds = engine.meteorTrigger.cooldown / 60;
     if (now - lastMeteorSpawnTime.current < cooldownSeconds) return;
     lastMeteorSpawnTime.current = now;

     const idx = meteorIndex.current;
     const angle = Math.random() * Math.PI * 2;
     const dist = Math.random() * 25;
     
     const m = meteorsRef.current[idx];
     m.active = true;
     m.x = Math.cos(angle) * dist;
     m.z = Math.sin(angle) * dist;
     m.y = 30 + Math.random() * 10;
     m.speed = 1.0 + Math.random() * 0.5 + (strength * 1.5);
     m.strength = strength;
     
     meteorIndex.current = (idx + 1) % MAX_METEORS;
  };
  
  // Wire up audio engine beat detection
  useEffect(() => {
    engine.onFreqTrigger = (strength, mode, action) => {
       if (action === 'Meteor') {
          addMeteor(strength);
       } else if (action === 'Snare') {
          const angle = Math.random() * Math.PI * 2;
          const dist = 10 + Math.random() * 35; // Wider distribution
          const rx = Math.cos(angle) * dist;
          const rz = Math.sin(angle) * dist;
          // Snare produces a sharp white ripple
          addRipple(rx, rz, Math.min(strength * 3.0, 3.0), true);
       } else {
          // Pulse (Kick)
          const angle = Math.random() * Math.PI * 2;
          if (mode === 'Kick') {
             const dist = Math.random() * 20; // Kick is closer to center
             const rx = Math.cos(angle) * dist;
             const rz = Math.sin(angle) * dist;
             // Kick produces a colored wave, limit max strength to avoid massive glitches
             addRipple(rx, rz, Math.min(strength * 2.0, 3.0), false);
          } 
          else {
             const dist = 10 + Math.random() * 25; 
             const rx = Math.cos(angle) * dist;
             const rz = Math.sin(angle) * dist;
             addRipple(rx, rz, Math.min(strength * 3.0, 3.0), false);
          }
       }
    };
  }, [themeColors]);

  useFrame((state, delta) => {
    if (visualPlatterRef.current) {
      platterRotationRef.current += rotationSpeed * delta;
      visualPlatterRef.current.rotation.y = platterRotationRef.current;
    }

    if (!materialRef.current) return;
    const mat = materialRef.current;
    const data = engine.getAudioData();
    const t = themeColors;
    const eqBands = groundEqSettings.bands;
    const enabledBands = groundEqSettings.enabledBands ?? new Array(8).fill(true);
    const motionSpeed = Math.max(0, Math.min(100, groundEqSettings.motionSpeed ?? DEFAULT_GROUND_MOTION_SPEED));
    const amplitude = Math.max(0, Math.min(100, groundEqSettings.amplitude ?? 50));
    const responseRate = THREE.MathUtils.lerp(2.2, 60, motionSpeed / 100);
    const responseBlend = clampAnimationBlend(1 - Math.exp(-responseRate * delta));
    const kickLowBands = deriveKickFollowLowBands({
      kickEnvelope: data.kickEnvelope,
      subBassEnergy: data.subBass,
      bassEnergy: data.bass,
      bands: eqBands,
      enabledBands,
    });
    const targetEqSubBass = kickLowBands.subBass;
    const targetEqBass = kickLowBands.bass;
    const targetEqLowMid = enabledBands[2] ? applyGroundEqBandValue(data.lowMid, eqBands, 'lowMid') : 0;
    const targetEqMid = enabledBands[3] ? applyGroundEqBandValue(data.mid, eqBands, 'mid') : 0;
    const targetEqHighMid = enabledBands[4] ? applyGroundEqBandValue(data.highMid, eqBands, 'highMid') : 0;
    const targetEqPresence = enabledBands[5] ? applyGroundEqBandValue(data.presence, eqBands, 'presence') : 0;
    const targetEqBrilliance = enabledBands[6] ? applyGroundEqBandValue(data.brilliance, eqBands, 'brilliance') : 0;
    const targetEqAir = enabledBands[7] ? applyGroundEqBandValue(data.air, eqBands, 'air') : 0;
    const smoothed = smoothedGroundAudioRef.current;
    smoothed.subBass = THREE.MathUtils.lerp(smoothed.subBass, targetEqSubBass, responseBlend);
    smoothed.bass = THREE.MathUtils.lerp(smoothed.bass, targetEqBass, responseBlend);
    smoothed.lowMid = THREE.MathUtils.lerp(smoothed.lowMid, targetEqLowMid, responseBlend);
    smoothed.mid = THREE.MathUtils.lerp(smoothed.mid, targetEqMid, responseBlend);
    smoothed.highMid = THREE.MathUtils.lerp(smoothed.highMid, targetEqHighMid, responseBlend);
    smoothed.presence = THREE.MathUtils.lerp(smoothed.presence, targetEqPresence, responseBlend);
    smoothed.brilliance = THREE.MathUtils.lerp(smoothed.brilliance, targetEqBrilliance, responseBlend);
    smoothed.air = THREE.MathUtils.lerp(smoothed.air, targetEqAir, responseBlend);
    const eqSubBass = smoothed.subBass;
    const eqBass = smoothed.bass;
    const eqLowMid = smoothed.lowMid;
    const eqMid = smoothed.mid;
    const eqHighMid = smoothed.highMid;
    const eqPresence = smoothed.presence;
    const eqBrilliance = smoothed.brilliance;
    const eqAir = smoothed.air;
    const eqAverage = eqBands.reduce((sum, value) => sum + value, 0) / Math.max(1, eqBands.length);
    const eqEnergy = Math.max(0, Math.min(1, data.energy * (0.25 + (eqAverage / 50) * 0.75)));

    // Smoothly transition colors
    const lerpSpeed = clampAnimationBlend(3.0 * delta);
    mat.uBaseColor1.lerp(t.uBaseColor1, lerpSpeed);
    mat.uBaseColor2.lerp(t.uBaseColor2, lerpSpeed);
    mat.uFogColor.lerp(t.uFogColor, lerpSpeed);
    mat.uCoolCore.lerp(t.uCoolCore, lerpSpeed);
    mat.uCoolEdge.lerp(t.uCoolEdge, lerpSpeed);
    mat.uWarmCore.lerp(t.uWarmCore, lerpSpeed);
    mat.uWarmEdge.lerp(t.uWarmEdge, lerpSpeed);
    mat.uRippleColor.lerp(t.uRippleColor, lerpSpeed);
    mat.uGlowIntensity = THREE.MathUtils.lerp(mat.uGlowIntensity, t.uGlowIntensity, lerpSpeed);
    mat.uDispersion = THREE.MathUtils.lerp(mat.uDispersion ?? 0, opticalDispersion, lerpSpeed);
    mat.uDispersionZone = THREE.MathUtils.lerp(mat.uDispersionZone ?? 0.22, opticalDispersionZone, lerpSpeed);
    mat.uTopBlurZone = THREE.MathUtils.lerp(mat.uTopBlurZone ?? 0.36, opticalTopZone, lerpSpeed);
    mat.uBottomBlurZone = THREE.MathUtils.lerp(mat.uBottomBlurZone ?? 0.30, opticalBottomZone, lerpSpeed);

    if (fogRef.current) {
        fogRef.current.color.lerp(t.uBaseColor1, lerpSpeed);
    }

    mat.uTime = state.clock.getElapsedTime();
    
    let amplitudeMultiplier = 1.0;
    if (amplitude <= 50) {
        amplitudeMultiplier = amplitude / 50.0;
    } else {
        const t = (amplitude - 50) / 50.0;
        amplitudeMultiplier = 1.0 + Math.pow(t, 2) * 14.0; // Up to 15x multiplier
    }

    mat.uMid = eqMid;
    mat.uTreble = data.treble;
    mat.uEnergy = eqEnergy;
    mat.uAmplitude = amplitudeMultiplier;
    
    mat.uSubBass = eqSubBass;
    mat.uBass = eqBass;
    
    mat.uLowMid = eqLowMid;
    mat.uHighMid = eqHighMid;
    mat.uPresence = eqPresence;
    mat.uBrilliance = eqBrilliance;
    mat.uAir = eqAir;

    mat.uWarmth = Math.max(0, Math.min(1, (eqSubBass + eqBass + eqLowMid + eqMid) / Math.max(0.001, eqSubBass + eqBass + eqLowMid + eqMid + eqPresence + eqBrilliance + eqAir)));
    mat.uBrightness = Math.max(0, Math.min(1, (eqPresence + eqBrilliance + eqAir) / Math.max(0.001, eqSubBass + eqBass + eqLowMid + eqMid + eqPresence + eqBrilliance + eqAir)));
    mat.uSharpness = data.sharpness;
    mat.uSmoothness = data.smoothness;
    mat.uDensity = data.density;
    mat.uSpectralCentroid = data.spectralCentroid;
    
    // Pass ripples
    mat.uRipples = ripplesRef.current;

    if (floatingBlockMeshRef.current) {
      const enabledScale = floatingBlocksEnabled ? 1 : 0;
      const intensity = floatingBlockIntensity / 100;
      const rawPulse = Math.max(0, Math.min(1, data.kickEnvelope));
      const speedRate = THREE.MathUtils.lerp(3.0, 36.0, floatingBlockSpeed / 100);
      const pulseBlend = clampAnimationBlend(1 - Math.exp(-speedRate * delta));
      floatingBlockPulseRef.current = THREE.MathUtils.lerp(floatingBlockPulseRef.current, rawPulse, pulseBlend);
      const pulse = floatingBlockPulseRef.current;
      const minVisualScale = THREE.MathUtils.lerp(0.12, 0.75, floatingBlockMinSize / 100);
      const maxVisualScale = Math.max(minVisualScale + 0.05, THREE.MathUtils.lerp(0.45, 3.2, floatingBlockMaxSize / 100));
      const sizeMix = Math.max(0, Math.min(1, pulse * (0.5 + intensity * 1.7)));
      const pulseScale = THREE.MathUtils.lerp(minVisualScale, maxVisualScale, sizeMix);

      if (floatingBlockMatRef.current) {
        const blockMat = floatingBlockMatRef.current;
        blockMat.uTime = state.clock.getElapsedTime();
        blockMat.uPulse = sizeMix;
        
        blockMat.uBaseColor1.lerp(t.uBaseColor1, lerpSpeed);
        blockMat.uBaseColor2.lerp(t.uBaseColor2, lerpSpeed);
        blockMat.uFogColor.lerp(t.uFogColor, lerpSpeed);
        blockMat.uCoolCore.lerp(t.uCoolCore, lerpSpeed);
        blockMat.uCoolEdge.lerp(t.uCoolEdge, lerpSpeed);
        blockMat.uWarmCore.lerp(t.uWarmCore, lerpSpeed);
        blockMat.uWarmEdge.lerp(t.uWarmEdge, lerpSpeed);
        blockMat.uRippleColor.lerp(t.uRippleColor, lerpSpeed);
        blockMat.uGlowIntensity = THREE.MathUtils.lerp(blockMat.uGlowIntensity, t.uGlowIntensity, lerpSpeed);
        
        blockMat.uWarmth = mat.uWarmth;
        blockMat.uBrightness = mat.uBrightness;
        blockMat.uSharpness = mat.uSharpness;
        blockMat.uPresence = mat.uPresence;
        blockMat.uBrilliance = mat.uBrilliance;
        blockMat.uAir = mat.uAir;
        
        blockMat.transparent = true;
      }

      for (let i = 0; i < floatingBlocks.length; i++) {
        const block = floatingBlocks[i];
        const bob = Math.sin(mat.uTime * (0.55 + block.rotationSpeed) + block.phase) * 0.45;
        dummyPosition.set(block.x, block.y + bob + pulse * intensity * 1.4, block.z);
        floatingBlockEuler.set(
          mat.uTime * block.rotationSpeed + block.phase,
          mat.uTime * block.rotationSpeed * 0.7 + block.phase,
          mat.uTime * block.rotationSpeed * 0.45,
        );
        floatingBlockRotation.setFromEuler(floatingBlockEuler);
        const scale = block.baseScale * pulseScale * enabledScale;
        dummyScale.set(scale, scale, scale);
        dummyMatrix.compose(dummyPosition, floatingBlockRotation, dummyScale);
        floatingBlockMeshRef.current.setMatrixAt(i, dummyMatrix);
      }
      floatingBlockMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    // Update meteors
    if (meteorMeshRef.current) {
        
        if (meteorMatRef.current) {
            const sceneLum = t.uFogColor.r * 0.299 + t.uFogColor.g * 0.587 + t.uFogColor.b * 0.114;
            const mColor = sceneLum > 0.5 ? new THREE.Color('#14181f') : new THREE.Color('#ffffff');
            meteorMatRef.current.color.lerp(mColor, lerpSpeed);
        }

        for (let i = 0; i < MAX_METEORS; i++) {
            const m = meteorsRef.current[i];
            if (!m.active) {
                dummyPosition.set(0, -1000, 0);
                dummyScale.set(0, 0, 0);
                dummyMatrix.compose(dummyPosition, dummyRotation, dummyScale);
                meteorMeshRef.current.setMatrixAt(i, dummyMatrix);
            } else {
                m.y -= m.speed * 60 * delta; // falling translation (faster)
                if (m.y <= 0) {
                    m.active = false;
                    addRipple(m.x, m.z, Math.min(m.strength * 1.0, 1.2), true); // miniature white wave impact
                    // Impact particles
                    for (let pIndex = 0; pIndex < 10; pIndex++) spawnParticle(m.x, 0.5, m.z, m.speed * 1.5);
                }
                dummyPosition.set(m.x, Math.max(0, m.y), m.z);
                dummyScale.set(1.5, 1.5, 1.5);
                dummyMatrix.compose(dummyPosition, dummyRotation, dummyScale);
                meteorMeshRef.current.setMatrixAt(i, dummyMatrix);
                
                if (m.y > 0 && Math.random() > 0.3) {
                   spawnParticle(m.x, m.y, m.z, m.speed * 0.2); // trail
                }
            }
        }
        meteorMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    
    // Update particles
    if (particleMeshRef.current) {
        if (particleMatRef.current) particleMatRef.current.color.copy(meteorMatRef.current ? meteorMatRef.current.color : new THREE.Color(0xffffff));
        
        for (let i = 0; i < MAX_PARTICLES; i++) {
           const p = particlesRef.current[i];
           if (!p.active) {
                dummyPosition.set(0, -1000, 0);
                dummyScale.set(0, 0, 0);
                dummyMatrix.compose(dummyPosition, dummyRotation, dummyScale);
                particleMeshRef.current.setMatrixAt(i, dummyMatrix);
           } else {
                p.life += delta;
                if (p.life >= p.maxLife) {
                    p.active = false;
                    dummyScale.set(0, 0, 0);
                } else {
                    p.x += p.vx * delta * 10;
                    p.y += p.vy * delta * 10;
                    p.z += p.vz * delta * 10;
                    const s = p.scale * (1.0 - (p.life / p.maxLife));
                    dummyPosition.set(p.x, p.y, p.z);
                    dummyScale.set(s, s, s);
                }
                dummyMatrix.compose(dummyPosition, dummyRotation, dummyScale);
                particleMeshRef.current.setMatrixAt(i, dummyMatrix);
           }
        }
        if (particleMeshRef.current) {
          particleMeshRef.current.instanceMatrix.needsUpdate = true;
        }

        if (coverMatRef.current && coverTexture) {
          coverMatRef.current.uPulse = data.bass * 0.4 + data.subBass * 0.2;
          coverMatRef.current.uTime = state.clock.elapsedTime;
        }
    }
  });

  // Interaction
  const [pressTime, setPressTime] = useState(0);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return; // Only left click
    setPressTime(performance.now());
  };

  function toPlatterLocalPoint(point: THREE.Vector3) {
    if (!visualPlatterRef.current) return localPointRef.current.copy(point);
    return visualPlatterRef.current.worldToLocal(localPointRef.current.copy(point));
  }

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    const duration = performance.now() - pressTime;
    // Short click gets a very small strength (~0.2 - 0.4)
    // Long press (1s+) scales up to the max strength of 3.0
    const strength = Math.min(0.2 + (duration / 1000) * 2.8, 3.0);
    
    const localPoint = toPlatterLocalPoint(e.point);
    
    addRipple(localPoint.x, localPoint.z, strength);
  };

  const t = themeColors;

  return (
    <>
      <fog ref={fogRef} attach="fog" args={[`#${t.uBaseColor1.getHexString()}`, 30, 95]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 20, 10]} intensity={1} />
      
      <OrbitControls 
        ref={controlsRef}
        makeDefault 
        enablePan={!!isPerspectiveEditMode}
        enableRotate
        onStart={cancelCameraGlide}
        onChange={() => {
          if (isApplyingExternalCameraRef.current || !onCameraStateSync || !controlsRef.current) return;
          if (!(camera instanceof THREE.PerspectiveCamera)) return;
          const target = controlsRef.current.target;
          const offset = new THREE.Vector3().subVectors(camera.position, target);
          const currentTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
          const refTan = Math.tan(THREE.MathUtils.degToRad(45) / 2);
          offset.setLength(offset.length() * (currentTan / refTan));
          const normPos = new THREE.Vector3().copy(target).add(offset);
          onCameraStateSync({
            position: { x: normPos.x, y: normPos.y, z: normPos.z },
            target: { x: target.x, y: target.y, z: target.z },
          });
        }}
        touches={{
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_ROTATE,
        }}
        minDistance={5}
        maxDistance={320}
        maxPolarAngle={Math.PI / 2 - 0.1}
      />

      <group ref={visualPlatterRef}>
        <instancedMesh
          key={gridSize}
          ref={meshRef}
          args={[undefined, undefined, instanceCount]}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
        >
          <boxGeometry args={[boxWidth, 1, boxWidth]} />
          {/* @ts-ignore */}
          <mapShaderMaterial ref={materialRef} transparent={true} />
        </instancedMesh>

        {floatingBlocksEnabled && (
          <instancedMesh
            ref={floatingBlockMeshRef}
            args={[undefined as any, undefined as any, floatingBlocks.length]}
          >
            <boxGeometry args={[1, 1, 1]} />
            {/* @ts-ignore */}
            <floatingBlockShaderMaterial ref={floatingBlockMatRef} transparent={true} />
          </instancedMesh>
        )}
        
        <instancedMesh ref={meteorMeshRef} args={[undefined as any, undefined as any, MAX_METEORS]} frustumCulled={false}>
           <boxGeometry args={[0.4, 1.2, 0.4]} />
           <meshBasicMaterial ref={meteorMatRef} color="#ffffff" toneMapped={false} /> 
        </instancedMesh>

        <instancedMesh ref={particleMeshRef} args={[undefined as any, undefined as any, MAX_PARTICLES]} frustumCulled={false}>
           <boxGeometry args={[0.8, 0.8, 0.8]} />
           <meshBasicMaterial ref={particleMatRef} color="#ffffff" toneMapped={false} transparent={true} opacity={0.6} /> 
        </instancedMesh>
      </group>
      {coverTexture && (
        <group>
          {/* Ghostly Cover Layer */}
          <mesh position={COVER_SCREEN_POSITION} rotation={COVER_SCREEN_ROTATION}>
            <planeGeometry args={[140, 140]} />
            {/* @ts-ignore */}
            <coverShaderMaterial 
              ref={coverMatRef} 
              transparent 
              depthWrite={false} 
              uTexture={coverTexture}
              uThemeColor={new THREE.Color().copy(t.uWarmCore).lerp(t.uCoolCore, 0.5)}
              uFogColor={new THREE.Color(t.uFogColor)}
              uTextureSize={new THREE.Vector2(512.0, 512.0)}
              uTime={0}
            />
          </mesh>
        </group>
      )}

      {lyricsSettings?.style === 'spatial-wall' && lyricsText && (
        <SpatialLyrics3D 
          lrcText={lyricsText}
          lyricsSettings={lyricsSettings['spatial-wall']}
          accentHex={`#${t.uRippleColor.getHexString()}`}
          visible={lyricsVisible}
        />
      )}
    </>
  );
}
