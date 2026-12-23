import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * 5 Camera Modes + Annihilation Pull-Back Framing:
 * Ensures that during Zero-Hour Disintegration (`impactBlast > 0`), the camera frames
 * the complete shattering, core collision, and 100% disappearance of BOTH Earths!
 */
export function createDirectorCamera(camera, domElement, { planetRadius = 100, onModeChange } = {}) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.6;
  controls.minDistance = 45;
  controls.maxDistance = 950;
  controls.enabled = false;

  let mode = 'auto';
  let activeSubShot = 'horizon';
  let transitionSnap = true;

  const currentPos = new THREE.Vector3(0, 40, 320);
  const currentTarget = new THREE.Vector3(0, 0, 0);
  const currentUp = new THREE.Vector3(0, 1, 0);
  let currentFov = 45;

  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const desiredUp = new THREE.Vector3(0, 1, 0);
  let desiredFov = 45;

  let downX = 0;
  let downY = 0;
  let isPointerDown = false;

  domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isPointerDown = true;
    downX = e.clientX;
    downY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (!isPointerDown || mode === 'free') return;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist > 7) {
      setMode('free');
    }
  });

  window.addEventListener('pointerup', () => {
    isPointerDown = false;
  });

  domElement.addEventListener('wheel', () => {
    if (mode !== 'free') {
      setMode('free');
    }
  }, { passive: true });

  function setMode(nextMode, { hardCut = false } = {}) {
    if (mode === nextMode && !hardCut) return;
    mode = nextMode;

    if (mode === 'free') {
      camera.up.set(0, 1, 0);
      controls.target.copy(currentTarget);
      controls.enabled = true;
      controls.update();
    } else {
      controls.enabled = false;
      transitionSnap = hardCut;
    }

    if (onModeChange) {
      onModeChange(mode, getActiveShotLabel());
    }
  }

  function resolveAutoShot(progress, impactBlast) {
    // Cut to wide macro/orbital framing right as collision & total annihilation unfold so user sees BOTH Earths shatter and vanish!
    if (impactBlast > 0.42) return 'macro';
    if (impactBlast > 0.01) return 'orbital';
    if (progress < 0.35) return 'horizon';
    if (progress < 0.68) return 'macro';
    if (progress < 0.92) return 'rift';
    return 'horizon';
  }

  function computePresetPose(shot, { time, progress, impactBlast, center616, center10005 }) {
    if (shot === 'horizon') {
      const alpha = 0.88 + progress * 0.11;
      const driftAzimuth = 0.52 + Math.sin(time * 0.08) * 0.06;
      const localNormal = new THREE.Vector3(
        Math.cos(alpha),
        Math.sin(alpha) * Math.cos(driftAzimuth),
        Math.sin(alpha) * Math.sin(driftAzimuth)
      ).normalize();

      // If user stays in Horizon view during planet disintegration, smoothly blast camera backward into space as Earth-616 vanishes beneath them!
      const blastPullback = Math.pow(impactBlast, 0.85) * 195;
      const altitude = planetRadius * 1.052 + blastPullback;
      desiredPos.copy(center616).addScaledVector(localNormal, altitude);
      desiredPos.z += blastPullback * 0.75;

      desiredTarget.copy(center10005).lerp(new THREE.Vector3(0, 4, 0), 0.34 + progress * 0.18 + Math.min(0.48, impactBlast * 0.8));
      desiredUp.copy(localNormal).lerp(new THREE.Vector3(0, 1, 0), 0.22 + Math.min(0.78, impactBlast * 1.2)).normalize();
      desiredFov = 58 - progress * 4;
    } else if (shot === 'macro') {
      const sway = Math.sin(time * 0.11) * 18;
      const distZ = 370 - progress * 82 + impactBlast * 95;
      desiredPos.set(sway - 12, 34 + Math.cos(time * 0.09) * 10 + impactBlast * 22, distZ);
      desiredTarget.set(0, 0, 0);
      desiredUp.set(0, 1, 0);
      desiredFov = 38;
    } else if (shot === 'rift') {
      const chasmZ = 128 - progress * 22 + impactBlast * 165;
      const chasmY = -34 + Math.sin(time * 0.18) * 8 + impactBlast * 55;
      desiredPos.set(-10 + Math.cos(time * 0.15) * 6, chasmY, chasmZ);
      desiredTarget.set(2, 4 * (1 - Math.min(1, impactBlast)), 0);
      desiredUp.set(-0.08 * (1 - Math.min(1, impactBlast)), 1, 0.04).normalize();
      desiredFov = 56;
    } else if (shot === 'orbital') {
      const orbitAngle = 0.42 + time * 0.045;
      const rad = 250 - progress * 20 + impactBlast * 115;
      desiredPos.set(
        -Math.sin(orbitAngle) * rad * 0.52,
        155 + impactBlast * 48,
        Math.cos(orbitAngle) * rad * 0.88
      );
      desiredTarget.set(0, 0, 0);
      desiredUp.set(0, 1, 0);
      desiredFov = 44;
    }
  }

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function update(dt, state) {
    const { time, progress, impactBlast } = state;

    if (mode === 'free') {
      controls.update();
      currentPos.copy(camera.position);
      currentTarget.copy(controls.target);
      currentUp.copy(camera.up);
    } else {
      let targetShot = mode;
      if (mode === 'auto') {
        const nextAuto = resolveAutoShot(progress, impactBlast);
        if (nextAuto !== activeSubShot) {
          activeSubShot = nextAuto;
          // Smooth glide from orbital -> macro during aftermath, hard cut across distant pre-impact rigs
          transitionSnap = !(activeSubShot === 'macro' && impactBlast > 0.35);
          if (onModeChange) onModeChange(mode, getActiveShotLabel());
        }
        targetShot = activeSubShot;
      } else {
        activeSubShot = mode;
      }

      computePresetPose(targetShot, state);

      if (transitionSnap) {
        currentPos.copy(desiredPos);
        currentTarget.copy(desiredTarget);
        currentUp.copy(desiredUp);
        currentFov = desiredFov;
        transitionSnap = false;
      } else {
        const alpha = 1 - Math.exp(-dt * 2.8);
        currentPos.lerp(desiredPos, alpha);
        currentTarget.lerp(desiredTarget, alpha);
        currentUp.lerp(desiredUp, alpha).normalize();
        currentFov += (desiredFov - currentFov) * alpha;
      }

      camera.position.copy(currentPos);
      camera.up.copy(currentUp);
      if (Math.abs(camera.fov - currentFov) > 0.02) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(currentTarget);
    }

    if (!reducedMotion) {
      const preTremor = Math.pow(Math.max(0, (progress - 0.65) / 0.35), 2.2) * 0.45 * (1.0 - Math.min(1, impactBlast * 2.0));
      const contactTrauma = impactBlast > 0.001 ? Math.exp(-impactBlast * 4.5) * 1.9 : 0.0;
      const coreVanishTrauma = impactBlast > 0.47 ? Math.exp(-Math.abs(impactBlast - 0.52) * 12.0) * 2.2 : 0.0;
      const shakeAmp = preTremor + contactTrauma + coreVanishTrauma;

      if (shakeAmp > 0.005) {
        const sx = (Math.sin(time * 37.0) * 0.6 + Math.sin(time * 63.0) * 0.4) * shakeAmp;
        const sy = (Math.cos(time * 43.0) * 0.6 + Math.sin(time * 79.0) * 0.4) * shakeAmp;
        const sz = Math.sin(time * 51.0) * 0.5 * shakeAmp;
        camera.position.x += sx;
        camera.position.y += sy;
        camera.position.z += sz;
      }
    }
  }

  function getActiveShotLabel() {
    const names = {
      horizon: '近地仰望 · 末日苍穹',
      macro: '双星对撞 · 宇宙宏景',
      rift: '洛希裂谷 · 临界深渊',
      orbital: '极轨俯瞰 · 湮灭波前',
      free: '自由环绕视角'
    };
    if (mode === 'auto') {
      return `导演自动运镜（${names[activeSubShot] || ''}）`;
    }
    return names[mode] || '自由环绕视角';
  }

  function getMode() {
    return mode;
  }

  return {
    controls,
    setMode,
    getMode,
    getActiveShotLabel,
    update
  };
}
