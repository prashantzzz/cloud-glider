import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export const Clouds: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  
  const CLOUD_COUNT = 12; // Reduced further
  
  const clouds = useMemo(() => {
    const temp = [];
    for (let i = 0; i < CLOUD_COUNT; i++) {
      // Create a "corridor" effect by ensuring x is large
      const isLeft = Math.random() > 0.5;
      const xBase = isLeft ? -25 : 25;
      const xOffset = Math.random() * 40;
      
      temp.push({
        x: xBase + (isLeft ? -xOffset : xOffset), // Push out to sides
        y: -25 + Math.random() * 10, 
        z: -Math.random() * 200,
        scale: 8 + Math.random() * 10, 
        rotationSpeed: (Math.random() - 0.5) * 0.02
      });
    }
    return temp;
  }, []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    const camZ = state.camera.position.z;
    
    clouds.forEach((cloud, i) => {
      if (cloud.z > camZ + 30) {
        cloud.z = camZ - 180 - Math.random() * 60;
        // Re-randomize side
        const isLeft = Math.random() > 0.5;
        const xBase = isLeft ? -25 : 25;
        const xOffset = Math.random() * 40;
        cloud.x = xBase + (isLeft ? -xOffset : xOffset);
      }
      
      dummy.position.set(cloud.x, cloud.y, cloud.z);
      dummy.rotation.x += cloud.rotationSpeed;
      dummy.rotation.y += cloud.rotationSpeed;
      dummy.scale.setScalar(cloud.scale);
      dummy.updateMatrix();
      
      meshRef.current!.setMatrixAt(i, dummy.matrix);
    });
    
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, CLOUD_COUNT]}>
      <dodecahedronGeometry args={[1, 0]} /> 
      <meshStandardMaterial 
        color="#ffffff" 
        flatShading 
        transparent 
        opacity={0.4}
        roughness={1}
      />
    </instancedMesh>
  );
};