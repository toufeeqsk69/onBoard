const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const mongoose = require('mongoose');

const database = 'onboard_portal_test_' + randomUUID().replaceAll('-', '');
process.env.MONGO_URI = `mongodb://127.0.0.1:${Number(process.env.TEST_MONGO_PORT || 27017)}/${database}`;
process.env.GEMINI_API_KEY = '';
process.env.JWT_SECRET = randomUUID();
const app = require('../app');
const Resume = require('../models/Resume');
const Candidate = require('../models/Candidate');

test('recruiters and seekers have separate workspaces and per-job applications', async t => {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 4000 });
    const server = app.listen(0, '127.0.0.1');
    t.after(async () => {
        server.close();
        if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
    await once(server, 'listening');
    await Candidate.init();
    const base = 'http://127.0.0.1:' + server.address().port + '/api';

    async function api(token, method, path, body, status = 200) {
        const res = await fetch(base + path, {
            method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify(body)
        });
        if (res.headers.get('content-type') === 'application/pdf') {
            assert.equal(res.status, status);
            return res.text();
        }
        const data = res.status === 204 ? null : await res.json();
        assert.ok([status].flat().includes(res.status), method + ' ' + path + ' got ' + res.status + ' ' + (data?.error || ''));
        return data;
    }
    async function register(role) {
        const credentials = { username: randomUUID(), password: randomUUID(), role };
        const { user, token } = await api('', 'POST', '/auth/register', credentials, 201);
        assert.equal(user.role, role);
        assert.equal((await api('', 'POST', '/auth/login', credentials)).user.role, role);
        return { id: user.id, call: api.bind(null, token) };
    }
    const r = await register('recruiter');
    const other = await register('recruiter');
    const a = await register('seeker');
    const b = await register('seeker');
    const posting = { jobTitle: 'Engineer', publish: true, company: 'Example', salary: 'Negotiable',
        location: 'Remote', description: 'Build a website', experienceWeight: 0, educationWeight: 0,
        skillsWeight: 100, manualSkills: [{ tag: 'React', importance: 'Must-have' }] };
    await a.call('POST', '/job-config', posting, 403);
    await a.call('GET', '/candidates', undefined, 403);
    await r.call('GET', '/portal/resumes', undefined, 403);
    await r.call('POST', '/job-config', { jobTitle: 'Private' }, 201);
    const certs = { label: 'Certifications', terms: ['PMP', 'AWS Certified'], weight: 20 };
    const config = { ...posting, skillsWeight: 0, customComponents: [certs] };
    for (const invalid of [[], [{ ...certs, terms: [] }], [{ ...certs, weight: -5 }],
        [certs, { ...certs, label: ' certifications ' }], [{ ...certs, label: 'Experience' }]]) {
        await r.call('POST', '/job-config', { ...config, customComponents: invalid }, 400);
    }
    const job = await r.call('POST', '/job-config', posting, 201);
    const job2 = await r.call('POST', '/job-config', { ...config, jobTitle: 'Analyst', manualSkills: [{ tag: 'SQL' }] }, 201);
    const url = '/portal/jobs/' + job._id;
    const second = '/portal/jobs/' + job2._id;
    const jobs = await a.call('GET', '/portal/jobs');
    assert.equal(jobs.length, 2);
    assert.equal(jobs[0].userId, undefined);
    assert.equal(jobs[0].skillsList[0].weight, undefined);
    await other.call('PATCH', url, { visibility: 'closed' }, 404);
    await other.call('GET', '/candidates?jobId=' + job._id, undefined, 404);

    const files = await Resume.create(['React','SQL'].map(label => ({
        owner: a.id, label, pdf: Buffer.from('%PDF-' + label),
        profile: { name: 'Alex Example', email: 'a@example.org', skills: [label.toLowerCase()], years_experience: 2, resume_text: label === 'SQL' ? 'PMP and AWS CERTIFIED' : 'pmp' }
    })));
    const file = '/portal/resumes/' + files[0].id;
    const form = { resumeId: files[0].id, name: 'Alex', email: 'contact@example.org' };
    await b.call('GET', file + '/pdf', undefined, 404);
    await b.call('POST', url + '/apply', form, 404);
    await b.call('DELETE', file, undefined, 404);
    await r.call('GET', file + '/pdf', undefined, 403);
    assert.equal((await a.call('GET', url + '/matches'))[0].label, 'React');
    const matches = await a.call('GET', second + '/matches');
    assert.deepEqual(matches.map(m => [m.label, m.score]), [['SQL', 100], ['React', 50]]);
    assert.deepEqual(Object.keys(matches[0]).sort(), ['_id', 'email', 'label', 'name', 'score']);
    const editPath = '/job-config/active?jobId=' + job._id;
    await r.call('PUT', editPath, { skillsWeight: 10, customComponents: [certs] });
    const ranked = await a.call('GET', url + '/matches');
    assert.deepEqual(ranked.map(m => m.label), ['React', 'SQL']);
    await r.call('POST', '/job-config/rollback?jobId=' + job._id, {});
    const concurrent = await Promise.all([1, 2].map(() => a.call('POST', url + '/apply', form, [201,409])));
    assert.equal(concurrent.filter(x => x._id).length, 1);
    await a.call('POST', second + '/apply', form, 201);
    await a.call('DELETE', file, undefined, 204);

    const [first] = await r.call('GET', '/candidates?jobId=' + job._id);
    assert.equal(first.prediction.success_score, 100);
    assert.equal(first.email, form.email);
    assert.equal(first.pdf, undefined);
    assert.equal(await r.call('GET', '/portal/candidates/' + first._id + '/pdf'), '%PDF-React');
    await other.call('GET', '/portal/candidates/' + first._id + '/pdf', undefined, 404);
    await r.call('DELETE', '/candidates/' + first._id, undefined, 404);
    await r.call('DELETE', '/user/reset-job?jobId=' + job._id, undefined, 409);
    await r.call('PATCH', '/candidates/' + first._id + '/status', { status: 'Shortlisted' });
    const history = await a.call('GET', '/portal/applications');
    assert.equal(history.length, 2);
    assert.equal(history.find(x => x._id === first._id).pipelineStatus, 'Shortlisted');
    const submitted = history.find(x => x.jobId._id === job2._id);
    assert.deepEqual(submitted.prediction, { success_score: 50 });
    const detail = () => r.call('GET', '/candidates/' + submitted._id);
    const result = (await detail()).prediction.components.at(-1);
    assert.deepEqual(result.matched, ['PMP']);
    assert.deepEqual(result.missing, ['AWS Certified']);
    const change = '/job-config/active?jobId=' + job2._id;
    await r.call('PUT', change, { customComponents: [{ ...certs, terms: ['PMP'] }] });
    assert.equal((await detail()).prediction.success_score, 100);
    await r.call('POST', '/job-config/rollback?jobId=' + job2._id, {});
    assert.equal((await detail()).prediction.success_score, 50);
    await r.call('PUT', change, { customComponents: [], skillsWeight: 100 });
    assert.equal((await detail()).prediction.success_score, 0);
    assert.equal((await r.call('GET', '/candidates/' + first._id)).prediction.success_score, 100);
    assert.deepEqual(await b.call('GET', '/portal/applications'), []);
    await r.call('PATCH', url, { visibility: 'closed' });
    assert.equal((await a.call('GET', '/portal/jobs')).length, 1);
    await a.call('POST', url + '/apply', { ...form, resumeId: files[1].id }, 409);
    await r.call('PATCH', url, { visibility: 'open' });
    assert.equal((await r.call('GET', '/portal/jobs')).find(j => j._id === job._id).applications, 1);
});
