import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Register the ScrollTrigger plugin with GSAP
gsap.registerPlugin(ScrollTrigger);

// --- Get DOM Elements ---
const heroSection = document.querySelector('#hero');
const heroContent = document.querySelector('#hero-content');
const canvas = document.querySelector('#bg');

// --- Basic Setup ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, heroSection.clientWidth / heroSection.clientHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: true,
});

renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(heroSection.clientWidth, heroSection.clientHeight);

// --- Responsive Configuration ---
let particleCount;
let initialCameraZ;

function setResponsiveConfig() {
    if (window.innerWidth < 768) { // Mobile devices
        particleCount = 100;
        initialCameraZ = 200;
    } else { // Desktop devices
        particleCount = 300;
        initialCameraZ = 250;
    }
    camera.position.set(0, 0, initialCameraZ);
}

// Set initial configuration
setResponsiveConfig();


// --- Plexus Effect ---
const particlesGeometry = new THREE.BufferGeometry();
const posArray = new Float32Array(particleCount * 3);

for (let i = 0; i < particleCount * 3; i++) {
    posArray[i] = (Math.random() - 0.5) * 500;
}
particlesGeometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));

const particlesMaterial = new THREE.PointsMaterial({
    size: 1.5,
    color: 0x00ffff, // Cyan
});
const particlesMesh = new THREE.Points(particlesGeometry, particlesMaterial);
scene.add(particlesMesh);

const linesGeometry = new THREE.BufferGeometry();
const linesMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.05,
});
const linesMesh = new THREE.LineSegments(linesGeometry, linesMaterial);
scene.add(linesMesh);

// --- Mouse Interaction ---
const mouse = new THREE.Vector2();
window.addEventListener('mousemove', (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
});

// --- Scroll-Based Animation ---
gsap.timeline({
    scrollTrigger: {
        trigger: "#hero",
        start: "top top",
        end: "bottom top",
        scrub: true,
    }
}).to(camera.position, { z: initialCameraZ + 150 }) // Adjust scroll zoom based on initial position
  .to(heroContent, { opacity: 0 }, "<");

// --- Responsiveness ---
window.addEventListener('resize', () => {
    // Note: We don't need to re-run setResponsiveConfig here unless we want to
    // dynamically add/remove particles on resize, which is complex.
    // This setup handles initial load for mobile/desktop correctly.
    
    camera.aspect = heroSection.clientWidth / heroSection.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(heroSection.clientWidth, heroSection.clientHeight);
}, false);

// --- Animation Loop ---
const clock = new THREE.Clock();
function animate() {
    const elapsedTime = clock.getElapsedTime();

    particlesMesh.rotation.y = elapsedTime * 0.1;
    particlesMesh.rotation.x = elapsedTime * 0.05;

    // Adjust mouse follow intensity based on screen size
    const mouseFollowIntensity = window.innerWidth < 768 ? 20 : 50;
    gsap.to(camera.position, {
        x: mouse.x * mouseFollowIntensity,
        y: mouse.y * mouseFollowIntensity,
        duration: 1,
        ease: 'power2.out'
    });
    camera.lookAt(scene.position);

    const positions = particlesMesh.geometry.attributes.position.array;
    const linePositions = [];
    const particleThreshold = 60;

    for (let i = 0; i < particleCount; i++) {
        for (let j = i + 1; j < particleCount; j++) {
            const dx = positions[i * 3] - positions[j * 3];
            const dy = positions[i * 3 + 1] - positions[j * 3 + 1];
            const dz = positions[i * 3 + 2] - positions[j * 3 + 2];
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

            if (dist < particleThreshold) {
                linePositions.push(
                    positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2],
                    positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2]
                );
            }
        }
    }
    linesMesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}

animate();
