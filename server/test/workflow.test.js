const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const mongoose = require('mongoose');

const dbName = 'onboard_test_' + randomUUID().replaceAll('-', '');
process.env.MONGO_URI = `mongodb://127.0.0.1:${Number(process.env.TEST_MONGO_PORT || 27017)}/${dbName}`;
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.GEMINI_API_KEY = '';

const app = require('../app');
const { parseLocalText } = require('../utils/resumeParser');
const { getPrediction } = require('../services/mlService');

test('local parsing recognizes sections, inline skills and experience', () => {
    const profile = parseLocalText('Alex Example\nalex@example.org\nFive years of experience\nSkills: JS, React, js\nEducation\nMaster of Science in Computing');
    assert.equal(profile.years_experience, 5);
    assert.equal(profile.education_degree, 'Masters');
    assert.equal(profile.education_field, 'Computing');
    assert.deepEqual(profile.skills.map(s => s.tag), ['js', 'react']);
});

test('a missing degree, blank field and missing required skill reduce the score', async () => {
    const result = await getPrediction({ education_degree: 'None', education_field: '' }, {
        targetDegree: 'Bachelors', targetField: 'Computing',
        skillsList: [{ tag: 'test', importance: 'Must-have', weight: 100 }]
    });
    assert.equal(result.debug_details.edu, 37);
    assert.equal(result.disqualified, true);
    assert.equal(result.debug_details.skill, 0);
});

test('extra component scores use literal resume phrases and relative weights', async () => {
    const profile = {
        skills: ['react'], resume_text: 'AWS\n  Certified, C++ and JavaScript',
        summary: 'PMP and Python'
    };
    const config = {
        experienceWeight: 0, skillsWeight: 50, educationWeight: 0,
        skillsList: [{ tag: 'react', weight: 50 }],
        customComponents: [
            { label: 'Certifications', terms: ['AWS certified', 'PMP'], weight: 30 },
            { label: 'Projects', terms: ['C++', 'Java', 'Python', '.*'], weight: 20 }
        ]
    };
    const score = await getPrediction(profile, config);
    assert.equal(score.success_score, 70);
    assert.deepEqual(score.components[4].matched, ['C++']);
    config.customComponents[0].weight = 0;
    assert.equal((await getPrediction(profile, config)).success_score, 78.6);
});

test('API workflow on an isolated local MongoDB database', async t => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 4000 });
    const server = app.listen(0, '127.0.0.1');
    t.after(async () => {
        server.close();
        if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
    await require('node:events').once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const http = global.fetch;
    let token;
    async function request(method, path, data, expected = 200) {
        const headers = token ? { Authorization: 'Bearer ' + token } : {};
        const form = data instanceof FormData;
        if (!form) headers['Content-Type'] = 'application/json';
        const res = await http(base + path, { method, headers, body: form ? data : JSON.stringify(data) });
        const body = res.status === 204 ? null : await res.json();
        assert.equal(res.status, expected, method + ' ' + path + ': ' + (body?.error || res.status));
        return body;
    }
    const credentials = { username: 'reviewer', password: randomUUID() };
    await request('GET', '/candidates', undefined, 401);
    await request('POST', '/auth/register', credentials, 201);
    const login = await request('POST', '/auth/login', credentials);
    token = login.token;
    const me = await request('GET', '/auth/me');
    assert.equal(me.geminiEnabled, false);
    assert.deepEqual(Object.keys(me).sort(), ['geminiEnabled', 'id', 'role', 'username']);
    await request('POST', '/user/setup-key', { apiKey: randomUUID() }, 404);
    await request('DELETE', '/user/setup-key', undefined, 404);
    const pdf = field => {
        const form = new FormData();
        form.append(field, new Blob(['%PDF-test'], { type: 'application/pdf' }), 'test.pdf');
        return form;
    };
    const bad = new FormData();
    bad.append('resume', new Blob(['invalid']), 'bad.pdf');
    await request('POST', '/candidates/upload', bad, 400);

    // Simulate Gemini at the transport boundary. No resume or key leaves the test.
    const key = randomUUID();
    process.env.GEMINI_API_KEY = key;
    t.after(() => { process.env.GEMINI_API_KEY = ''; });
    assert.equal((await request('GET', '/auth/me')).geminiEnabled, true);
    const calls = [];
    t.mock.method(global, 'fetch', async (url, options) => {
        calls.push(options.headers.get('x-goog-api-key'));
        if (url.endsWith(':batchEmbedContents')) {
            return Response.json({ embeddings: JSON.parse(options.body).requests.map(() => ({ values: [1, 0] })) });
        }
        const profile = { name: 'Test Example', email: 'test@example.org', skills: [{ tag: 'React' }], years_experience: 3, transcript: 'Test Example, AWS certified' };
        return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(profile) }] } }] });
    });
    // The PDF parser is exercised separately with real files during local smoke testing.
    const benchmark = await request('POST', '/job-config/parse-benchmarks', pdf('benchmark_resumes'));
    assert.equal(benchmark.avgYearsExperience, 3);
    const job = { jobTitle: 'Engineer', experienceWeight: 0, skillsWeight: 100, educationWeight: 0, manualSkills: benchmark.skills };
    const saved = await request('POST', '/job-config', job, 201);
    assert.equal(saved.experienceWeight, 0);
    assert.equal(saved.skillsList[0].embedding, undefined);
    const candidate = await request('POST', '/candidates/upload', pdf('resume'), 201);
    const path = '/candidates/' + candidate._id;
    assert.equal(candidate.prediction.success_score, 100);
    assert.ok(candidate.prediction.chart_url.startsWith('data:image/svg+xml'));
    assert.equal(candidate.skillEmbeddings, undefined);
    assert.ok(candidate.resume_text.includes('AWS certified'));
    const duplicate = await request('POST', '/candidates/upload', pdf('resume'), 201);
    assert.equal(duplicate.prediction.duplicateFound, true);
    assert.equal((await request('GET', '/user/top-candidates')).length, 1);
    assert.equal((await request('PATCH', path + '/status', { status: 'Interview' })).pipelineStatus, 'Interview');
    await request('POST', path + '/rate', { rating: 8 }, 404);
    await request('PUT', '/job-config/active', { minExperience: 7, experienceWeight: 100, skillsWeight: 0 });
    assert.equal((await request('GET', path)).prediction.success_score, 0);
    const { config } = await request('POST', '/job-config/rollback');
    assert.equal(config.minExperience, 0);
    assert.equal((await request('GET', path)).prediction.success_score, 100);
    await request('POST', '/job-config', { ...job, jobTitle: ' ' }, 400);
    assert.equal((await request('GET', '/job-config/active'))._id, saved._id);
    assert.ok(calls.length >= 5 && calls.every(value => value === key));

    const seeker = await request('POST', '/auth/register', {
        username: 'applicant', password: randomUUID(), role: 'seeker'
    }, 201);
    token = seeker.token;
    assert.equal(seeker.user.geminiEnabled, true);
    const previousCalls = calls.length;
    await request('POST', '/portal/resumes', pdf('resume'), 201);
    assert.ok(calls.length > previousCalls && calls.every(value => value === key));

    process.env.GEMINI_API_KEY = '';
    assert.equal((await request('GET', '/auth/me')).geminiEnabled, false);

    const second = await request('POST', '/auth/register', { ...credentials, username: 'other' }, 201);
    token = second.token;
    assert.equal(second.user.geminiEnabled, false);
    await request('GET', path, undefined, 404);
    await request('POST', '/job-config', { jobTitle: 'Other' }, 201);
    token = login.token;
    await request('DELETE', '/user/reset-job');
    assert.equal(await request('GET', '/job-config/active'), null);
    assert.deepEqual(await request('GET', '/candidates'), []);
    token = second.token;
    assert.equal((await request('GET', '/job-config/active')).jobTitle, 'Other');
});
