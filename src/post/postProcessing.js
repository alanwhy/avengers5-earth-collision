import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Calibrated Display-Luminance Post-Processing Pipeline:
 * - ACES Filmic + Perceptual Gamma (0.82) mathematically locked so:
 *   - Deep space vacuum stays crisp #010204
 *   - Milky Way dust band, night earthshine, sapphire oceans & continents render bright, rich, and clear
 *   - Dual flashpoint & shockwave pulses at both Crust Impact (0.0) and Final Core Annihilation (0.50)!
 */
export function createPostPipeline(renderer, scene, camera) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  const renderTarget = new THREE.WebGLRenderTarget(width * pixelRatio, height * pixelRatio, {
    type: THREE.HalfFloatType,
    samples: 4
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.45,
    0.50,
    1.05
  );
  composer.addPass(bloomPass);

  const cinemaFinalShader = {
    uniforms: {
      tDiffuse: { value: null },
      uAspect: { value: width / height },
      uImpactCenterUV: { value: new THREE.Vector2(0.5, 0.5) },
      uShockRadius: { value: 0 },
      uShockStrength: { value: 0 },
      uImpactFlash: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uAspect;
      uniform vec2 uImpactCenterUV;
      uniform float uShockRadius;
      uniform float uShockStrength;
      uniform float uImpactFlash;

      varying vec2 vUv;

      vec3 acesFilm(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      void main() {
        vec2 uv = vUv;
        vec2 delta = uv - uImpactCenterUV;
        vec2 aspectDelta = vec2(delta.x * uAspect, delta.y);
        float dist = length(aspectDelta);
        vec2 dir = dist > 1e-4 ? (delta / dist) : vec2(0.0);

        float shockRing = exp(-pow((dist - uShockRadius) * 22.0, 2.0)) * uShockStrength;
        vec2 warpedUv = uv + dir * (shockRing * 0.022);

        vec2 caOffset = (warpedUv - 0.5) * (shockRing * 0.006);
        float r = texture2D(tDiffuse, clamp(warpedUv + caOffset, 0.001, 0.999)).r;
        float g = texture2D(tDiffuse, clamp(warpedUv, 0.001, 0.999)).g;
        float b = texture2D(tDiffuse, clamp(warpedUv - caOffset, 0.001, 0.999)).b;
        vec3 col = vec3(r, g, b);

        // Localized antimatter flashpoint at crustal contact & final core annihilation
        float radialFlash = exp(-dist * 2.4) * uImpactFlash;
        col += vec3(1.25, 0.98, 0.80) * radialFlash;

        // Calibrated 1.18 exposure + 0.80 perceptual curve: bright readable continents & Milky Way, velvet dark space
        vec3 mapped = acesFilm(col * 1.18);
        vec3 graded = pow(max(mapped, vec3(0.0)), vec3(0.80));

        vec2 edgeVec = vUv - 0.5;
        float vig = 1.0 - dot(edgeVec * vec2(0.82, 1.0), edgeVec * vec2(0.82, 1.0)) * 0.24;
        graded *= clamp(vig, 0.65, 1.0);

        gl_FragColor = vec4(clamp(graded, 0.0, 1.0), 1.0);
      }
    `
  };

  const finalPass = new ShaderPass(cinemaFinalShader);
  composer.addPass(finalPass);

  const projectedOrigin = new THREE.Vector3();

  function update({ progress, impactBlast }) {
    projectedOrigin.set(0, 0, 0).project(camera);
    const inFront = projectedOrigin.z < 1.0;

    // Shockwave 1 at initial contact (0.0) + Shockwave 2 at final core implosion/disappearance (0.48)!
    let activeRadius = 0;
    let activeStrength = 0;
    if (impactBlast > 0.48) {
      const coreWave = (impactBlast - 0.48) / 0.52;
      activeRadius = coreWave * 1.25;
      activeStrength = Math.max(0, 1.0 - coreWave * 1.1);
    } else if (impactBlast > 0.002) {
      activeRadius = impactBlast * 2.0;
      activeStrength = Math.max(0, 1.0 - impactBlast * 2.1);
    }

    if (inFront && activeStrength > 0.001) {
      finalPass.uniforms.uImpactCenterUV.value.set(
        projectedOrigin.x * 0.5 + 0.5,
        projectedOrigin.y * 0.5 + 0.5
      );
      finalPass.uniforms.uShockRadius.value = activeRadius;
      finalPass.uniforms.uShockStrength.value = activeStrength;
    } else {
      finalPass.uniforms.uShockStrength.value = 0;
    }

    const contactFlash = impactBlast > 0.001 && impactBlast < 0.35
      ? Math.exp(-impactBlast * 16.0) * 0.72
      : 0.0;
    const coreVanishFlash = impactBlast > 0.47 && impactBlast < 0.85
      ? Math.exp(-Math.abs(impactBlast - 0.52) * 18.0) * 0.95
      : 0.0;

    const totalFlash = contactFlash + coreVanishFlash;
    finalPass.uniforms.uImpactFlash.value = totalFlash;
    bloomPass.strength = 0.44 + Math.pow(progress, 3.0) * 0.16 + totalFlash * 0.55;
  }

  function handleResize(w, h) {
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
    finalPass.uniforms.uAspect.value = w / h;
  }

  function render() {
    composer.render();
  }

  return { composer, update, handleResize, render };
}
