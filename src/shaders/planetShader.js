import * as THREE from 'three';

/**
 * Shared 3D Simplex, FBM & Ridged Multifractal GLSL library
 */
export const GLSL_NOISE_LIB = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

float fbm(vec3 p) {
  float val = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    val += amp * snoise(p);
    p = p * 2.04 + vec3(13.1, 7.7, 5.3);
    amp *= 0.5;
  }
  return val;
}

float ridgedFbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.55;
  float prev = 1.0;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(snoise(p));
    n = n * n;
    sum += n * amp * prev;
    prev = clamp(n * 1.4, 0.2, 1.0);
    p = p * 2.18 + vec3(4.2, 9.1, 2.8);
    amp *= 0.5;
  }
  return sum;
}
`;

// Balanced 3/4 cinema sun angle: ~68% richly illuminated continents/oceans + ~32% sculpted night shadow
export const SUN_DIRECTION = new THREE.Vector3(-0.32, 0.62, 0.72).normalize();

/**
 * Planetary Crust & Total Disintegration Shader:
 * - Balanced vibrant orbital albedo (rich sapphire oceans, readable continents, softly sculpted night earthshine)
 * - Post-impact progressive 3D crustal shattering & vaporization wave (`uImpactBlast`):
 *   rips tectonic chunks outward into space and discards vertices from impact zone to antipode
 *   until BOTH Earths completely vanish!
 */
export function createPlanetMaterial({ geoTexture, variant = 0, radius = 100 }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, // Reveals glowing torn mantle interior as front crust shatters open!
    uniforms: {
      uGeoMap: { value: geoTexture },
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uPlanetCenter: { value: new THREE.Vector3() },
      uOtherCenter: { value: new THREE.Vector3() },
      uRadius: { value: radius },
      uProgress: { value: 0 },
      uImpactBlast: { value: 0 }, // 0.0 -> 1.0 full annihilation timeline
      uVariant: { value: variant }
    },
    vertexShader: /* glsl */ `
      ${GLSL_NOISE_LIB}

      uniform float uTime;
      uniform vec3 uPlanetCenter;
      uniform vec3 uOtherCenter;
      uniform float uRadius;
      uniform float uProgress;
      uniform float uImpactBlast;
      uniform float uVariant;

      varying vec2 vUv;
      varying vec3 vUnitLocal;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vImpactRim;
      varying float vFacing;
      varying float vDissolveMetric;
      varying float vFragNoise;

      void main() {
        vUv = uv;
        vec3 unitLocal = normalize(position);
        vUnitLocal = unitLocal;

        vec4 baseWorld = modelMatrix * vec4(position, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * unitLocal);

        vec3 toOtherVec = uOtherCenter - uPlanetCenter;
        float centerDist = length(toOtherVec);
        vec3 toOther = centerDist > 0.001 ? (toOtherVec / centerDist) : vec3(1.0, 0.0, 0.0);

        float facing = dot(worldNormal, toOther);
        vFacing = facing;

        vec3 noiseCoord = unitLocal * 6.5 + vec3(uVariant * 11.3);
        float faultPattern = ridgedFbm(noiseCoord * 1.5);
        float plateBlocks = snoise(noiseCoord * 2.6);
        float fineCracks = snoise(unitLocal * 20.0 + vec3(uVariant * 3.7));

        // 3D Fragmentation noise governing how the planet breaks apart into jagged islands
        float fragNoise = faultPattern * 0.62 + (fineCracks * 0.5 + 0.5) * 0.38;
        vFragNoise = fragNoise;

        // Angle from collision bullseye: 0 at impact point, PI (3.14159) at far antipode
        float angleFromImpact = acos(clamp(facing, -1.0, 1.0));

        // Disintegration wave sweeps across the entire 0..PI globe between uImpactBlast 0.06 and 0.72!
        float disintegrateFront = (uImpactBlast - 0.06) * 6.4;
        float dissolveMetric = (disintegrateFront - angleFromImpact) + (fragNoise - 0.45) * 0.85;
        // Guarantee complete 100% erasure by uImpactBlast >= 0.73
        dissolveMetric += smoothstep(0.64, 0.74, uImpactBlast) * 2.5;
        vDissolveMetric = dissolveMetric;

        // Pre-impact Roche crustal heave
        float rocheIntensity = smoothstep(0.40, 0.99, uProgress);
        float zoneMask = smoothstep(0.30, 0.95, facing);
        float heave = zoneMask * zoneMask * rocheIntensity * (
          plateBlocks * 0.95 + pow(faultPattern, 2.1) * 1.55
        );

        // Supersonic shockwave front ahead of the disintegration wave
        float shockFront = uImpactBlast * 5.2;
        float shockRing = exp(-pow((angleFromImpact - shockFront) * 10.0, 2.0)) * step(0.004, uImpactBlast);
        heave += shockRing * 2.6;

        // Violent outward crustal shattering right along the disintegration edge!
        float ripLift = smoothstep(-0.42, 0.08, dissolveMetric) * step(0.01, uImpactBlast);
        vec3 radialOut = normalize(worldNormal - toOther * facing * 0.35 + vec3(1e-5));
        vec3 shatterOffset = (worldNormal * (14.0 + fragNoise * 22.0) + radialOut * 18.0) * pow(ripLift, 2.0);

        vec3 displacedWorld = baseWorld.xyz + worldNormal * heave + shatterOffset;

        // Physical Crust-to-Crust Compression at Midpoint Plane prior to full disintegration
        vec3 midPoint = 0.5 * (uPlanetCenter + uOtherCenter);
        float signedOverstep = dot(displacedWorld - midPoint, toOther);
        float rimFlare = 0.0;
        if (signedOverstep > -1.2 && uImpactBlast < 0.35) {
          float crush = smoothstep(-1.2, 6.2, signedOverstep) * (1.0 - smoothstep(0.15, 0.35, uImpactBlast));
          displacedWorld -= toOther * max(0.0, signedOverstep + 0.25) * crush;
          vec3 radialTangent = normalize(worldNormal - toOther * facing + vec3(1e-5));
          displacedWorld += radialTangent * crush * 4.5 * (0.7 + 0.5 * faultPattern);
          rimFlare = crush;
        }

        vImpactRim = rimFlare + shockRing * 0.85 + ripLift * 1.2;
        vWorldPos = displacedWorld;
        vWorldNormal = normalize(worldNormal + toOther * (rimFlare * 0.3));

        gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_LIB}

      uniform sampler2D uGeoMap;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uPlanetCenter;
      uniform vec3 uOtherCenter;
      uniform float uProgress;
      uniform float uImpactBlast;
      uniform float uVariant;

      varying vec2 vUv;
      varying vec3 vUnitLocal;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vImpactRim;
      varying float vFacing;
      varying float vDissolveMetric;
      varying float vFragNoise;

      float sampleCloudShadow(vec3 p, float drift) {
        vec3 q = vec3(
          snoise(p * 3.1 + vec3(drift, 0.0, 0.0)),
          snoise(p * 3.1 + vec3(5.2, drift * 0.7, 1.3)),
          snoise(p * 3.1 + vec3(1.7, 9.2, -drift))
        );
        float c = fbm(p * 6.2 + q * 0.85 + vec3(drift * 1.6, 0.0, 0.0));
        return smoothstep(0.05, 0.50, c);
      }

      void main() {
        // Progressive planetary annihilation: discard shattered & vaporized crustal regions!
        if (uImpactBlast > 0.01 && vDissolveMetric > 0.0) {
          discard;
        }

        // If viewing through gaping shattered holes into the hollowing interior shell, render blazing torn mantle!
        if (!gl_FrontFacing) {
          float innerGlow = smoothstep(-0.55, 0.0, vDissolveMetric);
          vec3 mantleCol = mix(vec3(0.45, 0.07, 0.01), vec3(3.2, 1.25, 0.32), innerGlow * vFragNoise);
          gl_FragColor = vec4(mantleCol, 1.0);
          return;
        }

        vec4 geo = texture2D(uGeoMap, vUv);
        float landMask = smoothstep(0.34, 0.66, geo.r);
        float shelfElev = geo.g;
        float cityMask = geo.b;

        vec3 p3 = vUnitLocal;
        float lat = abs(p3.y);

        float macroNoise = fbm(p3 * 4.2 + vec3(uVariant * 5.1));
        float mountainRidges = ridgedFbm(p3 * 18.0 + vec3(macroNoise * 0.55));
        float microDetail = snoise(p3 * 76.0) * 0.5 + 0.5;

        float continentInterior = smoothstep(0.45, 0.96, shelfElev);
        float elevation = landMask * (continentInterior * 0.52 + pow(mountainRidges, 1.8) * (0.32 + 0.68 * continentInterior));

        vec3 N = normalize(vWorldNormal);
        float heightSignal = elevation * 1.35 + microDetail * 0.06 * landMask;
        vec3 dPdx = dFdx(vWorldPos);
        vec3 dPdy = dFdy(vWorldPos);
        float dHdx = dFdx(heightSignal);
        float dHdy = dFdy(heightSignal);
        vec3 surfGrad = (cross(dPdy, N) * dHdx + cross(N, dPdx) * dHdy);
        float areaScale = max(length(cross(dPdx, dPdy)), 1e-5);
        vec3 bumpedN = normalize(N - (surfGrad / areaScale) * 0.58);

        // --- Rich, Clearly Visible Orbital Albedo (Calibrated for sRGB clarity) ---
        vec3 abyssOcean = vec3(0.032, 0.095, 0.215);
        vec3 midOcean   = vec3(0.048, 0.148, 0.295);
        vec3 shelfWater = vec3(0.082, 0.285, 0.375);
        float coastalShallow = smoothstep(0.08, 0.52, shelfElev);
        vec3 oceanColor = mix(abyssOcean, midOcean, smoothstep(0.02, 0.25, shelfElev));
        oceanColor = mix(oceanColor, shelfWater, coastalShallow * 0.62);

        float moisture = fbm(p3 * 5.8 + vec3(2.4, 8.1, 3.7));
        float subtropicalArid = exp(-pow((lat - 0.38) * 5.2, 2.0));
        float desertFactor = clamp(subtropicalArid * 1.12 - moisture * 0.85, 0.0, 1.0);

        vec3 deepForest  = vec3(0.078, 0.168, 0.088);
        vec3 steppeGrass = vec3(0.165, 0.195, 0.112);
        vec3 desertSand  = vec3(0.45, 0.335, 0.228);
        vec3 redBasin    = vec3(0.375, 0.225, 0.155);
        vec3 alpineRock  = vec3(0.23, 0.215, 0.208);
        vec3 polarSnow   = vec3(0.76, 0.80, 0.85);

        vec3 landColor = mix(deepForest, steppeGrass, smoothstep(-0.15, 0.35, -moisture));
        vec3 desertBlend = mix(desertSand, redBasin, smoothstep(0.3, 0.8, microDetail));
        landColor = mix(landColor, desertBlend, desertFactor);
        landColor = mix(landColor, alpineRock, smoothstep(0.36, 0.68, elevation));

        float snowMask = smoothstep(0.75, 0.87, lat + macroNoise * 0.06)
                       + smoothstep(0.65, 0.84, elevation + lat * 0.26);
        landColor = mix(landColor, polarSnow, clamp(snowMask, 0.0, 1.0));
        landColor *= (0.84 + 0.30 * microDetail);

        vec3 albedo = mix(oceanColor, landColor, landMask);

        // --- Balanced Space Illumination + Subtle Cool Starlight/Airglow Night Fill ---
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float NdotL = dot(bumpedN, L);
        float smoothNdotL = dot(N, L);

        float drift = uTime * (uVariant < 0.5 ? 0.010 : -0.012);
        vec3 localSunOffset = normalize(p3 + vec3(0.014, 0.010, -0.014));
        float cloudShadow = 1.0 - sampleCloudShadow(localSunOffset, drift) * 0.48 * smoothstep(0.70, 0.20, uProgress);

        float diffuse = smoothstep(-0.08, 0.85, NdotL) * cloudShadow;
        float twilight = smoothstep(-0.14, 0.05, smoothNdotL) * (1.0 - smoothstep(0.03, 0.26, smoothNdotL));

        // Soft cosmic starlight/earthshine fill keeps the dark side sculpted & readable without washing out!
        vec3 nightEarthshine = vec3(0.042, 0.062, 0.105);
        vec3 sunIrradiance = vec3(1.28, 1.24, 1.18) * diffuse
                           + vec3(0.62, 0.22, 0.09) * twilight * 0.45
                           + nightEarthshine;

        vec3 H = normalize(L + V);
        float oceanMask = 1.0 - landMask;
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.2);
        float sunSpec = pow(max(dot(bumpedN, H), 0.0), 85.0) * oceanMask * smoothstep(-0.04, 0.22, smoothNdotL) * cloudShadow;

        vec3 toOther = normalize(uOtherCenter - uPlanetCenter);
        float closeFire = smoothstep(0.40, 0.99, uProgress) * pow(max(dot(bumpedN, toOther), 0.0), 2.2);
        vec3 fireBounce = vec3(0.78, 0.19, 0.07) * closeFire;

        vec3 H_other = normalize(toOther + V);
        float magmaOceanRefl = pow(max(dot(bumpedN, H_other), 0.0), 24.0) * oceanMask * closeFire * 0.55;

        vec3 litColor = albedo * (sunIrradiance + fireBounce)
                      + vec3(0.95, 0.88, 0.76) * sunSpec * 0.62
                      + vec3(0.95, 0.28, 0.10) * magmaOceanRefl;

        // --- Tectonic Magma Fissures & Annihilation Vaporization Edge ---
        float macroFault = ridgedFbm(p3 * 8.2 + vec3(uVariant * 9.2, 0.0, 0.0));
        float fineFault  = ridgedFbm(p3 * 28.0 - vec3(macroFault * 0.72));
        float crackSignal = pow(macroFault, 2.3) * 0.65 + pow(fineFault, 2.6) * 0.55;

        float rocheCap = smoothstep(0.35, 0.92, vFacing) * smoothstep(0.26, 0.96, uProgress);

        float angleFromImpact = acos(clamp(vFacing, -1.0, 1.0));
        float shockFront = uImpactBlast * 5.2;
        float shockWake = smoothstep(shockFront + 0.06, shockFront - 0.35, angleFromImpact) * step(0.004, uImpactBlast);
        float shockWaveEdge = exp(-pow((angleFromImpact - shockFront) * 12.0, 2.0)) * step(0.004, uImpactBlast);

        // Blinding incandescent burn right along the shattering/vaporizing boundary!
        float vaporizationEdge = smoothstep(-0.34, -0.02, vDissolveMetric) * step(0.01, uImpactBlast);
        float vaporizationCore = smoothstep(-0.12, 0.0, vDissolveMetric) * step(0.01, uImpactBlast);

        float stress = clamp(rocheCap * 1.1 + shockWake * 1.15 + vaporizationEdge, 0.0, 1.4);

        float crackThreshold = mix(0.94, 0.42, clamp(stress, 0.0, 1.0));
        float magmaMask = smoothstep(crackThreshold, crackThreshold + 0.14, crackSignal) * smoothstep(0.04, 0.24, stress);
        float magmaCore = smoothstep(crackThreshold + 0.12, crackThreshold + 0.26, crackSignal) * smoothstep(0.28, 0.80, stress);

        float scorch = smoothstep(crackThreshold - 0.10, crackThreshold + 0.03, crackSignal) * clamp(stress, 0.0, 1.0);
        litColor = mix(litColor, vec3(0.012, 0.008, 0.007), scorch * 0.80);

        vec3 deepRedLava = vec3(1.15, 0.15, 0.03);
        vec3 amberLava   = vec3(2.4, 0.78, 0.14);
        vec3 hotCore     = vec3(4.5, 2.9, 1.4);

        vec3 lavaCol = mix(deepRedLava, amberLava, magmaMask);
        lavaCol = mix(lavaCol, hotCore, magmaCore);
        litColor += lavaCol * magmaMask;

        // Add blinding white-gold vaporization fire where the crust is ripping into nothingness!
        litColor += mix(vec3(2.6, 0.75, 0.18), vec3(6.5, 4.8, 3.2), vaporizationCore) * vaporizationEdge * 1.35;
        litColor += vec3(4.2, 2.6, 1.6) * shockWaveEdge;

        // --- Bright, Crisp Night-Side Metropolitan City Lights ---
        float nightMask = 1.0 - smoothstep(-0.18, 0.08, smoothNdotL);
        float citySurvival = 1.0 - clamp(stress * 1.4, 0.0, 1.0);
        float streetFilament = smoothstep(0.34, 0.80, snoise(p3 * 220.0) * 0.5 + 0.5);
        float cityPinpoint = pow(cityMask, 1.18) * nightMask * citySurvival * (0.45 + 0.85 * streetFilament);

        vec3 cityCol = uVariant < 0.5
          ? mix(vec3(0.95, 0.52, 0.16), vec3(1.75, 1.35, 0.82), cityMask)
          : mix(vec3(1.05, 0.44, 0.26), vec3(1.65, 1.15, 0.88), cityMask);
        litColor += cityCol * cityPinpoint * 1.05;

        // Subtle 360° airglow silhouette + sunlit Rayleigh limb so the full globe outline is always clear against space
        float sunlitLimb = 0.16 + 0.84 * smoothstep(-0.15, 0.38, smoothNdotL);
        vec3 rayleighTint = vec3(0.16, 0.45, 0.88) * sunlitLimb
                          + vec3(0.55, 0.14, 0.06) * closeFire;
        litColor += rayleighTint * fresnel * 0.42;

        gl_FragColor = vec4(litColor, 1.0);
      }
    `
  });
}

/**
 * Inner Molten Planetary Core Material (Revealed inside each Earth as the crust shatters open,
 * surging into the collision singularity before imploding & vanishing completely!)
 */
export function createMoltenCoreMaterial({ variant = 0 }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uAnnihilation: { value: 0 }, // 0..1
      uVariant: { value: variant }
    },
    vertexShader: /* glsl */ `
      ${GLSL_NOISE_LIB}
      uniform float uTime;
      uniform float uAnnihilation;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vCoreNoise;

      void main() {
        vec3 unit = normalize(position);
        vLocal = unit;
        float n = ridgedFbm(unit * 4.5 + vec3(uTime * 0.6));
        vCoreNoise = n;

        // Core boils violently and fractures outward right before imploding at uAnnihilation ~ 0.68
        float boil = 1.0 + n * (0.12 + uAnnihilation * 0.55);
        vec3 displaced = position * boil;

        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * unit);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_LIB}
      uniform float uTime;
      uniform float uAnnihilation;
      varying vec3 vLocal;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vCoreNoise;

      void main() {
        // Shatter and erase the molten core itself between uAnnihilation 0.48 and 0.72!
        float coreDissolve = (uAnnihilation - 0.48) * 4.8 + (vCoreNoise - 0.5) * 0.7;
        if (coreDissolve > 0.0) discard;

        float detail = fbm(vLocal * 10.0 - vec3(uTime * 0.9)) * 0.5 + 0.5;
        vec3 darkSlag = vec3(1.1, 0.18, 0.03);
        vec3 solarAmber = vec3(3.4, 1.35, 0.28);
        vec3 whitePlasma = vec3(7.2, 5.4, 3.6);

        float heat = clamp(vCoreNoise * 0.7 + detail * 0.5 + uAnnihilation * 0.65, 0.0, 1.4);
        vec3 col = mix(darkSlag, solarAmber, smoothstep(0.2, 0.75, heat));
        col = mix(col, whitePlasma, smoothstep(0.72, 1.25, heat));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}
