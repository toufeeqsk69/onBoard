const Candidate = require('../models/Candidate');
const JobConfig  = require('../models/JobConfig');
const resumeProfile = require('../services/resumeProfile');
const { selectedJob } = require('../services/jobs');
const { scoreCandidate } = require('../services/mlService');

const escapeRegExp = (string) => {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const checkDuplicate = async (userId, jobId, email, name) => {
    const identifiers = [];
    if (email && email !== 'unknown@example.com') identifiers.push({ email: new RegExp(`^${escapeRegExp(email)}$`, 'i') });
    if (name && name !== 'Unknown Candidate') identifiers.push({ name: new RegExp(`^${escapeRegExp(name)}$`, 'i') });
    return identifiers.length ? Candidate.exists({ user: userId, jobId, $or: identifiers }) : null;
};

exports.uploadResume = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const activeConfig = await selectedJob(req);
        const jobId = activeConfig?._id || null;
        const profile = await resumeProfile(req.file.buffer);
        profile.prediction.duplicateFound = Boolean(await checkDuplicate(req.user.id, jobId, profile.email, profile.name));
        const newCandidate = new Candidate({
            ...profile, user: req.user.id, jobId,
            resumeName: req.file.originalname, pdf: req.file.buffer
        });

        if (activeConfig) await scoreCandidate(newCandidate, activeConfig);
        await newCandidate.save();
        res.status(201).json(newCandidate);

    } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        console.error('Upload error:', error);
        res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
};

exports.predictCandidate = async (req, res) => {
    try {
        const candidate = await Candidate.findOne({ _id: req.params.id, user: req.user.id });
        if (!candidate) {
            return res.status(404).json({ error: 'Candidate not found or access denied' });
        }

        const activeConfig = await JobConfig.findOne({ userId: req.user.id, _id: candidate.jobId });

        if (!activeConfig) return res.status(400).json({ error: 'Create a job configuration before scoring candidates.' });
        await scoreCandidate(candidate, activeConfig);
        await candidate.save();
        res.json(candidate);

    } catch (error) {
        console.error('Prediction error:', error);
        res.status(error.status || 500).json({ error: error.message });
    }
};

exports.updatePipelineStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!status || !Candidate.schema.path('pipelineStatus').enumValues.includes(status)) {
            return res.status(400).json({ error: 'Invalid pipeline status.' });
        }

        const candidate = await Candidate.findOne({ _id: req.params.id, user: req.user.id });
        if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });

        candidate.pipelineStatus = status;
        candidate.statusUpdatedAt = new Date();
        await candidate.save();
        res.json(candidate);

    } catch (error) {
        console.error('Pipeline status update error:', error);
        res.status(error.status || 500).json({ error: error.message });
    }
};

exports.getAllCandidates = async (req, res) => {
    try {
        if (!req.user || !req.user.id) return res.status(401).json({ error: 'Unauthorized' });
        const job = await selectedJob(req);
        const candidates = await Candidate.find({ user: req.user.id, jobId: job?._id || null }).select('-resume_text -skillEmbeddings -prediction.chart_url -prediction.skillEvidence -prediction.explainability').sort({ createdAt: -1 });
        res.json(candidates);
    } catch (error) {
        res.status(error.status || 500).json({ error: error.message });
    }
};

exports.getCandidateById = async (req, res) => {
    try {
        const candidate = await Candidate.findOne({ _id: req.params.id, user: req.user.id });
        if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
        res.json(candidate);
    } catch (error) {
        res.status(error.status || 500).json({ error: error.message });
    }
};

exports.deleteCandidate = async (req, res) => {
    try {
        const candidate = await Candidate.findOneAndDelete({ _id: req.params.id, user: req.user.id, applicantId: null });
        if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
        res.json({ message: 'Candidate deleted successfully' });
    } catch (error) {
        res.status(error.status || 500).json({ error: error.message });
    }
};
