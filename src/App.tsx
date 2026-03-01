import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, 
  Timer, 
  RotateCcw, 
  Play, 
  Pause, 
  ChevronRight, 
  Info,
  X,
  Zap
} from 'lucide-react';

// --- Constants ---
const COLS = 6;
const ROWS = 10;
const INITIAL_ROWS = 4;
const TARGET_MIN = 10;
const TARGET_MAX = 30;
const TIME_LIMIT = 15; // Seconds for Time Mode

type GameMode = 'classic' | 'time';

interface BlockData {
  id: string;
  value: number;
  color: string;
}

const COLORS = [
  'bg-emerald-500',
  'bg-blue-500',
  'bg-indigo-500',
  'bg-violet-500',
  'bg-rose-500',
  'bg-amber-500',
];

// --- Utilities ---
const generateId = () => Math.random().toString(36).substring(2, 9);
const getRandomValue = () => Math.floor(Math.random() * 9) + 1;
const getRandomColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];

export default function App() {
  // --- State ---
  const [grid, setGrid] = useState<(BlockData | null)[][]>([]);
  const [selected, setSelected] = useState<{ r: number; c: number }[]>([]);
  const [target, setTarget] = useState(0);
  const [score, setScore] = useState(0);
  const [mode, setMode] = useState<GameMode | null>(null);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [highScore, setHighScore] = useState(0);
  const [showTutorial, setShowTutorial] = useState(false);

  // --- Refs ---
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // --- Logic ---

  // Initialize Grid
  const initGame = useCallback((gameMode: GameMode) => {
    const newGrid: (BlockData | null)[][] = Array.from({ length: ROWS }, () => 
      Array.from({ length: COLS }, () => null)
    );

    // Fill bottom rows
    for (let r = ROWS - 1; r >= ROWS - INITIAL_ROWS; r--) {
      for (let c = 0; c < COLS; c++) {
        newGrid[r][c] = {
          id: generateId(),
          value: getRandomValue(),
          color: getRandomColor(),
        };
      }
    }

    setGrid(newGrid);
    setMode(gameMode);
    setScore(0);
    setIsGameOver(false);
    setIsPaused(false);
    setSelected([]);
    setTimeLeft(TIME_LIMIT);
    generateTarget(newGrid);
  }, []);

  // Generate a target that is definitely achievable from current grid
  const generateTarget = (currentGrid: (BlockData | null)[][]) => {
    const flatGrid = currentGrid.flat().filter(b => b !== null) as BlockData[];
    if (flatGrid.length === 0) {
      setTarget(Math.floor(Math.random() * (TARGET_MAX - TARGET_MIN)) + TARGET_MIN);
      return;
    }

    // Try to pick 2-4 random blocks and sum them
    const numToSum = Math.min(flatGrid.length, Math.floor(Math.random() * 3) + 2);
    const shuffled = [...flatGrid].sort(() => 0.5 - Math.random());
    const sum = shuffled.slice(0, numToSum).reduce((acc, b) => acc + b.value, 0);
    
    // Clamp target to reasonable range
    setTarget(Math.max(TARGET_MIN, Math.min(TARGET_MAX, sum)));
  };

  // Add a new row at the bottom and push everything up
  const addNewRow = useCallback(() => {
    setGrid(prev => {
      if (prev.length === 0) return prev;
      
      // Check if top row has any items - if so, game over
      if (prev[0].some(cell => cell !== null)) {
        setIsGameOver(true);
        return prev;
      }

      const nextGrid = Array.from({ length: ROWS }, () => 
        Array.from({ length: COLS }, () => null as BlockData | null)
      );

      // Shift everything up
      for (let r = 0; r < ROWS - 1; r++) {
        nextGrid[r] = [...prev[r + 1]];
      }
      
      // New row at the bottom
      nextGrid[ROWS - 1] = Array.from({ length: COLS }, () => ({
        id: generateId(),
        value: getRandomValue(),
        color: getRandomColor(),
      }));

      // Re-check game over after shift
      if (nextGrid[0].some(cell => cell !== null)) {
        setIsGameOver(true);
      }

      return nextGrid;
    });
    
    // Reset timer with slight difficulty scaling
    if (mode === 'time') {
      const speedUp = Math.min(5, Math.floor(score / 500));
      setTimeLeft(Math.max(5, TIME_LIMIT - speedUp));
    }
  }, [mode, score]);

  // Handle Block Click
  const handleBlockClick = (r: number, c: number) => {
    if (isGameOver || isPaused || !grid[r][c]) return;

    const isSelected = selected.some(s => s.r === r && s.c === c);
    let newSelected;

    if (isSelected) {
      newSelected = selected.filter(s => !(s.r === r && s.c === c));
    } else {
      newSelected = [...selected, { r, c }];
    }

    const currentSum = newSelected.reduce((acc, s) => acc + (grid[s.r][s.c]?.value || 0), 0);

    if (currentSum === target) {
      // Success!
      handleSuccess(newSelected);
    } else if (currentSum > target) {
      // Over target - clear selection or keep last? Let's clear for challenge
      setSelected([]);
    } else {
      setSelected(newSelected);
    }
  };

  const handleSuccess = (matched: { r: number; c: number }[]) => {
    setScore(prev => prev + matched.length * 10);
    
    setGrid(prev => {
      const nextGrid = prev.map(row => [...row]);
      matched.forEach(({ r, c }) => {
        nextGrid[r][c] = null;
      });

      // Gravity: blocks fall down
      for (let c = 0; c < COLS; c++) {
        let emptyRow = ROWS - 1;
        for (let r = ROWS - 1; r >= 0; r--) {
          if (nextGrid[r][c] !== null) {
            const temp = nextGrid[r][c];
            nextGrid[r][c] = null;
            nextGrid[emptyRow][c] = temp;
            emptyRow--;
          }
        }
      }
      return nextGrid;
    });

    setSelected([]);
    
    // Mode specific logic
    if (mode === 'classic') {
      addNewRow();
    } else {
      const speedUp = Math.min(5, Math.floor(score / 500));
      setTimeLeft(Math.max(5, TIME_LIMIT - speedUp));
    }

    // New target
    setTimeout(() => {
      setGrid(current => {
        generateTarget(current);
        return current;
      });
    }, 100);
  };

  // Timer Effect
  useEffect(() => {
    if (mode === 'time' && !isGameOver && !isPaused) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            addNewRow();
            return TIME_LIMIT;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [mode, isGameOver, isPaused, addNewRow]);

  // High Score
  useEffect(() => {
    const saved = localStorage.getItem('sumstack_highscore');
    if (saved) setHighScore(parseInt(saved));
  }, []);

  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem('sumstack_highscore', score.toString());
    }
  }, [score, highScore]);

  // --- Components ---

  const currentSum = selected.reduce((acc, s) => acc + (grid[s.r][s.c]?.value || 0), 0);

  if (!mode) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#0a0a0a]">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-8 max-w-md w-full"
        >
          <div className="space-y-2">
            <h1 className="text-7xl font-black tracking-tighter uppercase italic">
              Sum<span className="text-emerald-500">Stack</span>
            </h1>
            <p className="text-zinc-500 font-mono text-sm uppercase tracking-widest">
              The ultimate numeric challenge
            </p>
          </div>

          <div className="grid gap-4">
            <button 
              onClick={() => initGame('classic')}
              className="group relative flex items-center justify-between p-6 bg-zinc-900 border border-zinc-800 rounded-2xl hover:border-emerald-500/50 transition-all overflow-hidden"
            >
              <div className="absolute inset-0 bg-emerald-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="text-left relative z-10">
                <h2 className="text-xl font-bold">Classic Mode</h2>
                <p className="text-sm text-zinc-500">Clear blocks to survive. New row every match.</p>
              </div>
              <ChevronRight className="w-6 h-6 text-emerald-500 group-hover:translate-x-1 transition-transform" />
            </button>

            <button 
              onClick={() => initGame('time')}
              className="group relative flex items-center justify-between p-6 bg-zinc-900 border border-zinc-800 rounded-2xl hover:border-rose-500/50 transition-all overflow-hidden"
            >
              <div className="absolute inset-0 bg-rose-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="text-left relative z-10">
                <h2 className="text-xl font-bold">Time Mode</h2>
                <p className="text-sm text-zinc-500">Race against the clock. Don't let it reach zero.</p>
              </div>
              <Timer className="w-6 h-6 text-rose-500 group-hover:scale-110 transition-transform" />
            </button>
          </div>

          <div className="flex justify-center gap-4 pt-4">
            <button 
              onClick={() => setShowTutorial(true)}
              className="flex items-center gap-2 text-zinc-500 hover:text-white transition-colors text-sm font-mono uppercase"
            >
              <Info className="w-4 h-4" /> How to play
            </button>
          </div>

          {highScore > 0 && (
            <div className="pt-8 border-t border-zinc-900">
              <div className="flex items-center justify-center gap-2 text-amber-500">
                <Trophy className="w-5 h-5" />
                <span className="font-mono font-bold text-lg">{highScore}</span>
              </div>
              <p className="text-[10px] text-zinc-600 uppercase tracking-widest mt-1">Personal Best</p>
            </div>
          )}
        </motion.div>

        {/* Tutorial Modal */}
        <AnimatePresence>
          {showTutorial && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
            >
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-zinc-900 border border-zinc-800 p-8 rounded-3xl max-w-sm w-full relative"
              >
                <button 
                  onClick={() => setShowTutorial(false)}
                  className="absolute top-4 right-4 text-zinc-500 hover:text-white"
                >
                  <X className="w-6 h-6" />
                </button>
                <h3 className="text-2xl font-bold mb-4">Instructions</h3>
                <ul className="space-y-4 text-zinc-400 text-sm">
                  <li className="flex gap-3">
                    <span className="text-emerald-500 font-bold">01</span>
                    <p>Select blocks to add their values together.</p>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-emerald-500 font-bold">02</span>
                    <p>Match the <span className="text-white font-bold">Target Number</span> shown at the top.</p>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-emerald-500 font-bold">03</span>
                    <p>Don't let the blocks reach the top of the screen!</p>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-emerald-500 font-bold">04</span>
                    <p>In Time Mode, you must match before the timer runs out.</p>
                  </li>
                </ul>
                <button 
                  onClick={() => setShowTutorial(false)}
                  className="w-full mt-8 py-3 bg-white text-black font-bold rounded-xl hover:bg-zinc-200 transition-colors"
                >
                  Got it!
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0a0a0a] select-none">
      {/* Header */}
      <header className="p-4 md:p-6 flex items-center justify-between border-b border-zinc-900">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setMode(null)}
            className="p-2 hover:bg-zinc-900 rounded-lg transition-colors"
          >
            <RotateCcw className="w-5 h-5 text-zinc-500" />
          </button>
          <div className="hidden md:block">
            <h1 className="text-xl font-black italic uppercase tracking-tight">SumStack</h1>
          </div>
        </div>

        <div className="flex flex-col items-center">
          <div className="text-[10px] text-zinc-500 uppercase font-mono tracking-widest mb-1">Target</div>
          <div className="text-4xl font-black text-white tabular-nums target-glow">
            {target}
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-right">
            <div className="text-[10px] text-zinc-500 uppercase font-mono tracking-widest">Score</div>
            <div className="text-xl font-bold tabular-nums">{score}</div>
          </div>
          <button 
            onClick={() => setIsPaused(!isPaused)}
            className="p-3 bg-zinc-900 rounded-xl hover:bg-zinc-800 transition-colors"
          >
            {isPaused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main Game Area */}
      <main className="flex-1 relative flex flex-col items-center justify-center p-4 overflow-hidden">
        {/* Progress Bar for Time Mode */}
        {mode === 'time' && (
          <div className="w-full max-w-[360px] h-1 bg-zinc-900 rounded-full mb-8 overflow-hidden">
            <motion.div 
              className="h-full bg-rose-500"
              initial={{ width: '100%' }}
              animate={{ width: `${(timeLeft / TIME_LIMIT) * 100}%` }}
              transition={{ duration: 1, ease: 'linear' }}
            />
          </div>
        )}

        {/* Sum Indicator */}
        <div className="mb-4 h-8 flex items-center justify-center gap-2">
          {selected.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-wider ${
                currentSum > target ? 'bg-rose-500/20 text-rose-500' : 'bg-emerald-500/20 text-emerald-500'
              }`}
            >
              Current Sum: {currentSum}
            </motion.div>
          )}
        </div>

        {/* Grid */}
        <div className="relative w-full max-w-[360px] aspect-[6/10] bg-zinc-950/50 border border-zinc-900 rounded-2xl p-1 shadow-2xl overflow-hidden">
          {/* Danger Zone Indicator */}
          <div className="absolute top-0 left-0 right-0 h-[10%] bg-rose-500/5 border-b border-rose-500/20 pointer-events-none" />
          
          <div className="game-grid h-full">
            {grid.map((row, r) => 
              row.map((cell, c) => (
                <div key={`${r}-${c}`} className="relative aspect-square">
                  <AnimatePresence mode="popLayout">
                    {cell && (
                      <motion.button
                        layoutId={cell.id}
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ 
                          scale: 1, 
                          opacity: 1,
                          y: 0
                        }}
                        exit={{ scale: 0.5, opacity: 0 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => handleBlockClick(r, c)}
                        className={`w-full h-full rounded-lg flex items-center justify-center text-xl font-black transition-all ${
                          selected.some(s => s.r === r && s.c === c)
                            ? 'ring-4 ring-white shadow-[0_0_20px_rgba(255,255,255,0.3)] z-10'
                            : 'hover:brightness-110'
                        } ${cell.color}`}
                      >
                        {cell.value}
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              ))
            )}
          </div>

          {/* Pause Overlay */}
          <AnimatePresence>
            {isPaused && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center"
              >
                <Pause className="w-12 h-12 mb-4 text-white" />
                <h2 className="text-2xl font-bold mb-6">Game Paused</h2>
                <button 
                  onClick={() => setIsPaused(false)}
                  className="px-8 py-3 bg-white text-black font-bold rounded-xl hover:bg-zinc-200 transition-colors"
                >
                  Resume
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Game Over Overlay */}
          <AnimatePresence>
            {isGameOver && (
              <motion.div 
                initial={{ opacity: 0, scale: 1.1 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 z-30 bg-rose-950/90 backdrop-blur-xl flex flex-col items-center justify-center p-8 text-center"
              >
                <Zap className="w-16 h-16 mb-6 text-rose-500 fill-rose-500" />
                <h2 className="text-4xl font-black italic uppercase tracking-tighter mb-2">Game Over</h2>
                <p className="text-rose-200/60 mb-8 font-mono text-sm uppercase tracking-widest">The blocks reached the top</p>
                
                <div className="w-full bg-black/40 rounded-2xl p-6 mb-8 border border-rose-500/20">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-rose-200/40 uppercase text-[10px] tracking-widest font-mono">Final Score</span>
                    <span className="text-3xl font-bold">{score}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-rose-200/40 uppercase text-[10px] tracking-widest font-mono">Best</span>
                    <span className="text-xl font-bold text-amber-500">{highScore}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 w-full">
                  <button 
                    onClick={() => setMode(null)}
                    className="py-4 bg-zinc-900 text-white font-bold rounded-xl hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2"
                  >
                    Menu
                  </button>
                  <button 
                    onClick={() => initGame(mode!)}
                    className="py-4 bg-white text-black font-bold rounded-xl hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-5 h-5" /> Retry
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer / Controls */}
      <footer className="p-6 flex justify-center">
        <div className="flex gap-4">
          <div className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-xl flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${mode === 'classic' ? 'bg-emerald-500' : 'bg-rose-500'} animate-pulse`} />
            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
              {mode === 'classic' ? 'Classic Mode' : 'Time Mode'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
