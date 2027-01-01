process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const HealthData = require('../models/HealthData');
const CommunityPost = require('../models/Community');
const ContactMessage = require('../models/ContactMessage');
const { setupTestDb, cleanTestDb, closeTestDb, generateToken } = require('./setup');

test('Account deletion and session revocation', async (t) => {
  const password = 'password123';
  const bearer = (token) => ({ Authorization: `Bearer ${token}` });
  const cleanup = async () => {
    await CommunityPost.deleteMany({ title: /^Account test/ });
    await Doctor.deleteMany({ name: /^Account Test/ });
    await cleanTestDb();
  };

  t.before(async () => {
    await setupTestDb('pcos-test-account');
    await cleanup();
  });

  t.after(async () => {
    await cleanup();
    await closeTestDb();
  });

  await t.test('Changing the password revokes old tokens but not the new one', async () => {
    const user = await User.create({ name: 'Session', email: 'session@test.com', password });
    const oldToken = generateToken(user._id);
    const profile = (token) => request(app).get('/api/users/profile').set(bearer(token));
    assert.equal((await profile(oldToken)).status, 200);

    const renamed = await request(app).put('/api/users/profile').set(bearer(oldToken)).send({ name: 'Renamed' });
    assert.equal(renamed.status, 200);
    assert.equal((await profile(oldToken)).status, 200, 'other profile edits must not sign the user out');

    const changed = await request(app)
      .put('/api/users/profile')
      .set(bearer(oldToken))
      .send({ currentPassword: password, password: 'newPassword123' });
    assert.equal(changed.status, 200);
    assert.equal((await profile(oldToken)).status, 401);
    assert.equal((await profile(changed.body.token)).status, 200);

    const login = await request(app).post('/api/users/login').send({ email: user.email, password: 'newPassword123' });
    assert.equal((await profile(login.body.token)).status, 200);
  });

  await t.test('Export contains all of the user\'s own data and nobody else\'s', async () => {
    const user = await User.create({ name: 'Exporter', email: 'export@test.com', password });
    const other = await User.create({ name: 'Someone Else', email: 'else@test.com', password });
    const post = (owner, title, comments) => CommunityPost.create({ title, content: 'x', category: 'Support', user: owner._id, comments });
    await post(user, 'Account test mine', [{ user: other._id, content: 'not mine' }]);
    await post(other, 'Account test theirs', [{ user: user._id, content: 'my comment' }, { user: other._id, content: 'not mine' }]);
    await ContactMessage.create({ user: user._id, name: 'Exporter', email: 'export@test.com', message: 'my message' });

    const res = await request(app).get('/api/health/export').set(bearer(generateToken(user._id)));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.communityPosts.map(p => p.title), ['Account test mine']);
    assert.deepEqual(res.body.communityComments.map(c => c.content), ['my comment']);
    assert.deepEqual(res.body.contactMessages.map(m => m.message), ['my message']);
    for (const secret of ['not mine', String(other._id), 'tokenVersion', '"password"']) {
      assert.ok(!res.text.includes(secret), `${secret} leaked`);
    }
    await ContactMessage.deleteMany({ user: user._id });
  });

  await t.test('Password guesses are limited per account', async () => {
    const user = await User.create({ name: 'Guess', email: 'guess@test.com', password });
    const other = await User.create({ name: 'Guess 2', email: 'guess2@test.com', password });
    const remove = (owner, currentPassword) => request(app).delete('/api/users/me').set(bearer(generateToken(owner._id))).send({ currentPassword });
    for (let i = 0; i < 10; i++) assert.equal((await remove(user, 'wrong')).status, 401);
    assert.equal((await remove(user, password)).status, 429);
    assert.ok(await User.findById(user._id));
    assert.equal((await remove(other, password)).status, 200);
  });

  await t.test('Saves, returns and validates the health profile', async () => {
    const user = await User.create({ name: 'Profile', email: 'profile@test.com', password });
    const headers = bearer(generateToken(user._id));
    const profile = {
      name: 'Profile', age: '26', weight: '62.5', height: '160', condition: 'unknown',
      familyHistory: true, lifestyleFactors: ['High sugar diet'], symptoms: ['Acne', 'Skin darkening']
    };
    const save = (body) => request(app).put('/api/health/profile').set(headers).send(body);

    assert.equal((await request(app).put('/api/health/profile').send(profile)).status, 401);
    assert.equal((await save(profile)).status, 200);

    for (const bad of [{ age: 5 }, { condition: 'x' }, { symptoms: 'Acne' }, { symptoms: [{ a: 1 }] }]) {
      assert.equal((await save({ ...profile, ...bad })).status, 400);
    }

    const data = await request(app).get('/api/health/data').set(headers);
    assert.deepEqual(data.body.profile, { ...profile, age: 26, weight: 62.5, height: 160 });
  });

  await t.test('Cycles can be added and deleted only by their owner', async () => {
    const owner = await User.create({ name: 'Cycle Owner', email: 'cycle@test.com', password });
    const other = await User.create({ name: 'Cycle Other', email: 'cycle2@test.com', password });
    const asOwner = bearer(generateToken(owner._id));
    await HealthData.getOrCreate(other._id);

    const added = await request(app).post('/api/health/cycle').set(asOwner)
      .send({ startDate: '2026-01-05', endDate: '', mood: '', symptoms: ['Acne'], notes: 'ok' });
    assert.equal(added.status, 201);
    assert.equal(added.body.cycleData.length, 1);
    assert.equal(added.body.cycleData[0].startDate, '2026-01-05T00:00:00.000Z');
    assert.deepEqual(added.body.symptoms, [], 'must not invent a severity for cycle symptoms');

    const url = `/api/health/cycle/${added.body.cycleData[0]._id}`;
    assert.equal((await request(app).delete(url)).status, 401);
    assert.equal((await request(app).delete(url).set(bearer(generateToken(other._id)))).status, 404);
    assert.equal((await request(app).delete('/api/health/cycle/nope').set(asOwner)).status, 404);

    const deleted = await request(app).delete(url).set(asOwner);
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.cycleData.length, 0);
  });

  await t.test('Deleting an account removes all of its data and keeps everyone else\'s', async () => {
    const leaver = await User.create({ name: 'Leaver', email: 'leaver@test.com', password });
    const other = await User.create({ name: 'Other', email: 'other@test.com', password });
    const token = generateToken(leaver._id);
    const post = (user, extra) => CommunityPost.create({ title: 'Account test', content: 'x', category: 'Support', user, ...extra });
    await HealthData.getOrCreate(leaver._id);
    const own = await post(leaver._id);
    const kept = await post(other._id, {
      likes: [leaver._id, other._id],
      comments: [{ user: leaver._id, content: 'mine' }, { user: other._id, content: 'theirs' }]
    });
    const makeDoctor = (name, reviews) => Doctor.create({
      name, reviews, rating: 3, specialty: 'Gynecologist',
      location: { address: 'a', city: 'b', state: 'c', zipCode: '1' }
    });
    const shared = await makeDoctor('Account Test Shared', [{ user: leaver._id, rating: 1 }, { user: other._id, rating: 5 }]);
    const sole = await makeDoctor('Account Test Sole', [{ user: leaver._id, rating: 3 }]);

    const res = await request(app).delete('/api/users/me').set(bearer(token)).send({ currentPassword: password });
    assert.equal(res.status, 200);

    assert.equal(await User.findById(leaver._id), null);
    assert.equal(await HealthData.findOne({ user: leaver._id }), null);
    assert.equal(await CommunityPost.findById(own._id), null);
    const keptPost = await CommunityPost.findById(kept._id);
    assert.deepEqual(keptPost.comments.map(c => c.content), ['theirs']);
    assert.deepEqual(keptPost.likes.map(String), [String(other._id)]);
    const sharedAfter = await Doctor.findById(shared._id);
    assert.equal(sharedAfter.reviews.length, 1);
    assert.equal(sharedAfter.rating, 5);
    assert.equal((await Doctor.findById(sole._id)).rating, 0);

    const after = await request(app).get('/api/health/data').set(bearer(token));
    assert.equal(after.status, 401, 'a deleted user\'s token must stop working');
    assert.equal(await HealthData.findOne({ user: leaver._id }), null);
  });
});
