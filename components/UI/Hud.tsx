import React from 'react';
import { useStore } from '../../store';

const Hud: React.FC = () => {
  const isPlaying = useStore((state) => state.isPlaying);
  const isGameOver = useStore((state) => state.isGameOver);
  const score = useStore((state) => state.score);
  const highScore = useStore((state) => state.highScore);
  const startGame = useStore((state) => state.startGame);
  const resetGame = useStore((state) => state.resetGame);

  // Initial Start Screen
  if (!isPlaying && !isGameOver) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none">
        <h1 className="text-5xl font-bold text-white tracking-widest drop-shadow-[0_0_10px_rgba(255,255,255,0.5)] mb-4">
          CLOUD GLIDER
        </h1>
        <div className="bg-white/10 backdrop-blur-sm p-6 rounded-xl border border-white/20 text-center animate-pulse">
          <p className="text-white text-lg font-light mb-2">Swipe to Fly</p>
          <p className="text-pink-200 text-sm">Avoid the Pillars</p>
          <p className="text-white/60 text-xs mt-4">Tap anywhere to start</p>
        </div>
        <div className="absolute bottom-8 text-white/50 text-sm">
          High Score: {highScore}
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 pointer-events-none p-6 flex flex-col justify-between">
      {/* Top HUD */}
      <div className="flex justify-between items-start w-full">
         {/* Score Counter (Center-ish but let's keep it prominent) */}
         <div className="text-6xl font-black text-white/90 drop-shadow-lg">
           {score}
         </div>
         
         {/* High Score (Top Right) */}
         <div className="flex flex-col items-end">
           <span className="text-xs text-white/60 uppercase tracking-widest">High Score</span>
           <span className="text-2xl font-bold text-white/80">{highScore}</span>
         </div>
      </div>

      {/* Game Over Screen */}
      {isGameOver && (
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col items-center justify-center pointer-events-auto transition-opacity duration-500">
          <h2 className="text-5xl font-bold text-red-400 mb-2 drop-shadow-md">GAME OVER</h2>
          <div className="bg-white/10 p-8 rounded-2xl backdrop-blur-md border border-white/10 flex flex-col items-center mb-8">
             <p className="text-white text-6xl font-black mb-2">{score}</p>
             <p className="text-white/60 uppercase tracking-widest text-sm mb-4">Score</p>
             
             <div className="w-full h-px bg-white/20 my-2"></div>
             
             <p className="text-amber-300 text-xl font-bold mt-2">{highScore}</p>
             <p className="text-amber-300/60 uppercase tracking-widest text-xs">Best</p>
          </div>
          
          <button 
            onClick={resetGame}
            className="px-8 py-3 bg-gradient-to-r from-pink-500 to-violet-500 text-white font-bold rounded-full shadow-lg hover:scale-105 active:scale-95 transition-transform"
          >
            Play Again
          </button>
        </div>
      )}
    </div>
  );
};

export default Hud;