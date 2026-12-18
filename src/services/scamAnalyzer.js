const SAMPLE_SCENARIOS = [
  {
    key: 'otp',
    title: 'Fake Bank OTP Scam',
    callerName: 'Unknown Bank Desk',
    callerNumber: '+91 81042 99120',
    transcript: 'Hello, I am calling from SBI Security Desk. Your ATM card is blocked. Please share the 6-digit OTP and your net-banking password immediately to reactivate.'
  },
  {
    key: 'threat',
    title: 'Threatening Account Freeze',
    callerName: 'Fake KYC Enforcement',
    callerNumber: '+91 93412 00817',
    transcript: 'This is an urgent notice. Your bank account will be frozen in 15 minutes due to pending KYC. Transfer Rs. 2,500 verification fee right now or face legal action.'
  },
  {
    key: 'lottery',
    title: 'Fake Lottery Prize Claim',
    callerName: 'Mega Prize Claim',
    callerNumber: '+91 70931 44512',
    transcript: 'Congratulations! Your mobile number won a Rs. 5,00,000 lucky draw prize. Share your Aadhaar number and pay a small processing fee to claim.'
  },
  {
    key: 'safe',
    title: 'Apollo Clinic Reminder',
    callerName: 'Apollo Clinic Reminder',
    callerNumber: '+91 40 2360 7777',
    transcript: 'Good morning, this is a reminder for your routine checkup tomorrow at 10:30 AM with Dr. Rao. No payment or OTP is needed.'
  }
];

const RULES = [
  {
    id: 'otp_credentials',
    weight: 70,
    patterns: [/\botp\b/i, /one[- ]time password/i, /\bpin\b/i, /\bcvv\b/i, /net[- ]?banking password/i, /banking password/i, /\bpassword\b/i],
    label: 'OTP / Password Request',
    reason: 'request for OTP, PIN, or banking password'
  },
  {
    id: 'bank_impersonation',
    weight: 25,
    patterns: [/bank\b/i, /security desk/i, /atm card/i, /card is blocked/i, /customer care/i, /\brbi\b/i, /\bsbi\b/i, /\bhdfc\b/i, /\bicici\b/i],
    label: 'Bank Impersonation',
    reason: 'suspected bank or security desk impersonation'
  },
  {
    id: 'threat_freeze',
    weight: 40,
    patterns: [/account (?:will be |is )?frozen/i, /freeze/i, /legal action/i, /police/i, /arrest/i, /suspended/i, /warrant/i],
    label: 'Account Freeze / Legal Threat',
    reason: 'threatening account-freeze or legal-action statements'
  },
  {
    id: 'urgency',
    weight: 20,
    patterns: [/immediately/i, /right now/i, /urgent/i, /\b\d+\s*minutes?\b/i, /reactivate/i, /pending kyc/i, /expire/i],
    label: 'Artificial Urgency',
    reason: 'artificial time pressure and urgency tactics'
  },
  {
    id: 'lottery_prize',
    weight: 25,
    patterns: [/lottery/i, /lucky draw/i, /prize/i, /won\b/i, /congratulations/i, /reward/i, /jackpot/i],
    label: 'Fake Prize / Lottery Claim',
    reason: 'unsolicited lottery or prize claim'
  },
  {
    id: 'payment_demand',
    weight: 20,
    patterns: [/processing fee/i, /verification fee/i, /transfer\s*(?:rs\.?|inr|₹)?\s*\d+/i, /pay\s+a\s+small/i, /send money/i, /upi/i],
    label: 'Upfront Fee / Payment Demand',
    reason: 'request for an upfront verification or processing payment'
  },
  {
    id: 'sensitive_id',
    weight: 20,
    patterns: [/aadhaar/i, /\bpan\s*(?:card|number)\b/i, /debit card/i, /credit card/i, /bank details/i],
    label: 'Sensitive ID Request',
    reason: 'request for sensitive personal identification (such as Aadhaar or card details)'
  }
];

const NEGATION_SAFE_PATTERNS = [
  /no payment or otp is needed/i,
  /do not share (?:your )?otp/i,
  /never ask for (?:your )?otp/i
];

function buildWarnings(riskLevel, matchedIds) {
  if (riskLevel === 'HIGH RISK') {
    if (matchedIds.includes('threat_freeze')) {
      return {
        en: 'Danger! Threatening statements and urgent payment demands are classic fraud tactics. Hang up immediately.',
        te: 'ప్రమాదం! బెదిరింపు మాటలు మరియు తక్షణ డబ్బు చెల్లింపు డిమాండ్లు మోసం. వెంటనే కాల్ కట్ చేయండి.',
        hi: 'खतरा! डराने वाले बयान और तुरंत भुगतान की मांग ठगी के तरीके हैं। तुरंत फोन काट दें।'
      };
    }
    return {
      en: 'Warning! This conversation may be a scam. Never share your OTP or banking password.',
      te: 'హెచ్చరిక! ఈ కాల్ మోసం కావచ్చు. మీ OTP లేదా బ్యాంకింగ్ పాస్‌వర్డ్‌ను ఎవరితోనూ పంచుకోకండి.',
      hi: 'चेतावनी! यह बातचीत एक घोटाला हो सकती है। अपना OTP या बैंकिंग पासवर्ड कभी साझा न करें।'
    };
  }

  if (riskLevel === 'SUSPICIOUS') {
    return {
      en: 'Caution! Unsolicited offers or requests for personal details and fees are suspicious. Verify independently before acting.',
      te: 'జాగ్రత్త! లాటరీ లేదా వ్యక్తిగత వివరాలు అడిగే కాల్స్ అనుమానాస్పదం. నిర్ధారించుకున్న తర్వాతే స్పందించండి.',
      hi: 'सावधान! लॉटरी या इनाम के नाम पर व्यक्तिगत जानकारी या शुल्क मांगने वाली कॉल संदिग्ध हैं।'
    };
  }

  return {
    en: 'Safe Call: No scam patterns or sensitive data requests were found in this conversation.',
    te: 'సురక్షిత కాల్: ఈ సంభాషణలో ఎటువంటి మోసపూరిత లక్షణాలు కనిపించలేదు.',
    hi: 'सुरक्षित कॉल: इस बातचीत में कोई धोखाधड़ी या संवेदनशील जानकारी की मांग नहीं मिली।'
  };
}

function analyzeTranscript(transcript, language = 'en') {
  const text = String(transcript || '').trim();
  let score = 0;
  const matchedKeywords = [];
  const reasonParts = [];
  const matchedIds = [];

  // Reduce false positives when caller explicitly states no OTP/payment is needed
  const hasSafeDisclaimer = NEGATION_SAFE_PATTERNS.some((re) => re.test(text));

  for (const rule of RULES) {
    if (hasSafeDisclaimer && (rule.id === 'otp_credentials' || rule.id === 'payment_demand')) {
      continue;
    }
    const hit = rule.patterns.some((re) => re.test(text));
    if (hit) {
      score += rule.weight;
      matchedKeywords.push(rule.label);
      reasonParts.push(rule.reason);
      matchedIds.push(rule.id);
    }
  }

  // Cap score between 0 and 100
  const riskScore = Math.max(0, Math.min(100, score));

  let riskLevel = 'SAFE';
  if (riskScore >= 70) {
    riskLevel = 'HIGH RISK';
  } else if (riskScore >= 30) {
    riskLevel = 'SUSPICIOUS';
  }

  const reason = reasonParts.length > 0
    ? 'Detected ' + reasonParts.join(', ') + '.'
    : 'No requests for OTPs, passwords, urgent payments, or sensitive personal data were detected.';

  const warnings = buildWarnings(riskLevel, matchedIds);
  const lang = ['en', 'te', 'hi'].includes(language) ? language : 'en';

  return {
    riskScore,
    riskLevel,
    reason,
    matchedKeywords,
    warnings,
    warning: warnings[lang]
  };
}

module.exports = {
  SAMPLE_SCENARIOS,
  analyzeTranscript
};
