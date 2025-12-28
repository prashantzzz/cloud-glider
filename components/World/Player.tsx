import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree, ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { Trail } from '@react-three/drei';
import { useStore, obstacleRefs } from '../../store';

// --- SHADERS FOR CLOAK (Colors updated to match image) ---
const CloakVertexShader = `
  uniform float time;
  varying vec2 vUv;
  
  void main() {
    vUv = uv;
    vec3 pos = position;
    
    // Wave Math (Wind effect)
    float wave = sin(pos.x * 3.0 + time * 12.0) * 0.15;
    float flutter = cos(pos.x * 10.0 + time * 20.0) * 0.05;
    
    // Intensity increases towards the tail (vUv.y close to 0)
    // vUv.y = 1 is Shoulders (Narrow/Fixed). vUv.y = 0 is Tail (Wide/Flutter).
    float intensity = 1.0 - vUv.y; 
    
    // Apply wave to Z (up/down relative to cloak plane)
    pos.z += (wave + flutter) * intensity;
    
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CloakFragmentShader = `
  varying vec2 vUv;
  
  void main() {
    // Gradient: Sandy Gold to Pale Yellow
    vec3 colorTop = vec3(1.0, 0.75, 0.35); // Golden/Sandy (Shoulders)
    vec3 colorBottom = vec3(1.0, 0.9, 0.7); // Pale tip (Tail)
    
    // vUv.y 1 -> Top (Shoulders), 0 -> Bottom (Tail)
    // Mix so 1 is Gold, 0 is Pale
    vec3 finalColor = mix(colorBottom, colorTop, vUv.y);
    
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export const Player: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const playerMeshGroup = useRef<THREE.Group>(null);
  
  // References for the trail emission points
  const leftWingRef = useRef<THREE.Object3D>(null);
  const rightWingRef = useRef<THREE.Object3D>(null);
  const cloakMaterialRef = useRef<THREE.ShaderMaterial>(null);

  // Game State
  const isPlaying = useStore((state) => state.isPlaying);
  const isGameOver = useStore((state) => state.isGameOver);
  const initialSpeed = useStore((state) => state.speed);
  const multiplier = useStore((state) => state.gameSpeedMultiplier);
  const endGame = useStore((state) => state.endGame);
  const startGame = useStore((state) => state.startGame);

  // Constants
  const MOVEMENT_SPEED = 9.0; 
  const BANK_ANGLE = 1.0; 
  const PLAYER_RADIUS = 0.25; 
  const MOVEMENT_RANGE = 30; 
  
  // Acceleration Config
  const ACCELERATION_RATE = 0.5; // Units per second squared
  const MAX_SPEED = 75.0;

  // Mutable state
  const targetX = useRef(0);
  const currentZ = useRef(0);
  const currentSpeed = useRef(initialSpeed);
  
  // Input state
  const isDragging = useRef(false);
  const pointerOffset = useRef(0);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!isPlaying && !isGameOver) {
      startGame();
    }
    isDragging.current = true;
    pointerOffset.current = targetX.current - (e.pointer.x * MOVEMENT_RANGE);
  };

  useEffect(() => {
    const handlePointerUp = () => {
      isDragging.current = false;
    };
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);
  
  // Reset speed on mount (game restart)
  useEffect(() => {
    currentSpeed.current = initialSpeed;
  }, [initialSpeed]);

  // Memoize uniforms to prevent re-creation on every render which stops animation
  const cloakUniforms = useMemo(() => ({
    time: { value: 0 }
  }), []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    // Cap delta to 0.1s (100ms) to prevent massive jumps when returning from background
    const safeDelta = Math.min(delta, 0.1);
    const dt = safeDelta * multiplier;

    // --- ANIMATION UPDATE ---
    // Update Shader Time constantly so cloak flutters even on start screen
    if (cloakMaterialRef.current) {
      cloakMaterialRef.current.uniforms.time.value = state.clock.elapsedTime;
    }

    // --- CONTROLS ---
    if (!isGameOver) {
      if (isDragging.current) {
        const rawTarget = (state.pointer.x * MOVEMENT_RANGE) + pointerOffset.current;
        targetX.current = THREE.MathUtils.clamp(rawTarget, -MOVEMENT_RANGE, MOVEMENT_RANGE);
      } 
    }

    // --- PHYSICS & MOVEMENT ---
    const player = groupRef.current;

    if (isPlaying || isGameOver) {
      // Accelerate if playing
      if (isPlaying && currentSpeed.current < MAX_SPEED) {
        currentSpeed.current += ACCELERATION_RATE * dt;
      }
      
      currentZ.current -= currentSpeed.current * dt;
      player.position.z = currentZ.current;
    }

    // Lateral Movement
    const xDiff = targetX.current - player.position.x;
    player.position.x += xDiff * dt * MOVEMENT_SPEED;

    // Banking logic
    const targetRotation = -xDiff * BANK_ANGLE * 0.5; 
    
    if (playerMeshGroup.current) {
        playerMeshGroup.current.rotation.z = THREE.MathUtils.lerp(playerMeshGroup.current.rotation.z, targetRotation, dt * 5);
        // Tilt slightly downward for flight aerodynamic look
        playerMeshGroup.current.rotation.x = 0.15; 
    }

    // Camera Follow
    const cameraZOffset = 8;
    const cameraYOffset = 3;
    
    state.camera.position.z = player.position.z + cameraZOffset;
    state.camera.position.y = player.position.y + cameraYOffset;
    state.camera.position.x = player.position.x;
    state.camera.lookAt(player.position.x, player.position.y, player.position.z - 20);

    // --- COLLISION DETECTION ---
    if (isPlaying && !isGameOver) {
      const pPos = player.position;
      const obstacles = obstacleRefs.current;

      for (const obs of obstacles) {
        const depthDist = Math.abs(obs.z - pPos.z);
        
        // Dynamic detection range based on speed to prevent tunneling
        const detectionRange = Math.max(3.0, currentSpeed.current * dt * 2);
        
        if (depthDist < detectionRange) {
          if (pPos.z > obs.z) {
             const distFromGapCenter = Math.abs(pPos.x - obs.x);
             const safeRadius = obs.width; 
             
             // Check y-height for circle collision (simple check)
             let isSafeHeight = true;
             if (obs.type === 'circle') {
                 // Circle is at y = -2.5 (hardcoded in Obstacles.tsx)
             }

             if (distFromGapCenter > (safeRadius - PLAYER_RADIUS)) {
               endGame();
             }
          }
        }
      }
    }
  });

  // --- GEOMETRY CACHE ---
  // Adjusted for prone flying proportions
  const bodyGeo = useMemo(() => new THREE.BoxGeometry(0.35, 0.25, 0.5), []);
  const headGeo = useMemo(() => new THREE.SphereGeometry(0.16, 16, 16), []);
  const hairGeo = useMemo(() => new THREE.SphereGeometry(0.18, 12, 12), []); // Curly hair approximation
  const limbGeo = useMemo(() => new THREE.CapsuleGeometry(0.06, 0.45, 4, 8), []);
  const bootGeo = useMemo(() => new THREE.BoxGeometry(0.1, 0.12, 0.25), []);
  const bootRimGeo = useMemo(() => new THREE.BoxGeometry(0.12, 0.05, 0.14), []); // Fur top of boot
  const collarGeo = useMemo(() => new THREE.TorusGeometry(0.16, 0.08, 8, 16), []);

  // --- CUSTOM CLOAK GEOMETRY (Trapezium Taper) ---
  const cloakGeo = useMemo(() => {
    // Create plane with segments for the wave shader
    const geo = new THREE.PlaneGeometry(1.4, 1.8, 15, 15);
    const posAttribute = geo.attributes.position;
    const uvAttribute = geo.attributes.uv;
    
    // Modify vertices to create a trapezium shape (instead of triangle)
    for (let i = 0; i < posAttribute.count; i++) {
        const x = posAttribute.getX(i);
        const v = uvAttribute.getY(i);
        
        // v goes from 0 to 1.
        // Mesh rotated -90 X, so Y+ (v=1) is Front/Shoulders. Y- (v=0) is Back/Tail.
        // Desired: Narrower (but not point) at Shoulders (v=1), Wide at Tail (v=0).
        
        // Set shoulder width ratio to ~40% of full width
        const shoulderWidthRatio = 0.4;
        
        // Taper: Goes from 1.0 (at v=0) to shoulderWidthRatio (at v=1)
        const taper = 1.0 - (v * (1.0 - shoulderWidthRatio)); 
        
        posAttribute.setX(i, x * taper);
    }
    
    geo.computeVertexNormals();
    return geo;
  }, []);

  return (
    <group ref={groupRef} position={[0, 0, 0]}>
       {/* Input Catching Plane */}
       <mesh 
         position={[0, 0, -5]} 
         visible={false} 
         onPointerDown={handlePointerDown}
       >
         <planeGeometry args={[100, 100]} />
       </mesh>

       {/* Visual Wrapper */}
       <group ref={playerMeshGroup}>
       
          {/* --- 1. TORSO (Horizontal) --- */}
          <mesh geometry={bodyGeo} castShadow receiveShadow>
             <meshStandardMaterial color="#2c3e50" /> {/* Dark Blue/Grey Suit */}
          </mesh>

          {/* --- 2. HEAD (Positioned Front/Negative Z) --- */}
          <group position={[0, 0.05, -0.35]}>
             {/* Face */}
             <mesh geometry={headGeo} castShadow>
                <meshStandardMaterial color="#dba887" /> {/* Skin Tone */}
             </mesh>
             {/* Hair - Scaled for curly look */}
             <mesh position={[0, 0.05, 0]} scale={[1.05, 1, 1.1]} geometry={hairGeo} castShadow>
                <meshStandardMaterial color="#2d211a" roughness={1.0} /> {/* Dark Brown Hair */}
             </mesh>
          </group>

          {/* --- 3. COLLAR (White Fur) --- */}
          {/* Rotated to sit around the neck connection */}
          <mesh position={[0, 0.12, -0.25]} rotation={[Math.PI / 2.5, 0, 0]} geometry={collarGeo}>
             <meshStandardMaterial color="#f0f0f0" roughness={1} />
          </mesh>

          {/* --- 4. LEGS (Trailing Back/Positive Z) --- */}
          <group position={[0, 0, 0.25]}>
             {/* Left Leg */}
             <group position={[-0.12, 0, 0.2]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} geometry={limbGeo} castShadow>
                   <meshStandardMaterial color="#2c3e50" />
                </mesh>
                {/* Boot */}
                <group position={[0, 0, 0.3]}>
                   <mesh geometry={bootGeo} castShadow>
                      <meshStandardMaterial color="#795548" /> {/* Brown Boot */}
                   </mesh>
                   <mesh position={[0, 0.05, -0.05]} geometry={bootRimGeo} castShadow>
                       <meshStandardMaterial color="#a1887f" /> {/* Lighter Fur Trim */}
                   </mesh>
                </group>
             </group>

             {/* Right Leg */}
             <group position={[0.12, 0, 0.2]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} geometry={limbGeo} castShadow>
                   <meshStandardMaterial color="#2c3e50" />
                </mesh>
                {/* Boot */}
                <group position={[0, 0, 0.3]}>
                   <mesh geometry={bootGeo} castShadow>
                      <meshStandardMaterial color="#795548" />
                   </mesh>
                   <mesh position={[0, 0.05, -0.05]} geometry={bootRimGeo} castShadow>
                       <meshStandardMaterial color="#a1887f" />
                   </mesh>
                </group>
             </group>
          </group>

          {/* --- 5. ARMS (Tucked/Dive Pose) --- */}
          <group position={[0, -0.05, -0.1]}>
             <mesh position={[-0.28, 0, 0]} rotation={[Math.PI / 2, 0, -0.2]} geometry={limbGeo} castShadow>
                <meshStandardMaterial color="#2c3e50" />
             </mesh>
             <mesh position={[0.28, 0, 0]} rotation={[Math.PI / 2, 0, 0.2]} geometry={limbGeo} castShadow>
                <meshStandardMaterial color="#2c3e50" />
             </mesh>
             {/* Hands (Fists) */}
             <mesh position={[-0.32, 0, -0.25]} scale={[0.07, 0.07, 0.07]}>
                 <sphereGeometry />
                 <meshStandardMaterial color="#dba887" />
             </mesh>
             <mesh position={[0.32, 0, -0.25]} scale={[0.07, 0.07, 0.07]}>
                 <sphereGeometry />
                 <meshStandardMaterial color="#dba887" />
             </mesh>
          </group>

          {/* --- 6. CAPE (Flying) --- */}
          {/* Rotated -90 on X so it lays flat on top of the prone body */}
          <mesh 
            geometry={cloakGeo} 
            position={[0, 0.28, 0.72]} // MOVED FURTHER BACK (Z increase) and UP (Y increase)
            rotation={[-Math.PI / 2, 0, 0]} 
            castShadow 
            receiveShadow
          >
            <shaderMaterial
              ref={cloakMaterialRef}
              vertexShader={CloakVertexShader}
              fragmentShader={CloakFragmentShader}
              uniforms={cloakUniforms}
              side={THREE.DoubleSide}
            />
             
             {/* Trail Emitters - Moved to the wide tail edges at Y=-0.9 (Back) */}
             <object3D ref={leftWingRef} position={[-0.7, -0.9, 0]} />
             <object3D ref={rightWingRef} position={[0.7, -0.9, 0]} />
          </mesh>
       </group>

      {/* TRAILS */}
      <Trail
        width={0.6}
        length={5}
        color={new THREE.Color('#ffffff')} 
        attenuation={(t) => t * t}
        target={leftWingRef}
      />
      
      <Trail
        width={0.6}
        length={5}
        color={new THREE.Color('#ffffff')} 
        attenuation={(t) => t * t}
        target={rightWingRef}
      />

      <pointLight position={[0, 1, -1]} distance={3} intensity={1.5} color="#ffffff" />
    </group>
  );
};