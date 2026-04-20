const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const db = require("../database/db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

// --- Multer setup ---
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, unique + path.extname(file.originalname));
  },
});
const upload = multer({ storage, limits: { fileSize: 3 * 1024 * 1024 } });

// --- Helper: check memo access ---
function canAccess(memo, userId, role) {
  if (role === "admin") return true;
  if (memo.from_id === userId) return true;
  return !!db
    .prepare("SELECT id FROM memo_recipients WHERE memo_id = ? AND to_id = ?")
    .get(memo.id, userId);
}

// --- Helper: enrich a memo with sender, recipients, attachments, and comments ---
function enrichMemo(memo) {
  const sender = db
    .prepare(
      "SELECT id, name, username, department, designation FROM users WHERE id = ?",
    )
    .get(memo.from_id);

  const recipients = db
    .prepare(
      `
      SELECT u.id, u.name, u.username, u.department, u.designation, mr.read_at
      FROM memo_recipients mr JOIN users u ON u.id = mr.to_id
      WHERE mr.memo_id = ?
    `,
    )
    .all(memo.id);

  const attachments = db
    .prepare(
      "SELECT id, stored_name, original_name, mimetype, size FROM attachments WHERE memo_id = ?",
    )
    .all(memo.id);

  const comments = db
    .prepare(
      `
      SELECT c.id, c.body, c.created_at, c.user_id,
             u.name AS author_name, u.username AS author_username,
             u.designation AS author_designation, u.department AS author_department
      FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.memo_id = ?
      ORDER BY c.created_at ASC
    `,
    )
    .all(memo.id);

  return { ...memo, sender, recipients, attachments, comments };
}

// GET /api/memos — memos involving the current user
router.get("/", authenticate, (req, res) => {
  const userId = req.user.id;
  const memos =
    req.user.role === "admin"
      ? db.prepare("SELECT * FROM memos ORDER BY created_at DESC").all()
      : db
          .prepare(
            `
        SELECT DISTINCT m.* FROM memos m
        LEFT JOIN memo_recipients mr ON mr.memo_id = m.id
        WHERE m.from_id = ? OR mr.to_id = ?
        ORDER BY m.created_at DESC
      `,
          )
          .all(userId, userId);
  res.json(memos.map(enrichMemo));
});

// GET /api/memos/inbox
router.get("/inbox", authenticate, (req, res) => {
  const memos = db
    .prepare(
      `
    SELECT m.* FROM memos m
    JOIN memo_recipients mr ON mr.memo_id = m.id
    WHERE mr.to_id = ? ORDER BY m.created_at DESC
  `,
    )
    .all(req.user.id);
  res.json(memos.map(enrichMemo));
});

// GET /api/memos/sent
router.get("/sent", authenticate, (req, res) => {
  const memos = db
    .prepare("SELECT * FROM memos WHERE from_id = ? ORDER BY created_at DESC")
    .all(req.user.id);
  res.json(memos.map(enrichMemo));
});

// GET /api/memos/download/:storedName
router.get("/download/:storedName", authenticate, (req, res) => {
  const attachment = db
    .prepare("SELECT * FROM attachments WHERE stored_name = ?")
    .get(req.params.storedName);
  if (!attachment) return res.status(404).json({ message: "File not found" });

  const memo = db
    .prepare("SELECT * FROM memos WHERE id = ?")
    .get(attachment.memo_id);
  if (!canAccess(memo, req.user.id, req.user.role))
    return res.status(403).json({ message: "Access denied" });

  res.download(
    path.join(UPLOAD_DIR, attachment.stored_name),
    attachment.original_name,
  );
});

// GET /api/memos/:id
router.get("/:id", authenticate, (req, res) => {
  const memo = db
    .prepare("SELECT * FROM memos WHERE id = ?")
    .get(req.params.id);
  if (!memo) return res.status(404).json({ message: "Memo not found" });
  if (!canAccess(memo, req.user.id, req.user.role))
    return res.status(403).json({ message: "Access denied" });

  const isRecipient = db
    .prepare(
      "SELECT id, read_at FROM memo_recipients WHERE memo_id = ? AND to_id = ?",
    )
    .get(memo.id, req.user.id);
  if (isRecipient && !isRecipient.read_at) {
    db.prepare(
      "UPDATE memo_recipients SET read_at = datetime('now') WHERE memo_id = ? AND to_id = ?",
    ).run(memo.id, req.user.id);
  }
  res.json(enrichMemo(memo));
});

// POST /api/memos — create memo (multipart/form-data)
router.post("/", authenticate, upload.array("attachments", 10), (req, res) => {
  const { subject, body, recipient_ids, reference } = req.body;

  if (!subject || !body) {
    (req.files || []).forEach((f) => fs.unlink(f.path, () => {}));
    return res.status(400).json({ message: "Subject and body are required" });
  }

  let ids;
  try {
    ids =
      typeof recipient_ids === "string"
        ? JSON.parse(recipient_ids)
        : recipient_ids;
  } catch {
    ids = [];
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    (req.files || []).forEach((f) => fs.unlink(f.path, () => {}));
    return res
      .status(400)
      .json({ message: "At least one recipient is required" });
  }

  const senderSig = db.prepare("SELECT signature FROM users WHERE id = ?").get(req.user.id);

  const { lastInsertRowid: memoId } = db
    .prepare("INSERT INTO memos (subject, body, from_id, signature, reference) VALUES (?, ?, ?, ?, ?)")
    .run(subject, body, req.user.id, senderSig?.signature || '', reference || '');
  db.prepare("UPDATE memos SET message_id = ? WHERE id = ?").run(memoId, memoId);

  const insertRecipient = db.prepare(
    "INSERT INTO memo_recipients (memo_id, to_id) VALUES (?, ?)",
  );
  for (const rid of ids) insertRecipient.run(memoId, rid);

  const insertAttachment = db.prepare(
    "INSERT INTO attachments (memo_id, stored_name, original_name, mimetype, size) VALUES (?, ?, ?, ?, ?)",
  );
  for (const file of req.files || [])
    insertAttachment.run(
      memoId,
      file.filename,
      file.originalname,
      file.mimetype,
      file.size,
    );

  res
    .status(201)
    .json(
      enrichMemo(db.prepare("SELECT * FROM memos WHERE id = ?").get(memoId)),
    );
});

// POST /api/memos/:id/forward — add recipients to the original memo (no new memo created)
router.post("/:id/forward", authenticate, (req, res) => {
  const original = db
    .prepare("SELECT * FROM memos WHERE id = ?")
    .get(req.params.id);
  if (!original) return res.status(404).json({ message: "Memo not found" });
  if (!canAccess(original, req.user.id, req.user.role))
    return res.status(403).json({ message: "Access denied" });

  const { recipient_ids } = req.body;
  if (!Array.isArray(recipient_ids) || recipient_ids.length === 0)
    return res.status(400).json({ message: "At least one recipient is required" });

  const insertRecipient = db.prepare(
    "INSERT OR IGNORE INTO memo_recipients (memo_id, to_id) VALUES (?, ?)",
  );
  for (const rid of recipient_ids) insertRecipient.run(original.id, rid);

  res.json(enrichMemo(db.prepare("SELECT * FROM memos WHERE id = ?").get(original.id)));
});

// POST /api/memos/:id/comments — add a comment
router.post("/:id/comments", authenticate, (req, res) => {
  const memo = db
    .prepare("SELECT * FROM memos WHERE id = ?")
    .get(req.params.id);
  if (!memo) return res.status(404).json({ message: "Memo not found" });
  if (!canAccess(memo, req.user.id, req.user.role))
    return res.status(403).json({ message: "Access denied" });

  const { body } = req.body;
  if (!body?.trim())
    return res.status(400).json({ message: "Comment cannot be empty" });

  const { lastInsertRowid: cid } = db
    .prepare("INSERT INTO comments (memo_id, user_id, body, message_id) VALUES (?, ?, ?, ?)")
    .run(memo.id, req.user.id, body.trim(), memo.message_id);

  const comment = db
    .prepare(
      `
    SELECT c.id, c.body, c.created_at, c.user_id,
           u.name AS author_name, u.username AS author_username,
           u.designation AS author_designation, u.department AS author_department
    FROM comments c JOIN users u ON u.id = c.user_id
    WHERE c.id = ?
  `,
    )
    .get(cid);

  res.status(201).json(comment);
});

module.exports = router;
