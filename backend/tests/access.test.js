process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const CommunityPost = require('../models/Community');
const { setupTestDb, cleanTestDb, closeTestDb, generateToken } = require('./setup');

test('Anonymous posts and admin-only doctor creation', async (t) => {
  let author;
  let reader;
  let admin;
  const auth = (user) => ({ Authorization: `Bearer ${generateToken(user._id)}` });
  const doctor = {
    name: 'Access Test Doctor',
    specialty: 'Gynecologist',
    location: { address: '1 Road', city: 'Delhi', state: 'Delhi', zipCode: '110001' }
  };
  const cleanup = async () => {
    await CommunityPost.deleteMany({ title: /^Access test/ });
    await Doctor.deleteMany({ name: doctor.name });
    await cleanTestDb();
  };

  t.before(async () => {
    await setupTestDb('pcos-test-access');
    await cleanup();
    const password = 'password123';
    author = await User.create({ name: 'Secret Author', email: 'author@test.com', password });
    reader = await User.create({ name: 'Visible Reader', email: 'reader@test.com', password });
    admin = await User.create({ name: 'Admin', email: 'admin@test.com', password, role: 'admin' });
  });

  t.after(async () => {
    await cleanup();
    await closeTestDb();
  });

  const createPost = (isAnonymous) => request(app)
    .post('/api/community/posts')
    .set(auth(author))
    .send({ title: 'Access test', content: 'Hello', category: 'Support', isAnonymous });

  await t.test('Anonymous post never exposes its author', async () => {
    const created = await createPost(true);
    assert.equal(created.status, 201);
    const url = `/api/community/posts/${created.body._id}`;

    await request(app).put(`${url}/like`).set(auth(author));
    await request(app).post(`${url}/comments`).set(auth(reader)).send({ content: 'Hi' });
    const commented = await request(app).post(`${url}/comments`).set(auth(author)).send({ content: 'Thanks' });
    const list = await request(app).get('/api/community/posts');
    const single = await request(app).get(url);

    for (const res of [created, commented, list, single]) {
      assert.ok(res.status < 300);
      assert.ok(!res.text.includes('Secret Author'), 'author name leaked');
      assert.ok(!res.text.includes(String(author._id)), 'author id leaked');
    }
    assert.equal(single.body.user.name, 'Anonymous');
    assert.equal(single.body.likes, 1);
    assert.deepEqual(single.body.comments.map(c => c.user.name), ['Visible Reader', 'Anonymous']);
  });

  await t.test('Normal post still shows its author', async () => {
    const created = await createPost(false);
    assert.equal(created.body.user.name, 'Secret Author');
  });

  await t.test('Only admins can create doctors', async () => {
    assert.equal((await request(app).post('/api/doctors').send(doctor)).status, 401);
    assert.equal((await request(app).post('/api/doctors').set(auth(reader)).send(doctor)).status, 403);
    assert.equal((await request(app).post('/api/doctors').set(auth(admin)).send(doctor)).status, 201);
  });
});
