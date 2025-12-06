import * as THREE from "https://unpkg.com/three@0.155.0/build/three.module.js?module";
import { ImprovedNoise } from "https://unpkg.com/three@0.155.0/examples/jsm/math/ImprovedNoise.js?module";

const container = document.getElementById("app");
const speedValueEl = document.getElementById("speedValue");
const altitudeValueEl = document.getElementById("altitudeValue");
const minimapCanvas = document.getElementById("minimap");
const minimapCtx = minimapCanvas.getContext("2d");
const minimapState = {
  width: 220,
  height: 220,
  dpr: window.devicePixelRatio || 1,
};
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc5ff);
scene.fog = new THREE.Fog(0x9fc5ff, 200, 1800);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 800);
camera.position.set(0, 35, 70);

const hemiLight = new THREE.HemisphereLight(0xdfeffc, 0x1f3120, 0.75);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffffff, 0.9);
sunLight.position.set(-160, 220, 120);
sunLight.castShadow = true;
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 1000;
sunLight.shadow.camera.left = -420;
sunLight.shadow.camera.right = 420;
sunLight.shadow.camera.top = 420;
sunLight.shadow.camera.bottom = -420;
sunLight.shadow.mapSize.set(2048, 2048);
scene.add(sunLight);

const terrainSettings = {
  size: 4200,
  segments: 400,
  maxHeight: 22,
};

const MAP_UNITS = 100;
const MIN_RUNWAY_SPACING_UNITS = 5;
const RUNWAY_COUNT = 5;
const unitToWorldScale = terrainSettings.size / MAP_UNITS;
const minRunwaySpacingWorld = MIN_RUNWAY_SPACING_UNITS * unitToWorldScale;

const noise = new ImprovedNoise();
const noiseSeed = Math.random() * 50 + 10;
const yAxis = new THREE.Vector3(0, 1, 0);

function sampleBaseHeight(x, z) {
  const nx = (x + noiseSeed) * 0.008;
  const nz = (z - noiseSeed) * 0.008;
  let height = noise.noise(nx, nz, 0.5) * terrainSettings.maxHeight * 0.6;
  height += noise.noise(nx * 2.6, nz * 2.6, 1.3) * terrainSettings.maxHeight * 0.25;
  height += Math.sin((x + z) * 0.01) * 1.8;
  return height;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function getHeightAt(x, z) {
  let height = sampleBaseHeight(x, z);
  if (!runwayPlans.length) {
    return height;
  }
  for (const plan of runwayPlans) {
    const relX = x - plan.center.x;
    const relZ = z - plan.center.z;
    const localX = relX * plan.cosHeading + relZ * plan.sinHeading;
    const localZ = -relX * plan.sinHeading + relZ * plan.cosHeading;

    const halfLen = plan.length * 0.5;
    const halfWid = plan.width * 0.5;
    const lenOver = Math.max(0, Math.abs(localX) - halfLen);
    const widOver = Math.max(0, Math.abs(localZ) - halfWid);
    const over = Math.max(lenOver, widOver);

    if (over <= 0) {
      height = plan.surfaceHeight;
      continue;
    }

    if (over < plan.blendRadius) {
      const t = THREE.MathUtils.clamp(over / plan.blendRadius, 0, 1);
      const eased = smoothstep(1 - t);
      height = THREE.MathUtils.lerp(height, plan.surfaceHeight, eased);
    }
  }
  return height;
}

function buildTerrain() {
  const geometry = new THREE.PlaneGeometry(
    terrainSettings.size,
    terrainSettings.size,
    terrainSettings.segments,
    terrainSettings.segments
  );
  const position = geometry.attributes.position;
  const colors = [];
  let minH = Infinity;
  let maxH = -Infinity;
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getY(i);
    const height = getHeightAt(x, z);
    position.setZ(i, height);
    minH = Math.min(minH, height);
    maxH = Math.max(maxH, height);
  }
  geometry.computeVertexNormals();
  geometry.rotateX(-Math.PI / 2);
  const range = Math.max(1, maxH - minH);
  for (let i = 0; i < position.count; i += 1) {
    const height = position.getZ(i);
    const normalized = (height - minH) / range;
    const hue = THREE.MathUtils.lerp(0.33, 0.26, normalized);
    const lightness = THREE.MathUtils.lerp(0.35, 0.55, normalized);
    color.setHSL(hue, 0.6, lightness);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.95,
    metalness: 0.05,
  });
  const terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  scene.add(terrain);
}

const runwayPlans = [];
const runways = [];

function createRunwayTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1f1f24";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#2b2b34";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 28]);
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.rect(16, 16, canvas.width - 32, canvas.height - 32);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function computeRunwaySurfaceHeight(center, heading, length) {
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(yAxis, heading);
  const samples = [
    center.clone(),
    center.clone().add(forward.clone().multiplyScalar(length * 0.25)),
    center.clone().add(forward.clone().multiplyScalar(-length * 0.25)),
  ];
  let total = 0;
  samples.forEach((point) => {
    total += sampleBaseHeight(point.x, point.z);
  });
  return total / samples.length;
}

function generateRunwayPlans() {
  runwayPlans.length = 0;
  const half = terrainSettings.size / 2 - 400;
  const maxAttemptsPerRunway = 200;

  while (runwayPlans.length < RUNWAY_COUNT) {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < maxAttemptsPerRunway) {
      attempts += 1;
      const center = new THREE.Vector3(
        THREE.MathUtils.randFloatSpread(half * 2),
        0,
        THREE.MathUtils.randFloatSpread(half * 2)
      );
      let tooClose = false;
      for (const existing of runwayPlans) {
        if (center.distanceTo(existing.center) < minRunwaySpacingWorld) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const length = THREE.MathUtils.randFloat(140, 180) * 2;
      const width = THREE.MathUtils.randFloat(30, 36) * 1.5;
      const heading = THREE.MathUtils.degToRad(THREE.MathUtils.randFloat(0, 180));
      const surfaceHeight = computeRunwaySurfaceHeight(center, heading, length);
      runwayPlans.push({
        center,
        length,
        width,
        heading,
        cosHeading: Math.cos(heading),
        sinHeading: Math.sin(heading),
        surfaceHeight,
        blendRadius: Math.max(length, width) * 0.35,
        forward: new THREE.Vector3(0, 0, -1).applyAxisAngle(yAxis, heading),
      });
      placed = true;
    }
    if (!placed) {
      console.warn("Unable to place runway with desired spacing.");
      break;
    }
  }
}

function createRunways() {
  const texture = createRunwayTexture();
  runways.length = 0;
  runwayPlans.forEach((plan) => {
    const geometry = new THREE.BoxGeometry(plan.length, 0.3, plan.width);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.85,
      metalness: 0.05,
      color: 0x6c6c74,
    });
    material.map.repeat.set(plan.length / 30, plan.width / 12);
    const runway = new THREE.Mesh(geometry, material);
    runway.rotation.y = plan.heading;
    runway.position.set(plan.center.x, plan.surfaceHeight + geometry.parameters.height / 2, plan.center.z);
    runway.castShadow = false;
    runway.receiveShadow = true;
    scene.add(runway);
    const startOffset = -(plan.length * 0.5 - 8);
    const spawnPoint = plan.center.clone().add(plan.forward.clone().multiplyScalar(startOffset));
    spawnPoint.y = plan.surfaceHeight + 1.1;
    runways.push({
      mesh: runway,
      heading: plan.heading,
      length: plan.length,
      width: plan.width,
      center: runway.position.clone(),
      spawnPoint,
      spawnHeading: plan.heading,
    });
  });
}

function isPointNearRunway(x, z, margin = 13) {
  for (const runway of runways) {
    const local = new THREE.Vector3(x - runway.center.x, 0, z - runway.center.z);
    local.applyAxisAngle(yAxis, -runway.heading);
    const halfLen = runway.length / 2 + margin;
    const halfWid = runway.width / 2 + margin;
    if (Math.abs(local.x) <= halfLen && Math.abs(local.z) <= halfWid) {
      return true;
    }
  }
  return false;
}

function scatterTrees(count) {
  const trunkHeight = 3.4;
  const foliageHeight = 3.9;
  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.35, trunkHeight, 6);
  const foliageGeometry = new THREE.ConeGeometry(1.6, foliageHeight, 7);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5a3a1c, flatShading: true });
  const foliageMaterial = new THREE.MeshStandardMaterial({ color: 0x1f6a2c, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
  const foliage = new THREE.InstancedMesh(foliageGeometry, foliageMaterial, count);
  const dummy = new THREE.Object3D();
  const dummyFoliage = new THREE.Object3D();
  let placed = 0;
  let safety = 0;
  while (placed < count && safety < count * 8) {
    safety += 1;
    const x = THREE.MathUtils.randFloatSpread(terrainSettings.size - 40);
    const z = THREE.MathUtils.randFloatSpread(terrainSettings.size - 40);
    if (isPointNearRunway(x, z, 18)) continue;
    const height = getHeightAt(x, z);
    const scale = THREE.MathUtils.randFloat(0.8, 1.25);
    dummy.position.set(x, height + (trunkHeight * scale) / 2, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    dummyFoliage.position.set(x, height + trunkHeight * scale + (foliageHeight * scale) / 2, z);
    dummyFoliage.scale.setScalar(scale * THREE.MathUtils.randFloat(0.9, 1.1));
    dummyFoliage.rotation.y = dummy.rotation.y;
    dummyFoliage.updateMatrix();
    foliage.setMatrixAt(placed, dummyFoliage.matrix);
    placed += 1;
  }
  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  foliage.castShadow = true;
  scene.add(trunks);
  scene.add(foliage);
}

function createToyPlane() {
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff3dc,
    metalness: 0.2,
    roughness: 0.45,
  });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: 0xff8c5a,
    roughness: 0.4,
    metalness: 0.1,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x274a78,
    roughness: 0.3,
    metalness: 0.2,
  });
  const plane = new THREE.Group();

  const fuselageGeometry = new THREE.CylinderGeometry(0.7, 0.9, 7, 20);
  fuselageGeometry.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeometry, bodyMaterial);
  fuselage.castShadow = true;
  plane.add(fuselage);

  const noseGeometry = new THREE.ConeGeometry(1.1, 2, 20);
  noseGeometry.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeometry, accentMaterial);
  nose.position.z = -4.1;
  nose.castShadow = true;
  plane.add(nose);

  const wingGeometry = new THREE.BoxGeometry(8, 0.2, 1.6);
  const wings = new THREE.Mesh(wingGeometry, trimMaterial);
  wings.castShadow = true;
  plane.add(wings);

  const tailWingGeometry = new THREE.BoxGeometry(3, 0.2, 0.9);
  const tailWing = new THREE.Mesh(tailWingGeometry, trimMaterial);
  tailWing.position.z = 3.2;
  tailWing.position.y = 0.6;
  tailWing.castShadow = true;
  plane.add(tailWing);

  const finGeometry = new THREE.BoxGeometry(0.2, 1.8, 1);
  const fin = new THREE.Mesh(finGeometry, accentMaterial);
  fin.position.set(0, 1.2, 2.9);
  plane.add(fin);

  const propellerGeometry = new THREE.BoxGeometry(0.12, 2.6, 0.2);
  const propeller = new THREE.Mesh(propellerGeometry, new THREE.MeshStandardMaterial({ color: 0x111111 }));
  propeller.position.z = -4.8;
  plane.add(propeller);
  plane.userData.propeller = propeller;

  return plane;
}

const plane = createToyPlane();
scene.add(plane);

const planeState = {
  speed: 0,
  targetSpeed: 0,
  heading: 0,
  pitch: 0.04,
  roll: 0,
  minSpeed: 0,
  maxSpeed: 65,
};

const keyState = new Set();

function onKeyDown(event) {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === "KeyR") {
    resetPlane();
  }
  keyState.add(event.code);
}

function onKeyUp(event) {
  keyState.delete(event.code);
}

window.addEventListener("keydown", onKeyDown);
window.addEventListener("keyup", onKeyUp);

const cameraOffset = new THREE.Vector3(0, 4, 12);
const targetQuaternion = new THREE.Quaternion();
const forwardVector = new THREE.Vector3(0, 0, -1);
const chaseTarget = new THREE.Vector3();

function updatePlane(dt) {
  const yawInput = (keyState.has("ArrowLeft") || keyState.has("KeyA") ? 1 : 0) - (keyState.has("ArrowRight") || keyState.has("KeyD") ? 1 : 0);
  const throttleInput = (keyState.has("ArrowUp") ? 1 : 0) - (keyState.has("ArrowDown") ? 1 : 0);
  const pitchInput = (keyState.has("KeyS") ? 1 : 0) - (keyState.has("KeyW") ? 1 : 0);

  planeState.targetSpeed = THREE.MathUtils.clamp(
    planeState.targetSpeed + throttleInput * 20 * dt,
    planeState.minSpeed,
    planeState.maxSpeed
  );
  planeState.speed = THREE.MathUtils.damp(planeState.speed, planeState.targetSpeed, 2.8, dt);

  planeState.heading += yawInput * 0.9 * dt;
  const rollTarget = THREE.MathUtils.clamp(yawInput * 0.4, -0.5, 0.5);
  planeState.roll = THREE.MathUtils.damp(planeState.roll, rollTarget, 6, dt);
  planeState.pitch = THREE.MathUtils.clamp(planeState.pitch + pitchInput * 0.6 * dt, -0.55, 0.55);

  targetQuaternion.setFromEuler(new THREE.Euler(planeState.pitch, planeState.heading, planeState.roll, "YXZ"));
  plane.quaternion.slerp(targetQuaternion, 1 - Math.exp(-6 * dt));

  const forward = forwardVector.clone().applyQuaternion(plane.quaternion);
  plane.position.addScaledVector(forward, planeState.speed * dt);

  const ground = getHeightAt(plane.position.x, plane.position.z) + 2.2;
  if (plane.position.y < ground) {
    plane.position.y = ground;
  } else if (plane.position.y > 150) {
    plane.position.y = 150;
  }

  const half = terrainSettings.size / 2 - 10;
  if (plane.position.x > half) plane.position.x = -half;
  if (plane.position.x < -half) plane.position.x = half;
  if (plane.position.z > half) plane.position.z = -half;
  if (plane.position.z < -half) plane.position.z = half;

  if (plane.userData.propeller) {
    plane.userData.propeller.rotation.z += THREE.MathUtils.clamp(planeState.speed * 0.4, 10, 120) * dt;
  }
}

function updateCamera(dt) {
  const offsetWorld = cameraOffset.clone().applyQuaternion(plane.quaternion);
  const desiredPosition = plane.position.clone().add(offsetWorld);
  camera.position.lerp(desiredPosition, 1 - Math.exp(-3 * dt));
  const lookAhead = forwardVector.clone().applyQuaternion(plane.quaternion).multiplyScalar(20);
  chaseTarget.copy(plane.position).add(lookAhead);
  camera.lookAt(chaseTarget);
}

function updateHud() {
  speedValueEl.textContent = planeState.speed.toFixed(0);
  const altitude = Math.max(0, plane.position.y - getHeightAt(plane.position.x, plane.position.z));
  altitudeValueEl.textContent = altitude.toFixed(0);
}

function resizeMinimap() {
  const rect = minimapCanvas.getBoundingClientRect();
  minimapState.width = rect.width;
  minimapState.height = rect.height;
  minimapState.dpr = window.devicePixelRatio || 1;
  minimapCanvas.width = rect.width * minimapState.dpr;
  minimapCanvas.height = rect.height * minimapState.dpr;
}

function worldToMinimap(x, z) {
  const half = terrainSettings.size / 2;
  return {
    x: ((x + half) / terrainSettings.size) * minimapState.width,
    y: ((half - z) / terrainSettings.size) * minimapState.height,
  };
}

const planeForward = new THREE.Vector3();

function drawMinimap() {
  const ctx = minimapCtx;
  const { width, height, dpr } = minimapState;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#122014";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  const scale = width / terrainSettings.size;
  runways.forEach((runway) => {
    const pos = worldToMinimap(runway.center.x, runway.center.z);
    const len = runway.length * scale;
    const wid = runway.width * scale;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(-runway.heading);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(-len / 2, -wid / 2, len, wid);
    ctx.restore();
  });

  const planePos = worldToMinimap(plane.position.x, plane.position.z);
  planeForward.copy(forwardVector).applyQuaternion(plane.quaternion);
  const dirX = planeForward.x;
  const dirY = -planeForward.z;
  const angle = Math.atan2(dirX, -dirY);
  ctx.save();
  ctx.translate(planePos.x, planePos.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#f87171";
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(-5, 6);
  ctx.lineTo(5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function resetPlane() {
  if (!runways.length) return;
  const home = runways[0];
  plane.position.copy(home.spawnPoint);
  plane.position.y = home.spawnPoint.y;
  planeState.heading = home.spawnHeading;
  planeState.pitch = 0.01;
  planeState.roll = 0;
  planeState.speed = 0;
  planeState.targetSpeed = 0;
}

const clock = new THREE.Clock();

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  updatePlane(dt);
  updateCamera(dt);
  updateHud();
  drawMinimap();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function handleResize() {
  const { clientWidth, clientHeight } = container;
  renderer.setSize(clientWidth, clientHeight, false);
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
  resizeMinimap();
}

window.addEventListener("resize", handleResize);

function init() {
  handleResize();
  generateRunwayPlans();
  buildTerrain();
  createRunways();
  scatterTrees(4200);
  resetPlane();
  clock.start();
  animate();
}

init();

