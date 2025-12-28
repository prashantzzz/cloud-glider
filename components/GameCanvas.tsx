import React, { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment } from './World/Environment';
import { Player } from './World/Player';
import { Obstacles } from './World/Obstacles';
import { Clouds } from './World/Clouds';
import { useStore } from '../store';

const GameCanvas: React.FC = () => {
  const isPlaying = useStore((state) => state.isPlaying);
  const isGameOver = useStore((state) => state.isGameOver);
  const gameKey = useStore((state) => state.gameKey);

  return (
    <Canvas
      shadows
      camera={{ position: [0, 2, 10], fov: 45, near: 0.1, far: 200 }}
      dpr={[1, 1.5]} // Capped at 1.5 for performance
      gl={{ antialias: true, alpha: false }}
    >
      {/* Sky/Fog Environment is static and doesn't need resetting */}
      <Suspense fallback={null}>
        <Environment />
        <Clouds />
        
        {/* Game Logic Group - Remounts when gameKey changes (on restart) */}
        <group key={gameKey}>
          <Player />
          
          {(isPlaying || isGameOver) && (
            <Obstacles />
          )}
        </group>
      </Suspense>
    </Canvas>
  );
};

export default GameCanvas;