import { useEffect, useMemo, useState } from 'react';
import {
    Link,
    NavLink,
    Navigate,
    Route,
    Routes,
    useNavigate,
    useParams,
} from 'react-router-dom';

type PuzzleType = 'sliding-tile' | 'tangram' | 'word-scramble';

type User = {
    id: number;
    username: string;
    current_streak: number;
    longest_streak: number;
    last_activity_date: string | null;
};

type DailyGoal = {
    id: number;
    user_id: number;
    date: string;
    target_count: number;
    completed_count: number;
    day_completed: number;
};

type TrainingContent = {
    puzzle: PuzzleType;
    title: string;
    strategy: string;
    tips: string[];
    examples: string[];
};

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

const trainingContent: Record<PuzzleType, TrainingContent> = {
    'sliding-tile': {
        puzzle: 'sliding-tile',
        title: 'Sliding Tile',
        strategy:
            'Speed comes from method, not random sliding. Work in rows and use repeatable move patterns so you do not undo progress.',
        tips: [
            'Solve in order: complete the top row first (1, 2, 3, 4), then the next row. Use the empty square to bring one tile at a time into position without disturbing solved tiles.',
            'Learn a three-tile cycle: use a short repeatable sequence to rotate three tiles around the empty square without breaking solved rows.',
            'For the last two tiles of a row, use a fixed cleanup sequence instead of improvising so you do not get stuck in near-solved loops.',
        ],
        examples: [
            'Build row one completely before committing moves in rows three and four.',
            'If two adjacent tiles are reversed near the end, cycle the empty square around that pair until they land in the correct order.',
        ],
    },
    tangram: {
        puzzle: 'tangram',
        title: 'Tangram',
        strategy:
            'Silhouette puzzles reward pattern recognition. Train your eye to place the big shapes first, then fill details.',
        tips: [
            'Start with the two largest triangles to define the outline and corners.',
            'Match angles first: identify 45 and 90 degree corners in the target shape before placing smaller pieces.',
            'Use glance-and-recall reps: study the silhouette briefly, look away, then place pieces from memory.',
        ],
        examples: [
            'Square and parallelogram pieces usually fit best after the outline is established.',
            'If one side looks forced, remove only the last 1–2 pieces and re-place instead of resetting the whole board.',
        ],
    },
    'word-scramble': {
        puzzle: 'word-scramble',
        title: 'Word Scramble',
        strategy:
            'Unscrambling is faster when you reduce the problem: lock in familiar chunks, then solve what is left.',
        tips: [
            'Use prefixes and suffixes first: RE-, UN-, -ING, -TION, and -ED can quickly anchor a word.',
            'Place vowels early, then test consonant clusters around them.',
            'Sound it out: saying letter groups quietly can reveal likely words faster than silent scanning.',
        ],
        examples: [
            'For CHLEALNGE, spotting -ENGE helps narrow to CHALLENGE.',
            'For RESILINECE, placing RE- and -ENCE often reveals RESILIENCE.',
        ],
    },
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...(init?.headers || {}),
        },
    });
    if (!response.ok) {
        const payload = await response
            .json()
            .catch(() => ({ error: 'Request failed' }));
        throw new Error(payload.error || 'Request failed');
    }
    if (response.status === 204) {
        return undefined as T;
    }
    return response.json() as Promise<T>;
}

function useTimer(active: boolean, complete: boolean) {
    const [seconds, setSeconds] = useState(0);
    useEffect(() => {
        if (!active || complete) {
            return undefined;
        }
        const id = window.setInterval(
            () => setSeconds(value => value + 1),
            1000,
        );
        return () => window.clearInterval(id);
    }, [active, complete]);
    return [seconds, setSeconds] as const;
}

function formatDuration(total: number) {
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function LoginScreen({ onLogin }: { onLogin: (user: User) => void }) {
    const [username, setUsername] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            const result = await api<{ user: User }>('/auth', {
                method: 'POST',
                body: JSON.stringify({ username }),
            });
            onLogin(result.user);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to login');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className='screen auth'>
            <h1>Island Puzzle Trainer</h1>
            <p>Enter a username to continue.</p>
            <form className='stack' onSubmit={submit}>
                <input
                    value={username}
                    onChange={event => setUsername(event.target.value)}
                    placeholder='Username'
                    maxLength={24}
                    required
                />
                <button type='submit' disabled={submitting}>
                    {submitting ? 'Logging in...' : 'Continue'}
                </button>
            </form>
            {error ? <p className='error'>{error}</p> : null}
        </main>
    );
}

function DailyPrompt({ onSaved }: { onSaved: (goal: DailyGoal) => void }) {
    const navigate = useNavigate();
    const [targetCount, setTargetCount] = useState(3);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            const result = await api<{ goal: DailyGoal }>('/daily-goal', {
                method: 'POST',
                body: JSON.stringify({ targetCount }),
            });
            onSaved(result.goal);
            navigate('/');
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Could not save goal',
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <main className='screen'>
            <h2>Daily Prompt</h2>
            <p>Set today&apos;s puzzle target.</p>
            <form className='stack' onSubmit={submit}>
                <label>
                    How many puzzles today?
                    <select
                        value={targetCount}
                        onChange={e => setTargetCount(Number(e.target.value))}>
                        {[1, 2, 3, 4, 5].map(count => (
                            <option key={count} value={count}>
                                {count}
                            </option>
                        ))}
                    </select>
                </label>
                <button type='submit' disabled={saving}>
                    {saving ? 'Saving...' : 'Start Training'}
                </button>
            </form>
            {error ? <p className='error'>{error}</p> : null}
        </main>
    );
}

function Home({ goal }: { goal: DailyGoal | null }) {
    const progress = goal
        ? `${goal.completed_count}/${goal.target_count}`
        : '0/0';
    return (
        <main className='screen'>
            <h2>Home</h2>
            {goal ? (
                <div className='card'>
                    <p>
                        Today&apos;s goal: <strong>{goal.target_count}</strong>{' '}
                        puzzles.
                    </p>
                    <p>Progress: {progress}</p>
                    <p>
                        {goal.day_completed
                            ? 'Day complete! Great work.'
                            : 'Keep going.'}
                    </p>
                </div>
            ) : (
                <div className='card'>
                    <p>No goal for today yet.</p>
                    <Link to='/daily-prompt'>Set your daily goal</Link>
                </div>
            )}
            <div className='stack'>
                <Link className='button-link' to='/play'>
                    Play
                </Link>
                <Link className='button-link' to='/training'>
                    Training
                </Link>
                <Link className='button-link secondary' to='/daily-prompt'>
                    Change today&apos;s goal
                </Link>
            </div>
        </main>
    );
}

function TrainingList() {
    return (
        <main className='screen'>
            <h2>Training</h2>
            <div className='stack'>
                {Object.values(trainingContent).map(content => (
                    <Link
                        key={content.puzzle}
                        className='card'
                        to={`/training/${content.puzzle}`}>
                        <h3>{content.title}</h3>
                        <p>{content.strategy}</p>
                    </Link>
                ))}
            </div>
        </main>
    );
}

function TrainingDetail() {
    const params = useParams<{ puzzleType: PuzzleType }>();
    const content = params.puzzleType
        ? trainingContent[params.puzzleType]
        : null;
    if (!content) {
        return <Navigate to='/training' replace />;
    }
    return (
        <main className='screen'>
            <h2>{content.title} Training</h2>
            <section className='card'>
                <h3>Strategy</h3>
                <p>{content.strategy}</p>
            </section>
            <section className='card'>
                <h3>Tips</h3>
                <ul>
                    {content.tips.map(tip => (
                        <li key={tip}>{tip}</li>
                    ))}
                </ul>
            </section>
            <section className='card'>
                <h3>Examples</h3>
                <ul>
                    {content.examples.map(example => (
                        <li key={example}>{example}</li>
                    ))}
                </ul>
            </section>
            <Link className='button-link' to='/play'>
                Practice Now
            </Link>
        </main>
    );
}

function PlayMenu() {
    return (
        <main className='screen'>
            <h2>Play</h2>
            <div className='stack'>
                <Link className='card' to='/play/sliding-tile'>
                    Sliding Tile
                </Link>
                <Link className='card' to='/play/tangram'>
                    Tangram
                </Link>
                <Link className='card' to='/play/word-scramble'>
                    Word Scramble
                </Link>
            </div>
        </main>
    );
}

function QuickTipsModal({
    content,
    onClose,
}: {
    content: TrainingContent;
    onClose: () => void;
}) {
    return (
        <div className='modal-backdrop' onClick={onClose}>
            <div className='modal' onClick={event => event.stopPropagation()}>
                <h3>{content.title} Quick Tips</h3>
                <ul>
                    {content.tips.slice(0, 3).map(tip => (
                        <li key={tip}>{tip}</li>
                    ))}
                </ul>
                <Link to={`/training/${content.puzzle}`} onClick={onClose}>
                    See full training
                </Link>
                <button type='button' onClick={onClose}>
                    Close
                </button>
            </div>
        </div>
    );
}

function buildSlidingBoard(size: number) {
    const ordered = Array.from({ length: size * size }, (_, index) => index);
    const board = [...ordered];
    for (let i = 0; i < 120; i += 1) {
        const emptyIndex = board.indexOf(0);
        const neighbors = getSlidingNeighbors(emptyIndex, size);
        const target = neighbors[Math.floor(Math.random() * neighbors.length)];
        [board[emptyIndex], board[target]] = [board[target], board[emptyIndex]];
    }
    if (board.every((value, index) => value === ordered[index])) {
        [board[0], board[1]] = [board[1], board[0]];
    }
    return board;
}

function getSlidingNeighbors(index: number, size: number) {
    const row = Math.floor(index / size);
    const col = index % size;
    const neighbors: number[] = [];
    if (row > 0) neighbors.push(index - size);
    if (row < size - 1) neighbors.push(index + size);
    if (col > 0) neighbors.push(index - 1);
    if (col < size - 1) neighbors.push(index + 1);
    return neighbors;
}

function SlidingTileGame({
    onComplete,
}: {
    onComplete: (payload: { elapsedSeconds: number; moves: number }) => void;
}) {
    const size = 4;
    const [board, setBoard] = useState(() => buildSlidingBoard(size));
    const [moves, setMoves] = useState(0);
    const solved = useMemo(
        () => board.every((value, index) => value === index),
        [board],
    );
    const [seconds, setSeconds] = useTimer(true, solved);

    useEffect(() => {
        if (solved) {
            onComplete({ elapsedSeconds: seconds, moves });
        }
    }, [moves, onComplete, seconds, solved]);

    function restart() {
        setBoard(buildSlidingBoard(size));
        setMoves(0);
        setSeconds(0);
    }

    function clickTile(index: number) {
        if (solved) {
            return;
        }
        const emptyIndex = board.indexOf(0);
        if (!getSlidingNeighbors(emptyIndex, size).includes(index)) {
            return;
        }
        const next = [...board];
        [next[emptyIndex], next[index]] = [next[index], next[emptyIndex]];
        setBoard(next);
        setMoves(value => value + 1);
    }

    return (
        <div className='card'>
            <p>Time: {formatDuration(seconds)}</p>
            <p>Moves: {moves}</p>
            <div
                className='grid'
                style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
                {board.map((value, index) => (
                    <button
                        key={`${value}-${index}`}
                        type='button'
                        className={`tile ${value === 0 ? 'empty' : ''}`}
                        onClick={() => clickTile(index)}
                        disabled={value === 0}>
                        {value || ''}
                    </button>
                ))}
            </div>
            {solved ? <p className='success'>Solved!</p> : null}
            <button type='button' onClick={restart}>
                Restart
            </button>
        </div>
    );
}

type TangramPiece = { id: string; label: string };

function TangramGame({
    onComplete,
}: {
    onComplete: (payload: { elapsedSeconds: number; moves: number }) => void;
}) {
    const pieceCount = 7;
    const pieces = useMemo<TangramPiece[]>(
        () =>
            Array.from({ length: pieceCount }, (_, index) => ({
                id: String(index + 1),
                label: `Piece ${index + 1}`,
            })),
        [pieceCount],
    );
    const [slots, setSlots] = useState<Record<string, string>>({});
    const [moves, setMoves] = useState(0);
    const solved = pieces.every(piece => slots[piece.id] === piece.id);
    const [seconds, setSeconds] = useTimer(true, solved);

    useEffect(() => {
        if (solved) {
            onComplete({ elapsedSeconds: seconds, moves });
        }
    }, [moves, onComplete, seconds, solved]);

    function restart() {
        setSlots({});
        setMoves(0);
        setSeconds(0);
    }

    function placePiece(pieceId: string, slotId: string) {
        setSlots(current => {
            const next = { ...current };
            Object.keys(next).forEach(key => {
                if (next[key] === pieceId) {
                    delete next[key];
                }
            });
            next[slotId] = pieceId;
            return next;
        });
        setMoves(value => value + 1);
    }

    return (
        <div className='card'>
            <p>Time: {formatDuration(seconds)}</p>
            <p>Moves: {moves}</p>
            <p>Drag each piece onto the matching target slot.</p>
            <div className='tangram-layout'>
                <div className='stack'>
                    {pieces.map(piece => (
                        <button
                            key={piece.id}
                            type='button'
                            className='piece'
                            draggable
                            onDragStart={event =>
                                event.dataTransfer.setData(
                                    'text/plain',
                                    piece.id,
                                )
                            }>
                            {piece.label}
                        </button>
                    ))}
                </div>
                <div className='slots'>
                    {pieces.map(piece => (
                        <div
                            key={`slot-${piece.id}`}
                            className={`slot ${slots[piece.id] === piece.id ? 'matched' : ''}`}
                            onDragOver={event => event.preventDefault()}
                            onDrop={event => {
                                const pieceId =
                                    event.dataTransfer.getData('text/plain');
                                placePiece(pieceId, piece.id);
                            }}>
                            <p>Target {piece.id}</p>
                            <strong>
                                {slots[piece.id]
                                    ? `Piece ${slots[piece.id]}`
                                    : 'Drop here'}
                            </strong>
                        </div>
                    ))}
                </div>
            </div>
            {solved ? <p className='success'>Silhouette matched!</p> : null}
            <button type='button' onClick={restart}>
                Restart
            </button>
        </div>
    );
}

const wordPool = [
    'island',
    'campfire',
    'puzzle',
    'challenge',
    'strategy',
    'resilience',
    'alliance',
    'torch',
    'outplay',
    'balance',
];

function shuffleWord(word: string) {
    const chars = word.split('');
    for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const shuffled = chars.join('');
    if (shuffled.toLowerCase() === word.toLowerCase()) {
        return chars.reverse().join('');
    }
    return shuffled;
}

function WordScrambleGame({
    onComplete,
}: {
    onComplete: (payload: { elapsedSeconds: number; moves: number }) => void;
}) {
    const [targetWord, setTargetWord] = useState(() => {
        return wordPool[Math.floor(Math.random() * wordPool.length)];
    });
    const [scrambled, setScrambled] = useState(() => shuffleWord(targetWord));
    const [answer, setAnswer] = useState('');
    const [moves, setMoves] = useState(0);
    const solved = answer.trim().toLowerCase() === targetWord.toLowerCase();
    const [seconds, setSeconds] = useTimer(true, solved);

    useEffect(() => {
        if (solved) {
            onComplete({ elapsedSeconds: seconds, moves });
        }
    }, [moves, onComplete, seconds, solved]);

    function restart() {
        const nextWord = wordPool[Math.floor(Math.random() * wordPool.length)];
        setTargetWord(nextWord);
        setScrambled(shuffleWord(nextWord));
        setAnswer('');
        setMoves(0);
        setSeconds(0);
    }

    function submit(e: React.FormEvent) {
        e.preventDefault();
        setMoves(value => value + 1);
    }

    return (
        <div className='card'>
            <p>Time: {formatDuration(seconds)}</p>
            <p>Attempts: {moves}</p>
            <h3>{scrambled.toUpperCase()}</h3>
            <form className='stack' onSubmit={submit}>
                <input
                    value={answer}
                    onChange={event => setAnswer(event.target.value)}
                    placeholder='Type your guess'
                />
                <button type='submit'>Check</button>
            </form>
            {solved ? (
                <p className='success'>Correct: {targetWord.toUpperCase()}</p>
            ) : null}
            <button type='button' onClick={restart}>
                Restart
            </button>
        </div>
    );
}

function PuzzleScreen({
    puzzleType,
    onPuzzleComplete,
}: {
    puzzleType: PuzzleType;
    onPuzzleComplete: (
        puzzleType: PuzzleType,
        payload: { elapsedSeconds: number; moves: number },
    ) => void;
}) {
    const [showTips, setShowTips] = useState(false);
    const content = trainingContent[puzzleType];

    return (
        <main className='screen'>
            <div className='inline-between'>
                <h2>{content.title}</h2>
                <button type='button' onClick={() => setShowTips(true)}>
                    ℹ Tips
                </button>
            </div>
            {puzzleType === 'sliding-tile' ? (
                <SlidingTileGame
                    onComplete={payload =>
                        onPuzzleComplete(puzzleType, payload)
                    }
                />
            ) : null}
            {puzzleType === 'tangram' ? (
                <TangramGame
                    onComplete={payload =>
                        onPuzzleComplete(puzzleType, payload)
                    }
                />
            ) : null}
            {puzzleType === 'word-scramble' ? (
                <WordScrambleGame
                    onComplete={payload =>
                        onPuzzleComplete(puzzleType, payload)
                    }
                />
            ) : null}
            {showTips ? (
                <QuickTipsModal
                    content={content}
                    onClose={() => setShowTips(false)}
                />
            ) : null}
        </main>
    );
}

function PlayPuzzleRoute({
    onPuzzleComplete,
}: {
    onPuzzleComplete: (
        puzzleType: PuzzleType,
        payload: { elapsedSeconds: number; moves: number },
    ) => void;
}) {
    const params = useParams<{ puzzleType: PuzzleType }>();
    if (!params.puzzleType) {
        return <Navigate to='/play' replace />;
    }
    return (
        <PuzzleScreen
            puzzleType={params.puzzleType}
            onPuzzleComplete={onPuzzleComplete}
        />
    );
}

function AppShell({
    user,
    goal,
    onGoalSaved,
    onPuzzleComplete,
    onLogout,
}: {
    user: User;
    goal: DailyGoal | null;
    onGoalSaved: (goal: DailyGoal) => void;
    onPuzzleComplete: (
        puzzleType: PuzzleType,
        payload: { elapsedSeconds: number; moves: number },
    ) => void;
    onLogout: () => void;
}) {
    return (
        <div className='app'>
            <header className='topbar'>
                <div>
                    <strong>{user.username}</strong>
                    <p>Streak: {user.current_streak}</p>
                </div>
                <button type='button' onClick={onLogout}>
                    Logout
                </button>
            </header>
            <nav className='nav'>
                <NavLink to='/'>Home</NavLink>
                <NavLink to='/training'>Training</NavLink>
                <NavLink to='/play'>Play</NavLink>
            </nav>
            <Routes>
                <Route
                    path='/'
                    element={
                        goal ? (
                            <Home goal={goal} />
                        ) : (
                            <Navigate to='/daily-prompt' replace />
                        )
                    }
                />
                <Route
                    path='/daily-prompt'
                    element={<DailyPrompt onSaved={onGoalSaved} />}
                />
                <Route path='/training' element={<TrainingList />} />
                <Route
                    path='/training/:puzzleType'
                    element={<TrainingDetail />}
                />
                <Route path='/play' element={<PlayMenu />} />
                <Route
                    path='/play/:puzzleType'
                    element={
                        <PlayPuzzleRoute
                            onPuzzleComplete={onPuzzleComplete}
                        />
                    }
                />
            </Routes>
        </div>
    );
}

function App() {
    const [user, setUser] = useState<User | null>(null);
    const [goal, setGoal] = useState<DailyGoal | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    async function loadSession() {
        setLoading(true);
        setError('');
        try {
            const me = await api<{ user: User }>('/me');
            setUser(me.user);
            const goalResult = await api<{
                date: string;
                goal: DailyGoal | null;
            }>('/daily-goal');
            setGoal(goalResult.goal);
        } catch {
            setUser(null);
            setGoal(null);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadSession();
    }, []);

    async function handleLogin(nextUser: User) {
        setUser(nextUser);
        try {
            const goalResult = await api<{
                date: string;
                goal: DailyGoal | null;
            }>('/daily-goal');
            setGoal(goalResult.goal);
        } catch {
            setGoal(null);
        }
    }

    async function handlePuzzleComplete(
        puzzleType: PuzzleType,
        payload: { elapsedSeconds: number; moves: number },
    ) {
        try {
            const result = await api<{ goal: DailyGoal; user: User }>(
                '/puzzle-complete',
                {
                    method: 'POST',
                    body: JSON.stringify({
                        puzzleType,
                        elapsedSeconds: payload.elapsedSeconds,
                        moves: payload.moves,
                    }),
                },
            );
            setGoal(result.goal);
            setUser(result.user);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Could not record completion',
            );
        }
    }

    async function handleLogout() {
        await api('/logout', { method: 'POST' });
        setUser(null);
        setGoal(null);
    }

    if (loading) {
        return <main className='screen'>Loading...</main>;
    }
    if (!user) {
        return <LoginScreen onLogin={handleLogin} />;
    }

    return (
        <>
            {error ? <p className='error-banner'>{error}</p> : null}
            <Routes>
                <Route
                    path='/*'
                    element={
                        <AppShell
                            user={user}
                            goal={goal}
                            onGoalSaved={setGoal}
                            onPuzzleComplete={handlePuzzleComplete}
                            onLogout={handleLogout}
                        />
                    }
                />
            </Routes>
        </>
    );
}

export default App;
