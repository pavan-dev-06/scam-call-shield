const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, default: '' },
  passwordHash: { type: String, required: true },
  termsAccepted: { type: Boolean, required: true },
  termsVersion: { type: String, default: '1.0' },
  termsAcceptedAt: { type: Date, default: Date.now },
  settings: {
    highRiskAlerts: { type: Boolean, default: true },
    autoAlertContacts: { type: Boolean, default: false },
    preferredLanguage: { type: String, enum: ['en', 'te', 'hi'], default: 'en' },
    saveCallHistory: { type: Boolean, default: true }
  }
}, { timestamps: true });

const callAnalysisSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  scenarioKey: { type: String, default: 'custom' },
  callerName: { type: String, required: true },
  callerNumber: { type: String, default: 'Unknown' },
  title: { type: String, default: 'Simulated Call' },
  transcript: { type: String, required: true },
  riskScore: { type: Number, required: true },
  riskLevel: { type: String, enum: ['SAFE', 'SUSPICIOUS', 'HIGH RISK'], required: true },
  reason: { type: String, required: true },
  matchedKeywords: [{ type: String }],
  warning: { type: String },
  warnings: {
    en: String,
    te: String,
    hi: String
  },
  language: { type: String, default: 'en' },
  analyzedAt: { type: Date, default: Date.now }
});

const trustedContactSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  relationship: { type: String, default: 'Family Member', trim: true },
  isTrusted: { type: Boolean, default: true },
  lastAlertSimulatedAt: { type: Date, default: null }
}, { timestamps: true });

const termsAcceptanceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  termsVersion: { type: String, required: true },
  acceptedAt: { type: Date, default: Date.now }
});

const passwordResetLogSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true },
  requestedAt: { type: Date, default: Date.now }
});

module.exports = {
  User: mongoose.model('User', userSchema),
  CallAnalysis: mongoose.model('CallAnalysis', callAnalysisSchema),
  TrustedContact: mongoose.model('TrustedContact', trustedContactSchema),
  TermsAcceptance: mongoose.model('TermsAcceptance', termsAcceptanceSchema),
  PasswordResetLog: mongoose.model('PasswordResetLog', passwordResetLogSchema)
};
