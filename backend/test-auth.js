require('dotenv').config();
const http = require('http');
const assert = require('assert');
const mongoose = require('mongoose');
const app = require('./src/app');
const User = require('./src/models/User');

const TEST_MONGO_URI =
  process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/pennywise_test';

function request(server, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const address = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: address.port,
        path,
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, body: data });
          }
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('Connecting to MongoDB:', TEST_MONGO_URI);
  await mongoose.connect(TEST_MONGO_URI);
  await User.deleteMany({ email: 'auth.test@pennywise.app' });

  const server = app.listen(0);
  let jwtToken = null;

  try {
    // 1. Test Registration
    console.log('\n[1] Testing POST /api/auth/register...');
    const regRes = await request(server, 'POST', '/api/auth/register', {
      name: 'Auth Test User',
      email: 'auth.test@pennywise.app',
      password: 'Password123!',
    });
    assert.strictEqual(regRes.status, 201, `Expected 201, got ${regRes.status}`);
    assert.strictEqual(regRes.body.success, true);
    assert.ok(regRes.body.data.token, 'JWT token should be returned');
    assert.strictEqual(regRes.body.data.user.password, undefined, 'Password must never be returned');
    console.log('✓ Registration passed');

    // 2. Test Duplicate Registration
    console.log('[2] Testing duplicate email rejection...');
    const dupRes = await request(server, 'POST', '/api/auth/register', {
      name: 'Auth Test User',
      email: 'auth.test@pennywise.app',
      password: 'Password123!',
    });
    assert.strictEqual(dupRes.status, 409, `Expected 409, got ${dupRes.status}`);
    console.log('✓ Duplicate email rejected (409)');

    // 3. Test Login (Invalid Password)
    console.log('[3] Testing POST /api/auth/login with wrong password...');
    const badLoginRes = await request(server, 'POST', '/api/auth/login', {
      email: 'auth.test@pennywise.app',
      password: 'WrongPassword',
    });
    assert.strictEqual(badLoginRes.status, 401, `Expected 401, got ${badLoginRes.status}`);
    console.log('✓ Wrong password rejected (401)');

    // 4. Test Login (Valid Credentials)
    console.log('[4] Testing POST /api/auth/login with valid credentials...');
    const loginRes = await request(server, 'POST', '/api/auth/login', {
      email: 'auth.test@pennywise.app',
      password: 'Password123!',
    });
    assert.strictEqual(loginRes.status, 200, `Expected 200, got ${loginRes.status}`);
    assert.strictEqual(loginRes.body.success, true);
    assert.ok(loginRes.body.data.token, 'JWT token should be returned on login');
    jwtToken = loginRes.body.data.token;
    console.log('✓ Login passed & JWT generated');

    // 5. Test Protected Route WITHOUT Token
    console.log('[5] Testing protected GET /api/auth/me without token...');
    const noTokenRes = await request(server, 'GET', '/api/auth/me');
    assert.strictEqual(noTokenRes.status, 401, `Expected 401, got ${noTokenRes.status}`);
    console.log('✓ Unauthenticated request blocked (401)');

    // 6. Test Protected Route WITH Invalid Token
    console.log('[6] Testing protected GET /api/auth/me with invalid token...');
    const badTokenRes = await request(server, 'GET', '/api/auth/me', null, 'invalid.jwt.token');
    assert.strictEqual(badTokenRes.status, 401, `Expected 401, got ${badTokenRes.status}`);
    console.log('✓ Invalid token blocked (401)');

    // 7. Test Protected Route WITH Valid Token
    console.log('[7] Testing protected GET /api/auth/me with valid JWT...');
    const meRes = await request(server, 'GET', '/api/auth/me', null, jwtToken);
    assert.strictEqual(meRes.status, 200, `Expected 200, got ${meRes.status}`);
    assert.strictEqual(meRes.body.data.email, 'auth.test@pennywise.app');
    assert.strictEqual(meRes.body.data.password, undefined);
    console.log('✓ Protected /api/auth/me passed');

    // 8. Test Protected Groups Route WITH & WITHOUT Token
    console.log('[8] Testing protected GET /api/groups...');
    const groupsUnauth = await request(server, 'GET', '/api/groups');
    assert.strictEqual(groupsUnauth.status, 401);
    const groupsAuth = await request(server, 'GET', '/api/groups', null, jwtToken);
    assert.strictEqual(groupsAuth.status, 200);
    console.log('✓ Protected /api/groups passed');

    console.log('\nAll authentication tests passed! 🎉');
  } finally {
    await User.deleteMany({ email: 'auth.test@pennywise.app' });
    server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
