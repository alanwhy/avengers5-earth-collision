import * as THREE from 'three';
import { GLSL_NOISE_LIB, SUN_DIRECTION } from '../shaders/planetShader.js';

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Rich Long-Exposure Astrophotography Cosmos & Total Planetary Annihilation Debris System:
 * 1. Visible Silver-Blue & Warm-Core Milky Way Band with Dark Interstellar Dust Lanes
 * 2. 24,000 Crisp Multi-Magnitude Stars + Distant Cratered Moon
 * 3. 3,200 3D Continental Rock Fragments: lift off during Roche approach, then blast radially
 *    across space into a drifting asteroid graveyard when both Earths shatter & vanish!
 * 4. 28,000 Pulverized Crust Ash, Vapor & Cooling Magma Ember Clouds lingering in the void
 * 5. 3D Volumetric Shock-Vapor Torus & Expanding Planetary Annihilation Shockwave Shells
 */
export function createIncursionVfx(scene, { planetRadius = 100 } = {}) {
  const root = new THREE.Group();
  scene.add(root);

  const rand = seededRandom(20261223);

  // =========================================================================
  // 1. ASTROPHOTOGRAPHY MILKY WAY & DEEP COSMIC DUST SKY
  // =========================================================================
  const skyGeo = new THREE.SphereGeometry(2800, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uImpactBlast: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_LIB}
      uniform float uImpactBlast;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);

        // Tilted Galactic Plane (~58 deg) passing diagonally behind the planets
        vec3 gal = normalize(vec3(
          d.x * 0.82 + d.y * 0.57,
          -d.x * 0.52 + d.y * 0.78 + d.z * 0.34,
          d.z * 0.94 - d.y * 0.20
        ));

        // Deep velvet cosmos base (rich dark midnight navy-black, not crushed dead black)
        vec3 col = vec3(0.004, 0.006, 0.012);

        float galacticPlane = exp(-pow(gal.y * 3.8, 2.0));
        float wideHalo      = exp(-pow(gal.y * 1.7, 2.0));
        float galacticCore  = exp(-pow(gal.y * 2.8, 2.0)) * exp(-pow((gal.x - 0.35) * 1.5, 2.0));

        float starClouds = fbm(gal * 4.2) * 0.5 + 0.5;
        float fineNebula = fbm(gal * 11.0 + vec3(3.4)) * 0.5 + 0.5;

        // Great-Rift dark dust lanes carving realistic structure through the Milky Way
        float darkDustRift = smoothstep(0.35, 0.68, ridgedFbm(gal * 7.2 + vec3(2.1)))
                           * exp(-pow(gal.y * 8.0, 2.0));

        vec3 outerArmTint = vec3(0.38, 0.52, 0.78);
        vec3 coreGoldTint = vec3(0.82, 0.68, 0.56);

        vec3 mwColor = outerArmTint * (galacticPlane * 0.085 + wideHalo * 0.024) * smoothstep(0.18, 0.85, starClouds)
                     + coreGoldTint * (galacticCore * 0.105) * (0.5 + 0.7 * fineNebula);

        mwColor *= (1.0 - darkDustRift * 0.78);
        col += mwColor;

        // Subtle warm remnant dust glow across the sky right after planetary detonation
        float blastAfterglow = smoothstep(0.05, 0.45, uImpactBlast) * (1.0 - smoothstep(0.55, 1.0, uImpactBlast));
        col += vec3(0.06, 0.025, 0.018) * blastAfterglow * exp(-abs(d.y) * 1.8);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  root.add(new THREE.Mesh(skyGeo, skyMat));

  // =========================================================================
  // 2. 24,000 CRISP MULTI-MAGNITUDE ASTROMETRIC STARS
  // =========================================================================
  const starCount = 24000;
  const starPos = new Float32Array(starCount * 3);
  const starColor = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);

  const stellarTemps = [
    new THREE.Color('#bfd4ff'),
    new THREE.Color('#f2f6ff'),
    new THREE.Color('#fff8ed'),
    new THREE.Color('#ffe5c2'),
    new THREE.Color('#ffd1a6')
  ];

  for (let i = 0; i < starCount; i++) {
    let x, y, z;
    if (i < starCount * 0.46) {
      const lon = rand() * Math.PI * 2;
      const lat = (rand() + rand() + rand() - 1.5) * 0.30;
      const gx = Math.cos(lat) * Math.cos(lon);
      const gy = Math.sin(lat);
      const gz = Math.cos(lat) * Math.sin(lon);
      x = gx * 0.82 - gy * 0.52;
      y = gx * 0.57 + gy * 0.78 - gz * 0.20;
      z = gy * 0.34 + gz * 0.94;
    } else {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      x = s * Math.cos(theta);
      y = u;
      z = s * Math.sin(theta);
    }

    const r = 1900 + rand() * 700;
    const len = Math.hypot(x, y, z) || 1;
    starPos[i * 3] = (x / len) * r;
    starPos[i * 3 + 1] = (y / len) * r;
    starPos[i * 3 + 2] = (z / len) * r;

    // Power-law magnitude calibrated so faint stars are clearly visible and bright stars sparkle crisply
    const magCurve = Math.pow(rand(), 3.8);
    const brightness = 0.12 + magCurve * 1.15;
    const tint = stellarTemps[Math.floor(Math.pow(rand(), 1.3) * stellarTemps.length)];

    starColor[i * 3] = tint.r * brightness;
    starColor[i * 3 + 1] = tint.g * brightness;
    starColor[i * 3 + 2] = tint.b * brightness;

    starSize[i] = 1.0 + magCurve * 2.3;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColor, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPixelRatio;
      varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float psf = exp(-d * d * 6.5);
        gl_FragColor = vec4(vColor * psf, psf);
      }
    `
  });
  root.add(new THREE.Points(starGeo, starMat));

  // =========================================================================
  // 3. DISTANT CRATERED MOON (SILENT WITNESS THAT SURVIVES IN ORBIT!)
  // =========================================================================
  const moonGeo = new THREE.SphereGeometry(26, 64, 64);
  const moonMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: SUN_DIRECTION.clone() }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vWorldNormal;
      void main() {
        vLocal = normalize(position);
        vWorldNormal = normalize(mat3(modelMatrix) * vLocal);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_LIB}
      uniform vec3 uSunDir;
      varying vec3 vLocal;
      varying vec3 vWorldNormal;
      void main() {
        float mare = smoothstep(-0.15, 0.35, fbm(vLocal * 2.8));
        float craters = ridgedFbm(vLocal * 18.0);
        vec3 regolith = mix(vec3(0.18, 0.178, 0.174), vec3(0.34, 0.335, 0.328), mare);
        regolith *= (0.82 + 0.32 * craters);

        float NdotL = max(dot(normalize(vWorldNormal), normalize(uSunDir)), 0.0);
        float lunarDiff = pow(NdotL, 0.78);
        vec3 nightEarthshine = vec3(0.015, 0.018, 0.024);
        gl_FragColor = vec4(regolith * (lunarDiff + nightEarthshine), 1.0);
      }
    `
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.position.set(-440, 138, -480);
  root.add(moonMesh);

  // =========================================================================
  // 4. 3,200 SHATTERED PLANETARY ROCK FRAGMENTS & ASTEROID GRAVEYARD
  // =========================================================================
  const baseRockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rockPosAttr = baseRockGeo.attributes.position;
  for (let i = 0; i < rockPosAttr.count; i++) {
    const vx = rockPosAttr.getX(i);
    const vy = rockPosAttr.getY(i);
    const vz = rockPosAttr.getZ(i);
    const hash = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const crag = 0.58 + frac * 0.68;
    rockPosAttr.setXYZ(i, vx * crag * 1.32, vy * crag * 0.68, vz * crag * 0.95);
  }
  baseRockGeo.computeVertexNormals();

  const boulderCount = 3200;
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseRockGeo.index;
  instGeo.attributes.position = baseRockGeo.attributes.position;
  instGeo.attributes.normal = baseRockGeo.attributes.normal;

  const params1 = new Float32Array(boulderCount * 4);
  const params2 = new Float32Array(boulderCount * 4);
  const blastVecAttr = new Float32Array(boulderCount * 4); // Full 3D spherical explosion vector + speed!

  for (let i = 0; i < boulderCount; i++) {
    const isHeroHorizon = i < 320;
    const side = isHeroHorizon ? -1.0 : (rand() < 0.5 ? -1.0 : 1.0);
    const phase = rand();
    const spread = isHeroHorizon ? (0.45 + rand() * 0.45) : Math.pow(rand(), 0.85);
    const theta = isHeroHorizon
      ? (0.50 + (rand() - 0.5) * 0.85)
      : (rand() * Math.PI * 2);

    const size = isHeroHorizon
      ? (0.14 + Math.pow(rand(), 3.0) * 0.85)
      : (0.20 + Math.pow(rand(), 2.8) * 2.2);

    params1[i * 4] = phase;
    params1[i * 4 + 1] = spread;
    params1[i * 4 + 2] = theta;
    params1[i * 4 + 3] = size;

    params2[i * 4] = side;
    params2[i * 4 + 1] = (rand() - 0.5) * 2.6;
    params2[i * 4 + 2] = i < 1400 ? 0.0 : 1.0; // 0 = pre-impact Roche stream, 1 = full-planet shatter chunk!
    params2[i * 4 + 3] = rand();

    // 3D omni-directional planetary shatter vector (concentrated slightly near equatorial collision ring)
    const u = (rand() * 2 - 1) * 0.88;
    const phi = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    blastVecAttr[i * 4] = s * Math.cos(phi);
    blastVecAttr[i * 4 + 1] = u;
    blastVecAttr[i * 4 + 2] = s * Math.sin(phi);
    blastVecAttr[i * 4 + 3] = 0.35 + Math.pow(rand(), 1.4) * 1.45; // Radial velocity multiplier
  }

  instGeo.setAttribute('aParams1', new THREE.InstancedBufferAttribute(params1, 4));
  instGeo.setAttribute('aParams2', new THREE.InstancedBufferAttribute(params2, 4));
  instGeo.setAttribute('aBlastVec', new THREE.InstancedBufferAttribute(blastVecAttr, 4));
  instGeo.instanceCount = boulderCount;

  const boulderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uCenter616: { value: new THREE.Vector3(-180, 0, 0) },
      uCenter10005: { value: new THREE.Vector3(180, 0, 0) },
      uRadius: { value: planetRadius },
      uProgress: { value: 0 },
      uImpactBlast: { value: 0 }
    },
    vertexShader: /* glsl */ `
      attribute vec4 aParams1;
      attribute vec4 aParams2;
      attribute vec4 aBlastVec;

      uniform float uTime;
      uniform vec3 uCenter616;
      uniform vec3 uCenter10005;
      uniform float uRadius;
      uniform float uProgress;
      uniform float uImpactBlast;

      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vHeat;
      varying float vLocalY;

      mat3 rotAxis(vec3 axis, float angle) {
        float s = sin(angle);
        float c = cos(angle);
        float oc = 1.0 - c;
        return mat3(
          oc * axis.x * axis.x + c,           oc * axis.x * axis.y - axis.z * s,  oc * axis.z * axis.x + axis.y * s,
          oc * axis.x * axis.y + axis.z * s,  oc * axis.y * axis.y + c,           oc * axis.y * axis.z - axis.x * s,
          oc * axis.z * axis.x - axis.y * s,  oc * axis.y * axis.z + axis.x * s,  oc * axis.z * axis.z + c
        );
      }

      void main() {
        float phase = aParams1.x;
        float spread = aParams1.y;
        float theta = aParams1.z;
        float rockScale = aParams1.w;

        float side = aParams2.x;
        float spin = aParams2.y;
        float isPlanetShatterChunk = aParams2.z;
        float heatSeed = aParams2.w;

        vec3 homeCenter = side < 0.0 ? uCenter616 : uCenter10005;
        vec3 awayDir = vec3(-side, 0.0, 0.0);

        vec3 worldCenter;
        float finalScale;
        float heatVal;

        if (isPlanetShatterChunk < 0.5) {
          // Pre-impact Roche tidal stream boulders: freeze loop and blast outward once uImpactBlast > 0!
          float activeFactor = smoothstep(0.30, 0.65, uProgress);
          float effectiveTime = uTime * (1.0 - step(0.01, uImpactBlast));
          float flowSpeed = 0.038 + 0.075 * uProgress;
          float t = uImpactBlast > 0.01 ? fract(phase + 0.45) : fract(phase + effectiveTime * flowSpeed);

          float coneAngle = spread * 0.78;
          float swirlTheta = theta + t * (0.35 + uProgress * 0.55) * side;
          vec3 yzCircle = vec3(0.0, sin(swirlTheta), cos(swirlTheta));
          vec3 surfaceNormal = normalize(awayDir * cos(coneAngle) + yzCircle * sin(coneAngle));
          vec3 surfaceOrigin = homeCenter + surfaceNormal * (uRadius * 1.002);

          float ringRadius = (6.0 + spread * 74.0) * (1.0 - 0.25 * uProgress);
          vec3 midRingTarget = vec3((heatSeed - 0.5) * 12.0, yzCircle.y * ringRadius, yzCircle.z * ringRadius);

          worldCenter = mix(surfaceOrigin, midRingTarget, pow(t, 1.45) * activeFactor);

          // Ballistic outward expansion after planetary annihilation!
          vec3 blastDir = normalize(aBlastVec.xyz + vec3(0.0, yzCircle.y, yzCircle.z) * 0.65);
          float blastDist = pow(uImpactBlast, 0.82) * 380.0 * aBlastVec.w;
          worldCenter += blastDir * blastDist;

          float lifeFade = uImpactBlast > 0.01 ? (1.0 - smoothstep(0.85, 1.0, uImpactBlast) * 0.35) : (smoothstep(0.02, 0.14, t) * smoothstep(1.0, 0.88, t));
          finalScale = rockScale * lifeFade * activeFactor;
          heatVal = (0.25 + 0.65 * uProgress + (1.0 - smoothstep(0.15, 0.88, uImpactBlast)) * 0.9) * step(0.32, heatSeed);
        } else {
          // Dedicated 1,800 Continental Shatter Chunks spawned directly from the disintegrating Earths!
          vec3 chunkDir = normalize(aBlastVec.xyz);
          // Match the angle-from-impact timing so chunks spawn right as that latitude of the planet shatters!
          float chunkFacing = dot(chunkDir, awayDir);
          float angleFromImpact = acos(clamp(chunkFacing, -1.0, 1.0));
          float spawnBlast = 0.06 + angleFromImpact / 6.4;

          float localAge = max(0.0, uImpactBlast - spawnBlast);
          float spawned = smoothstep(0.0, 0.06, localAge);

          vec3 startOnCrust = homeCenter + chunkDir * (uRadius * (0.55 + 0.45 * heatSeed));
          // Drift and blast outward across space leaving an asteroid field where both Earths vanished!
          vec3 velocityDir = normalize(chunkDir * 0.75 + vec3(side * 0.35, chunkDir.y * 0.4, chunkDir.z * 0.4));
          float travel = pow(localAge, 0.80) * 440.0 * aBlastVec.w;

          worldCenter = startOnCrust + velocityDir * travel;
          finalScale = rockScale * 1.45 * spawned;
          // Starts white-hot molten as it rips off the mantle, cools gradually into dark sunlit asteroid rubble
          heatVal = spawned * exp(-localAge * 2.4) * (0.6 + 0.8 * heatSeed);
        }

        vec3 rotAx = normalize(vec3(sin(phase * 19.1), cos(theta), sin(heatSeed * 11.3)));
        mat3 R = rotAxis(rotAx, uTime * spin + phase * 6.28);

        vLocalY = position.y;
        vec3 localVert = R * (position * finalScale);
        vNormal = normalize(R * normal);
        vWorldPos = worldCenter + localVert;
        vHeat = heatVal;

        gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vHeat;
      varying float vLocalY;

      void main() {
        vec3 N = normalize(vNormal);
        float sunDiff = max(dot(N, normalize(uSunDir)), 0.0);
        // Clearly visible sunlit asteroid basalt + subtle starlight fill
        vec3 basalt = vec3(0.14, 0.13, 0.125) * (0.08 + 1.15 * sunDiff);

        float moltenEdge = smoothstep(-0.2, 0.65, -vLocalY) * 0.7 + 0.3;
        vec3 ember = mix(vec3(0.85, 0.14, 0.02), vec3(3.2, 1.25, 0.28), clamp(moltenEdge * vHeat, 0.0, 1.0));
        vec3 col = basalt + ember * pow(clamp(moltenEdge * vHeat, 0.0, 1.25), 1.6);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const boulderMesh = new THREE.Mesh(instGeo, boulderMat);
  boulderMesh.frustumCulled = false;
  root.add(boulderMesh);

  // =========================================================================
  // 5. 28,000 VAPORIZED PLANET ASH, SILICATE DUST & COOLING EMBER PARTICLES
  // =========================================================================
  const ejectaCount = 28000;
  const ejectaSeed = new Float32Array(ejectaCount * 4);
  const ejectaVec = new Float32Array(ejectaCount * 4);
  const ejectaDummyPos = new Float32Array(ejectaCount * 3);

  for (let i = 0; i < ejectaCount; i++) {
    ejectaSeed[i * 4] = rand();
    ejectaSeed[i * 4 + 1] = Math.pow(rand(), 0.85);
    ejectaSeed[i * 4 + 2] = rand() * Math.PI * 2;
    ejectaSeed[i * 4 + 3] = rand() < 0.5 ? -1.0 : 1.0;

    const u = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    ejectaVec[i * 4] = s * Math.cos(phi);
    ejectaVec[i * 4 + 1] = u;
    ejectaVec[i * 4 + 2] = s * Math.sin(phi);
    ejectaVec[i * 4 + 3] = i < 12000 ? 0.0 : 1.0; // 0 = Roche stream, 1 = planetary vaporization cloud!
  }

  const ejectaGeo = new THREE.BufferGeometry();
  ejectaGeo.setAttribute('position', new THREE.BufferAttribute(ejectaDummyPos, 3));
  ejectaGeo.setAttribute('aSeed', new THREE.BufferAttribute(ejectaSeed, 4));
  ejectaGeo.setAttribute('aBlast', new THREE.BufferAttribute(ejectaVec, 4));

  const ejectaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uCenter616: { value: new THREE.Vector3(-180, 0, 0) },
      uCenter10005: { value: new THREE.Vector3(180, 0, 0) },
      uRadius: { value: planetRadius },
      uProgress: { value: 0 },
      uImpactBlast: { value: 0 }
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute vec4 aBlast;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec3 uSunDir;
      uniform vec3 uCenter616;
      uniform vec3 uCenter10005;
      uniform float uRadius;
      uniform float uProgress;
      uniform float uImpactBlast;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float phase = aSeed.x;
        float spread = aSeed.y;
        float theta = aSeed.z;
        float side = aSeed.w;

        vec3 blastDir = normalize(aBlast.xyz);
        float isVaporCloud = aBlast.w;

        vec3 home = side < 0.0 ? uCenter616 : uCenter10005;
        vec3 away = vec3(-side, 0.0, 0.0);

        vec3 wp;
        float alphaOut;
        vec3 colOut;
        float ptSize;

        if (isVaporCloud < 0.5) {
          float active = smoothstep(0.34, 0.75, uProgress);
          float effTime = uTime * (1.0 - step(0.01, uImpactBlast));
          float t = uImpactBlast > 0.01 ? fract(phase + 0.5) : fract(phase + effTime * (0.055 + 0.12 * uProgress));

          float swirl = theta + t * 0.9 * side;
          vec3 ringDir = vec3(0.0, sin(swirl), cos(swirl));
          float cone = spread * 0.72;
          vec3 surfN = normalize(away * cos(cone) + ringDir * sin(cone));
          vec3 startPos = home + surfN * (uRadius * 1.005);

          float ejectaR = (8.0 + spread * 92.0) * (0.7 + 0.5 * t);
          vec3 endPos = vec3((phase - 0.5) * 18.0, ringDir.y * ejectaR, ringDir.z * ejectaR);
          wp = mix(startPos, endPos, pow(t, 1.25)) + blastDir * (pow(uImpactBlast, 0.8) * (240.0 + phase * 320.0));

          bool isDust = phase > 0.36;
          float sunLit = 0.25 + 0.75 * max(dot(normalize(wp + vec3(1e-4)), normalize(uSunDir)), 0.0);
          vec3 silicateDust = vec3(0.45, 0.40, 0.36) * sunLit;
          vec3 microSpark = mix(vec3(1.4, 0.28, 0.05), vec3(2.8, 1.25, 0.38), 1.0 - spread);

          colOut = isDust ? silicateDust : microSpark * (1.0 - smoothstep(0.4, 0.95, uImpactBlast) * 0.65);
          alphaOut = active * (uImpactBlast > 0.01 ? (1.0 - smoothstep(0.65, 1.0, uImpactBlast) * 0.55) : sin(t * 3.14159)) * (isDust ? 0.35 : 0.78);
          ptSize = isDust ? 2.0 : 1.5;
        } else {
          // Planetary Disintegration Ash & Cooling Ember Cloud replacing the vanished Earths!
          float angleFromImpact = acos(clamp(dot(blastDir, away), -1.0, 1.0));
          float spawnBlast = 0.06 + angleFromImpact / 6.4;
          float localAge = max(0.0, uImpactBlast - spawnBlast);
          float spawned = smoothstep(0.0, 0.05, localAge);

          vec3 origin = home + blastDir * (uRadius * (0.25 + 0.75 * spread));
          float speed = 180.0 + phase * 380.0;
          wp = origin + normalize(blastDir + vec3(0.0, blastDir.y, blastDir.z) * 0.4) * (pow(localAge, 0.78) * speed);

          float coolDown = exp(-localAge * 3.2);
          float sunLit = 0.25 + 0.75 * max(dot(blastDir, normalize(uSunDir)), 0.0);
          vec3 coolingAsh = vec3(0.36, 0.33, 0.32) * sunLit;
          vec3 hotPlasma  = mix(vec3(2.2, 0.52, 0.12), vec3(5.2, 3.4, 1.8), coolDown);

          colOut = mix(coolingAsh, hotPlasma, coolDown);
          alphaOut = spawned * (0.28 + 0.65 * coolDown) * (1.0 - smoothstep(0.75, 1.0, uImpactBlast) * 0.45);
          ptSize = mix(2.4, 3.4, coolDown);
        }

        vColor = colOut;
        vAlpha = alphaOut;

        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        gl_PointSize = clamp(ptSize * uPixelRatio * (150.0 / max(-mv.z, 20.0)), 0.9, 4.2);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 4.8);
        gl_FragColor = vec4(vColor * core, vAlpha * core);
      }
    `
  });

  const ejectaPoints = new THREE.Points(ejectaGeo, ejectaMat);
  ejectaPoints.frustumCulled = false;
  root.add(ejectaPoints);

  // =========================================================================
  // 6. 3D VOLUMETRIC SHOCK-VAPOR TORUS & DUAL ANNIHILATION SHOCKWAVE SHELLS
  // =========================================================================
  const vaporTorusGeo = new THREE.TorusGeometry(1, 0.28, 32, 96);
  vaporTorusGeo.rotateY(Math.PI / 2);

  const vaporTorusMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uHeat: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_LIB}
      uniform float uTime;
      uniform float uOpacity;
      uniform float uHeat;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        if (uOpacity <= 0.002) discard;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float softCore = pow(abs(dot(normalize(vNormal), V)), 1.8);
        float turb = fbm(vLocalPos * 6.5 - vec3(uTime * 0.65)) * 0.5 + 0.5;

        vec3 remnantDust = vec3(0.45, 0.36, 0.32);
        vec3 plasmaFire  = mix(vec3(1.2, 0.32, 0.09), vec3(3.6, 2.0, 0.95), uHeat);
        vec3 vaporCol = mix(remnantDust, plasmaFire, clamp(uHeat * 1.2, 0.0, 1.0));

        float alpha = softCore * (0.45 + 0.75 * turb) * uOpacity;
        gl_FragColor = vec4(vaporCol * alpha, clamp(alpha, 0.0, 1.0));
      }
    `
  });
  const vaporTorus = new THREE.Mesh(vaporTorusGeo, vaporTorusMat);
  vaporTorus.visible = false;
  root.add(vaporTorus);

  function buildShockShell() {
    const geo = new THREE.SphereGeometry(1, 64, 48);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          if (uOpacity <= 0.002) discard;
          vec3 V = normalize(cameraPosition - vWorldPos);
          float rim = pow(1.0 - abs(dot(normalize(vNormal), V)), 4.5);
          vec3 col = mix(vec3(1.4, 0.42, 0.16), vec3(4.2, 3.2, 2.4), rim);
          gl_FragColor = vec4(col * rim * uOpacity, rim * uOpacity);
        }
      `
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    root.add(mesh);
    return { mesh, mat };
  }

  const primaryShell = buildShockShell();   // Crustal contact shockwave (uImpactBlast = 0.0)
  const coreCollapseShell = buildShockShell(); // Secondary core-annihilation shockwave (uImpactBlast = 0.52)!

  let nextStormAudio = 0;

  function update({
    time,
    progress,
    impactBlast,
    center616,
    center10005,
    onLightningStrike
  }) {
    skyMat.uniforms.uImpactBlast.value = impactBlast;

    boulderMat.uniforms.uTime.value = time;
    boulderMat.uniforms.uCenter616.value.copy(center616);
    boulderMat.uniforms.uCenter10005.value.copy(center10005);
    boulderMat.uniforms.uProgress.value = progress;
    boulderMat.uniforms.uImpactBlast.value = impactBlast;

    ejectaMat.uniforms.uTime.value = time;
    ejectaMat.uniforms.uCenter616.value.copy(center616);
    ejectaMat.uniforms.uCenter10005.value.copy(center10005);
    ejectaMat.uniforms.uProgress.value = progress;
    ejectaMat.uniforms.uImpactBlast.value = impactBlast;

    // Expanding 3D Ejecta & Remnant Nebula Ring
    if (progress > 0.80 || impactBlast > 0.002) {
      vaporTorus.visible = true;
      vaporTorusMat.uniforms.uTime.value = time;
      const contactBuild = smoothstepJS(0.80, 1.0, progress);
      const ringScale = 8 + contactBuild * 26 + Math.pow(impactBlast, 0.82) * 340;
      vaporTorus.scale.set(1.0 + impactBlast * 1.6, ringScale, ringScale);

      const fadeOut = impactBlast > 0 ? Math.max(0, 1.0 - Math.pow(impactBlast, 1.3) * 0.88) : 1.0;
      vaporTorusMat.uniforms.uOpacity.value = contactBuild * 0.78 * fadeOut;
      vaporTorusMat.uniforms.uHeat.value = impactBlast > 0
        ? Math.max(0.08, Math.exp(-impactBlast * 2.8))
        : contactBuild * 0.85;
    } else {
      vaporTorus.visible = false;
    }

    // Wave 1: Initial Crust-to-Crust Impact Shockwave
    if (impactBlast > 0.003 && impactBlast < 0.85) {
      primaryShell.mesh.visible = true;
      primaryShell.mesh.scale.setScalar(18 + Math.pow(impactBlast, 0.85) * 560);
      primaryShell.mat.uniforms.uOpacity.value = Math.max(0, 1.0 - impactBlast * 1.25) * 0.95;
    } else {
      primaryShell.mesh.visible = false;
    }

    // Wave 2: Final Core Annihilation Shockwave when both Earths completely vanish (uImpactBlast ~ 0.50)!
    if (impactBlast > 0.48) {
      const coreAge = (impactBlast - 0.48) / 0.52;
      coreCollapseShell.mesh.visible = true;
      coreCollapseShell.mesh.scale.setScalar(24 + Math.pow(coreAge, 0.80) * 620);
      coreCollapseShell.mat.uniforms.uOpacity.value = Math.max(0, 1.0 - coreAge * 1.15) * 1.15;
    } else {
      coreCollapseShell.mesh.visible = false;
    }

    if (progress > 0.55 && impactBlast < 0.30 && time > nextStormAudio) {
      nextStormAudio = time + 0.35 + Math.random() * 0.75 * (1.1 - progress);
      if (onLightningStrike) {
        onLightningStrike(0.35 + progress * 0.5);
      }
    }
  }

  function handleResize() {
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    starMat.uniforms.uPixelRatio.value = pr;
    ejectaMat.uniforms.uPixelRatio.value = pr;
  }

  return { root, update, handleResize };
}

function smoothstepJS(min, max, value) {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
}
