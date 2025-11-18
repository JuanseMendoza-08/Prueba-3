import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true,alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
document.body.appendChild(VRButton.createButton(renderer));

// Skybox - con manejo de errores
const loaderCube = new THREE.CubeTextureLoader();
loaderCube.setPath('skybox/');
const skyboxTexture = loaderCube.load([
    'px.png', 'nx.png',
    'py.png', 'ny.png',
    'pz.png', 'nz.png'
]);
scene.background = skyboxTexture;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableRotate = false;
controls.enablePan = false;
controls.enableZoom = false;

/* ===========================
   🔊 AUDIO DE EXPLOSIÓN (con fallback)
   =========================== */
const explosionSound = new Audio();
explosionSound.src = "Explosion.mp3";
explosionSound.volume = 1;
explosionSound.preload = "auto";

function playExplosion() {
    try {
        const s = explosionSound.cloneNode();
        s.volume = 0.7;
        s.play().catch(e => console.log('Error audio:', e));
    } catch (error) {
        console.log('Audio no disponible');
    }
}

/* VARIABLES DEL JUEGO */
let nave = null;
let naveBox = new THREE.Box3();
let targetY = 3;
let targetX = 0;
let score = 0;
let bestScore = parseInt(localStorage.getItem("bestScore")) || 0;
let difficultySpeed = 0;
let cameraShakeIntensity = 0;
let respawnStarsNow = false;
let meteoritosActive = false;
let gamePaused = true; // Empezar pausado
let startTime = Date.now();
let gameTime = 0;
let velocidadBase = 1.2; // Velocidad base de meteoritos

const loaderFbx = new FBXLoader();
const textureLoader = new THREE.TextureLoader();

/* HUD MEJORADO */
const hud = document.createElement("div");
hud.style.position = "fixed";
hud.style.top = "10px";
hud.style.left = "10px";
hud.style.color = "#00FFEA";
hud.style.fontFamily = "'Courier New', monospace";
hud.style.fontSize = "18px";
hud.style.fontWeight = "bold";
hud.style.letterSpacing = "1px";
hud.style.textShadow = "0 0 8px #00FFF6, 0 0 16px #00FFF6";
hud.style.zIndex = "1000";
hud.style.pointerEvents = "none";
hud.style.backgroundColor = "rgba(0,0,0,0.5)";
hud.style.padding = "10px";
hud.style.borderRadius = "5px";
hud.innerHTML = `Puntuación: 0<br>Mejor: ${bestScore}<br>Velocidad: Normal`;
document.body.appendChild(hud);

/* BIENVENIDA MEJORADA */
const welcomeMsg = document.createElement("div");
welcomeMsg.style.position = "fixed";
welcomeMsg.style.top = "50%";
welcomeMsg.style.left = "50%";
welcomeMsg.style.transform = "translate(-50%, -50%)";
welcomeMsg.style.color = "#FFFF00";
welcomeMsg.style.fontFamily = "'Courier New', monospace";
welcomeMsg.style.fontSize = "36px";
welcomeMsg.style.fontWeight = "bold";
welcomeMsg.style.textAlign = "center";
welcomeMsg.style.textShadow = "0 0 15px #FFFF00, 0 0 30px #FFFF00";
welcomeMsg.style.letterSpacing = "3px";
welcomeMsg.style.zIndex = "1000";
welcomeMsg.style.backgroundColor = "rgba(0,0,0,0.8)";
welcomeMsg.style.padding = "30px";
welcomeMsg.style.borderRadius = "15px";
welcomeMsg.style.border = "3px solid #FFFF00";
welcomeMsg.innerHTML = "🚀 BIENVENIDO 🚀<br><span style='font-size: 16px; color: #00FFEA;'>El juego comenzará en 2 segundos...</span>";
document.body.appendChild(welcomeMsg);

/* GAME OVER MEJORADO */
const gameOverMsg = document.createElement("div");
gameOverMsg.style.position = "fixed";
gameOverMsg.style.top = "50%";
gameOverMsg.style.left = "50%";
gameOverMsg.style.transform = "translate(-50%, -50%)";
gameOverMsg.style.color = "#FF0055";
gameOverMsg.style.fontFamily = "'Courier New', monospace";
gameOverMsg.style.fontSize = "36px";
gameOverMsg.style.fontWeight = "bold";
gameOverMsg.style.textAlign = "center";
gameOverMsg.style.textShadow = "0 0 15px #FF0055, 0 0 30px #FF0055";
gameOverMsg.style.letterSpacing = "3px";
gameOverMsg.style.display = "none";
gameOverMsg.style.zIndex = "1000";
gameOverMsg.style.backgroundColor = "rgba(0,0,0,0.9)";
gameOverMsg.style.padding = "30px";
gameOverMsg.style.borderRadius = "15px";
gameOverMsg.style.border = "3px solid #FF0055";
gameOverMsg.innerHTML = "💥 GAME OVER 💥<br><span style='font-size: 16px; color: #FFFFFF;'>Reiniciando...</span>";
document.body.appendChild(gameOverMsg);

/* ESTRELLAS CON FALLBACK */
const stars = [];
function addStar() {
    const geo = new THREE.SphereGeometry(0.5, 6, 6); // Estrellas más pequeñas
    const mat = new THREE.MeshBasicMaterial({ 
        color: 0xffffff, 
        transparent: true 
    });
    const star = new THREE.Mesh(geo, mat);
    
    // Posición aleatoria en un área grande
    star.position.set(
        THREE.MathUtils.randFloatSpread(800),
        THREE.MathUtils.randFloatSpread(800),
        THREE.MathUtils.randFloatSpread(1500) - 500
    );
    
    star.userData.twinkleSpeed = THREE.MathUtils.randFloat(0.001, 0.008);
    star.userData.initialScale = THREE.MathUtils.randFloat(0.2, 1.0);
    star.scale.setScalar(star.userData.initialScale);
    
    scene.add(star);
    stars.push(star);
}

// Crear estrellas de fondo
for (let i = 0; i < 300; i++) {
    addStar();
}

/* NAVE - CORREGIDA PARA QUE SE VEA */
let naveCargada = false;

// Primero crear una nave básica inmediatamente
function crearNaveBasica() {
    const geo = new THREE.ConeGeometry(2, 6, 8);
    const mat = new THREE.MeshStandardMaterial({ 
        color: 0x00FF00,
        roughness: 0.7,
        metalness: 0.3,
        emissive: 0x003300
    });
    nave = new THREE.Mesh(geo, mat);
    nave.position.set(0, 0, 20);
    nave.rotation.x = Math.PI; // Rotar para que apunte hacia adelante
    scene.add(nave);
    naveBox = new THREE.Box3().setFromObject(nave);
    naveCargada = true;
    console.log('🚀 Nave básica creada inmediatamente');
}

// Crear nave básica de inmediato
crearNaveBasica();

// Luego intentar cargar el modelo FBX
const texturaNave = textureLoader.load("superttt.png", 
    () => console.log('✅ Textura nave cargada'),
    () => {
        console.log('❌ Error cargando textura nave');
        // Si falla la textura, usar color sólido
    }
);

loaderFbx.load("nave.fbx", 
    (object) => {
        console.log('✅ Modelo FBX cargado correctamente');
        
        // Remover la nave básica
        if (nave && naveCargada) {
            scene.remove(nave);
        }
        
        object.scale.set(0.03, 0.03, -0.03); // Escala ajustada
        object.position.set(0, 0, 20); // Posición más cercana a la cámara
        object.rotation.set(0, Math.PI, 0); // Rotación corregida
        
        object.traverse((child) => {
            if (child.isMesh) {
                console.log('🔧 Aplicando material a malla FBX');
                child.material = new THREE.MeshStandardMaterial({
                    map: texturaNave,
                    roughness: 0.8,
                    metalness: 0.2,
                    emissive: 0x111111
                });
            }
        });
        
        nave = object;
        scene.add(object);
        naveBox = new THREE.Box3().setFromObject(nave);
        naveCargada = true;
        console.log('🎯 Nave FBX agregada a la escena');
    },
    (progress) => {
        console.log('📥 Cargando nave FBX:', (progress.loaded / progress.total * 100).toFixed(1) + '%');
    },
    (error) => {
        console.error('❌ Error cargando nave FBX:', error);
        // Ya tenemos la nave básica, así que no hacemos nada
    }
);

/* METEORITOS CON FALLBACK */
const obstacles = [];
const meteorTexture = textureLoader.load("meteoro.jpg",
    () => console.log('✅ Textura meteorito cargada'),
    () => console.log('❌ Error cargando textura meteorito')
);

function createFallbackMeteorito() {
    const geo = new THREE.OctahedronGeometry(3, 0);
    const mat = new THREE.MeshStandardMaterial({ 
        color: 0x666666,
        roughness: 0.9,
        metalness: 0.1
    });
    const meteor = new THREE.Mesh(geo, mat);
    meteor.userData.box = new THREE.Box3();
    meteor.userData.puntosSumados = false;
    return meteor;
}

function resetObstacle(obj) {
    if (!naveCargada) return;
    
    // Nueva posición aleatoria pero más lejos
    obj.position.set(
        (Math.random() - 0.5) * 150, // X aleatorio
        (Math.random() - 0.5) * 100, // Y aleatorio  
        nave.position.z - 200 - Math.random() * 100 // Z detrás de la nave
    );
    
    // Velocidad basada en la velocidad base + dificultad
    const velocidadActual = velocidadBase + difficultySpeed;
    
    obj.userData.velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.4,
        velocidadActual
    );
    
    obj.userData.puntosSumados = false;
}

function addObstacle(path) {
    loaderFbx.load(path, 
        (obj) => {
            obj.scale.set(0.08, 0.08, 0.08);
            obj.userData.box = new THREE.Box3();
            obj.userData.puntosSumados = false;
            
            obj.traverse((child) => {
                if (child.isMesh) {
                    child.material = new THREE.MeshStandardMaterial({
                        map: meteorTexture,
                        roughness: 0.9,
                        metalness: 0.1
                    });
                }
            });
            
            resetObstacle(obj);
            scene.add(obj);
            obstacles.push(obj);
            console.log('💫 Meteorito FBX agregado');
        },
        null,
        (error) => {
            console.log('🔄 Creando meteorito fallback');
            const meteor = createFallbackMeteorito();
            resetObstacle(meteor);
            scene.add(meteor);
            obstacles.push(meteor);
        }
    );
}

// Crear meteoritos
for (let i = 0; i < 6; i++) {
    addObstacle("meteorito.fbx");
}

/* ILUMINACIÓN MEJORADA */
scene.add(new THREE.AmbientLight(0xffffff, 0.8)); // Más luz ambiental

const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(10, 10, 20); // Luz más cercana
dirLight.castShadow = true;
scene.add(dirLight);

const pointLight = new THREE.PointLight(0x00aaff, 0.8, 50);
pointLight.position.set(0, 0, 15);
scene.add(pointLight);

// Luz adicional para la nave
const naveLight = new THREE.PointLight(0x00ff88, 0.3, 20);
naveLight.position.set(0, 0, 25);
scene.add(naveLight);

/* CÁMARA */
camera.position.set(0, 0, 90); // Más cerca para ver mejor

/* CONTROLES */
window.addEventListener("mousemove", (e) => {
    if (gamePaused || !naveCargada) return;
    
    const rect = renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    
    targetX = nx * 30; // Rango de movimiento más amplio
    targetY = ny * 20;
});

// Controles táctiles para móvil
window.addEventListener("touchmove", (e) => {
    if (gamePaused || !naveCargada) return;
    e.preventDefault();
    
    const touch = e.touches[0];
    const rect = renderer.domElement.getBoundingClientRect();
    const nx = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((touch.clientY - rect.top) / rect.height) * 2 + 1;
    
    targetX = nx * 30;
    targetY = ny * 20;
});

/* SISTEMA DE DIFICULTAD PROGRESIVA */
function actualizarDificultad() {
    if (!gamePaused) {
        gameTime = (Date.now() - startTime) / 1000; // Tiempo en segundos
        
        // Aumentar velocidad cada 15 segundos
        if (gameTime > 15 && Math.floor(gameTime) % 15 === 0) {
            if (velocidadBase < 4.0) { // Límite máximo
                velocidadBase += 0.3;
                difficultySpeed += 0.1;
                
                // Actualizar HUD con nivel de velocidad
                let nivelVelocidad = "Normal";
                if (velocidadBase > 1.8) nivelVelocidad = "Rápido";
                if (velocidadBase > 2.5) nivelVelocidad = "Muy Rápido";
                if (velocidadBase > 3.5) nivelVelocidad = "EXTREMO!";
                
                hud.innerHTML = `Puntuación: ${score}<br>Mejor: ${bestScore}<br>Velocidad: ${nivelVelocidad}`;
                
                console.log(`🚀 Aumentando velocidad! Nivel: ${nivelVelocidad}`);
            }
        }
    }
}

/* GAME OVER - FUNCIÓN MEJORADA */
function triggerGameOver() {
    if (gamePaused) return; // Evitar múltiples triggers
    
    gamePaused = true;
    gameOverMsg.style.display = "block";
    cameraShakeIntensity = 8;
    
    console.log('💥 GAME OVER - Colisión detectada');
    
    // Crear explosión en la posición de la nave
    if (naveCargada && nave) {
        crearExplosion(nave.position);
        // Ocultar la nave temporalmente
        nave.visible = false;
    }
    
    // Reproducir sonido de explosión
    playExplosion();
    
    // Actualizar mejor puntuación
    if (score > bestScore) {
        bestScore = score;
        localStorage.setItem("bestScore", bestScore.toString());
        hud.innerHTML = `Puntuación: ${score}<br>Mejor: ${bestScore} 🎉<br>¡NUEVO RÉCORD!`;
    }
    
    // Reiniciar después de 2 segundos
    setTimeout(() => {
        location.reload();
    }, 2000);
}

/* PUNTOS ANIMADOS */
function spawnFloatingPoints(amount, x, y) {
    const pointDiv = document.createElement("div");
    pointDiv.style.position = "fixed";
    pointDiv.style.left = `${x}px`;
    pointDiv.style.top = `${y}px`;
    pointDiv.style.color = "#00FFEA";
    pointDiv.style.fontFamily = "'Courier New', monospace";
    pointDiv.style.fontSize = "18px";
    pointDiv.style.fontWeight = "bold";
    pointDiv.style.textShadow = "0 0 8px #00FFF6";
    pointDiv.style.pointerEvents = "none";
    pointDiv.style.zIndex = "1000";
    pointDiv.innerHTML = `+${amount}`;
    document.body.appendChild(pointDiv);
    
    let opacity = 1;
    let offsetY = 0;
    
    const floatAnim = setInterval(() => {
        offsetY -= 2;
        opacity -= 0.02;
        pointDiv.style.top = `${y + offsetY}px`;
        pointDiv.style.opacity = opacity;
        
        if (opacity <= 0) {
            clearInterval(floatAnim);
            pointDiv.remove();
        }
    }, 16);
}

/* EXPLOSIONES MEJORADAS */
const explosiones = [];
function crearExplosion(pos) {
    const cantidad = 80;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(cantidad * 3);
    const velocities = [];
    const colors = new Float32Array(cantidad * 3);
    
    for (let i = 0; i < cantidad; i++) {
        positions[i * 3] = pos.x;
        positions[i * 3 + 1] = pos.y;
        positions[i * 3 + 2] = pos.z;
        
        const speed = 1 + Math.random() * 2;
        velocities.push(
            (Math.random() - 0.5) * speed,
            (Math.random() - 0.5) * speed,
            (Math.random() - 0.5) * speed
        );
        
        // Colores de la explosión (rojo, naranja, amarillo)
        colors[i * 3] = 1.0;     // R
        colors[i * 3 + 1] = Math.random() * 0.5; // G
        colors[i * 3 + 2] = 0.0; // B
    }
    
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    
    const material = new THREE.PointsMaterial({
        size: 3,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 1,
        vertexColors: true,
        sizeAttenuation: true
    });
    
    const pts = new THREE.Points(geometry, material);
    pts.userData.vel = velocities;
    pts.userData.life = 1.2;
    pts.userData.maxLife = 1.2;
    scene.add(pts);
    explosiones.push(pts);
}

/* INICIAR JUEGO */
setTimeout(() => {
    welcomeMsg.style.display = "none";
    meteoritosActive = true;
    startTime = Date.now();
    gamePaused = false;
    console.log('🎮 Juego iniciado - Meteoritos activos');
}, 2000);

/* LOOP PRINCIPAL MEJORADO */
function animate() {
    requestAnimationFrame(animate);
    
    if (!gamePaused) {
        // Actualizar tiempo y dificultad
        actualizarDificultad();
        
        // Actualizar luz de la nave
        if (naveCargada && nave) {
            naveLight.position.copy(nave.position);
            naveLight.position.z += 5;
        }
        
        // Actualizar nave
        if (naveCargada && nave) {
            nave.position.x += (targetX - nave.position.x) * 0.1;
            nave.position.y += (targetY - nave.position.y) * 0.1;
            naveBox.setFromObject(nave);
            
            // Rotación suave basada en el movimiento
            nave.rotation.z = (targetX - nave.position.x) * 0.02;
            nave.rotation.x = (targetY - nave.position.y) * 0.01;
        }
        
        // Actualizar estrellas
        stars.forEach(star => {
            star.position.z += 1.5;
            star.material.opacity = Math.abs(Math.sin(Date.now() * star.userData.twinkleSpeed)) * 0.6 + 0.4;
            
            if (star.position.z > 300) {
                star.position.z = -600;
                star.position.x = THREE.MathUtils.randFloatSpread(800);
                star.position.y = THREE.MathUtils.randFloatSpread(800);
            }
        });
        
        // Actualizar meteoritos
        if (meteoritosActive && naveCargada) {
            obstacles.forEach((obs, index) => {
                obs.rotation.x += 0.015;
                obs.rotation.y += 0.01;
                obs.position.add(obs.userData.velocity);
                obs.userData.box.setFromObject(obs);
                
                // DETECCIÓN DE COLISIÓN
                if (nave && naveBox.intersectsBox(obs.userData.box)) {
                    console.log(`🚨 COLISIÓN DETECTADA con meteorito ${index}`);
                    triggerGameOver();
                    return;
                }
                
                // Respawn cuando pasan la nave (sumar puntos)
                if (obs.position.z > nave.position.z + 30 && !obs.userData.puntosSumados) {
                    score += 10;
                    bestScore = Math.max(score, bestScore);
                    obs.userData.puntosSumados = true;
                    
                    let nivelVelocidad = "Normal";
                    if (velocidadBase > 1.8) nivelVelocidad = "Rápido";
                    if (velocidadBase > 2.5) nivelVelocidad = "Muy Rápido";
                    if (velocidadBase > 3.5) nivelVelocidad = "EXTREMO!";
                    
                    hud.innerHTML = `Puntuación: ${score}<br>Mejor: ${bestScore}<br>Velocidad: ${nivelVelocidad}`;
                    spawnFloatingPoints(10, window.innerWidth / 2, window.innerHeight / 2);
                }
                
                // Eliminar meteoritos cuando llegan muy lejos
                if (obs.position.z > 400 || Math.abs(obs.position.x) > 200 || Math.abs(obs.position.y) > 200) {
                    resetObstacle(obs);
                }
            });
        }
        
        // Actualizar explosiones
        explosiones.forEach((expl, index) => {
            const positions = expl.geometry.attributes.position.array;
            const colors = expl.geometry.attributes.color.array;
            
            for (let i = 0; i < positions.length; i += 3) {
                positions[i] += expl.userData.vel[i];
                positions[i + 1] += expl.userData.vel[i + 1];
                positions[i + 2] += expl.userData.vel[i + 2];
                expl.userData.vel[i + 1] -= 0.02;
            }
            
            expl.userData.life -= 0.03;
            expl.material.opacity = expl.userData.life;
            expl.material.size = 3 * (expl.userData.life / expl.userData.maxLife);
            
            expl.geometry.attributes.position.needsUpdate = true;
            expl.geometry.attributes.color.needsUpdate = true;
            
            if (expl.userData.life <= 0) {
                scene.remove(expl);
                explosiones.splice(index, 1);
            }
        });
        
        // Sacudida de cámara
        if (cameraShakeIntensity > 0) {
            camera.position.x += (Math.random() - 0.5) * cameraShakeIntensity;
            camera.position.y += (Math.random() - 0.5) * cameraShakeIntensity;
            cameraShakeIntensity *= 0.85;
        }
    }
    
    renderer.render(scene, camera);
}

// Iniciar animación
animate();

/* RESPONSIVE */
window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Estilos CSS adicionales para el body
document.body.style.margin = '0';
document.body.style.padding = '0';
document.body.style.overflow = 'hidden';
document.body.style.background = '#000';

// Debug: Mostrar información en consola
console.log('🎯 Juego cargado - Esperando inicio...');
console.log('🚀 Nave básica creada inmediatamente');
console.log('💫 Meteoritos:', obstacles.length);
console.log('⭐ Estrellas:', stars.length);