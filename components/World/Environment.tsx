import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const SkyShaderMaterial = {
  uniforms: {
    topColor: { value: new THREE.Color('#89CFF0') },
    bottomColor: { value: new THREE.Color('#FF9E80') },
    offset: { value: 33 },
    exponent: { value: 0.6 },
  },
  vertexShader: `
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 bottomColor;
    uniform float offset;
    uniform float exponent;
    varying vec3 vWorldPosition;
    void main() {
      float h = normalize( vWorldPosition + offset ).y;
      gl_FragColor = vec4( mix( bottomColor, topColor, max( pow( max( h , 0.0), exponent ), 0.0 ) ), 1.0 );
    }
  `,
};

// Cycle Configuration
const CYCLE_DURATION = 60; // Seconds for a full day
const TIME_OFFSET = 0; // Start at specific time if needed

interface TimePhase {
  time: number; // 0 to 1 position in cycle
  topColor: string;
  bottomColor: string;
  sunColor: string;
  fogColor: string;
  ambientGround: string;
  ambientSky: string;
  sunIntensity: number;
}

const PHASES: TimePhase[] = [
  { // Dawn/Morning (Soft)
    time: 0.0,
    topColor: '#89CFF0', // Light Blue
    bottomColor: '#FFCCBC', // Soft Peach
    sunColor: '#FFF5E1', // Warm White
    fogColor: '#FFCCBC',
    ambientSky: '#89CFF0',
    ambientGround: '#FFCCBC',
    sunIntensity: 1.5
  },
  { // Noon (Bright but soft)
    time: 0.25,
    topColor: '#4FC3F7', // Lighter Blue
    bottomColor: '#E1F5FE', // Very Light Blue
    sunColor: '#FFFFFF', // Bright White
    fogColor: '#E1F5FE',
    ambientSky: '#FFFFFF',
    ambientGround: '#E1F5FE',
    sunIntensity: 2.0
  },
  { // Evening/Sunset (Softer Pastels)
    time: 0.5,
    topColor: '#9575CD', // Soft Lavender/Purple
    bottomColor: '#FF8A65', // Soft Coral/Salmon
    sunColor: '#FFE082', // Soft Gold
    fogColor: '#FFAB91', // Soft Orange
    ambientSky: '#B39DDB',
    ambientGround: '#FFCCBC',
    sunIntensity: 1.2
  },
  { // Night (Dreamy not pitch black)
    time: 0.75,
    topColor: '#1A237E', // Midnight Blue
    bottomColor: '#3949AB', // Softer Indigo
    sunColor: '#C5CAE9', // Pale Indigo/White (Moon)
    fogColor: '#3949AB',
    ambientSky: '#3949AB',
    ambientGround: '#1A237E',
    sunIntensity: 0.6
  },
  { // Wrap around to Dawn (Duplicate of first for interpolation)
    time: 1.0,
    topColor: '#89CFF0',
    bottomColor: '#FFCCBC',
    sunColor: '#FFF5E1',
    fogColor: '#FFCCBC',
    ambientSky: '#89CFF0',
    ambientGround: '#FFCCBC',
    sunIntensity: 1.5
  }
];

export const Environment: React.FC = () => {
  const meshRef = useRef<THREE.Mesh>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);
  
  // Refs for lights and fog to update without re-rendering component
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const fogRef = useRef<THREE.Fog>(null);
  
  // Refs for Sun/Moon mesh
  const sunRef = useRef<THREE.Mesh>(null);
  const sunMatRef = useRef<THREE.MeshBasicMaterial>(null);

  // Helper colors for interpolation
  const colorA = useMemo(() => new THREE.Color(), []);
  const colorB = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    // 1. Update Skybox Position
    if (meshRef.current) {
      meshRef.current.position.copy(state.camera.position);
    }

    // 2. Calculate Cycle Time
    const time = (state.clock.elapsedTime + TIME_OFFSET) % CYCLE_DURATION;
    const t = time / CYCLE_DURATION; // 0 to 1

    // 3. Find current phase indices
    let idx = 0;
    for (let i = 0; i < PHASES.length - 1; i++) {
      if (t >= PHASES[i].time && t < PHASES[i+1].time) {
        idx = i;
        break;
      }
    }
    
    // 4. Interpolate
    const currentPhase = PHASES[idx];
    const nextPhase = PHASES[idx + 1];
    
    // Normalize t to 0-1 range between phases
    const range = nextPhase.time - currentPhase.time;
    const alpha = (t - currentPhase.time) / range;

    // --- APPLY COLORS ---

    // Sky Shader
    if (shaderMatRef.current) {
      colorA.set(currentPhase.topColor);
      colorB.set(nextPhase.topColor);
      shaderMatRef.current.uniforms.topColor.value.lerpColors(colorA, colorB, alpha);

      colorA.set(currentPhase.bottomColor);
      colorB.set(nextPhase.bottomColor);
      shaderMatRef.current.uniforms.bottomColor.value.lerpColors(colorA, colorB, alpha);
    }

    // Fog
    if (fogRef.current) {
      colorA.set(currentPhase.fogColor);
      colorB.set(nextPhase.fogColor);
      fogRef.current.color.lerpColors(colorA, colorB, alpha);
    }

    // Hemisphere Light (Ambient)
    if (hemiLightRef.current) {
      colorA.set(currentPhase.ambientSky);
      colorB.set(nextPhase.ambientSky);
      hemiLightRef.current.color.lerpColors(colorA, colorB, alpha); // Sky color

      colorA.set(currentPhase.ambientGround);
      colorB.set(nextPhase.ambientGround);
      hemiLightRef.current.groundColor.lerpColors(colorA, colorB, alpha); // Ground color
    }

    // Directional Light (Sun/Moon)
    if (dirLightRef.current) {
      colorA.set(currentPhase.sunColor);
      colorB.set(nextPhase.sunColor);
      dirLightRef.current.color.lerpColors(colorA, colorB, alpha);
      
      const intensity = THREE.MathUtils.lerp(currentPhase.sunIntensity, nextPhase.sunIntensity, alpha);
      dirLightRef.current.intensity = intensity;
    }
    
    // Sun/Moon Orb Position & Color
    if (sunRef.current) {
        // Keep it fixed relative to camera view but push it to the far plane
        sunRef.current.position.copy(state.camera.position);
        sunRef.current.position.z -= 180; // Push far back near clip plane (200)
        sunRef.current.position.y -= 10; // Lower near horizon
        
        // Update color
        if (sunMatRef.current) {
            colorA.set(currentPhase.sunColor);
            colorB.set(nextPhase.sunColor);
            sunMatRef.current.color.lerpColors(colorA, colorB, alpha);
        }
    }
  });

  return (
    <>
      <hemisphereLight
        ref={hemiLightRef}
        args={['#89CFF0', '#FF9E80', 1]} 
        position={[0, 50, 0]} 
      />
      <directionalLight
        ref={dirLightRef}
        position={[-10, 20, -50]} 
        intensity={1.5}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />

      <fog ref={fogRef} attach="fog" args={['#FF9E80', 20, 90]} />

      <mesh ref={meshRef} scale={[100, 100, 100]}>
        <sphereGeometry args={[1, 32, 32]} />
        <shaderMaterial
          ref={shaderMatRef}
          attach="material"
          args={[SkyShaderMaterial]}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>
      
      {/* Sun/Moon Orb - Render as background (depthWrite=false, renderOrder=-1) so pillars draw ON TOP */}
      <mesh ref={sunRef} renderOrder={-1}>
         <sphereGeometry args={[8, 32, 32]} />
         <meshBasicMaterial 
           ref={sunMatRef} 
           color="#FFFFFF" 
           fog={false} 
           transparent 
           opacity={0.8} 
           depthWrite={false}
         />
      </mesh>
    </>
  );
};