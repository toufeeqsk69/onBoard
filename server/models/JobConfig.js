const mongoose = require('mongoose');

const ComponentSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true, maxlength: 60 },
  terms: [{ type: String, required: true, trim: true, maxlength: 100 }],
  weight: { type: Number, required: true, min: 0, max: 100 }
}, { _id: false });

const JobConfigSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  jobTitle: {
    type: String,
    trim: true, maxlength: 140,
    required: true
  },
  company: { type: String, trim: true, maxlength: 120 },
  location: { type: String, trim: true, maxlength: 120 },
  salary: { type: String, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 8000 },
  visibility: { type: String, enum: ['private', 'open', 'closed'], default: 'private' },
  // Hard Filters
  minExperience: {
    type: Number,
    min: 0,
    default: 0
  },
  targetDegree: {
    type: String, // 'Bachelors', 'Masters', 'PhD', 'None'
    default: 'Bachelors'
  },
  targetField: {
    type: String,
    default: ''
  },
  // Soft Weights for High-level Categories
  experienceWeight: {
    type: Number, min: 0, max: 100,
    default: 40
  },
  skillsWeight: {
    type: Number, min: 0, max: 100,
    default: 40
  },
  educationWeight: {
    type: Number, min: 0, max: 100,
    default: 20
  },
  customComponents: [ComponentSchema],
  // Detailed Per-Tag Skills Configuration
  skillsList: [{
    tag: { type: String, required: true },
    category: { type: String, default: 'Tool' }, // 'Language', 'Framework', 'Tool', 'Practice', 'Soft-Skill'
    weight: { type: Number, default: 50 }, // 100 for Must-have, 50 for Important, 20 for Nice-to-have
    importance: { type: String, default: 'Important' }, // 'Must-have', 'Important', 'Nice-to-have'
    source: { type: String, default: 'manual' }, // 'manual', 'benchmark'
    sampleSize: { type: Number, default: 0 },
    embedding: [Number]
  }],
  // Benchmark Profile computed from Gold Standard Resumes
  goldStandardBenchmark: {
      avgYearsExperience: { type: Number, default: 5 },
      topSkills: [String], 
      educationDegreeTarget: { type: String, default: 'Bachelors' },
      educationFieldTarget: { type: String, default: '' }
  },
  // Versioning History for Rollback support
  versionHistory: [{
    timestamp: { type: Date, default: Date.now },
    experienceWeight: Number,
    skillsWeight: Number,
    educationWeight: Number,
    minExperience: Number,
    customComponents: [ComponentSchema],
    targetDegree: String,
    targetField: String,
    skillsList: [{
      tag: String,
      category: String,
      weight: Number,
      importance: String,
      source: String,
      sampleSize: Number
    }]
  }],
  createdAt: { type: Date, default: Date.now }
});

JobConfigSchema.pre('validate', function () {
    if (this.experienceWeight + this.skillsWeight + this.educationWeight +
        this.customComponents.reduce((sum, c) => sum + c.weight, 0) === 0) {
        this.invalidate('skillsWeight', 'At least one scoring weight must be positive.');
    }
});

JobConfigSchema.methods.snapshot = function () {
    const { experienceWeight, skillsWeight, educationWeight, customComponents, minExperience, targetDegree, targetField, skillsList } = this;
    this.versionHistory.push({
        experienceWeight, skillsWeight, educationWeight, customComponents, minExperience, targetDegree, targetField, skillsList
    });
};

JobConfigSchema.set('toJSON', {
    transform(doc, obj) {
        for (const skill of obj.skillsList || []) delete skill.embedding;
    }
});

module.exports = mongoose.model('JobConfig', JobConfigSchema);
