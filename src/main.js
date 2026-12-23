import * as THREE from 'three';
import { buildPlanetaryGeoTexture } from './world/earthTextures.js';
import { createPlanetMaterial, createMoltenCoreMaterial } from './shaders/planetShader.js';
import { createCloudMaterial, createAtmosphereMaterial } from './shaders/cloudAndAtmoShader.js';
import { createIncursionVfx } from './world/incursionVfx.js';
import { createDirectorCamera } from './camera/directorCamera.js';
import { createPostPipeline } from './post/postProcessing.js';
import { createIncursionAudio } from './audio/incursionAudio.js';

// ============================================================================
// 1. RENDERER, SCENE & CAMERA SETUP
// ============================================================================
const container = document.getElementById('canvas-stage');

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#010205');

const PLANET_RADIUS = 100;
const KM_PER_UNIT = 63.71;

const camera = new THREE.PerspectiveCamera(
  54,
  window.innerWidth / window.innerHeight,
  0.8,
  5500
);

// ============================================================================
// 2. BUILD DUAL COLLIDING EARTHS + INNER MOLTEN CORES
// ============================================================================
const geoTexture = buildPlanetaryGeoTexture(renderer);

const planetGeo = new THREE.SphereGeometry(PLANET_RADIUS, 192, 192);
const cloudGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.0085, 128, 128);
const atmoGeo = new THREE.SphereGeometry(PLANET_RADIUS * 1.028, 96, 96);
const coreGeo = new THREE.SphereGeometry(PLANET_RADIUS * 0.42, 64, 64);

function assembleEarth({ variant, initialRotY, initialRotZ, initialRotX = 0 }) {
  const group = new THREE.Group();

  const planetMat = createPlanetMaterial({
    geoTexture,
    variant,
    radius: PLANET_RADIUS
  });
  const planetMesh = new THREE.Mesh(planetGeo, planetMat);
  planetMesh.rotation.set(initialRotX, initialRotY, initialRotZ);
  group.add(planetMesh);

  const cloudMat = createCloudMaterial({
    variant,
    radius: PLANET_RADIUS * 1.0085
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.rotation.set(initialRotX, initialRotY, initialRotZ);
  group.add(cloudMesh);

  const atmoMat = createAtmosphereMaterial({
    variant,
    planetRadius: PLANET_RADIUS,
    atmoRadius: PLANET_RADIUS * 1.028
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  group.add(atmoMesh);

  // Inner molten iron/plasma core (revealed when outer crust shatters apart, then implodes & vanishes!)
  const coreMat = createMoltenCoreMaterial({ variant });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.visible = false;
  group.add(coreMesh);

  scene.add(group);
  return { group, planetMesh, cloudMesh, atmoMesh, coreMesh, planetMat, cloudMat, atmoMat, coreMat };
}

const earth616 = assembleEarth({
  variant: 0,
  initialRotY: -2.32,
  initialRotZ: 0.24,
  initialRotX: 0.10
});

const earth10005 = assembleEarth({
  variant: 1,
  initialRotY: -1.36,
  initialRotZ: 2.72,
  initialRotX: -0.14
});

// ============================================================================
// 3. ENVIRONMENT, AUDIO, CAMERA & POST-PROCESSING
// ============================================================================
const vfx = createIncursionVfx(scene, { planetRadius: PLANET_RADIUS });
const audio = createIncursionAudio();
const post = createPostPipeline(renderer, scene, camera);

const shotLabelEl = document.getElementById('shot-label');
const camButtons = Array.from(document.querySelectorAll('.cam-btn'));

const director = createDirectorCamera(camera, renderer.domElement, {
  planetRadius: PLANET_RADIUS,
  onModeChange: (activeMode, label) => {
    shotLabelEl.textContent = label;
    camButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.cam === activeMode);
    });
  }
});

// ============================================================================
// 4. COLLISION & TOTAL ANNIHILATION TIMELINE
// ============================================================================
// Normalized cycle u in [0, 1] (48s total):
// - [0.00 .. 0.62]: Gravitational convergence (10,830 km -> 0 km contact)
// - [0.62 .. 0.88]: Crustal shattering, exposed molten core collision, & 100% total planetary vaporization
// - [0.88 .. 1.00]: Silent expanding asteroid & cooling ember graveyard in deep space (both Earths completely gone!)
const CYCLE_DURATION_SEC = 48.0;
const IMPACT_THRESHOLD = 0.62;

let timelineNorm = 0.04;
let isPlaying = true;
let isScrubbing = false;
let impactAudioFired = false;
let coreAudioFired = false;

const center616 = new THREE.Vector3();
const center10005 = new THREE.Vector3();

const STAGES = [
  {
    key: 'erosion',
    heading: '边界侵蚀',
    desc: '平行宇宙地球-10005突破空间边界，在深邃星空的晨昏光影中逼近主宇宙电离层。'
  },
  {
    key: 'roche',
    heading: '洛希极限崩解',
    desc: '双星潮汐引力撕裂迎撞面大陆板块，深层地幔熔岩沿断层裂开，岩体碎屑逆重力升空。'
  },
  {
    key: 'ignition',
    heading: '大气激波压缩',
    desc: '两颗行星的大气层正面挤压气化，风暴云层内部迸发高频电离闪光。'
  },
  {
    key: 'shatter',
    heading: '地壳粉碎与地核坍缩',
    desc: '超音速毁灭冲击波由撞击面向全球撕裂剥离整层地壳，裸露的炽白地核正面相撞引爆。'
  },
  {
    key: 'void',
    heading: '双星彻底湮灭',
    desc: '两座平行宇宙的地球已在冲击中完全解体气化消失，仅余死寂的岩石残骸向深空扩散。'
  }
];

function evaluateCollisionState(u) {
  let progress = 0;
  let impactBlast = 0; // Normalized annihilation progress 0.0 -> 1.0

  if (u < IMPACT_THRESHOLD) {
    progress = u / IMPACT_THRESHOLD;
    impactBlast = 0;
  } else {
    progress = 1.0;
    impactBlast = (u - IMPACT_THRESHOLD) / (1.0 - IMPACT_THRESHOLD);
  }

  const accelCurve = Math.pow(progress, 1.55);
  // As the two planets shatter and their cores merge (impactBlast 0 -> 0.55), their centers plunge together toward 0!
  const corePlunge = impactBlast > 0 ? smoothstep(0.0, 0.58, impactBlast) * 68.0 : 0.0;
  const halfSep = THREE.MathUtils.lerp(185.0, 96.2, accelCurve) - corePlunge;

  const isAnnihilated = impactBlast >= 0.73;
  const surfaceGapUnits = Math.max(0, (halfSep - PLANET_RADIUS) * 2.0);
  const surfaceKm = Math.round(surfaceGapUnits * KM_PER_UNIT);

  const normDist = Math.max(0.18, halfSep / 185.0);
  const tidalG = (0.36 / Math.pow(normDist, 2.35) + 0.75).toFixed(1);

  const remainRatio = Math.max(0, 1.0 - progress);
  const totalSeconds = Math.pow(remainRatio, 1.25) * 480;

  return { progress, impactBlast, halfSep, surfaceKm, tidalG, totalSeconds, isAnnihilated };
}

function smoothstep(min, max, value) {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
}

function formatCountdown(sec) {
  if (sec <= 0.01) return '00:00:00.00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  const cs = Math.floor((sec - Math.floor(sec)) * 100);
  return `00:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function pickStage(progress, impactBlast) {
  if (impactBlast >= 0.72) return STAGES[4];
  if (impactBlast > 0.004) return STAGES[3];
  if (progress >= 0.68) return STAGES[2];
  if (progress >= 0.34) return STAGES[1];
  return STAGES[0];
}

// ============================================================================
// 5. DOM UI BINDINGS & KEYBOARD SHORTCUTS
// ============================================================================
const introVeil = document.getElementById('intro-veil');
const backHomeLink = document.getElementById('back-home-link');
if (backHomeLink && window.location.hostname.endsWith('github.io')) {
  backHomeLink.classList.add('is-visible');
}
const btnEnterSound = document.getElementById('btn-enter-sound');
const btnEnterMute = document.getElementById('btn-enter-mute');
const btnAudio = document.getElementById('btn-audio');
const btnHideUi = document.getElementById('btn-hide-ui');
const btnRestoreUi = document.getElementById('btn-restore-ui');
const btnPlay = document.getElementById('btn-play');
const btnTriggerImpact = document.getElementById('btn-trigger-impact');
const btnReset = document.getElementById('btn-reset');
const timelineSlider = document.getElementById('timeline-slider');

const valDistance = document.getElementById('val-distance');
const valGravity = document.getElementById('val-gravity');
const valCountdown = document.getElementById('val-countdown');
const countdownWrap = valCountdown.closest('.metric-countdown');
const stageHeadingEl = document.getElementById('stage-heading');
const stageDescEl = document.getElementById('stage-desc');

function syncAudioButton(active) {
  btnAudio.textContent = active ? '声场已开启' : '开启声场';
  btnAudio.classList.toggle('is-active', active);
  btnAudio.setAttribute('aria-pressed', String(active));
}

async function dismissIntro(withAudio) {
  introVeil.classList.add('is-dismissed');
  if (withAudio) {
    const active = await audio.setEnabled(true);
    syncAudioButton(active);
  }
}

btnEnterSound.addEventListener('click', () => dismissIntro(true));
btnEnterMute.addEventListener('click', () => dismissIntro(false));

btnAudio.addEventListener('click', async () => {
  const active = await audio.toggle();
  syncAudioButton(active);
});

function togglePureCinemaMode() {
  const hidden = document.body.classList.toggle('ui-hidden');
  btnRestoreUi.classList.toggle('is-hidden', !hidden);
}

btnHideUi.addEventListener('click', togglePureCinemaMode);
btnRestoreUi.addEventListener('click', togglePureCinemaMode);

camButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    director.setMode(btn.dataset.cam, { hardCut: btn.dataset.cam !== 'free' });
  });
});

btnPlay.addEventListener('click', () => {
  isPlaying = !isPlaying;
  btnPlay.textContent = isPlaying ? '暂停' : '继续';
});

timelineSlider.addEventListener('pointerdown', () => {
  isScrubbing = true;
});

window.addEventListener('pointerup', () => {
  isScrubbing = false;
});

timelineSlider.addEventListener('input', (e) => {
  timelineNorm = Number(e.target.value) / 1000;
  impactAudioFired = timelineNorm >= IMPACT_THRESHOLD;
  coreAudioFired = timelineNorm >= IMPACT_THRESHOLD + (1.0 - IMPACT_THRESHOLD) * 0.48;
});

btnTriggerImpact.addEventListener('click', () => {
  // Jump to final 2 seconds right before impact so user immediately watches collision -> shatter -> total disappearance!
  timelineNorm = IMPACT_THRESHOLD - 0.042;
  impactAudioFired = false;
  coreAudioFired = false;
  isPlaying = true;
  btnPlay.textContent = '暂停';
});

btnReset.addEventListener('click', () => {
  timelineNorm = 0.0;
  impactAudioFired = false;
  coreAudioFired = false;
  isPlaying = true;
  btnPlay.textContent = '暂停';
  director.setMode('auto', { hardCut: true });
});

window.addEventListener('keydown', (e) => {
  if (!introVeil.classList.contains('is-dismissed') && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    dismissIntro(true);
    return;
  }
  if (e.key === 'h' || e.key === 'H') {
    togglePureCinemaMode();
  } else if (e.code === 'Space' && document.activeElement !== timelineSlider) {
    e.preventDefault();
    btnPlay.click();
  } else if (e.key === '1') {
    director.setMode('horizon', { hardCut: true });
  } else if (e.key === '2') {
    director.setMode('macro', { hardCut: true });
  } else if (e.key === '3') {
    director.setMode('rift', { hardCut: true });
  } else if (e.key === '4') {
    director.setMode('orbital', { hardCut: true });
  } else if (e.key === '0') {
    director.setMode('auto', { hardCut: true });
  }
});

// ============================================================================
// 6. RESIZE & MAIN ANIMATION LOOP
// ============================================================================
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  post.handleResize(w, h);
  vfx.handleResize();
});

const clock = new THREE.Clock();
let elapsed = 0;
let lastStageKey = '';

function updatePlanetUniforms(earth, ownCenter, otherCenter, time, progress, impactBlast) {
  // Complete 100% planetary disappearance once crustal & core disintegration finishes!
  if (impactBlast >= 0.74) {
    earth.group.visible = false;
    return;
  }
  earth.group.visible = true;
  earth.group.position.copy(ownCenter);

  const pUni = earth.planetMat.uniforms;
  pUni.uTime.value = time;
  pUni.uPlanetCenter.value.copy(ownCenter);
  pUni.uOtherCenter.value.copy(otherCenter);
  pUni.uProgress.value = progress;
  pUni.uImpactBlast.value = impactBlast;

  earth.cloudMesh.visible = impactBlast < 0.62;
  if (earth.cloudMesh.visible) {
    const cUni = earth.cloudMat.uniforms;
    cUni.uTime.value = time;
    cUni.uPlanetCenter.value.copy(ownCenter);
    cUni.uOtherCenter.value.copy(otherCenter);
    cUni.uProgress.value = progress;
    cUni.uImpactBlast.value = impactBlast;
  }

  earth.atmoMesh.visible = impactBlast < 0.62;
  if (earth.atmoMesh.visible) {
    const aUni = earth.atmoMat.uniforms;
    aUni.uPlanetCenter.value.copy(ownCenter);
    aUni.uOtherCenter.value.copy(otherCenter);
    aUni.uProgress.value = progress;
    aUni.uImpactBlast.value = impactBlast;
  }

  // Reveal blazing inner molten core as outer crust shatters open, then implode & vanish!
  earth.coreMesh.visible = impactBlast > 0.08 && impactBlast < 0.72;
  if (earth.coreMesh.visible) {
    earth.coreMat.uniforms.uTime.value = time;
    earth.coreMat.uniforms.uAnnihilation.value = impactBlast;
    const coreScale = impactBlast < 0.50
      ? 1.0 + impactBlast * 0.35
      : Math.max(0.01, 1.175 - ((impactBlast - 0.50) / 0.22) * 1.15);
    earth.coreMesh.scale.setScalar(coreScale);
  }
}

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (isPlaying && !isScrubbing) {
    timelineNorm += dt / CYCLE_DURATION_SEC;
    if (timelineNorm >= 1.0) {
      timelineNorm = 0.0;
      impactAudioFired = false;
      coreAudioFired = false;
    }
    timelineSlider.value = String(Math.round(timelineNorm * 1000));
  }

  const { progress, impactBlast, halfSep, surfaceKm, tidalG, totalSeconds, isAnnihilated } =
    evaluateCollisionState(timelineNorm);

  // Sound Wave 1: Initial Crust-to-Crust Impact
  if (timelineNorm >= IMPACT_THRESHOLD && !impactAudioFired) {
    impactAudioFired = true;
    audio.triggerImpact();
  }
  // Sound Wave 2: Final Core Annihilation Boom when both Earths completely shatter into nothingness!
  if (impactBlast >= 0.48 && !coreAudioFired) {
    coreAudioFired = true;
    audio.triggerImpact();
  }

  center616.set(-halfSep, 0, 0);
  center10005.set(halfSep, 0, 0);

  const lockDamp = Math.max(0, 1.0 - progress * 0.55 - impactBlast * 2.0);
  earth616.planetMesh.rotation.y += dt * 0.011 * lockDamp;
  earth616.cloudMesh.rotation.y += dt * 0.015 * lockDamp;
  earth10005.planetMesh.rotation.y -= dt * 0.012 * lockDamp;
  earth10005.cloudMesh.rotation.y -= dt * 0.017 * lockDamp;

  updatePlanetUniforms(earth616, center616, center10005, elapsed, progress, impactBlast);
  updatePlanetUniforms(earth10005, center10005, center616, elapsed, progress, impactBlast);

  vfx.update({
    time: elapsed,
    progress,
    impactBlast,
    center616,
    center10005,
    onLightningStrike: (intensity) => audio.triggerLightning(intensity)
  });

  director.update(dt, {
    time: elapsed,
    progress,
    impactBlast,
    center616,
    center10005
  });

  // Fade cosmic drone down into eerie quiet vacuum once both Earths have vanished!
  const audioProgress = isAnnihilated ? Math.max(0.05, 1.0 - (impactBlast - 0.73) * 3.5) : progress;
  audio.update({ progress: audioProgress, impactBlast });
  post.update({ time: elapsed, progress, impactBlast });

  // Live Telemetry & Narrative Stage HUD
  if (isAnnihilated) {
    valDistance.textContent = '已彻底湮灭';
    valGravity.textContent = '0.0 G';
  } else if (impactBlast > 0.002) {
    valDistance.textContent = '0 km (解体中)';
    valGravity.textContent = '奇点崩塌';
  } else {
    valDistance.textContent = `${surfaceKm.toLocaleString('en-US')} km`;
    valGravity.textContent = `${tidalG} G`;
  }

  valCountdown.textContent = formatCountdown(totalSeconds);
  countdownWrap.classList.toggle('is-critical', progress > 0.70);

  const stage = pickStage(progress, impactBlast);
  if (stage.key !== lastStageKey) {
    lastStageKey = stage.key;
    stageHeadingEl.textContent = stage.heading;
    stageDescEl.textContent = stage.desc;
  }

  post.render();
}

animate();
