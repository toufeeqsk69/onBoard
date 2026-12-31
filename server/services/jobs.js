const mongoose = require('mongoose');
const JobConfig = require('../models/JobConfig');
const Candidate = require('../models/Candidate');

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

async function ownedJob(userId, id) {
    if (id !== undefined && (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id))) {
        fail(404, 'Job not found.');
    }
    const query = id ? { _id: id } : {};
    const job = await JobConfig.findOne({ userId, ...query }).sort({ createdAt: -1 });
    if (id && !job) fail(404, 'Job not found.');
    return job;
}

// Assign old unscoped imports once, before changing the default job.
async function linkImports(userId, job) {
    if (job) await Candidate.updateMany({ user: userId, jobId: null }, { jobId: job._id });
}

async function selectedJob(req) {
    const job = await ownedJob(req.user.id, req.query.jobId);
    if (req.query.jobId === undefined) await linkImports(req.user.id, job);
    return job;
}

function postingFields(data) {
    const fields = {};
    for (const key of ['jobTitle', 'company', 'location', 'salary', 'description']) {
        if (typeof data[key] !== 'string' || !data[key].trim()) fail(400, 'Complete all job details before publishing.');
        fields[key] = data[key].trim();
    }
    return fields;
}

module.exports = { ownedJob, linkImports, selectedJob, postingFields, fail };
