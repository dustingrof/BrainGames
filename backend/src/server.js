import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import Database from "better-sqlite3";
import dayjs from "dayjs";
import path from "path";
import crypto from "crypto";

const PORT = Number(process.env.PORT || 4000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const DB_PATH =
  process.env.DB_PATH ||
  path.resolve(process.cwd(), "data", "survivor-trainer.sqlite");

const app = express();
const db = new Database(DB_PATH);

app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  }),
);

const SESSION_COOKIE = "survivor_session";

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  last_activity_date TEXT,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS daily_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  target_count INTEGER NOT NULL,
  difficulty TEXT NOT NULL,
  completed_count INTEGER NOT NULL DEFAULT 0,
  day_completed INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, date),
  FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS puzzle_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  puzzle_type TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  elapsed_seconds INTEGER NOT NULL,
  moves INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id)
);
`);

const createSessionStmt = db.prepare(
  "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
);
const findSessionStmt = db.prepare(
  `SELECT sessions.token, users.* FROM sessions
   JOIN users ON sessions.user_id = users.id
   WHERE sessions.token = ?`,
);
const deleteSessionStmt = db.prepare("DELETE FROM sessions WHERE token = ?");
const findUserByUsernameStmt = db.prepare(
  "SELECT * FROM users WHERE lower(username) = lower(?)",
);
const createUserStmt = db.prepare(
  `INSERT INTO users (username, created_at, last_activity_date, current_streak, longest_streak)
   VALUES (?, ?, NULL, 0, 0)`,
);
const getTodayGoalStmt = db.prepare(
  "SELECT * FROM daily_goals WHERE user_id = ? AND date = ?",
);
const upsertTodayGoalStmt = db.prepare(
  `INSERT INTO daily_goals (user_id, date, target_count, difficulty, completed_count, day_completed)
   VALUES (@user_id, @date, @target_count, @difficulty, COALESCE(@completed_count, 0), COALESCE(@day_completed, 0))
   ON CONFLICT(user_id, date) DO UPDATE SET
     target_count = excluded.target_count,
     difficulty = excluded.difficulty`,
);
const incrementGoalCompletionStmt = db.prepare(
  `UPDATE daily_goals
   SET completed_count = completed_count + 1
   WHERE user_id = ? AND date = ?`,
);
const markDayCompletedStmt = db.prepare(
  `UPDATE daily_goals
   SET day_completed = 1
   WHERE user_id = ? AND date = ?`,
);
const insertPuzzleResultStmt = db.prepare(
  `INSERT INTO puzzle_results (user_id, date, puzzle_type, difficulty, elapsed_seconds, moves, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
);
const updateUserStreakStmt = db.prepare(
  `UPDATE users
   SET last_activity_date = ?, current_streak = ?, longest_streak = ?
   WHERE id = ?`,
);

function sanitizeUsername(username) {
  return String(username || "")
    .trim()
    .replace(/\s+/g, " ");
}

function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    current_streak: user.current_streak,
    longest_streak: user.longest_streak,
    last_activity_date: user.last_activity_date,
  };
}

function getToday() {
  return dayjs().format("YYYY-MM-DD");
}

function computeStreak(previousDate, today) {
  if (!previousDate) {
    return 1;
  }

  const diff = dayjs(today).diff(dayjs(previousDate), "day");
  if (diff === 0) {
    return null;
  }
  if (diff === 1) {
    return "increment";
  }
  return "reset";
}

function resolveSession(req) {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) {
    return null;
  }
  return findSessionStmt.get(token);
}

function requireSession(req, res, next) {
  const sessionUser = resolveSession(req);
  if (!sessionUser) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.sessionUser = sessionUser;
  return next();
}

app.post("/auth", (req, res) => {
  const username = sanitizeUsername(req.body?.username);
  if (!username || username.length < 2 || username.length > 24) {
    return res
      .status(400)
      .json({ error: "Username must be between 2 and 24 characters." });
  }

  let user = findUserByUsernameStmt.get(username);
  if (!user) {
    const now = dayjs().toISOString();
    const result = createUserStmt.run(username, now);
    user = {
      id: Number(result.lastInsertRowid),
      username,
      created_at: now,
      last_activity_date: null,
      current_streak: 0,
      longest_streak: 0,
    };
  }

  const token = crypto.randomUUID();
  createSessionStmt.run(token, user.id, dayjs().toISOString());
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    maxAge: 1000 * 60 * 60 * 24 * 30,
  });
  return res.json({ user: toPublicUser(user) });
});

app.post("/logout", (req, res) => {
  const token = req.cookies[SESSION_COOKIE];
  if (token) {
    deleteSessionStmt.run(token);
  }
  res.clearCookie(SESSION_COOKIE);
  return res.status(204).send();
});

app.get("/me", requireSession, (req, res) => {
  return res.json({ user: toPublicUser(req.sessionUser) });
});

app.get("/daily-goal", requireSession, (req, res) => {
  const today = getToday();
  const goal = getTodayGoalStmt.get(req.sessionUser.id, today);
  return res.json({
    date: today,
    goal: goal || null,
  });
});

app.post("/daily-goal", requireSession, (req, res) => {
  const targetCount = Number(req.body?.targetCount);
  const difficulty = String(req.body?.difficulty || "").toLowerCase();
  if (![1, 2, 3, 4, 5].includes(targetCount)) {
    return res.status(400).json({ error: "targetCount must be between 1 and 5." });
  }
  if (!["easy", "medium", "hard"].includes(difficulty)) {
    return res.status(400).json({ error: "difficulty must be easy, medium, or hard." });
  }

  const today = getToday();
  upsertTodayGoalStmt.run({
    user_id: req.sessionUser.id,
    date: today,
    target_count: targetCount,
    difficulty,
    completed_count: 0,
    day_completed: 0,
  });

  const goal = getTodayGoalStmt.get(req.sessionUser.id, today);
  return res.status(201).json({ goal });
});

app.post("/puzzle-complete", requireSession, (req, res) => {
  const puzzleType = String(req.body?.puzzleType || "");
  const difficulty = String(req.body?.difficulty || "").toLowerCase();
  const elapsedSeconds = Number(req.body?.elapsedSeconds || 0);
  const moves = Number(req.body?.moves || 0);

  if (!["sliding-tile", "tangram", "word-scramble"].includes(puzzleType)) {
    return res.status(400).json({ error: "Unknown puzzle type." });
  }
  if (!["easy", "medium", "hard"].includes(difficulty)) {
    return res.status(400).json({ error: "Invalid difficulty." });
  }

  const today = getToday();
  const now = dayjs().toISOString();
  insertPuzzleResultStmt.run(
    req.sessionUser.id,
    today,
    puzzleType,
    difficulty,
    Math.max(0, Math.floor(elapsedSeconds)),
    Math.max(0, Math.floor(moves)),
    now,
  );

  let goal = getTodayGoalStmt.get(req.sessionUser.id, today);
  if (!goal) {
    upsertTodayGoalStmt.run({
      user_id: req.sessionUser.id,
      date: today,
      target_count: 1,
      difficulty,
      completed_count: 0,
      day_completed: 0,
    });
    goal = getTodayGoalStmt.get(req.sessionUser.id, today);
  }

  incrementGoalCompletionStmt.run(req.sessionUser.id, today);
  goal = getTodayGoalStmt.get(req.sessionUser.id, today);

  let user = req.sessionUser;
  if (goal.completed_count >= goal.target_count && !goal.day_completed) {
    const streakMode = computeStreak(user.last_activity_date, today);
    if (streakMode !== null) {
      const nextCurrent = streakMode === "increment" ? user.current_streak + 1 : 1;
      const nextLongest = Math.max(user.longest_streak, nextCurrent);
      updateUserStreakStmt.run(today, nextCurrent, nextLongest, user.id);
      user = {
        ...user,
        last_activity_date: today,
        current_streak: nextCurrent,
        longest_streak: nextLongest,
      };
    }
    markDayCompletedStmt.run(req.sessionUser.id, today);
    goal = getTodayGoalStmt.get(req.sessionUser.id, today);
  }

  return res.json({
    goal,
    user: toPublicUser(user),
  });
});

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${PORT}`);
});
