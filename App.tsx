import React from 'react';
import GameCanvas from './components/GameCanvas';
import Hud from './components/UI/Hud';

const App: React.FC = () => {
  return (
    <div className="relative w-full h-full bg-slate-900 overflow-hidden select-none">
      <GameCanvas />
      <Hud />
    </div>
  );
};

export default App;