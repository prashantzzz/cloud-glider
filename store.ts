import { create } from 'zustand';

interface GameState {
  isPlaying: boolean;
  isGameOver: boolean;
  score: number;
  highScore: number;
  speed: number;
  gameSpeedMultiplier: number;
  gameKey: number; // Used to force remount of game world on restart
  
  // Actions
  startGame: () => void;
  endGame: () => void;
  resetGame: () => void;
  incrementScore: () => void;
  setSpeedMultiplier: (mult: number) => void;
}

export const useStore = create<GameState>((set) => ({
  isPlaying: false,
  isGameOver: false,
  score: 0,
  highScore: typeof window !== 'undefined' ? parseInt(localStorage.getItem('cloud-glider-highscore') || '0') : 0,
  speed: 25,
  gameSpeedMultiplier: 1,
  gameKey: 0,

  startGame: () => set({ isPlaying: true, isGameOver: false, score: 0, gameSpeedMultiplier: 1 }),
  
  endGame: () => set((state) => {
    const newHighScore = Math.max(state.score, state.highScore);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cloud-glider-highscore', newHighScore.toString());
    }
    return { 
      isPlaying: false, 
      isGameOver: true, 
      gameSpeedMultiplier: 0.1,
      highScore: newHighScore
    };
  }),
  
  // Increment gameKey to force full world reset
  resetGame: () => set((state) => ({ 
    isPlaying: true, 
    isGameOver: false, 
    score: 0, 
    gameSpeedMultiplier: 1, 
    gameKey: state.gameKey + 1 
  })),
  
  incrementScore: () => set((state) => ({ score: state.score + 1 })),
  setSpeedMultiplier: (mult) => set({ gameSpeedMultiplier: mult }),
}));

export const obstacleRefs: {
  current: { z: number; x: number; width: number; type: 'pillar' | 'circle' }[];
} = {
  current: [],
};