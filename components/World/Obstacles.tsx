import React, { useRef, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore, obstacleRefs } from '../../store';

// Configuration
const PILLAR_COUNT = 10; 
const PILLAR_GAP = 70; 
const MAX_LATERAL_OFFSET = 20; 

// Geometries
const PILLAR_WIDTH = 3;
const PILLAR_DEPTH = 3;
const WALL_WIDTH = 60; // Wide enough to block the side

// RING CONFIG
const RING_RADIUS = 8.0; // Very large gap for easier navigation
const RING_TUBE = 0.8;

// BASE SEPARATION for pillars (center to pillar center)
const BASE_SEPARATION = 7.25;

interface PillarPairData {
  id: number;
  z: number;
  gapX: number; 
  passed: boolean;
  type: 'pillar' | 'circle';
  currentSeparation: number; // For dynamic animation
}

export const Obstacles: React.FC = () => {
  const { viewport } = useThree();
  const playerZ = useRef(0);
  const incrementScore = useStore(state => state.incrementScore);
  const isPlaying = useStore(state => state.isPlaying);
  
  const lastGeneratedX = useRef(0);

  const getNextX = (prevX: number) => {
    const direction = Math.random() > 0.5 ? 1 : -1;
    const minShift = 8;
    const variableShift = Math.random() * 12;
    const shift = direction * (minShift + variableShift);

    let newX = prevX + shift;
    
    if (newX > MAX_LATERAL_OFFSET) newX = MAX_LATERAL_OFFSET - (Math.random() * 10);
    if (newX < -MAX_LATERAL_OFFSET) newX = -MAX_LATERAL_OFFSET + (Math.random() * 10);
    
    return newX;
  };
  
  const [obstacles, setObstacles] = useState<PillarPairData[]>(() => {
    const initialObstacles: PillarPairData[] = [];
    let currentX = 0;
    
    for (let i = 0; i < PILLAR_COUNT; i++) {
      if (i > 1) {
        currentX = getNextX(currentX);
      }
      
      // Determine type: First few are pillars, then random chance for circle
      const isCircle = i > 3 && Math.random() > 0.6;

      initialObstacles.push({
        id: i,
        z: -((i + 1) * PILLAR_GAP),
        gapX: currentX,
        passed: false,
        type: isCircle ? 'circle' : 'pillar',
        currentSeparation: BASE_SEPARATION
      });
    }
    
    lastGeneratedX.current = currentX;
    return initialObstacles;
  });

  // Refs for Instanced Meshes
  const pillarsRef = useRef<THREE.InstancedMesh>(null);
  const wallsRef = useRef<THREE.InstancedMesh>(null);
  const ringsRef = useRef<THREE.InstancedMesh>(null);
  
  // Geometries & Materials
  const geometryPillar = useMemo(() => new THREE.BoxGeometry(PILLAR_WIDTH, 40, PILLAR_DEPTH), []); 
  const materialPillar = useMemo(() => new THREE.MeshStandardMaterial({ 
    color: '#e6ccb2', roughness: 0.9, flatShading: true 
  }), []);

  // Transparent Wall Logic
  const geometryWall = useMemo(() => new THREE.PlaneGeometry(WALL_WIDTH, 40), []);
  const materialWall = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ff4400',
    transparent: true,
    opacity: 0.1, // Very subtle
    side: THREE.DoubleSide,
    roughness: 0.1
  }), []);

  // Circle/Ring Logic
  const geometryRing = useMemo(() => new THREE.TorusGeometry(RING_RADIUS, RING_TUBE, 12, 32), []);
  const materialRing = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffd700',
    emissive: '#ffaa00',
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.8
  }), []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!pillarsRef.current || !wallsRef.current || !ringsRef.current) return;
    
    playerZ.current = state.camera.position.z - 8; 

    const activeObstacles = [...obstacles];
    let needsUpdate = false;

    activeObstacles.forEach((obs, i) => {
      // --- ANIMATION LOGIC ---
      // Widen separation when player approaches
      const dist = obs.z - playerZ.current;
      
      let targetSeparation = BASE_SEPARATION;
      
      // If approaching (dist is negative, e.g. -60 to 0)
      if (dist > -60 && dist < 10) {
        // Linearly widen as we get closer
        const t = 1 - (Math.abs(dist) / 60); 
        // Reduced outward expansion from 6 to 3.5
        targetSeparation = BASE_SEPARATION + (Math.pow(t, 2) * 3.5);
      }
      
      obs.currentSeparation = targetSeparation;

      // --- PASSING LOGIC ---
      if (!obs.passed && obs.z > playerZ.current) {
        obs.passed = true;
        if (isPlaying) incrementScore();
      }

      // --- RECYCLING LOGIC ---
      if (obs.z > playerZ.current + 15) {
        const minZ = Math.min(...activeObstacles.map(o => o.z));
        
        obs.z = minZ - PILLAR_GAP; 
        obs.passed = false;
        
        const newX = getNextX(lastGeneratedX.current);
        obs.gapX = newX;
        lastGeneratedX.current = newX;
        
        // Randomize type again
        obs.type = Math.random() > 0.6 ? 'circle' : 'pillar';
        obs.currentSeparation = BASE_SEPARATION;
        
        needsUpdate = true;
      }
    });

    // --- COLLISION UPDATE ---
    obstacleRefs.current = activeObstacles
      .filter(o => !o.passed)
      .map(o => {
        // Calculate dynamic safe width based on current separation
        
        let safeWidth = 4.5; 
        
        if (o.type === 'pillar') {
            const innerEdgeDist = o.currentSeparation - (PILLAR_WIDTH / 2);
            // safeWidth is the radius from center gap.
            safeWidth = innerEdgeDist - 0.5;
        } else {
            safeWidth = RING_RADIUS - RING_TUBE;
        }

        return {
          z: o.z,
          x: o.gapX,
          width: safeWidth,
          type: o.type
        };
      });

    // --- VISUAL UPDATE ---
    let instanceIdx = 0;
    
    activeObstacles.forEach((obs) => {
      const xGap = obs.gapX;
      const isPillar = obs.type === 'pillar';
      const sep = obs.currentSeparation;
      
      // Determine scales based on type and passed state
      const pillarScale = (!obs.passed && isPillar) ? 1 : 0;
      const ringScale = (!obs.passed && !isPillar) ? 1 : 0;

      // --- PILLARS & WALLS ---
      // Left Pillar
      dummy.position.set(xGap - sep, 0, obs.z);
      dummy.scale.set(pillarScale, pillarScale, pillarScale);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pillarsRef.current!.setMatrixAt(instanceIdx, dummy.matrix);

      // Left Wall
      dummy.position.set(xGap - sep - (WALL_WIDTH / 2) - (PILLAR_WIDTH / 2), 0, obs.z);
      dummy.scale.set(pillarScale, pillarScale, pillarScale); 
      dummy.updateMatrix();
      wallsRef.current!.setMatrixAt(instanceIdx, dummy.matrix);

      instanceIdx++;

      // Right Pillar
      dummy.position.set(xGap + sep, 0, obs.z);
      dummy.scale.set(pillarScale, pillarScale, pillarScale);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pillarsRef.current!.setMatrixAt(instanceIdx, dummy.matrix);

      // Right Wall
      dummy.position.set(xGap + sep + (WALL_WIDTH / 2) + (PILLAR_WIDTH / 2), 0, obs.z);
      dummy.scale.set(pillarScale, pillarScale, pillarScale);
      dummy.updateMatrix();
      wallsRef.current!.setMatrixAt(instanceIdx, dummy.matrix);

      instanceIdx++;

      // --- RINGS ---
      // Lowered Y position by 2.5 units
      dummy.position.set(xGap, -2.5, obs.z);
      dummy.rotation.set(0, 0, state.clock.elapsedTime * 0.5); // Spin the ring
      dummy.scale.set(ringScale, ringScale, ringScale);
      dummy.updateMatrix();
      ringsRef.current!.setMatrixAt(activeObstacles.indexOf(obs), dummy.matrix);
    });

    pillarsRef.current.instanceMatrix.needsUpdate = true;
    wallsRef.current.instanceMatrix.needsUpdate = true;
    ringsRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {/* Pillars */}
      <instancedMesh 
        ref={pillarsRef} 
        args={[geometryPillar, materialPillar, PILLAR_COUNT * 2]} 
        castShadow 
        receiveShadow
        frustumCulled={false} 
      />
      {/* Transparent Walls */}
      <instancedMesh 
        ref={wallsRef} 
        args={[geometryWall, materialWall, PILLAR_COUNT * 2]} 
        frustumCulled={false} 
      />
      {/* Rings */}
      <instancedMesh 
        ref={ringsRef} 
        args={[geometryRing, materialRing, PILLAR_COUNT]} 
        castShadow 
        receiveShadow
        frustumCulled={false} 
      />
    </group>
  );
};