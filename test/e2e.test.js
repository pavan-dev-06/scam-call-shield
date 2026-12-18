const assert = require('assert');
const fs = require('fs');
const path = require('path');

// Use isolated port & ensure clean test user email
process.env.PORT = '0';
const { app } = require('../server');
const store = require('../src/db/store');
const { SAMPLE_SCENARIOS } = require('../src/services/scamAnalyzer');

async function run() {
  await store.initStore();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  let cookieHeader = '';

  async function api(urlPath, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (cookieHeader) headers.Cookie = cookieHeader;
    const res = await fetch(baseUrl + urlPath, { ...opts, headers });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (setCookie && setCookie.length > 0) {
      for (const c of setCookie) {
        if (c.startsWith('scs_token=')) {
          const val = c.split(';')[0];
          cookieHeader = val === 'scs_token=' ? '' : val;
        }
      }
    }
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  }

  try {
    console.log('1. Checking all static HTML pages & internal links...');
    const pages = [
      '/login/Login.html',
      '/sign-up/SignUp.html',
      '/terms-and-conditions/TermsAndConditions.html',
      '/privacy-policy/PrivacyPolicy.html',
      '/home-dashboard/HomeDashboard.html',
      '/scam-detection/ScamCallDetection.html',
      '/call-history/CallHistory.html',
      '/trusted-contacts/TrustedContacts.html',
      '/settings/Settings.html'
    ];
    for (const p of pages) {
      const r = await fetch(baseUrl + p);
      assert.strictEqual(r.status, 200, `Expected 200 for ${p}, got ${r.status}`);
      const html = await r.text();
      assert(html.includes('Scam-Call Shield'), `Missing title/brand in ${p}`);
      // Verify all relative ../folder/File.html links resolve on disk
      const matches = [...html.matchAll(/href="\.\.\/([^"]+)"/g)];
      for (const m of matches) {
        const target = path.join(__dirname, '..', 'public', m[1]);
        assert(fs.existsSync(target), `Broken link ../` + m[1] + ` in ${p}`);
      }
    }

    console.log('2. Checking auth protection on protected endpoints...');
    const unauth = await api('/api/dashboard');
    assert.strictEqual(unauth.status, 401);

    console.log('3. Testing Terms requirement & Registration validation...');
    const testEmail = `test_${Date.now()}@example.com`;
    const noTerms = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ramesh Test',
        email: testEmail,
        phone: '+91 9876543210',
        password: 'Password123',
        confirmPassword: 'Password123',
        termsAccepted: false
      })
    });
    assert.strictEqual(noTerms.status, 400);

    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ramesh Test',
        email: testEmail,
        phone: '+91 9876543210',
        password: 'Password123',
        confirmPassword: 'Password123',
        termsAccepted: true,
        termsVersion: '1.0'
      })
    });
    assert.strictEqual(reg.status, 201, `Register failed: ${JSON.stringify(reg.json)}`);
    assert(reg.json.user && reg.json.user.id);
    assert.strictEqual(reg.json.user.passwordHash, undefined, 'passwordHash must never be returned');
    assert.strictEqual(reg.json.user.termsAccepted, true);
    assert.strictEqual(reg.json.user.termsVersion, '1.0');

    // Verify password is hashed in storage
    const storedUser = await store.findUserByEmail(testEmail);
    assert(storedUser.passwordHash && storedUser.passwordHash !== 'Password123', 'Password stored in plaintext!');

    console.log('4. Testing Dashboard initial stats...');
    const dash1 = await api('/api/dashboard');
    assert.strictEqual(dash1.status, 200);
    assert.strictEqual(dash1.json.stats.totalAnalyzed, 4);
    assert.strictEqual(dash1.json.stats.safeCalls, 1);
    assert.strictEqual(dash1.json.stats.suspiciousCalls, 1);
    assert.strictEqual(dash1.json.stats.highRiskAlerts, 2);

    console.log('5. Testing Scam Call Detection analyzer for all 4 sample scenarios...');
    const expectedLevels = {
      otp: 'HIGH RISK',
      threat: 'HIGH RISK',
      lottery: 'SUSPICIOUS',
      safe: 'SAFE'
    };
    let createdCallId = '';
    for (const sample of SAMPLE_SCENARIOS) {
      const res = await api('/api/calls/analyze', {
        method: 'POST',
        body: JSON.stringify({
          scenarioKey: sample.key,
          callerName: sample.callerName,
          callerNumber: sample.callerNumber,
          title: sample.title,
          transcript: sample.transcript,
          language: 'te'
        })
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.json.record.riskLevel, expectedLevels[sample.key], `Mismatch for ${sample.key}`);
      assert(res.json.record.warning.length > 0);
      if (sample.key === 'otp') createdCallId = res.json.record.id;
    }

    const dash2 = await api('/api/dashboard');
    assert.strictEqual(dash2.json.stats.totalAnalyzed, 8);

    console.log('6. Testing Call History search, filter, detail, and delete...');
    const filtered = await api('/api/calls?risk=HIGH%20RISK&q=OTP');
    assert.strictEqual(filtered.status, 200);
    assert(filtered.json.calls.length >= 1);

    const detail = await api(`/api/calls/${createdCallId}`);
    assert.strictEqual(detail.status, 200);
    assert.strictEqual(detail.json.call.id, createdCallId);

    const delCall = await api(`/api/calls/${createdCallId}`, { method: 'DELETE' });
    assert.strictEqual(delCall.status, 200);

    console.log('7. Testing Trusted Contacts CRUD & Simulated Alert...');
    const addContact = await api('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Sita Devi',
        relationship: 'Spouse',
        phone: '+91 9988776655',
        isTrusted: true
      })
    });
    assert.strictEqual(addContact.status, 201);
    const contactId = addContact.json.contact.id;

    const editContact = await api(`/api/contacts/${contactId}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Sita Devi Updated',
        relationship: 'Wife',
        phone: '+91 9988776655',
        isTrusted: true
      })
    });
    assert.strictEqual(editContact.status, 200);
    assert.strictEqual(editContact.json.contact.name, 'Sita Devi Updated');

    const simAlert = await api(`/api/contacts/${contactId}/simulate-alert`, { method: 'POST', body: '{}' });
    assert.strictEqual(simAlert.status, 200);
    assert.strictEqual(simAlert.json.simulated, true);

    const delContact = await api(`/api/contacts/${contactId}`, { method: 'DELETE' });
    assert.strictEqual(delContact.status, 200);

    console.log('8. Testing Settings (Profile, Preferences, Password)...');
    const profRes = await api('/api/settings/profile', {
      method: 'PUT',
      body: JSON.stringify({ name: 'Ramesh Kulkarni', email: testEmail })
    });
    assert.strictEqual(profRes.status, 200);
    assert.strictEqual(profRes.json.user.name, 'Ramesh Kulkarni');

    const prefRes = await api('/api/settings/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferredLanguage: 'hi', autoAlertContacts: true })
    });
    assert.strictEqual(prefRes.status, 200);
    assert.strictEqual(prefRes.json.user.settings.preferredLanguage, 'hi');

    const badPw = await api('/api/settings/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword: 'wrong', newPassword: 'NewPass123', confirmNewPassword: 'NewPass123' })
    });
    assert.strictEqual(badPw.status, 401);

    const goodPw = await api('/api/settings/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword: 'Password123', newPassword: 'NewPass123', confirmNewPassword: 'NewPass123' })
    });
    assert.strictEqual(goodPw.status, 200);

    console.log('9. Testing Logout, Login with new password, and Forgot Password...');
    const logoutRes = await api('/api/auth/logout', { method: 'POST', body: '{}' });
    assert.strictEqual(logoutRes.status, 200);

    const meAfterLogout = await api('/api/auth/me');
    assert.strictEqual(meAfterLogout.status, 401);

    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, password: 'NewPass123', rememberMe: true })
    });
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.json.user.name, 'Ramesh Kulkarni');

    const forgotRes = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail })
    });
    assert.strictEqual(forgotRes.status, 200);

    // Clean up test user data from local json db so workspace starts clean
    if (store.getMode() === 'json') {
      const dbPath = path.join(__dirname, '..', 'data', 'db.json');
      const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      const uid = loginRes.json.user.id;
      db.users = db.users.filter((u) => u.id !== uid);
      db.callAnalyses = db.callAnalyses.filter((c) => c.userId !== uid);
      db.trustedContacts = db.trustedContacts.filter((c) => c.userId !== uid);
      db.termsAcceptances = db.termsAcceptances.filter((t) => t.userId !== uid);
      db.passwordResetLogs = db.passwordResetLogs.filter((p) => p.email !== testEmail.toLowerCase());
      fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
    }

    console.log('\nALL E2E TESTS PASSED!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
