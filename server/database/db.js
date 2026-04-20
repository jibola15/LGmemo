const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'memo.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// --- Schema (fresh install) ---
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL DEFAULT '',
    email TEXT DEFAULT '',
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    department TEXT DEFAULT '',
    designation TEXT DEFAULT '',
    must_change_password INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS memos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    from_id INTEGER NOT NULL,
    reference TEXT DEFAULT '',
    message_id INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (from_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS memo_recipients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    memo_id INTEGER NOT NULL,
    to_id INTEGER NOT NULL,
    read_at TEXT DEFAULT NULL,
    FOREIGN KEY (memo_id) REFERENCES memos(id) ON DELETE CASCADE,
    FOREIGN KEY (to_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    memo_id INTEGER NOT NULL,
    stored_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mimetype TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (memo_id) REFERENCES memos(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    memo_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    message_id INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (memo_id) REFERENCES memos(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// --- Migrate existing databases: add new columns if absent ---
const existingCols = db.pragma('table_info(users)').map(c => c.name);
if (!existingCols.includes('username')) {
  db.exec("ALTER TABLE users ADD COLUMN username TEXT DEFAULT ''");
  // Back-fill usernames from email prefix for any rows that exist
  db.prepare("UPDATE users SET username = LOWER(REPLACE(SUBSTR(email, 1, INSTR(email,'@')-1),' ','_')) WHERE username = '' AND email != ''").run();
}
if (!existingCols.includes('designation')) {
  db.exec("ALTER TABLE users ADD COLUMN designation TEXT DEFAULT ''");
}
if (!existingCols.includes('signature')) {
  db.exec("ALTER TABLE users ADD COLUMN signature TEXT DEFAULT ''");
}
const existingMemoCols = db.pragma('table_info(memos)').map(c => c.name);
if (!existingMemoCols.includes('signature')) {
  db.exec("ALTER TABLE memos ADD COLUMN signature TEXT DEFAULT ''");
}
const existingMemoColNames = db.pragma('table_info(memos)').map(c => c.name);
if (!existingMemoColNames.includes('reference')) {
  db.exec("ALTER TABLE memos ADD COLUMN reference TEXT DEFAULT ''");
}

const memoMsgCol = db.pragma('table_info(memos)').find(c => c.name === 'message_id');
if (!memoMsgCol) {
  db.exec("ALTER TABLE memos ADD COLUMN message_id INTEGER DEFAULT NULL");
} else if (memoMsgCol.type !== 'INTEGER') {
  db.exec("ALTER TABLE memos DROP COLUMN message_id");
  db.exec("ALTER TABLE memos ADD COLUMN message_id INTEGER DEFAULT NULL");
}
db.exec("UPDATE memos SET message_id = id WHERE message_id IS NULL");

const commentMsgCol = db.pragma('table_info(comments)').find(c => c.name === 'message_id');
if (!commentMsgCol) {
  db.exec("ALTER TABLE comments ADD COLUMN message_id INTEGER DEFAULT NULL");
} else if (commentMsgCol.type !== 'INTEGER') {
  db.exec("ALTER TABLE comments DROP COLUMN message_id");
  db.exec("ALTER TABLE comments ADD COLUMN message_id INTEGER DEFAULT NULL");
}
db.exec("UPDATE comments SET message_id = (SELECT message_id FROM memos WHERE memos.id = comments.memo_id) WHERE message_id IS NULL");

// --- Seed default super admin ---
const existingAdmin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
if (!existingAdmin) {
  const hash = bcrypt.hashSync('Admin@1234', 10);
  db.prepare(`
    INSERT INTO users (name, username, email, password, role, department, designation, must_change_password)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('Super Admin', 'admin', 'admin@company.com', hash, 'admin', 'IT', 'System Administrator', 0);
  console.log('Default admin seeded → username: admin  password: Admin@1234');
}

module.exports = db;
