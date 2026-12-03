import * as THREE from 'three';
import { DEFAULT_CAMERA_STATE, type CameraState } from './sceneDefaults';

export interface CameraParams {
  yaw: number;      // -180 to 180 degrees (horizontal orbit)
  pitch: number;    // 5 to 82 degrees (elevation angle from horizon)
  distance: number; // 15 to 220 (normalized at 45 deg FOV)
  targetX: number;  // -40 to 40
  targetY: number;  // -25 to 25
  targetZ: number;  // -40 to 40
}

export const DEFAULT_TUNED_CAMERA_PARAMS: CameraParams = {
  yaw: -6,
  pitch: 29,
  distance: 105.5,
  targetX: -0.5,
  targetY: -1,
  targetZ: 2,
};

export function cameraStateToParams(state: CameraState = DEFAULT_CAMERA_STATE): CameraParams {
  const offset = new THREE.Vector3(
    state.position.x - state.target.x,
    state.position.y - state.target.y,
    state.position.z - state.target.z,
  );
  const sph = new THREE.Spherical().setFromVector3(offset);
  const yawDeg = THREE.MathUtils.radToDeg(sph.theta);
  // Elevation angle above ground plane: 90° - phi
  const pitchDeg = 90 - THREE.MathUtils.radToDeg(sph.phi);

  return {
    yaw: Math.round(yawDeg * 2) / 2,
    pitch: Math.max(5, Math.min(82, Math.round(pitchDeg * 2) / 2)),
    distance: Math.max(15, Math.min(220, Math.round(sph.radius * 2) / 2)),
    targetX: Math.max(-40, Math.min(40, Math.round(state.target.x * 2) / 2)),
    targetY: Math.max(-25, Math.min(25, Math.round(state.target.y * 2) / 2)),
    targetZ: Math.max(-40, Math.min(40, Math.round(state.target.z * 2) / 2)),
  };
}

export function cameraParamsToState(params: CameraParams): CameraState {
  const phi = THREE.MathUtils.degToRad(90 - Math.max(5, Math.min(82, params.pitch)));
  const theta = THREE.MathUtils.degToRad(params.yaw);
  const radius = Math.max(15, Math.min(220, params.distance));

  const offset = new THREE.Vector3().setFromSphericalCoords(radius, phi, theta);
  return {
    position: {
      x: params.targetX + offset.x,
      y: params.targetY + offset.y,
      z: params.targetZ + offset.z,
    },
    target: {
      x: params.targetX,
      y: params.targetY,
      z: params.targetZ,
    },
  };
}
