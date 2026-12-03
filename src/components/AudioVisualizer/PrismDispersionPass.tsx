import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface PrismDispersionPassProps {
  enabled: boolean;
  dispersion: number;     // 0 - 1
  dispersionZone: number; // 0.05 - 0.85 (how much of the top/bottom blur zones receive RGB prism dispersion)
  topBlurZone: number;    // 0 - 0.9
  bottomBlurZone: number; // 0 - 0.9
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform float uDispersion;
  uniform float uDispersionZone;
  uniform float uTopBlurZone;
  uniform float uBottomBlurZone;

  varying vec2 vUv;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    vec4 base = texture2D(tDiffuse, vUv);
    vec3 color = base.rgb;
    float alpha = base.a;

    // Pure 1D horizontal linear band (一条水平线, ZERO ellipse) strictly synced with top/bottom blur zones.
    // uDispersionZone controls how quickly dispersion ramps up inside the blurred bands:
    // - Inside the sharp central focal band: strictly 0.
    // - Moving into either the upper or lower blur zone: ramps smoothly to 1.0 across the blurred terrain.
    float ramp = clamp(uDispersionZone, 0.05, 1.0);
    float topStart = 1.0 - uTopBlurZone;
    float topFull = 1.0 - uTopBlurZone * (1.0 - ramp);
    float topMask = uTopBlurZone > 0.001
      ? smoothstep(topStart, max(topStart + 0.01, topFull), vUv.y)
      : 0.0;

    float bottomStart = uBottomBlurZone;
    float bottomFull = uBottomBlurZone * (1.0 - ramp);
    float bottomMask = uBottomBlurZone > 0.001
      ? smoothstep(bottomStart, min(bottomStart - 0.01, bottomFull), vUv.y)
      : 0.0;

    float prismMask = clamp(max(topMask, bottomMask), 0.0, 1.0);

    if (uDispersion > 0.001 && prismMask > 0.001) {
      // Pure vertical linear dispersion perpendicular to the horizontal focal line (no radial/elliptical distortion)
      vec2 dir = vec2(0.0, topMask >= bottomMask ? 1.0 : -1.0);
      float strength = uDispersion * prismMask;
      vec2 shift = dir * uTexelSize * (10.0 * strength);

      // True balanced RGB channel separation (R / G / B equal weight -> zero purple/magenta tint!)
      vec4 rSample = texture2D(tDiffuse, vUv + shift);
      vec4 gSample = texture2D(tDiffuse, vUv);
      vec4 bSample = texture2D(tDiffuse, vUv - shift);

      vec3 dispersedRgb = vec3(
        rSample.r * rSample.a + color.r * (1.0 - rSample.a),
        gSample.g * gSample.a + color.g * (1.0 - gSample.a),
        bSample.b * bSample.a + color.b * (1.0 - bSample.a)
      );

      color = mix(color, dispersedRgb, clamp(strength * 1.15, 0.0, 1.0));
      float dispAlpha = max(rSample.a, bSample.a) * strength * 0.65;
      alpha = clamp(max(alpha, dispAlpha), 0.0, 1.0);
    }

    gl_FragColor = vec4(color, alpha);
  }
`;

export function PrismDispersionPass({
  enabled,
  dispersion,
  dispersionZone,
  topBlurZone,
  bottomBlurZone,
}: PrismDispersionPassProps) {
  const { gl, scene, camera, size } = useThree();
  const isActive = enabled && dispersion > 0.001;

  const renderTarget = useMemo(() => {
    return new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
  }, []);

  const postScene = useMemo(() => new THREE.Scene(), []);
  const postCamera = useMemo(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), []);

  const postMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: renderTarget.texture },
        uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uDispersion: { value: 0 },
        uDispersionZone: { value: 0.22 },
        uTopBlurZone: { value: 0.36 },
        uBottomBlurZone: { value: 0.30 },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
  }, [renderTarget]);

  useEffect(() => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial);
    postScene.add(quad);
    return () => {
      postScene.remove(quad);
      quad.geometry.dispose();
    };
  }, [postScene, postMaterial]);

  useEffect(() => {
    const dpr = Math.min(gl.getPixelRatio(), 2);
    const w = Math.max(1, Math.floor(size.width * dpr));
    const h = Math.max(1, Math.floor(size.height * dpr));
    renderTarget.setSize(w, h);
    postMaterial.uniforms.uTexelSize.value.set(1 / w, 1 / h);
  }, [gl, size.width, size.height, renderTarget, postMaterial]);

  useEffect(() => {
    return () => {
      renderTarget.dispose();
      postMaterial.dispose();
    };
  }, [renderTarget, postMaterial]);

  useFrame(() => {
    if (!isActive) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }

    postMaterial.uniforms.uDispersion.value = dispersion;
    postMaterial.uniforms.uDispersionZone.value = dispersionZone;
    postMaterial.uniforms.uTopBlurZone.value = topBlurZone;
    postMaterial.uniforms.uBottomBlurZone.value = bottomBlurZone;

    gl.setRenderTarget(renderTarget);
    gl.clear();
    gl.render(scene, camera);

    gl.setRenderTarget(null);
    gl.clear();
    gl.render(postScene, postCamera);
  }, 1);

  return null;
}
