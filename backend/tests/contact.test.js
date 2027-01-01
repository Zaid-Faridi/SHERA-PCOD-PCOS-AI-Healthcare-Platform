process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const ContactMessage = require('../models/ContactMessage');
const { setupTestDb, cleanTestDb, closeTestDb, generateToken } = require('./setup');

test('Contact messages and member count', async (t) => {
  const password = 'password123';
  const valid = { name: 'Asha', email: 'asha@test.com', message: 'Hello' };
  const auth = (user) => ({ Authorization: `Bearer ${generateToken(user._id)}` });
  let member;
  let admin;

  t.before(async () => {
    await setupTestDb('pcos-test-contact');
    await ContactMessage.deleteMany({});
    await cleanTestDb();
    member = await User.create({ name: 'Member', email: 'member@test.com', password });
    admin = await User.create({ name: 'Admin', email: 'admin@test.com', password, role: 'admin' });
  });
  t.after(async () => {
    await ContactMessage.deleteMany({});
    await cleanTestDb();
    await closeTestDb();
  });

  await t.test('Member count is the real number of accounts and nothing else', async () => {
    const res = await request(app).get('/api/users/count');
    assert.deepEqual(res.body, { count: 2 });
  });

  await t.test('Messages are validated, stored, readable by admins only, and limited', async () => {
    const send = (body, headers = {}) => request(app).post('/api/contact').set(headers).send(body);
    assert.equal((await send({ ...valid, email: 'nope' })).status, 400);
    assert.equal((await send({ ...valid, message: ' ' })).status, 400);
    assert.equal((await send(valid)).status, 201);
    assert.equal((await send({ ...valid, message: 'From member' }, auth(member))).status, 201);

    assert.equal((await request(app).get('/api/contact')).status, 401);
    assert.equal((await request(app).get('/api/contact').set(auth(member))).status, 403);
    const list = await request(app).get('/api/contact').set(auth(admin));
    assert.deepEqual(list.body.map(m => m.message), ['From member', 'Hello']);

    const url = `/api/contact/${list.body[1]._id}`;
    assert.equal((await request(app).delete(url).set(auth(member))).status, 403);
    assert.equal((await request(app).delete(url).set(auth(admin))).status, 200);
    assert.equal((await request(app).delete('/api/contact/nope').set(auth(admin))).status, 404);

    assert.equal((await send(valid)).status, 201);
    assert.equal((await send(valid)).status, 429);
  });

  await t.test('Deleting an account deletes its messages', async () => {
    const res = await request(app).delete('/api/users/me').set(auth(member)).send({ currentPassword: password });
    assert.equal(res.status, 200);
    assert.equal(await ContactMessage.countDocuments({ message: 'From member' }), 0);
  });
});
