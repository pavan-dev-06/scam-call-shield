const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const EMPTY_DB = {
  users: [],
  callAnalyses: [],
  trustedContacts: [],
  termsAcceptances: [],
  passwordResetLogs: []
};

function ensureDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(EMPTY_DB, null, 2), 'utf8');
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw || '{}');
  return {
    users: parsed.users || [],
    callAnalyses: parsed.callAnalyses || [],
    trustedContacts: parsed.trustedContacts || [],
    termsAcceptances: parsed.termsAcceptances || [],
    passwordResetLogs: parsed.passwordResetLogs || []
  };
}

function writeDb(data) {
  ensureDb();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function genId() {
  return crypto.randomUUID();
}

module.exports = {
  async findUserByEmail(email) {
    const db = readDb();
    return db.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) || null;
  },

  async findUserById(id) {
    const db = readDb();
    return db.users.find((u) => u.id === id) || null;
  },

  async createUser(userInput) {
    const db = readDb();
    const now = new Date().toISOString();
    const user = {
      id: genId(),
      name: userInput.name,
      email: userInput.email.toLowerCase(),
      phone: userInput.phone || '',
      passwordHash: userInput.passwordHash,
      termsAccepted: Boolean(userInput.termsAccepted),
      termsVersion: userInput.termsVersion || '1.0',
      termsAcceptedAt: userInput.termsAcceptedAt || now,
      settings: {
        highRiskAlerts: true,
        autoAlertContacts: false,
        preferredLanguage: 'en',
        saveCallHistory: true
      },
      createdAt: now,
      updatedAt: now
    };
    db.users.push(user);
    writeDb(db);
    return user;
  },

  async updateUser(id, patch) {
    const db = readDb();
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    db.users[idx] = {
      ...db.users[idx],
      ...patch,
      settings: patch.settings ? { ...db.users[idx].settings, ...patch.settings } : db.users[idx].settings,
      updatedAt: new Date().toISOString()
    };
    writeDb(db);
    return db.users[idx];
  },

  async recordTermsAcceptance({ userId, termsVersion, acceptedAt }) {
    const db = readDb();
    const entry = {
      id: genId(),
      userId,
      termsVersion: termsVersion || '1.0',
      acceptedAt: acceptedAt || new Date().toISOString()
    };
    db.termsAcceptances.push(entry);
    writeDb(db);
    return entry;
  },

  async logPasswordReset(email) {
    const db = readDb();
    const entry = { id: genId(), email: email.toLowerCase(), requestedAt: new Date().toISOString() };
    db.passwordResetLogs.push(entry);
    writeDb(db);
    return entry;
  },

  async listCallAnalyses(userId) {
    const db = readDb();
    return db.callAnalyses
      .filter((c) => c.userId === userId)
      .sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt));
  },

  async findCallAnalysisById(userId, id) {
    const db = readDb();
    return db.callAnalyses.find((c) => c.id === id && c.userId === userId) || null;
  },

  async createCallAnalysis(record) {
    const db = readDb();
    const entry = {
      id: genId(),
      analyzedAt: record.analyzedAt || new Date().toISOString(),
      ...record
    };
    db.callAnalyses.push(entry);
    writeDb(db);
    return entry;
  },

  async deleteCallAnalysis(userId, id) {
    const db = readDb();
    const before = db.callAnalyses.length;
    db.callAnalyses = db.callAnalyses.filter((c) => !(c.id === id && c.userId === userId));
    writeDb(db);
    return db.callAnalyses.length < before;
  },

  async clearCallAnalyses(userId) {
    const db = readDb();
    db.callAnalyses = db.callAnalyses.filter((c) => c.userId !== userId);
    writeDb(db);
  },

  async listTrustedContacts(userId) {
    const db = readDb();
    return db.trustedContacts
      .filter((c) => c.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async createTrustedContact(contact) {
    const db = readDb();
    const now = new Date().toISOString();
    const entry = {
      id: genId(),
      userId: contact.userId,
      name: contact.name,
      phone: contact.phone,
      relationship: contact.relationship || 'Family Member',
      isTrusted: contact.isTrusted !== false,
      lastAlertSimulatedAt: null,
      createdAt: now,
      updatedAt: now
    };
    db.trustedContacts.push(entry);
    writeDb(db);
    return entry;
  },

  async updateTrustedContact(userId, id, patch) {
    const db = readDb();
    const idx = db.trustedContacts.findIndex((c) => c.id === id && c.userId === userId);
    if (idx === -1) return null;
    db.trustedContacts[idx] = {
      ...db.trustedContacts[idx],
      ...patch,
      updatedAt: new Date().toISOString()
    };
    writeDb(db);
    return db.trustedContacts[idx];
  },

  async deleteTrustedContact(userId, id) {
    const db = readDb();
    const before = db.trustedContacts.length;
    db.trustedContacts = db.trustedContacts.filter((c) => !(c.id === id && c.userId === userId));
    writeDb(db);
    return db.trustedContacts.length < before;
  }
};
