const mongoose = require('mongoose');

const ResumeSchema = new mongoose.Schema({
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, trim: true, required: true, maxlength: 160 },
    pdf: { type: Buffer, required: true, select: false },
    // The server writes this profile once, at upload. Clients can only rename the file.
    profile: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Resume', ResumeSchema);
