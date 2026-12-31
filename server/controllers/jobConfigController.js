const JobConfig = require('../models/JobConfig');
const { parseResume }    = require('../utils/resumeParser');
const { getSkillsWithEmbeddings } = require('../services/geminiService');

const { ownedJob, selectedJob, linkImports, postingFields, fail } = require('../services/jobs');
const { refreshScores } = require('../services/mlService');

const getImportanceWeight = (importance) => {
    switch (importance) {
        case 'Must-have':    return 100;
        case 'Important':    return 50;
        case 'Nice-to-have': return 20;
        default:             return 50;
    }
};

function prepareComponents(input = []) {
    if (!Array.isArray(input) || input.length > 12) fail(400, 'Add up to 12 custom scoring components.');
    const labels = new Set(['experience', 'skills', 'education']);
    return input.map(item => {
        const label = typeof item?.label === 'string' ? item.label.trim().replace(/\s+/g, ' ') : '';
        if (!label || labels.has(label.toLowerCase())) fail(400, 'Each component needs a unique name.');
        labels.add(label.toLowerCase());
        if (!Number.isFinite(item.weight) || item.weight < 0 || item.weight > 100) {
            fail(400, 'Component weights must be between 0 and 100.');
        }
        if (!Array.isArray(item.terms) || !item.terms.length || item.terms.length > 30) {
            fail(400, 'Provide 1 to 30 phrases per component.');
        }
        const terms = new Map();
        for (const value of item.terms) {
            if (typeof value !== 'string' || !value.trim()) fail(400, 'Enter a phrase to match.');
            const term = value.trim().replace(/\s+/g, ' ');
            terms.set(term.toLowerCase(), term);
        }
        return { label, weight: item.weight, terms: [...terms.values()] };
    });
}

async function prepareSkills(skills, existing = []) {
    if (!Array.isArray(skills) || skills.some(s => typeof s?.tag !== 'string' || !s.tag.trim())) {
        throw Object.assign(new Error('Each skill needs a name.'), { status: 400 });
    }
    const embeddings = new Map(existing.map(s => [s.tag, s.embedding]));
    const mapped = skills.map(s => ({
        tag: s.tag.toLowerCase().trim(),
        category: s.category || 'Tool',
        importance: s.importance || 'Important',
        weight: s.weight ?? getImportanceWeight(s.importance),
        source: s.source || 'manual',
        sampleSize: s.sampleSize || 0
    }));
    const missing = mapped.map(s => s.tag).filter(tag => !embeddings.get(tag)?.length);
    if (missing.length) {
        const generated = await getSkillsWithEmbeddings(missing);
        for (const { tag, embedding } of generated) embeddings.set(tag, embedding);
    }
    return mapped.map(s => ({ ...s, embedding: embeddings.get(s.tag) || [] }));
}

exports.createJobConfig = async (req, res) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        let configData = {};
        try {
            if (req.body.config) {
                configData = typeof req.body.config === 'string' ? JSON.parse(req.body.config) : req.body.config;
            } else {
                configData = req.body;
            }
        } catch (e) {
            return res.status(400).json({ error: 'Invalid job configuration.' });
        }

        const posting = configData.publish === true ? postingFields(configData) : {};
        const customComponents = prepareComponents(configData.customComponents);
        const finalSkillsList = await prepareSkills(configData.manualSkills || configData.skillsList || []);
        const { experienceWeight, skillsWeight, educationWeight } = configData;

        const newConfig = new JobConfig({
            userId:          req.user.id,
            jobTitle:        configData.jobTitle,
            ...posting,
            visibility: configData.publish === true ? 'open' : 'private',
            minExperience:   configData.minExperience ?? 0,
            targetDegree:    configData.targetDegree || 'Bachelors',
            targetField:     configData.targetField  || '',
            experienceWeight,
            skillsWeight,
            educationWeight,
            customComponents,
            skillsList:      finalSkillsList,
            goldStandardBenchmark: configData.goldStandardBenchmark || {
                avgYearsExperience:   5,
                topSkills:            [],
                educationDegreeTarget: 'Bachelors',
                educationFieldTarget:  ''
            }
        });

        const previous = await ownedJob(req.user.id);
        await linkImports(req.user.id, previous);
        await newConfig.save();
        if (!previous) {
            await linkImports(req.user.id, newConfig);
            await refreshScores(newConfig);
        }
        res.status(201).json(newConfig);

    } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        if (error.name === 'ValidationError') return res.status(400).json({ error: error.message });
        console.error('Job config creation error:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.getActiveConfig = async (req, res) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const config = await selectedJob(req);

        res.json(config || null);
    } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        console.error('Error fetching active config:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.updateJobConfig = async (req, res) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const config = await selectedJob(req);

        if (!config) {
            return res.status(404).json({ error: 'No active job configuration found' });
        }

        config.snapshot();

        const { experienceWeight, skillsWeight, educationWeight, targetDegree, targetField, skillsList, minExperience } = req.body;

        if (experienceWeight !== undefined) config.experienceWeight = experienceWeight;
        if (skillsWeight     !== undefined) config.skillsWeight     = skillsWeight;
        if (educationWeight  !== undefined) config.educationWeight  = educationWeight;
        if (targetDegree     !== undefined) config.targetDegree     = targetDegree;
        if (targetField      !== undefined) config.targetField      = targetField;
        if (minExperience    !== undefined) config.minExperience    = minExperience;

        if (req.body.customComponents !== undefined) {
            config.customComponents = prepareComponents(req.body.customComponents);
        }
        if (skillsList !== undefined) {
            config.skillsList = await prepareSkills(skillsList, config.skillsList);
        }

        await config.save();
        await refreshScores(config);
        res.json(config);

    } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        if (error.name === 'ValidationError') return res.status(400).json({ error: error.message });
        console.error('Job config update error:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.rollbackJobConfig = async (req, res) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const config = await selectedJob(req);

        if (!config) {
            return res.status(404).json({ error: 'No active job configuration found' });
        }

        if (!config.versionHistory || config.versionHistory.length === 0) {
            return res.status(400).json({ error: 'No version history available for rollback' });
        }

        const previous = config.versionHistory.pop();

        config.experienceWeight = previous.experienceWeight;
        config.skillsWeight     = previous.skillsWeight;
        config.targetDegree     = previous.targetDegree;
        config.targetField      = previous.targetField;
        config.educationWeight  = previous.educationWeight ?? config.educationWeight;
        config.minExperience    = previous.minExperience ?? config.minExperience;
        config.customComponents = previous.customComponents || [];
        config.skillsList       = await prepareSkills(previous.skillsList, config.skillsList);

        await config.save();
        await refreshScores(config);
        res.json({ message: 'Rollback successful', config });

    } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        console.error('Config rollback error:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.parseBenchmarks = async (req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'Select at least one benchmark PDF.' });
        }

        let totalExp = 0;
        let fileCount = 0;
        const skillFrequencies = Object.create(null);
        const skillCategories = Object.create(null);
        const degreeCounts = Object.create(null);
        const fieldCounts = Object.create(null);

        for (const file of req.files) {
            try {
                const parsed = await parseResume(file.buffer);
                totalExp += parsed.years_experience || 0;

                const deg = parsed.education_degree || 'Bachelors';
                degreeCounts[deg] = (degreeCounts[deg] || 0) + 1;

                if (parsed.education_field) {
                    const field = parsed.education_field.trim();
                    fieldCounts[field] = (fieldCounts[field] || 0) + 1;
                }

                if (parsed.skills && Array.isArray(parsed.skills)) {
                    parsed.skills.forEach(s => {
                        if (s.tag) {
                            const tag = s.tag.toLowerCase().trim();
                            skillFrequencies[tag] = (skillFrequencies[tag] || 0) + 1;
                            skillCategories[tag]  = s.category || 'Tool';
                        }
                    });
                }
                fileCount++;
            } catch (err) {
                return res.status(err.status || 422).json({
                    error: `${file.originalname}: ${err.status ? err.message : 'Could not read this benchmark PDF.'}`
                });
            }
        }

        const avgExp = Math.round(totalExp / fileCount);

        let benchmarkDegree = 'Bachelors';
        let maxDegreeCount  = 0;
        Object.entries(degreeCounts).forEach(([deg, count]) => {
            if (count > maxDegreeCount) { benchmarkDegree = deg; maxDegreeCount = count; }
        });

        let benchmarkField = '';
        let maxFieldCount  = 0;
        Object.entries(fieldCounts).forEach(([field, count]) => {
            if (count > maxFieldCount) { benchmarkField = field; maxFieldCount = count; }
        });

        const benchmarkSkills = [];
        Object.entries(skillFrequencies).forEach(([tag, freq]) => {
            const pct = (freq / (fileCount || 1)) * 100;
            if (pct >= 25) {
                benchmarkSkills.push({
                    tag,
                    category:   skillCategories[tag] || 'Tool',
                    importance: pct >= 75 ? 'Must-have' : (pct >= 50 ? 'Important' : 'Nice-to-have'),
                    weight:     Math.round(pct),
                    source:     'benchmark',
                    sampleSize: 0
                });
            }
        });

        res.json({
            avgYearsExperience:    avgExp,
            educationDegreeTarget: benchmarkDegree,
            educationFieldTarget:  benchmarkField,
            skills:                benchmarkSkills
        });

    } catch (error) {
        if (error.status) return res.status(error.status).json({ error: error.message });
        console.error('Benchmark parse error:', error);
        res.status(500).json({ error: error.message });
    }
};
