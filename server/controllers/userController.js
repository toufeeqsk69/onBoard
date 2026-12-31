const Candidate = require('../models/Candidate');
const JobConfig = require('../models/JobConfig');
const { selectedJob } = require('../services/jobs');

exports.resetJob = async (req, res) => {
    try {
        const userId = req.user.id;

        const job = await selectedJob(req);
        if (job && (job.visibility !== 'private' || await Candidate.exists({ jobId: job._id, applicantId: { $ne: null } }))) {
            return res.status(409).json({ error: 'Published jobs retain their application history. Close the job instead.' });
        }
        await Candidate.deleteMany({ user: userId, jobId: job?._id || null, applicantId: null });
        if (job) {
            await JobConfig.deleteOne({ userId, _id: job._id, visibility: { $in: [null, 'private'] } });
        }
        res.json({ message: 'Private job reset.' });
    } catch (error) {
        res.status(error.status || 500).json({ error: error.message });
    }
};

exports.getTopCandidates = async (req, res) => {
    try {
        const userId = req.user.id;

        const job = await selectedJob(req);
        const candidates = await Candidate.find({
            jobId: job?._id || null,
            user: userId,
            'prediction.success_score': { $type: 'number' },
            'prediction.analysis': { $ne: 'Not yet analyzed.' },
            'prediction.disqualified': { $ne: true },
            'prediction.duplicateFound': { $ne: true }
        })
        .sort({ 'prediction.success_score': -1 })
        .limit(10)
        .select('name email prediction.success_score prediction.analysis');

        res.json(candidates);
    } catch (error) {
        res.status(error.status || 500).json({ error: error.message });
    }
};
