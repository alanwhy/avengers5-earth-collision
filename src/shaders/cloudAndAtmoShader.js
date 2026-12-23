import * as THREE from 'three';
import { GLSL_NOISE_LIB, SUN_DIRECTION } from './planetShader.js';

/**
 * Cloud Layer Shader:
 * - Bright, crisp silver-white sunlit cyclone systems
 * - Vaporizes ahead of the crustal disintegration wave so no ghost cloud sphere remains after impact!
 */
export function createCloudMaterial({ variant = 0, radius = 100.85 }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uPlanetCenter: { value: new THREE.Vector3() },
      uOtherCenter: { value: new THREE.Vector3() },
      uRadius: { value: radius },
      uProgress: { value: 0 },
      uImpactBlast: { value: 0 },
      uVariant: { value: variant }
    },
    vertexShader: /* glsl */ `
      uniform vec3 uPlanetCenter;
      uniform vec3 uOtherCenter;
      uniform float uProgress;
      uniform float uImpactBlast;

      varying vec3 vUnitLocal;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFacing;
      varying float vBowPileup;

      void main() {
        vec3 unitLocal = normalize(position);
        vUnitLocal = unitLocal;

        vec4 worldPos4 = modelMatrix * vec4(position, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * unitLocal);

        vec3 toOtherVec = uOtherCenter - uPlanetCenter;
        vec3 toOther = length(toOtherVec) > 0.001 ? normalize(toOtherVec) : vec3(1.0, 0.0, 0.0);
        float facing = dot(worldNormal, toOther);
        vFacing = facing;

        vec3 displaced = worldPos4.xyz;

        vec3 midPoint = 0.5 * (uPlanetCenter + uOtherCenter);
        float overstep = dot(displaced - midPoint, toOther);
        float bow = 0.0;
        if (overstep > -0.9 && uImpactBlast < 0.25) {
          float crush = smoothstep(-0.9, 5.0, overstep) * (1.0 - smoothstep(0.08, 0.25, uImpactBlast));
          displaced -= toOther * max(0.0, overstep + 0.12) * crush;
          vec3 radial = normalize(worldNormal - toOther * facing + vec3(1e-5));
          displaced += radial * crush * 4.8;
          bow = crush;
        }

        vBowPileup = bow;
        vWorldPos = displaced;
        vWorldNormal = worldNormal;
        gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_LIB}

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uProgress;
      uniform float uImpactBlast;
      uniform float uVariant;

      varying vec3 vUnitLocal;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFacing;
      varying float vBowPileup;

      void main() {
        // Complete cloud erasure once shockwave sweeps across the globe (uImpactBlast >= 0.62)
        if (uImpactBlast >= 0.62) discard;

        vec3 p = vUnitLocal;
        float drift = uTime * (uVariant < 0.5 ? 0.010 : -0.012);

        vec3 q = vec3(
          fbm(p * 3.1 + vec3(drift, 0.0, 0.0)),
          fbm(p * 3.1 + vec3(5.2, drift * 0.7, 1.3)),
          fbm(p * 3.1 + vec3(1.7, 9.2, -drift))
        );
        float rawCloud = fbm(p * 6.2 + q * 1.45 + vec3(drift * 1.6, 0.0, 0.0));
        float fineWisps = fbm(p * 20.0 + q * 2.0 - vec3(0.0, drift * 1.8, 0.0));

        float density = smoothstep(0.0, 0.52, rawCloud * 0.74 + fineWisps * 0.36);

        // Clouds vaporize ahead of the crustal disintegration front!
        float angleFromImpact = acos(clamp(vFacing, -1.0, 1.0));
        float preContactBlast = smoothstep(0.84, 1.0, uProgress) * 0.36;
        float shockAngle = max(preContactBlast, uImpactBlast * 5.8);

        float vaporizedCore = smoothstep(shockAngle + 0.08, max(0.0, shockAngle - 0.16), angleFromImpact)
                            * smoothstep(0.84, 0.98, uProgress + uImpactBlast * 6.0);
        float bowWaveRing = exp(-pow((angleFromImpact - shockAngle) * 11.0, 2.0))
                          * smoothstep(0.82, 0.97, uProgress + uImpactBlast * 4.0);

        density = clamp(density * (1.0 - vaporizedCore * 0.98) + bowWaveRing * 0.78 + vBowPileup * 0.45, 0.0, 1.0);
        density *= (1.0 - smoothstep(0.48, 0.62, uImpactBlast));
        if (density < 0.015) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        float NdotL = dot(N, L);

        float sunDiffuse = smoothstep(-0.10, 0.80, NdotL);
        float selfShadow = 0.72 + 0.28 * smoothstep(0.1, 0.7, density);
        float sunset = smoothstep(-0.16, 0.05, NdotL) * (1.0 - smoothstep(0.03, 0.26, NdotL));

        vec3 cloudColor = vec3(0.86, 0.89, 0.94) * sunDiffuse * selfShadow
                        + vec3(0.58, 0.20, 0.08) * sunset * 0.62
                        + vec3(0.025, 0.036, 0.062); // Subtle night cloud visibility

        float magmaZone = smoothstep(0.42, 0.95, vFacing) * smoothstep(0.40, 0.98, uProgress);
        cloudColor += vec3(0.82, 0.20, 0.06) * magmaZone * (1.0 - density * 0.30);

        // Internal storm lightning flashes inside compressed cloud deck
        if (uProgress > 0.52 && uImpactBlast < 0.35) {
          float cell = snoise(p * 24.0 + vec3(floor(uTime * 14.0) * 3.7));
          float flashTrigger = smoothstep(0.83, 0.96, cell) * smoothstep(0.52, 0.95, uProgress) * smoothstep(0.25, 0.92, vFacing);
          cloudColor += vec3(1.25, 1.55, 2.2) * flashTrigger * density;
        }

        cloudColor += vec3(3.2, 1.45, 0.52) * (bowWaveRing + vBowPileup * 0.5) * smoothstep(0.84, 0.99, uProgress + uImpactBlast * 4.0);

        vec3 V = normalize(cameraPosition - vWorldPos);
        float viewFade = smoothstep(0.02, 0.22, abs(dot(N, V)));

        gl_FragColor = vec4(cloudColor, density * 0.80 * viewFade);
      }
    `
  });
}

/**
 * Physical Rayleigh Atmospheric Limb:
 * - Luminous sapphire blue horizon rim + subtle night airglow
 * - Strips away and vanishes completely as the planet disintegrates (`uImpactBlast > 0.58`)!
 */
export function createAtmosphereMaterial({
  variant = 0,
  planetRadius = 100,
  atmoRadius = 102.8
}) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: SUN_DIRECTION.clone() },
      uPlanetCenter: { value: new THREE.Vector3() },
      uOtherCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: planetRadius },
      uAtmoRadius: { value: atmoRadius },
      uProgress: { value: 0 },
      uImpactBlast: { value: 0 },
      uVariant: { value: variant }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uPlanetCenter;
      uniform vec3 uOtherCenter;
      uniform float uPlanetRadius;
      uniform float uAtmoRadius;
      uniform float uProgress;
      uniform float uImpactBlast;
      uniform float uVariant;

      varying vec3 vWorldPos;

      void main() {
        if (uImpactBlast >= 0.62) discard;

        vec3 ro = cameraPosition - uPlanetCenter;
        vec3 seg = vWorldPos - cameraPosition;
        float tMax = length(seg);
        vec3 rd = seg / max(tMax, 1e-4);

        float tClosest = clamp(-dot(ro, rd), 0.0, tMax);
        vec3 closestPt = ro + rd * tClosest;
        float distToCenter = length(closestPt);

        float thickness = uAtmoRadius - uPlanetRadius;
        float normAlt = (distToCenter - uPlanetRadius) / thickness;

        if (normAlt > 1.0) discard;

        vec3 sampleDir = normalize(closestPt + vec3(1e-5));
        vec3 toOther = normalize(uOtherCenter - uPlanetCenter);
        float facingOther = dot(sampleDir, toOther);

        // Strip atmosphere along with the shockwave front so no hollow blue ring lingers!
        float angleFromImpact = acos(clamp(facingOther, -1.0, 1.0));
        if (uImpactBlast > 0.02 && angleFromImpact < (uImpactBlast - 0.04) * 5.8) {
          discard;
        }

        float clampedAlt = max(normAlt, 0.0);
        float density = exp(-clampedAlt * 4.6) * smoothstep(1.0, 0.04, clampedAlt);
        float pathFactor = clamp(tMax / (uPlanetRadius * 0.72), 0.18, 1.2);
        density *= pathFactor * (1.0 - smoothstep(0.45, 0.62, uImpactBlast));

        vec3 L = normalize(uSunDir);
        float sunAlign = dot(sampleDir, L);

        // Clear sunlit sapphire rim + faint 10% night airglow outline
        float sunScatter = 0.10 + 0.90 * smoothstep(-0.20, 0.45, sunAlign);
        float sunsetBand = smoothstep(-0.22, 0.04, sunAlign) * (1.0 - smoothstep(0.02, 0.30, sunAlign));
        float forwardMie = pow(max(dot(rd, L), 0.0), 7.0) * 0.40 * smoothstep(-0.25, 0.25, sunAlign);

        float compressionHeat = smoothstep(0.58, 0.99, uProgress) * smoothstep(0.45, 0.96, facingOther);

        vec3 rayleighBlue = uVariant < 0.5
          ? vec3(0.22, 0.58, 1.15)
          : vec3(0.28, 0.52, 1.02);
        vec3 twilightRust = vec3(0.82, 0.24, 0.08);
        vec3 compressionAmber = vec3(2.1, 0.68, 0.22);

        vec3 finalGlow = rayleighBlue * (sunScatter * 0.78 + forwardMie)
                       + twilightRust * sunsetBand * 0.52
                       + compressionAmber * compressionHeat * 1.05;

        float shockGlow = exp(-pow((angleFromImpact - uImpactBlast * 5.2) * 10.0, 2.0)) * step(0.005, uImpactBlast);
        finalGlow += vec3(3.2, 1.8, 1.1) * shockGlow;

        finalGlow *= density;
        gl_FragColor = vec4(finalGlow, clamp(length(finalGlow), 0.0, 1.0));
      }
    `
  });
}
