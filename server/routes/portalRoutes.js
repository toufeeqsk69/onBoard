const router = require('express').Router();
const multer = require('multer');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Job = require('../models/JobConfig');
const Resume = require('../models/Resume');
const Candidate = require('../models/Candidate');
const { getPrediction, scoreCandidate } = require('../services/mlService');
const resumeProfile = require('../services/resumeProfile');
const { ownedJob, linkImports, postingFields, fail } = require('../services/jobs');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const recruiter = auth.requireRole('recruiter');
const seeker = auth.requireRole('seeker');
const listing = 'jobTitle company location salary description visibility createdAt minExperience targetDegree targetField skillsList.tag skillsList.importance';
router.use(auth);
router.param('id', (req, res, next, id) => {
    if (!mongoose.isObjectIdOrHexString(id)) fail(404, 'Record not found.');
    next();
});

router.get('/jobs', async (req, res) => {
    if (req.user.role === 'seeker') {
        return res.json(await Job.find({ visibility: 'open' }).select(listing).sort({ createdAt: -1 }).lean());
    }
    const userId = req.user.id;
    const jobs = await Job.find({ userId }).select(listing).sort({ createdAt: -1 }).lean();
    if (jobs.length) await linkImports(userId, jobs[0]);
    const counts = await Candidate.aggregate([
        { $match: { user: new mongoose.Types.ObjectId(userId) } },
        { $group: { _id: '$jobId', total: { $sum: 1 }, applications: { $sum: { $cond: ['$applicantId', 1, 0] } } } }
    ]);
    const byJob = new Map(counts.map(c => [String(c._id), c]));
    res.json(jobs.map(job => ({
        ...job, visibility: job.visibility || 'private',
        total: byJob.get(String(job._id))?.total || 0,
        applications: byJob.get(String(job._id))?.applications || 0
    })));
});

router.patch('/jobs/:id', recruiter, async (req, res) => {
    const job = await ownedJob(req.user.id, req.params.id);
    const { visibility } = req.body || {};
    if (req.body?.jobTitle !== undefined) Object.assign(job, postingFields(req.body));
    if (visibility !== undefined) {
        if (!['open', 'closed'].includes(visibility)) fail(400, 'Invalid job status.');
        if (visibility === 'open') postingFields(job);
        if (visibility === 'closed' && job.visibility === 'private') fail(400, 'Publish this job first.');
        job.visibility = visibility;
    }
    await job.save();
    res.json({ visibility: job.visibility });
});

function summary(resume) {
    const { name, email, skills, years_experience, parsingMode, education_degree } = resume.profile;
    return { _id: resume._id, label: resume.label, createdAt: resume.createdAt,
        name, email, skills, years_experience, parsingMode, education_degree };
}

router.get('/resumes', seeker, async (req, res) => {
    const resumes = await Resume.find({ owner: req.user.id }).select('-profile.skillEmbeddings -profile.resume_text').sort({ createdAt: -1 });
    res.json(resumes.map(summary));
});

router.post('/resumes', seeker, upload.single('resume'), async (req, res) => {
    if (!req.file) fail(400, 'Choose a PDF resume.');
    const profile = await resumeProfile(req.file.buffer);
    const resume = await Resume.create({
        owner: req.user.id, profile, pdf: req.file.buffer,
        label: req.file.originalname.replace(/\.pdf$/i, '').trim().slice(0, 160) || 'Resume'
    });
    res.status(201).json(summary(resume));
});

router.patch('/resumes/:id', seeker, async (req, res) => {
    const label = req.body?.label;
    if (typeof label !== 'string' || !label.trim() || label.length > 160) fail(400, 'Enter a resume name.');
    const resume = await Resume.findOneAndUpdate({ _id: req.params.id, owner: req.user.id },
        { $set: { label: label.trim() } }, { returnDocument: 'after' });
    if (!resume) fail(404, 'Resume not found.');
    res.json(summary(resume));
});

router.delete('/resumes/:id', seeker, async (req, res) => {
    const result = await Resume.deleteOne({ _id: req.params.id, owner: req.user.id });
    if (!result.deletedCount) fail(404, 'Resume not found.');
    res.sendStatus(204);
});

function sendPdf(res, record) {
    if (!record?.pdf) fail(404, 'File unavailable.');
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'attachment; filename="resume.pdf"' });
    res.type('application/pdf').send(record.pdf);
}

router.get('/resumes/:id/pdf', seeker, async (req, res) => {
    sendPdf(res, await Resume.findOne({ _id: req.params.id, owner: req.user.id }).select('pdf'));
});

router.get('/candidates/:id/pdf', recruiter, async (req, res) => {
    sendPdf(res, await Candidate.findOne({ _id: req.params.id, user: req.user.id }).select('pdf'));
});

async function openJob(id) {
    const job = await Job.findOne({ _id: id, visibility: 'open' });
    if (!job) fail(409, 'This job is no longer accepting applications.');
    return job;
}

router.get('/jobs/:id/matches', seeker, async (req, res) => {
    const job = await openJob(req.params.id);
    const results = [];
    for await (const resume of Resume.find({ owner: req.user.id }).select('label profile').cursor()) {
        const match = await getPrediction(resume.profile, job);
        if (!match) fail(500, 'Unable to calculate a match.');
        results.push({
            _id: resume._id, label: resume.label, name: resume.profile.name, email: resume.profile.email,
            score: match.success_score, missingCount: match.missingMustHaves.length
        });
    }
    results.sort((a, b) => a.missingCount - b.missingCount || b.score - a.score);
    res.json(results.map(({ missingCount, ...choice }) => choice));
});

router.post('/jobs/:id/apply', seeker, async (req, res) => {
    const { resumeId, name, email } = req.body || {};
    if (!mongoose.isObjectIdOrHexString(resumeId)) fail(400, 'Select a resume.');
    if (typeof name !== 'string' || !name.trim() || name.length > 120 ||
        typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        fail(400, 'Enter your name and a valid contact email.');
    }
    const resume = await Resume.findOne({ _id: resumeId, owner: req.user.id }).select('+pdf');
    if (!resume) fail(404, 'Resume not found.');
    const job = await openJob(req.params.id);
    // Snapshot the submitted PDF and extracted profile. Library changes never alter it.
    const application = new Candidate({
        ...resume.profile, name: name.trim(), email: email.trim().toLowerCase(),
        jobId: job._id, user: job.userId, applicantId: req.user.id,
        resumeId: resume._id, resumeName: resume.label, pdf: resume.pdf
    });
    await scoreCandidate(application, job);
    try {
        await application.save();
    } catch (err) {
        if (err.code === 11000) fail(409, 'You already applied for this job.');
        throw err;
    }
    res.status(201).json({ _id: application._id });
});

router.get('/applications', seeker, async (req, res) => {
    const applications = await Candidate.find({ applicantId: req.user.id })
        .select('jobId resumeName createdAt statusUpdatedAt pipelineStatus prediction.success_score')
        .populate('jobId', 'jobTitle company location salary visibility').sort({ createdAt: -1 }).lean();
    res.json(applications);
});

module.exports = router;
