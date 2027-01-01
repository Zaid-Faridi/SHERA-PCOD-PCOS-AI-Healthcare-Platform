process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const CommunityPost = require('../models/Community');
const { setupTestDb, cleanTestDb, closeTestDb, generateToken } = require('./setup');

test('Community posts, comments and moderation', async (t) => {
  const base = '/api/community/posts';
  const users = {};
  const as = (name) => ({ Authorization: `Bearer ${generateToken(users[name]._id)}` });
  const valid = { title: 'Hello', content: 'First post', category: 'Support' };
  const create = (extra, who = 'author') => request(app).post(base).set(as(who)).send({ ...valid, ...extra });

  t.before(async () => {
    await setupTestDb('pcos-test-community');
    await CommunityPost.deleteMany({});
    await cleanTestDb();
    for (const name of ['author', 'reader', 'admin']) {
      users[name] = await User.create({
        name: `Name-${name}`, email: `${name}@test.com`, password: 'password123', role: name === 'admin' ? 'admin' : undefined
      });
    }
  });
  t.beforeEach(() => CommunityPost.deleteMany({}));
  t.after(async () => {
    await CommunityPost.deleteMany({});
    await cleanTestDb();
    await closeTestDb();
  });

  await t.test('Invalid posts, comments and ids are rejected', async () => {
    for (const bad of [{ title: '  ' }, { title: 'x'.repeat(101) }, { content: '' }, { content: 'x'.repeat(5001) }, { category: 'Nope' }]) {
      assert.equal((await create(bad)).status, 400, JSON.stringify(bad).slice(0, 40));
    }
    assert.equal((await request(app).post(base).send(valid)).status, 401);
    const { body } = await create();
    assert.equal((await request(app).post(`${base}/${body._id}/comments`).set(as('reader')).send({ content: ' ' })).status, 400);
    assert.equal((await request(app).get(`${base}/nope`)).status, 404);
    assert.equal((await request(app).put(`${base}/nope/like`).set(as('reader'))).status, 404);
  });

  await t.test('List supports paging, category and literal search', async () => {
    await create({ title: 'One' });
    await create({ title: 'Two (a.b)', category: 'Questions' });
    await create({ title: 'Three' });
    const list = async (query) => (await request(app).get(base).query(query)).body;

    const first = await list({ limit: 2 });
    assert.deepEqual(first.posts.map(p => p.title), ['Three', 'Two (a.b)']);
    assert.equal(first.total, 3);
    assert.equal(first.totalPages, 2);
    assert.deepEqual((await list({ limit: 2, page: 2 })).posts.map(p => p.title), ['One']);
    assert.equal((await list({ category: 'Questions' })).total, 1);
    assert.equal((await list({ search: '(a.b' })).total, 1);
    assert.equal((await list({ search: '.*' })).total, 0);
    assert.equal((await list({ page: 'x', limit: '-5' })).posts.length, 1);
  });

  await t.test('Likes toggle and are reported per viewer', async () => {
    const url = `${base}/${(await create()).body._id}`;
    const like = () => request(app).put(`${url}/like`).set(as('reader'));
    assert.deepEqual((await like()).body, { likes: 1, liked: true });
    assert.equal((await request(app).get(url).set(as('reader'))).body.liked, true);
    assert.equal((await request(app).get(url)).body.liked, false);
    assert.deepEqual((await like()).body, { likes: 0, liked: false });
  });

  await t.test('Anonymous comments hide their author everywhere', async () => {
    const url = `${base}/${(await create()).body._id}`;
    await request(app).put(`${url}/like`).set(as('reader'));
    const added = await request(app).post(`${url}/comments`).set(as('reader')).send({ content: 'Me too', isAnonymous: true });
    assert.equal(added.status, 201);
    assert.equal(added.body.comments[0].isOwner, true);
    await request(app).post(`${url}/report`).set(as('reader')).send({ reason: 'Other' });

    for (const res of [
      added,
      await request(app).get(url),
      await request(app).get('/api/community/user/posts').set(as('author')),
      await request(app).get('/api/community/reports').set(as('admin'))
    ]) {
      assert.ok(res.status < 300);
      assert.ok(!res.text.includes('Name-reader'), 'name leaked');
      assert.ok(!res.text.includes(String(users.reader._id)), 'id leaked');
    }
  });

  await t.test('Only the author or an admin can delete', async () => {
    const url = `${base}/${(await create()).body._id}`;
    const { body } = await request(app).post(`${url}/comments`).set(as('reader')).send({ content: 'Mine' });
    const comment = `${url}/comments/${body.comments[0]._id}`;

    assert.equal((await request(app).delete(comment).set(as('author'))).status, 403);
    assert.equal((await request(app).delete(comment).set(as('reader'))).body.comments.length, 0);
    assert.equal((await request(app).delete(comment).set(as('reader'))).status, 404);
    assert.equal((await request(app).delete(url).set(as('reader'))).status, 403);
    assert.equal((await request(app).delete(url).set(as('author'))).status, 200);

    const other = `${base}/${(await create()).body._id}`;
    assert.equal((await request(app).delete(other).set(as('admin'))).status, 200);
  });

  await t.test('Reports reach admins only, once per person, and can be resolved', async () => {
    const url = `${base}/${(await create()).body._id}`;
    const { body } = await request(app).post(`${url}/comments`).set(as('author')).send({ content: 'Bad' });
    const commentId = body.comments[0]._id;
    const report = (data) => request(app).post(`${url}/report`).set(as('reader')).send(data);
    const reports = async () => (await request(app).get('/api/community/reports').set(as('admin'))).body;

    assert.equal((await request(app).post(`${url}/report`).send({ reason: 'Other' })).status, 401);
    assert.equal((await report({ reason: 'Because' })).status, 400);
    assert.equal((await report({ reason: 'Other', commentId: String(users.reader._id) })).status, 404);
    for (let i = 0; i < 2; i++) {
      assert.equal((await report({ reason: 'Other' })).status, 201);
      assert.equal((await report({ reason: 'Harassment or abuse', commentId })).status, 201);
    }

    assert.equal((await request(app).get('/api/community/reports').set(as('reader'))).status, 403);
    assert.equal((await request(app).delete(`${url}/reports`).set(as('reader'))).status, 403);
    assert.ok(!('reports' in (await request(app).get(url).set(as('reader'))).body));
    assert.deepEqual((await reports())[0].reports.map(r => r.reason), ['Other', 'Harassment or abuse']);

    await request(app).delete(`${url}/comments/${commentId}`).set(as('admin'));
    assert.deepEqual((await reports())[0].reports.map(r => r.reason), ['Other']);
    assert.equal((await request(app).delete(`${url}/reports`).set(as('admin'))).status, 200);
    assert.deepEqual(await reports(), []);
    assert.equal((await request(app).get(url)).status, 200);
  });
});
