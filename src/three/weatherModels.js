import * as THREE from 'three';

const _dummy = new THREE.Object3D();

function createRadialGlowTexture(innerColor, outerColor) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCloudCluster({
  color = 0xf4f8ff,
  emissive = 0x1e293b,
  emissiveIntensity = 0.14,
  roughness = 0.62,
  scale = 1,
}) {
  const group = new THREE.Group();
  const matMain = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.04,
    emissive,
    emissiveIntensity,
  });
  const matHighlight = new THREE.MeshStandardMaterial({
    color,
    roughness: Math.max(0.25, roughness - 0.25),
    metalness: 0.08,
    emissive,
    emissiveIntensity: emissiveIntensity * 0.8,
  });

  const puffs = [
    { pos: [0, 0.05, 0], r: 0.52, hi: true },
    { pos: [-0.48, -0.08, 0.06], r: 0.38, hi: false },
    { pos: [0.48, -0.06, 0.04], r: 0.4, hi: false },
    { pos: [-0.24, 0.28, -0.05], r: 0.36, hi: true },
    { pos: [0.22, 0.24, 0.08], r: 0.34, hi: true },
    { pos: [0, -0.18, 0.14], r: 0.35, hi: false },
    { pos: [-0.68, -0.22, -0.04], r: 0.25, hi: false },
    { pos: [0.68, -0.2, -0.04], r: 0.26, hi: false },
  ];

  const baseGeo = new THREE.SphereGeometry(1, 24, 20);
  puffs.forEach((p) => {
    const mesh = new THREE.Mesh(baseGeo, p.hi ? matHighlight : matMain);
    mesh.position.set(...p.pos);
    mesh.scale.setScalar(p.r);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // Grounding flat underside pillow
  const bellyGeo = new THREE.CylinderGeometry(0.68, 0.56, 0.28, 24);
  const belly = new THREE.Mesh(bellyGeo, matMain);
  belly.position.set(0, -0.24, 0);
  belly.receiveShadow = true;
  group.add(belly);

  group.scale.setScalar(scale);
  return group;
}

function buildSunAssembly(scale = 1) {
  const group = new THREE.Group();

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd147,
    emissive: 0xff9d00,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.15,
    clearcoat: 0.8,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 24), coreMat);
  core.castShadow = true;
  group.add(core);

  // Subtle orbiting corona ring
  const coronaMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffb703,
    emissiveIntensity: 0.6,
    roughness: 0.35,
    metalness: 0.55,
  });
  const coronaRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.032, 12, 48), coronaMat);
  coronaRing.rotation.x = Math.PI * 0.42;
  group.add(coronaRing);

  // Beveled extruded sun rays
  const rayShape = new THREE.Shape();
  rayShape.moveTo(-0.045, 0);
  rayShape.lineTo(0.045, 0);
  rayShape.lineTo(0.02, 0.22);
  rayShape.lineTo(-0.02, 0.22);
  rayShape.closePath();

  const rayGeo = new THREE.ExtrudeGeometry(rayShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  rayGeo.center();

  const rayMat = new THREE.MeshStandardMaterial({
    color: 0xffe066,
    emissive: 0xffaa00,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.45,
  });

  const raysGroup = new THREE.Group();
  const rayCount = 12;
  for (let i = 0; i < rayCount; i += 1) {
    const angle = (i / rayCount) * Math.PI * 2;
    const ray = new THREE.Mesh(rayGeo, rayMat);
    const radius = 0.82;
    ray.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    ray.rotation.z = angle - Math.PI / 2;
    raysGroup.add(ray);
  }
  group.add(raysGroup);

  // Soft volumetric glow sprite
  const glowTex = createRadialGlowTexture('rgba(255, 214, 102, 0.55)', 'rgba(255, 180, 30, 0)');
  if (glowTex) {
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(2.5, 2.5, 1);
    group.add(glow);
  }

  group.scale.setScalar(scale);
  return { group, raysGroup, coronaRing };
}

function buildMoonAssembly(scale = 1) {
  const group = new THREE.Group();

  // Sculpted crescent moon using ExtrudeGeometry for a crisp 3D beveled silhouette
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.62, -Math.PI * 0.42, Math.PI * 0.42, true);
  shape.absarc(0.32, 0.14, 0.52, Math.PI * 0.52, -Math.PI * 0.52, false);

  const moonGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.09,
    bevelSegments: 5,
    curveSegments: 32,
  });
  moonGeo.center();

  const moonMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6efff,
    emissive: 0x6b93d6,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.2,
    clearcoat: 0.4,
  });
  const crescent = new THREE.Mesh(moonGeo, moonMat);
  crescent.rotation.y = -0.25;
  crescent.castShadow = true;
  group.add(crescent);

  // Subtle lunar craters/accent spheres
  const craterMat = new THREE.MeshStandardMaterial({
    color: 0xc2d5f7,
    roughness: 0.72,
    metalness: 0.05,
  });
  [
    [-0.18, 0.18, 0.17, 0.075],
    [-0.25, -0.15, 0.15, 0.06],
    [0.02, -0.34, 0.14, 0.05],
  ].forEach(([x, y, z, r]) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), craterMat);
    c.position.set(x, y, z);
    c.scale.z = 0.45;
    group.add(c);
  });

  // Tilted orbital accent ring
  const orbitMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.65,
  });
  const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.018, 10, 48), orbitMat);
  orbitRing.rotation.set(Math.PI * 0.38, -0.3, 0.2);
  group.add(orbitRing);

  // Twinkling instanced stars
  const starGeo = new THREE.OctahedronGeometry(0.055, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.4,
  });
  const starCount = 24;
  const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
  const starSeeds = [];
  for (let i = 0; i < starCount; i += 1) {
    const angle = (i / starCount) * Math.PI * 2 + (i % 3) * 0.4;
    const rad = 0.95 + (i % 5) * 0.18;
    const y = ((i * 37) % 100) / 50 - 1;
    const baseScale = 0.55 + (i % 4) * 0.25;
    starSeeds.push({
      x: Math.cos(angle) * rad,
      y: y * 0.85,
      z: Math.sin(angle) * rad * 0.65 - 0.2,
      phase: i * 0.85,
      baseScale,
    });
    _dummy.position.set(starSeeds[i].x, starSeeds[i].y, starSeeds[i].z);
    _dummy.scale.setScalar(baseScale);
    _dummy.updateMatrix();
    stars.setMatrixAt(i, _dummy.matrix);
  }
  stars.computeBoundingSphere();
  group.add(stars);

  group.scale.setScalar(scale);
  return { group, orbitRing, stars, starSeeds };
}

function buildTeardropGeometry() {
  const pts = [
    new THREE.Vector2(0, -0.09),
    new THREE.Vector2(0.036, -0.055),
    new THREE.Vector2(0.042, -0.01),
    new THREE.Vector2(0.022, 0.045),
    new THREE.Vector2(0, 0.1),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

function buildLightningGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0.08, 0.55);
  shape.lineTo(-0.18, 0.08);
  shape.lineTo(0.02, 0.08);
  shape.lineTo(-0.14, -0.52);
  shape.lineTo(0.24, -0.02);
  shape.lineTo(0.03, -0.02);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildHorizonStage(icon) {
  const stage = new THREE.Group();
  const isNight = icon === 'moon' || icon === 'partly-night';
  const isStorm = icon === 'storm' || icon === 'rain';
  const isSnow = icon === 'snow';
  const isFog = icon === 'fog';

  // Rolling terrain hills (inspired by Samsung Weather's lakeside landscape)
  const hillGeo = new THREE.SphereGeometry(2.6, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const hillColor = isSnow
    ? 0xdbeafe
    : isNight
      ? 0x16243b
      : isStorm
        ? 0x1f2d3d
        : isFog
          ? 0x4b5d6b
          : 0x2f5e4e;
  const hillMat = new THREE.MeshStandardMaterial({
    color: hillColor,
    roughness: isSnow ? 0.85 : 0.92,
    metalness: 0.04,
  });
  const hillLeft = new THREE.Mesh(hillGeo, hillMat);
  hillLeft.position.set(-1.35, -2.55, -0.9);
  hillLeft.scale.set(1.25, 0.58, 0.85);
  hillLeft.receiveShadow = true;
  stage.add(hillLeft);

  const hillRight = new THREE.Mesh(hillGeo, hillMat);
  hillRight.position.set(1.45, -2.6, -1.25);
  hillRight.scale.set(1.35, 0.56, 0.9);
  hillRight.receiveShadow = true;
  stage.add(hillRight);

  // Calm reflective lake water plane
  const waterColor = isNight ? 0x0e1d36 : isStorm ? 0x1e2c3a : isFog ? 0x5c6e7c : 0x2a547e;
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: waterColor,
    roughness: 0.16,
    metalness: 0.45,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.92,
  });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.06, 48), waterMat);
  water.position.set(0, -1.32, -0.35);
  water.receiveShadow = true;
  stage.add(water);

  // Soft contact shadow disc directly beneath the hero weather model
  const shadowTex = createRadialGlowTexture('rgba(5, 10, 20, 0.45)', 'rgba(5, 10, 20, 0)');
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, -1.27, 0);
  stage.add(shadowPlane);

  return stage;
}

export function createWeatherSceneModel(icon) {
  const root = new THREE.Group();
  const hero = new THREE.Group();
  root.add(hero);

  const horizon = buildHorizonStage(icon);
  root.add(horizon);

  const animators = [];

  if (icon === 'sun') {
    const sun = buildSunAssembly(1.02);
    hero.add(sun.group);
    animators.push((t) => {
      sun.raysGroup.rotation.z = t * 0.22;
      sun.coronaRing.rotation.z = -t * 0.35;
      sun.group.position.y = Math.sin(t * 1.3) * 0.05;
    });
  } else if (icon === 'moon') {
    const moon = buildMoonAssembly(1.0);
    hero.add(moon.group);
    animators.push((t) => {
      moon.group.position.y = Math.sin(t * 1.1) * 0.05;
      moon.orbitRing.rotation.z = t * 0.25;
      moon.starSeeds.forEach((s, i) => {
        const pulse = 0.72 + Math.sin(t * 2.4 + s.phase) * 0.28;
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.rotation.y = t * 0.8 + s.phase;
        _dummy.scale.setScalar(s.baseScale * pulse);
        _dummy.updateMatrix();
        moon.stars.setMatrixAt(i, _dummy.matrix);
      });
      moon.stars.instanceMatrix.needsUpdate = true;
    });
  } else if (icon === 'partly-day') {
    const sun = buildSunAssembly(0.68);
    sun.group.position.set(0.46, 0.34, -0.32);
    hero.add(sun.group);

    const cloud = buildCloudCluster({ color: 0xf8fbff, roughness: 0.56, scale: 0.94 });
    cloud.position.set(-0.1, -0.1, 0.14);
    hero.add(cloud);

    animators.push((t) => {
      sun.raysGroup.rotation.z = t * 0.25;
      sun.coronaRing.rotation.z = -t * 0.3;
      cloud.position.x = -0.1 + Math.sin(t * 0.9) * 0.06;
      cloud.position.y = -0.1 + Math.cos(t * 1.2) * 0.04;
    });
  } else if (icon === 'partly-night') {
    const moon = buildMoonAssembly(0.66);
    moon.group.position.set(0.48, 0.34, -0.34);
    hero.add(moon.group);

    const cloud = buildCloudCluster({
      color: 0xcbd8ec,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.24,
      roughness: 0.65,
      scale: 0.92,
    });
    cloud.position.set(-0.12, -0.12, 0.16);
    hero.add(cloud);

    animators.push((t) => {
      moon.orbitRing.rotation.z = t * 0.25;
      cloud.position.x = -0.12 + Math.sin(t * 0.85) * 0.05;
      cloud.position.y = -0.12 + Math.cos(t * 1.1) * 0.035;
      moon.starSeeds.forEach((s, i) => {
        const pulse = 0.72 + Math.sin(t * 2.2 + s.phase) * 0.28;
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.scale.setScalar(s.baseScale * pulse);
        _dummy.updateMatrix();
        moon.stars.setMatrixAt(i, _dummy.matrix);
      });
      moon.stars.instanceMatrix.needsUpdate = true;
    });
  } else if (icon === 'cloud') {
    const backCloud = buildCloudCluster({
      color: 0xcbd5e1,
      emissive: 0x334155,
      emissiveIntensity: 0.18,
      roughness: 0.72,
      scale: 0.72,
    });
    backCloud.position.set(0.36, 0.22, -0.35);
    hero.add(backCloud);

    const mainCloud = buildCloudCluster({
      color: 0xf1f5f9,
      emissive: 0x334155,
      emissiveIntensity: 0.14,
      roughness: 0.58,
      scale: 1.0,
    });
    mainCloud.position.set(-0.1, -0.06, 0.1);
    hero.add(mainCloud);

    animators.push((t) => {
      mainCloud.position.x = -0.1 + Math.sin(t * 0.8) * 0.06;
      backCloud.position.x = 0.36 - Math.sin(t * 0.7) * 0.05;
      mainCloud.position.y = -0.06 + Math.cos(t * 1.1) * 0.035;
    });
  } else if (icon === 'rain') {
    const cloud = buildCloudCluster({
      color: 0x94a3b8,
      emissive: 0x1e293b,
      emissiveIntensity: 0.28,
      roughness: 0.68,
      scale: 0.96,
    });
    cloud.position.set(0, 0.28, 0);
    hero.add(cloud);

    const dropGeo = buildTeardropGeometry();
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    const dropCount = 18;
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const seeds = Array.from({ length: dropCount }, (_, i) => ({
      x: ((i % 6) - 2.5) * 0.24 + ((i * 17) % 10) * 0.015,
      z: (Math.floor(i / 6) - 1) * 0.22,
      offset: (i * 0.37) % 1,
      speed: 0.95 + (i % 4) * 0.15,
    }));
    drops.frustumCulled = false;
    hero.add(drops);

    // Water ripple rings at base
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 32), rippleMat);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = -0.78;
    hero.add(ripple);

    animators.push((t) => {
      cloud.position.y = 0.28 + Math.sin(t * 1.1) * 0.03;
      seeds.forEach((s, i) => {
        const cycle = (t * s.speed + s.offset) % 1;
        const y = 0.08 - cycle * 0.95;
        const scale = cycle > 0.88 ? (1 - cycle) * 8 : 1;
        _dummy.position.set(s.x, y, s.z);
        _dummy.rotation.set(0, 0, -0.14);
        _dummy.scale.setScalar(Math.max(0.01, scale));
        _dummy.updateMatrix();
        drops.setMatrixAt(i, _dummy.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;

      const rCycle = (t * 1.4) % 1;
      ripple.scale.setScalar(0.5 + rCycle * 1.8);
      rippleMat.opacity = (1 - rCycle) * 0.45;
    });
  } else if (icon === 'snow') {
    const cloud = buildCloudCluster({
      color: 0xe2e8f0,
      emissive: 0x475569,
      emissiveIntensity: 0.22,
      roughness: 0.72,
      scale: 0.94,
    });
    cloud.position.set(0, 0.3, 0);
    hero.add(cloud);

    const flakeGeo = new THREE.OctahedronGeometry(0.048, 0);
    const flakeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.35,
    });
    const flakeCount = 22;
    const flakes = new THREE.InstancedMesh(flakeGeo, flakeMat, flakeCount);
    const seeds = Array.from({ length: flakeCount }, (_, i) => ({
      x: ((i % 7) - 3) * 0.22,
      z: (Math.floor(i / 7) - 1) * 0.25,
      offset: (i * 0.29) % 1,
      speed: 0.36 + (i % 4) * 0.08,
      drift: i * 1.1,
    }));
    flakes.frustumCulled = false;
    hero.add(flakes);

    animators.push((t) => {
      cloud.position.y = 0.3 + Math.sin(t * 0.9) * 0.03;
      seeds.forEach((s, i) => {
        const cycle = (t * s.speed + s.offset) % 1;
        const y = 0.1 - cycle * 0.95;
        const x = s.x + Math.sin(t * 1.6 + s.drift) * 0.08;
        _dummy.position.set(x, y, s.z);
        _dummy.rotation.set(t * 0.8 + s.drift, t * 1.1, 0);
        _dummy.scale.setScalar(cycle > 0.9 ? (1 - cycle) * 10 : 1);
        _dummy.updateMatrix();
        flakes.setMatrixAt(i, _dummy.matrix);
      });
      flakes.instanceMatrix.needsUpdate = true;
    });
  } else if (icon === 'storm') {
    const cloud = buildCloudCluster({
      color: 0x64748b,
      emissive: 0x0f172a,
      emissiveIntensity: 0.35,
      roughness: 0.78,
      scale: 0.98,
    });
    cloud.position.set(0, 0.28, 0);
    hero.add(cloud);

    const boltMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
    });
    const bolt = new THREE.Mesh(buildLightningGeometry(), boltMat);
    bolt.position.set(0.05, -0.34, 0.16);
    bolt.scale.setScalar(0.85);
    hero.add(bolt);

    const dropGeo = buildTeardropGeometry();
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.3,
      roughness: 0.15,
      metalness: 0.2,
    });
    const dropCount = 14;
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const seeds = Array.from({ length: dropCount }, (_, i) => ({
      x: ((i % 5) - 2) * 0.28,
      z: (Math.floor(i / 5) - 1) * 0.22,
      offset: (i * 0.41) % 1,
      speed: 1.25 + (i % 3) * 0.2,
    }));
    drops.frustumCulled = false;
    hero.add(drops);

    animators.push((t) => {
      cloud.position.y = 0.28 + Math.sin(t * 1.4) * 0.03;
      const flash = Math.sin(t * 4.5) > 0.86 || Math.sin(t * 9.3) > 0.94 ? 2.2 : 0.75;
      boltMat.emissiveIntensity = flash;
      bolt.position.y = -0.34 + Math.sin(t * 2.2) * 0.02;

      seeds.forEach((s, i) => {
        const cycle = (t * s.speed + s.offset) % 1;
        const y = 0.05 - cycle * 0.95;
        _dummy.position.set(s.x, y, s.z);
        _dummy.rotation.set(0, 0, -0.18);
        _dummy.scale.setScalar(0.95);
        _dummy.updateMatrix();
        drops.setMatrixAt(i, _dummy.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
    });
  } else {
    // 'fog' / haze — directly inspired by Samsung Weather's misty horizon scene
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xfff1c9,
      emissive: 0xfde68a,
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.05,
      transparent: true,
      opacity: 0.85,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 20), orbMat);
    orb.position.set(0.28, 0.26, -0.35);
    hero.add(orb);

    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x64748b,
      emissiveIntensity: 0.18,
      roughness: 0.85,
      metalness: 0.02,
      transparent: true,
      opacity: 0.78,
    });
    const bands = [];
    const bandSpecs = [
      { y: 0.12, w: 1.55, z: 0.1, speed: 0.7 },
      { y: -0.14, w: 1.85, z: 0.2, speed: -0.55 },
      { y: -0.38, w: 1.4, z: 0.28, speed: 0.62 },
      { y: -0.6, w: 1.7, z: 0.14, speed: -0.45 },
    ];
    bandSpecs.forEach((b) => {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, b.w, 8, 18), bandMat);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set(0, b.y, b.z);
      hero.add(mesh);
      bands.push({ mesh, ...b });
    });

    animators.push((t) => {
      orb.position.y = 0.26 + Math.sin(t * 0.8) * 0.03;
      bands.forEach((b, i) => {
        b.mesh.position.x = Math.sin(t * Math.abs(b.speed) + i) * 0.14 * Math.sign(b.speed);
      });
    });
  }

  return {
    root,
    hero,
    horizon,
    update(elapsed) {
      animators.forEach((fn) => fn(elapsed));
    },
  };
}

export function disposeObject(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
}
