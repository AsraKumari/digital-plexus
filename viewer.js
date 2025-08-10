import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { gsap } from "gsap";

// --- SETUP ---
const viewerContainer = document.getElementById('viewer-container');
const canvas = document.getElementById('bg-viewer');
const loaderElement = document.getElementById('viewer-loader');

// --- SCENE SETUP ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, viewerContainer.clientWidth / viewerContainer.clientHeight, 0.1, 1000);
camera.position.set(18, 12, 25);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setSize(viewerContainer.clientWidth, viewerContainer.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

// --- CONTROLS SETUP ---
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.minDistance = 1;
orbitControls.maxDistance = 80;
orbitControls.target.set(0, 3, 0);

const pointerControls = new PointerLockControls(camera, renderer.domElement);

// --- GLOBAL STATE & ASSETS ---
let activeControlMode = 'orbit';
let isTransitioning = false;
const clock = new THREE.Clock();
const lights = { sun: null, moon: null, ambient: null, interiorLights: [] };
let animatableObjects = { fan: null };

// --- Collision Detection & Movement State ---
const collidableMeshes = [];
const keys = { 'w': false, 'a': false, 's': false, 'd': false, ' ': false, 'shift': false };
const moveSpeed = 16.0; // Increased speed for faster movement
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

const materials = {
    wall: new THREE.MeshStandardMaterial({ color: 0xd3cbbd }),
    roof: new THREE.MeshStandardMaterial({ color: 0x6b4d3b }),
    floor: new THREE.MeshStandardMaterial({ color: 0xc2b2a4, roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x855E42 }),
    sofa: new THREE.MeshStandardMaterial({ color: 0x555555 }),
    window: new THREE.MeshStandardMaterial({ color: 0x87ceeb, transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.2 })
};

// --- UI ---
let dayNightButton, controlModeButton, walkModeOverlay, crosshair;

function createUI() {
    dayNightButton = document.createElement('button');
    dayNightButton.textContent = 'Switch to Night';
    dayNightButton.className = 'absolute top-4 right-4 p-2 px-4 bg-black/40 text-white border border-white/50 rounded-lg cursor-pointer z-10 backdrop-blur-sm transition-colors hover:bg-black/60';
    dayNightButton.addEventListener('click', () => {
        if (isTransitioning) return;
        const currentMode = dayNightButton.textContent.includes('Night') ? 'Night' : 'Day';
        switchLightingMode(currentMode);
    });
    viewerContainer.appendChild(dayNightButton);

    controlModeButton = document.createElement('button');
    controlModeButton.textContent = 'Enter Walk Mode';
    controlModeButton.className = 'absolute top-20 right-4 p-2 px-4 bg-black/40 text-white border border-white/50 rounded-lg cursor-pointer z-10 backdrop-blur-sm transition-colors hover:bg-black/60';
    controlModeButton.addEventListener('click', () => {
        if (isTransitioning) return;
        const newMode = activeControlMode === 'orbit' ? 'walk' : 'orbit';
        switchControlMode(newMode);
    });
    viewerContainer.appendChild(controlModeButton);

    walkModeOverlay = document.createElement('div');
    walkModeOverlay.className = 'absolute inset-0 bg-black/70 flex-col justify-center items-center text-white text-center p-8 z-20 backdrop-blur-sm cursor-pointer hidden';
    walkModeOverlay.innerHTML = `<h3 class="text-3xl font-bold mb-2" style="font-family: 'Russo One', sans-serif;">Walk Mode</h3><p class="text-lg mb-4">Click to control the camera.</p><div class="text-left max-w-xs mx-auto"><p><span class="font-bold w-16 inline-block">W, A, S, D</span> = Move</p><p><span class="font-bold w-16 inline-block">Mouse</span> = Look</p><p><span class="font-bold w-16 inline-block">Space</span> = Up</p><p><span class="font-bold w-16 inline-block">Shift</span> = Down</p></div>`;
    walkModeOverlay.addEventListener('click', () => pointerControls.lock());
    viewerContainer.appendChild(walkModeOverlay);

    crosshair = document.createElement('div');
    crosshair.className = 'absolute top-1/2 left-1/2 w-2 h-2 -translate-x-1/2 -translate-y-1/2 bg-white/70 rounded-full z-20 hidden';
    viewerContainer.appendChild(crosshair);

    pointerControls.addEventListener('lock', () => {
        walkModeOverlay.style.display = 'none';
        crosshair.style.display = 'block';
    });
    pointerControls.addEventListener('unlock', () => {
        crosshair.style.display = 'none';
        if (activeControlMode === 'walk') switchControlMode('orbit');
    });
}

// --- CONTROL & LIGHTING SWITCHING ---
function switchControlMode(mode) {
    activeControlMode = mode;
    isTransitioning = true;
    if (mode === 'walk') {
        controlModeButton.textContent = 'Exit Walk Mode';
        walkModeOverlay.style.display = 'flex';
        orbitControls.enabled = false;
        gsap.to(camera.position, { x: -6, y: 2, z: 8, duration: 1, onComplete: () => { isTransitioning = false; } });
    } else {
        controlModeButton.textContent = 'Enter Walk Mode';
        walkModeOverlay.style.display = 'none';
        pointerControls.unlock();
        orbitControls.enabled = true;
        gsap.to(camera.position, { x: 18, y: 12, z: 25, duration: 1, onComplete: () => { isTransitioning = false; } });
        orbitControls.target.set(0, 3, 0);
    }
}

function switchLightingMode(mode) {
    isTransitioning = true;
    dayNightButton.disabled = true;
    dayNightButton.textContent = 'Switching...';
    const duration = 2.5;
    const dayState = { ambient: 0.7, sun: 5.0, moon: 0.0, exposure: 1.0, bgColor: '#87ceeb', fogColor: '#87ceeb', windowEmissive: '#000000', interior: 0.0 };
    const nightState = { ambient: 0.1, sun: 0.0, moon: 0.3, exposure: 0.5, bgColor: '#0a192f', fogColor: '#0a192f', windowEmissive: '#ffdcb8', interior: 1.0 };
    const target = (mode === 'Day') ? dayState : nightState;
    gsap.to(lights.sun, { intensity: target.sun, duration });
    gsap.to(lights.moon, { intensity: target.moon, duration });
    gsap.to(lights.ambient, { intensity: target.ambient, duration });
    gsap.to(renderer, { toneMappingExposure: target.exposure, duration });
    const targetFogColor = new THREE.Color(target.fogColor);
    gsap.to(scene.fog.color, { r: targetFogColor.r, g: targetFogColor.g, b: targetFogColor.b, duration });
    gsap.to(viewerContainer, { backgroundColor: target.bgColor, duration });
    const targetWindowColor = new THREE.Color(target.windowEmissive);
    gsap.to(materials.window.emissive, { r: targetWindowColor.r, g: targetWindowColor.g, b: targetWindowColor.b, duration });
    lights.interiorLights.forEach(light => {
        gsap.to(light, { intensity: light.initialIntensity * target.interior, duration: duration * 0.8 });
    });
    setTimeout(() => {
        isTransitioning = false;
        dayNightButton.disabled = false;
        dayNightButton.textContent = `Switch to ${mode === 'Day' ? 'Night' : 'Day'}`;
    }, duration * 1000);
}

// --- KEYBOARD INPUT HANDLERS ---
const onKeyDown = (event) => {
    if (event.key.toLowerCase() in keys) keys[event.key.toLowerCase()] = true;
    if (event.key === 'Shift') keys['shift'] = true;
};
const onKeyUp = (event) => {
    if (event.key.toLowerCase() in keys) keys[event.key.toLowerCase()] = false;
    if (event.key === 'Shift') keys['shift'] = false;
};
document.addEventListener('keydown', onKeyDown);
document.addEventListener('keyup', onKeyUp);

// --- SCENE CREATION ---
const wallThickness = 0.3;
const floorHeight = 5;

function setupLights() {
    lights.ambient = new THREE.AmbientLight(0xffffff, 0);
    scene.add(lights.ambient);
    lights.sun = new THREE.DirectionalLight(0xffffff, 0);
    lights.sun.position.set(40, 50, 35);
    lights.sun.castShadow = true;
    lights.sun.shadow.mapSize.width = 4096;
    lights.sun.shadow.mapSize.height = 4096;
    lights.sun.shadow.camera.left = -40;
    lights.sun.shadow.camera.right = 40;
    lights.sun.shadow.camera.top = 40;
    lights.sun.shadow.camera.bottom = -40;
    scene.add(lights.sun);
    lights.moon = new THREE.DirectionalLight(0xbde3ff, 0);
    lights.moon.position.set(-30, 40, -25);
    lights.moon.castShadow = true;
    scene.add(lights.moon);
    const lightPositions = [
        {pos: [-4, 3, 2], intensity: 60}, 
        {pos: [6, 3, 6], intensity: 50},  
        {pos: [-4, 8, 2], intensity: 40}  
    ];
    lightPositions.forEach(p => {
        const light = new THREE.PointLight(0xffdcb8, 0, 15, 1);
        light.position.set(p.pos[0], p.pos[1], p.pos[2]);
        light.castShadow = true;
        light.initialIntensity = p.intensity;
        scene.add(light);
        lights.interiorLights.push(light);
    });
}

function createWall(w, h, openings = []) {
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-w / 2, -h / 2);
    wallShape.lineTo(w / 2, -h / 2);
    wallShape.lineTo(w / 2, h / 2);
    wallShape.lineTo(-w / 2, h / 2);
    wallShape.lineTo(-w / 2, -h / 2);
    openings.forEach(o => {
        const hole = new THREE.Path();
        const y = o.y - h / 2;
        hole.moveTo(o.x - o.w / 2, y);
        hole.lineTo(o.x + o.w / 2, y);
        hole.lineTo(o.x + o.w / 2, y + o.h);
        hole.lineTo(o.x - o.w / 2, y + o.h);
        wallShape.holes.push(hole);
    });
    const geometry = new THREE.ExtrudeGeometry(wallShape, { depth: wallThickness, bevelEnabled: false });
    const wallMesh = new THREE.Mesh(geometry, materials.wall);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    return wallMesh;
}

function createRoom(options) {
    const { width, depth, height, position, openings } = options;
    const room = new THREE.Group();
    room.position.set(position.x, position.y, position.z);
    
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, wallThickness, depth), materials.floor);
    floor.position.y = wallThickness / 2;
    floor.receiveShadow = true;
    room.add(floor);

    if (openings.back) { const wall = createWall(width, height, openings.back); wall.position.set(0, height / 2, -depth / 2 + wallThickness / 2); room.add(wall); collidableMeshes.push(wall); }
    if (openings.front) { const wall = createWall(width, height, openings.front); wall.position.set(0, height / 2, depth / 2 - wallThickness / 2); room.add(wall); collidableMeshes.push(wall); }
    if (openings.left) { const wall = createWall(depth, height, openings.left); wall.rotation.y = Math.PI / 2; wall.position.set(-width / 2 + wallThickness / 2, height / 2, 0); room.add(wall); collidableMeshes.push(wall); }
    if (openings.right) { const wall = createWall(depth, height, openings.right); wall.rotation.y = Math.PI / 2; wall.position.set(width / 2 - wallThickness / 2, height / 2, 0); room.add(wall); collidableMeshes.push(wall); }
    
    openings.front?.filter(o => o.type === 'window').forEach(o => room.add(createWindowGlass(o.x, o.y + o.h / 2, depth / 2, o.w, o.h)));
    openings.back?.filter(o => o.type === 'window').forEach(o => room.add(createWindowGlass(o.x, o.y + o.h / 2, -depth / 2, o.w, o.h)));
    openings.left?.filter(o => o.type === 'window').forEach(o => room.add(createWindowGlass(-width / 2, o.y + o.h / 2, o.x, o.w, o.h, Math.PI / 2)));
    openings.right?.filter(o => o.type === 'window').forEach(o => room.add(createWindowGlass(width / 2, o.y + o.h / 2, o.x, o.w, o.h, Math.PI / 2)));
    
    return room;
}

function createWindowGlass(x, y, z, w, h, rotY = 0) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), materials.window);
    glass.position.set(x, y, z);
    glass.rotation.y = rotY;
    return glass;
}

function createHouse() {
    const house = new THREE.Group();
    const livingRoom = createRoom({ width: 14, depth: 10, height: floorHeight, position: { x: -2, y: 0, z: 0 }, openings: { front: [{ type: 'door', x: -4, y: 0, w: 2, h: 4 }, { type: 'window', x: 2, y: 1.5, w: 5, h: 2.5 }], back: [{ type: 'window', x: 0, y: 1.5, w: 8, h: 2 }], left: [{ type: 'window', x: 0, y: 1.5, w: 5, h: 2 }], right: [{ type: 'archway', x: 0, y: 0, w: 4, h: 4.5 }] } });
    const diningRoom = createRoom({ width: 8, depth: 12, height: floorHeight, position: { x: 9, y: 0, z: -1 }, openings: { front: [{ type: 'window', x: 0, y: 1.5, w: 4, h: 2 }], right: [{ type: 'window', x: 0, y: 1.5, w: 6, h: 2 }], back: [], left: [] } });
    const bedroom = createRoom({ width: 14, depth: 10, height: floorHeight, position: { x: -2, y: floorHeight, z: 0 }, openings: { front: [{ type: 'window', x: 0, y: 1.5, w: 6, h: 2 }], back: [], left: [{ type: 'window', x: 0, y: 1.5, w: 4, h: 2 }], right: [] } });
    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.4, 10.5), materials.roof);
    mainRoof.position.set(-2, floorHeight * 2 + 0.2, 0);
    mainRoof.castShadow = true;
    const diningRoof = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.4, 12.5), materials.roof);
    diningRoof.position.set(9, floorHeight + 0.2, -1);
    diningRoof.castShadow = true;
    const stairs = createStairs();
    stairs.position.set(3, 0, -3.5);
    house.add(livingRoom, diningRoom, bedroom, mainRoof, diningRoof, stairs);
    scene.add(house);
}

function createStairs() {
    const stairs = new THREE.Group();
    const stepCount = 12;
    const stepWidth = 1.5, stepDepth = 0.4, stepHeight = floorHeight / stepCount;
    for (let i = 0; i < stepCount; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(stepWidth, stepHeight, stepDepth), materials.wood);
        step.position.set(0, i * stepHeight + stepHeight / 2, i * stepDepth);
        step.castShadow = true;
        stairs.add(step);
    }
    return stairs;
}

function createCeilingFan() {
    const fan = new THREE.Group();
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 16), materials.wall);
    fan.add(motor);
    for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(2, 0.05, 0.4), materials.wood);
        blade.position.y = -0.2;
        blade.position.x = 1;
        const pivot = new THREE.Object3D();
        pivot.add(blade);
        pivot.rotation.y = (Math.PI / 2) * i;
        fan.add(pivot);
    }
    return fan;
}

function createFurniture() {
    const furnitureGroup = new THREE.Group();
    
    // Living Room - Corrected Layout
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1.5), materials.sofa);
    sofaBase.position.set(-7, 0.5, 0);
    sofaBase.rotation.y = Math.PI / 2;
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 0.5), materials.sofa);
    sofaBack.position.set(-7.4, 1.5, 0);
    sofaBack.rotation.y = Math.PI / 2;
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 1.5), materials.wood);
    tableTop.position.set(-4, 0.8, 0);
    
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.5, 4, 0.5), materials.wood);
    shelf.position.set(-8.5, 2, -1);
    const tvConsole = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.8, 0.8), materials.wood);
    tvConsole.position.set(2, 0.4, -4.2);
    furnitureGroup.add(sofaBase, sofaBack, tableTop, shelf, tvConsole);
    collidableMeshes.push(sofaBase, tableTop, shelf, tvConsole);
    
    // Dining Room
    const diningTable = new THREE.Mesh(new THREE.BoxGeometry(3, 0.15, 1.8), materials.wood);
    diningTable.position.set(9, 1, 3);
    const chairPositions = [{ x: 8, z: 2 }, { x: 10, z: 2 }, { x: 8, z: 4 }, { x: 10, z: 4 }];
    chairPositions.forEach(pos => {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), materials.wood);
        chair.position.set(pos.x, 0.9, pos.z);
        furnitureGroup.add(chair);
    });
    const sideboard = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 0.8), materials.wood);
    sideboard.position.set(9, 0.75, -5.8);
    furnitureGroup.add(diningTable, sideboard);
    collidableMeshes.push(diningTable, sideboard);
    
    // Bedroom
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 4), materials.wood);
    bed.position.set(-6, floorHeight + 0.5, 2);
    const nightstand1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.8), materials.wood);
    nightstand1.position.set(-3.5, floorHeight + 0.5, 0);
    const nightstand2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.8), materials.wood);
    nightstand2.position.set(-3.5, floorHeight + 0.5, 4);
    const dresser = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 0.8), materials.wood);
    dresser.position.set(2, floorHeight + 1, -4.2);
    furnitureGroup.add(bed, nightstand1, nightstand2, dresser);
    collidableMeshes.push(bed, nightstand1, nightstand2, dresser);
    
    // Picture Frames
    const frame1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 0.1), materials.wood);
    frame1.position.set(-8.8, 3, 2);
    frame1.rotation.y = Math.PI / 2;
    const frame2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 0.1), materials.wood);
    frame2.position.set(12.8, 3, 2);
    frame2.rotation.y = -Math.PI / 2;
    furnitureGroup.add(frame1, frame2);
    
    // Ceiling Fan
    const fan = createCeilingFan();
    fan.position.set(-2, floorHeight - 0.5, 0);
    animatableObjects.fan = fan;
    furnitureGroup.add(fan);
    
    furnitureGroup.children.forEach(child => {
        child.castShadow = true;
        child.receiveShadow = true;
    });
    scene.add(furnitureGroup);
}

function createEnvironment() {
    scene.fog = new THREE.Fog(0x87ceeb, 1, 150);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x4f7942 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const drivewayMaterial = new THREE.MeshStandardMaterial({ color: 0x444444 });
    const driveway = new THREE.Mesh(new THREE.PlaneGeometry(5, 18), drivewayMaterial);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(-4, 0.01, 12);
    driveway.receiveShadow = true;
    scene.add(driveway);
}

function createDecorations() {
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4d3b });
    const leavesMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22 });
    for (let i = 0; i < 8; i++) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 3, 8), trunkMaterial);
        trunk.position.y = 1.5;
        trunk.castShadow = true;
        const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), leavesMaterial);
        leaves.position.y = 4;
        leaves.castShadow = true;
        tree.add(trunk, leaves);
        let x, z;
        do {
            x = THREE.MathUtils.randFloatSpread(70);
            z = THREE.MathUtils.randFloatSpread(70);
        } while (Math.abs(x) < 20 && Math.abs(z) < 20);
        tree.position.set(x, 0, z);
        scene.add(tree);
    }
}

function createVehicle() {
    const car = new THREE.Group();
    const carBodyMaterial = new THREE.MeshStandardMaterial({ color: 0xc1121f, metalness: 0.8, roughness: 0.2 });
    const carGlassMaterial = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 1, roughness: 0 });
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), carBodyMaterial);
    body.position.y = 0.5;
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 2.5), carGlassMaterial);
    cabin.position.y = 1.3;
    cabin.position.z = -0.2;
    cabin.castShadow = true;
    car.add(body, cabin);
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.2, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelPositions = [{ x: -1.1, y: 0.35, z: 1.2 }, { x: 1.1, y: 0.35, z: 1.2 }, { x: -1.1, y: 0.35, z: -1.2 }, { x: 1.1, y: 0.35, z: -1.2 }];
    wheelPositions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMaterial);
        wheel.position.set(pos.x, pos.y, pos.z);
        car.add(wheel);
    });
    car.position.set(-4, 0, 10);
    scene.add(car);
}

// --- INITIALIZATION & ANIMATION LOOP ---
function initializeSceneElements() {
    createEnvironment();
    createHouse();
    createFurniture();
    createDecorations();
    createVehicle();
    setupLights();
    
    viewerContainer.style.backgroundColor = '#87ceeb';
    scene.fog.color.set(0x87ceeb);
    lights.ambient.intensity = 0.7;
    lights.sun.intensity = 5.0;
    renderer.toneMappingExposure = 1.0;

    gsap.to(loaderElement, { opacity: 0, duration: 0.5, onComplete: () => {
        loaderElement.style.display = 'none';
    }});
}

function updatePlayer(delta) {
    const damping = 10.0;
    velocity.x -= velocity.x * damping * delta;
    velocity.z -= velocity.z * damping * delta;
    velocity.y -= velocity.y * damping * delta;

    direction.z = Number(keys['w']) - Number(keys['s']);
    direction.x = Number(keys['d']) - Number(keys['a']);
    direction.y = Number(keys[' ']) - Number(keys['shift']);
    direction.normalize(); 

    if (keys['w'] || keys['s']) velocity.z -= direction.z * moveSpeed * delta;
    if (keys['a'] || keys['d']) velocity.x -= direction.x * moveSpeed * delta;
    if (keys[' '] || keys['shift']) velocity.y -= direction.y * moveSpeed * delta;

    const worldDirection = new THREE.Vector3();
    camera.getWorldDirection(worldDirection);
    
    if (velocity.z !== 0) {
        const forwardDirection = worldDirection.clone().multiplyScalar(Math.sign(-velocity.z));
        raycaster.set(camera.position, forwardDirection);
        const intersections = raycaster.intersectObjects(collidableMeshes, true);
        if (intersections.length > 0 && intersections[0].distance < 0.8) {
             velocity.z = 0;
        }
    }
    if (velocity.x !== 0) {
        const rightDirection = worldDirection.clone().cross(camera.up).multiplyScalar(Math.sign(-velocity.x));
        raycaster.set(camera.position, rightDirection);
        const intersections = raycaster.intersectObjects(collidableMeshes, true);
        if (intersections.length > 0 && intersections[0].distance < 0.8) {
            velocity.x = 0;
        }
    }
    
    pointerControls.moveRight(-velocity.x * delta);
    pointerControls.moveForward(-velocity.z * delta);
    camera.position.y += -velocity.y * delta;
}

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();

    if (animatableObjects.fan) animatableObjects.fan.rotation.y += 0.05;

    if (activeControlMode === 'orbit') {
        orbitControls.update();
    } else if (activeControlMode === 'walk' && pointerControls.isLocked) {
        updatePlayer(delta);
    }

    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = viewerContainer.clientWidth / viewerContainer.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(viewerContainer.clientWidth, viewerContainer.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// --- START THE EXPERIENCE ---
function main() {
    console.log("Initializing Real Estate Viewer...");
    createUI();
    initializeSceneElements();
    animate();
}

main();
