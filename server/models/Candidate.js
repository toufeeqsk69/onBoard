const mongoose = require('mongoose');

const CandidateSchema = new mongoose.Schema({
    // Link to User Model
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobConfig', index: true },
    // Only portal applications have an applicant. Manual imports use the same scoring pipeline.
    applicantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    resumeId: mongoose.Schema.Types.ObjectId,
    resumeName: String,
    pdf: { type: Buffer, select: false },
    statusUpdatedAt: Date,

    name: { type: String, required: true },
    email: { type: String, required: true },
    skills: [String],
    parsingMode: { type: String, enum: ['local', 'gemini'] },
    skillEmbeddings: [{
        tag: String,
        embedding: [Number]
    }],
    years_experience: { type: Number, required: true },
    
    // Degree details (mitigating university prestige bias)
    education_degree: { type: String, default: 'Bachelors' }, // 'Bachelors', 'Masters', 'PhD', 'None'
    education_field: { type: String, default: '' }, // e.g. 'Computer Science'
    
    summary: { type: String },
    resume_text: { type: String }, // Raw text from PDF
    
    // ATS Pipeline State
    pipelineStatus: {
        type: String,
        enum: ['New', 'Screening', 'Shortlisted', 'Interview', 'Offer', 'Selected', 'Rejected'],
        default: 'New'
    },

    prediction: {
        success_score: Number,
        components: [{
            _id: false,
            label: String,
            score: Number,
            weight: Number,
            matched: [String],
            missing: [String]
        }],
        analysis: String,
        chart_url: String, // SVG-based base64 URI
        explainability: [{
            type: { type: String }, // 'match', 'mismatch', 'bonus', 'penalty'
            tag: String,
            scoreEffect: Number, // positive or negative value
            reason: String
        }],
        skillEvidence: [{
            tag: String,
            quote: String // Verifiable quote from resume proving skill
        }],
        duplicateFound: { type: Boolean, default: false },
        authenticityFlag: { type: Boolean, default: false }, // Triggered by keyword stuffing
        disqualified: { type: Boolean, default: false },
        missingMustHaves: [String]
    },
    createdAt: { type: Date, default: Date.now }
});

CandidateSchema.index({ jobId: 1, applicantId: 1 }, {
    unique: true, partialFilterExpression: { applicantId: { $type: 'objectId' } }
});

CandidateSchema.set('toJSON', {
    transform(doc, obj) {
        delete obj.skillEmbeddings;
        delete obj.pdf;
        // Old records may retain feedback fields in storage.
        delete obj.hr_rating;
        delete obj.hr_ratings;
    }
});

module.exports = mongoose.model('Candidate', CandidateSchema);
