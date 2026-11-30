import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWeatherSceneModel, disposeObject } from '../three/weatherModels.js';

/** @type {Record<string, { camPos: [number, number, number], target: [number, number, number], heroOffset: [number, number, number], horizonOpacity: number, horizonY: number }>} */
const VIEW_PRESETS = {
  horizon: {
    camPos: [-0.35, 0.05, 4.05],
    target: [-0.62, -0.22, -0.15],
    heroOffset: [0.68, 0.14, 0],
    horizonOpacity: 1.0,
    horizonY: 0,
  },
  sculpt: {
    camPos: [-0.45, 0.2, 3.35],
    target: [-0.55, -0.02, 0],
    heroOffset: [0.58, 0.05, 0],
    horizonOpacity: 0.0,
    horizonY: -0.6,
  },
  orbit: {
    camPos: [1.65, 1.5, 3.05],
    target: [-0.48, -0.16, 0],
    heroOffset: [0.55, 0.06, 0],
    horizonOpacity: 0.9,
    horizonY: 0,
  },
};

function detectSoftwareGl() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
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

const _targetVec = new THREE.Vector3();

export default function WeatherScene3D({ icon, view = 'horizon' }) {
  const mountRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const stateRef = useRef({
    icon,
    requestedIcon: icon,
    view,
    dragYaw: 0,
    dragPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    curYaw: 0,
    curPitch: 0,
    horizonMix: view === 'sculpt' ? 0 : 1,
  });

  useEffect(() => {
    stateRef.current.view = view;
  }, [view]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const isSoftwareGl = detectSoftwareGl();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();
    const width = container.clientWidth || 480;
    const height = container.clientHeight || 280;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 40);
    const initialPreset = VIEW_PRESETS[stateRef.current.view] ?? VIEW_PRESETS.horizon;
    camera.position.set(...initialPreset.camPos);
    camera.lookAt(...initialPreset.target);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4db, 2.0);
    keyLight.position.set(3.8, 4.8, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
    rimLight.position.set(-3.5, 2.4, -2.8);
    scene.add(rimLight);

    let activeModel = createWeatherSceneModel(stateRef.current.icon);
    activeModel.hero.position.set(...initialPreset.heroOffset);
    scene.add(activeModel.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const rebuildModel = (nextIcon) => {
      const prevPos = activeModel.hero.position.clone();
      scene.remove(activeModel.root);
      disposeObject(activeModel.root);
      activeModel = createWeatherSceneModel(nextIcon);
      activeModel.hero.position.copy(prevPos);
      scene.add(activeModel.root);
      stateRef.current.icon = nextIcon;
    };

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb) => {
      const gl = renderer.getContext();
      if (
        !gl ||
        typeof gl.fenceSync !== 'function' ||
        (typeof gl.isContextLost === 'function' && gl.isContextLost())
      ) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = reducedMotion ? 0 : clock.getElapsedTime();
      const st = stateRef.current;

      if (st.requestedIcon && st.requestedIcon !== st.icon) {
        rebuildModel(st.requestedIcon);
      }

      const preset = VIEW_PRESETS[st.view] ?? VIEW_PRESETS.horizon;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, preset.camPos[0], 5.5, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, preset.camPos[1], 5.5, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, preset.camPos[2], 5.5, delta);

      _targetVec.set(
        THREE.MathUtils.damp(_targetVec.x, preset.target[0], 5.5, delta),
        THREE.MathUtils.damp(_targetVec.y, preset.target[1], 5.5, delta),
        THREE.MathUtils.damp(_targetVec.z, preset.target[2], 5.5, delta),
      );
      camera.lookAt(_targetVec);

      activeModel.hero.position.x = THREE.MathUtils.damp(
        activeModel.hero.position.x,
        preset.heroOffset[0],
        5.5,
        delta,
      );
      activeModel.hero.position.y = THREE.MathUtils.damp(
        activeModel.hero.position.y,
        preset.heroOffset[1],
        5.5,
        delta,
      );
      activeModel.hero.position.z = THREE.MathUtils.damp(
        activeModel.hero.position.z,
        preset.heroOffset[2],
        5.5,
        delta,
      );

      const autoYaw = !reducedMotion && st.view === 'orbit' && !st.dragging ? elapsed * 0.35 : 0;
      st.curYaw = THREE.MathUtils.damp(st.curYaw, st.dragYaw + autoYaw, 7, delta);
      st.curPitch = THREE.MathUtils.damp(st.curPitch, st.dragPitch, 7, delta);
      activeModel.hero.rotation.y = st.curYaw;
      activeModel.hero.rotation.x = st.curPitch;

      st.horizonMix = THREE.MathUtils.damp(st.horizonMix, preset.horizonOpacity, 6, delta);
      activeModel.horizon.visible = st.horizonMix > 0.03;
      activeModel.horizon.position.y = THREE.MathUtils.damp(
        activeModel.horizon.position.y,
        preset.horizonY,
        6,
        delta,
      );
      activeModel.horizon.rotation.y = st.curYaw * 0.4;

      activeModel.update(elapsed);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 1 || rect.height <= 1) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      disposeObject(activeModel.root);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    stateRef.current.requestedIcon = icon;
  }, [icon]);

  const onPointerDown = (e) => {
    const st = stateRef.current;
    st.dragging = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.dragYaw += dx * 0.012;
    st.dragPitch = THREE.MathUtils.clamp(st.dragPitch + dy * 0.008, -0.45, 0.45);
  };

  const onPointerUp = (e) => {
    stateRef.current.dragging = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  return (
    <div
      ref={mountRef}
      className="scene3d-canvas"
      role="img"
      aria-label={`Interactive 3D ${icon} weather model (${view} view). Drag to rotate.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
