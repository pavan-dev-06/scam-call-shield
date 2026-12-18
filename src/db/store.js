const mongoose = require('mongoose');
const env = require('../config/env');
const jsonStore = require('./jsonStore');
const models = require('./mongoModels');

let useMongo = false;

function serializeDoc(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  if (obj._id && !obj.id) {
    obj.id = String(obj._id);
  }
  delete obj._id;
  delete obj.__v;
  if (obj.userId) obj.userId = String(obj.userId);
  return obj;
}

const mongoAdapter = {
  async findUserByEmail(email) {
    return serializeDoc(await models.User.findOne({ email: email.toLowerCase() }));
  },
  async findUserById(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    return serializeDoc(await models.User.findById(id));
  },
  async createUser(userInput) {
    const doc = await models.User.create(userInput);
    return serializeDoc(doc);
  },
  async updateUser(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const current = await models.User.findById(id);
    if (!current) return null;
    if (patch.settings) {
      patch.settings = { ...(current.settings?.toObject ? current.settings.toObject() : current.settings), ...patch.settings };
    }
    const updated = await models.User.findByIdAndUpdate(id, { $set: patch }, { new: true });
    return serializeDoc(updated);
  },
  async recordTermsAcceptance({ userId, termsVersion, acceptedAt }) {
    const doc = await models.TermsAcceptance.create({ userId, termsVersion, acceptedAt });
    return serializeDoc(doc);
  },
  async logPasswordReset(email) {
    const doc = await models.PasswordResetLog.create({ email });
    return serializeDoc(doc);
  },
  async listCallAnalyses(userId) {
    const docs = await models.CallAnalysis.find({ userId }).sort({ analyzedAt: -1 });
    return docs.map(serializeDoc);
  },
  async findCallAnalysisById(userId, id) {
    if (!mongoose.isValidObjectId(id)) return null;
    return serializeDoc(await models.CallAnalysis.findOne({ _id: id, userId }));
  },
  async createCallAnalysis(record) {
    const doc = await models.CallAnalysis.create(record);
    return serializeDoc(doc);
  },
  async deleteCallAnalysis(userId, id) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await models.CallAnalysis.deleteOne({ _id: id, userId });
    return res.deletedCount > 0;
  },
  async clearCallAnalyses(userId) {
    await models.CallAnalysis.deleteMany({ userId });
  },
  async listTrustedContacts(userId) {
    const docs = await models.TrustedContact.find({ userId }).sort({ createdAt: -1 });
    return docs.map(serializeDoc);
  },
  async createTrustedContact(contact) {
    const doc = await models.TrustedContact.create(contact);
    return serializeDoc(doc);
  },
  async updateTrustedContact(userId, id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const updated = await models.TrustedContact.findOneAndUpdate({ _id: id, userId }, { $set: patch }, { new: true });
    return serializeDoc(updated);
  },
  async deleteTrustedContact(userId, id) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await models.TrustedContact.deleteOne({ _id: id, userId });
    return res.deletedCount > 0;
  }
};

async function initStore() {
  if (env.MONGODB_URI) {
    try {
      await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
      useMongo = true;
      console.log('[DB] Connected to MongoDB.');
      return 'mongodb';
    } catch (err) {
      console.warn('[DB] MongoDB connection failed, falling back to local JSON storage:', err.message);
    }
  }
  useMongo = false;
  console.log('[DB] Using local JSON development storage (data/db.json).');
  return 'json';
}

function getAdapter() {
  return useMongo ? mongoAdapter : jsonStore;
}

module.exports = {
  initStore,
  getMode: () => (useMongo ? 'mongodb' : 'json'),
  findUserByEmail: (...a) => getAdapter().findUserByEmail(...a),
  findUserById: (...a) => getAdapter().findUserById(...a),
  createUser: (...a) => getAdapter().createUser(...a),
  updateUser: (...a) => getAdapter().updateUser(...a),
  recordTermsAcceptance: (...a) => getAdapter().recordTermsAcceptance(...a),
  logPasswordReset: (...a) => getAdapter().logPasswordReset(...a),
  listCallAnalyses: (...a) => getAdapter().listCallAnalyses(...a),
  findCallAnalysisById: (...a) => getAdapter().findCallAnalysisById(...a),
  createCallAnalysis: (...a) => getAdapter().createCallAnalysis(...a),
  deleteCallAnalysis: (...a) => getAdapter().deleteCallAnalysis(...a),
  clearCallAnalyses: (...a) => getAdapter().clearCallAnalyses(...a),
  listTrustedContacts: (...a) => getAdapter().listTrustedContacts(...a),
  createTrustedContact: (...a) => getAdapter().createTrustedContact(...a),
  updateTrustedContact: (...a) => getAdapter().updateTrustedContact(...a),
  deleteTrustedContact: (...a) => getAdapter().deleteTrustedContact(...a)
};
