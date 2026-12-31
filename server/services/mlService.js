const cosineSimilarity = (vecA, vecB) => {
    if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
    let dotProduct = 0.0;
    let normA = 0.0;
    let normB = 0.0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

const calculateComponentScores = (candidate, jobConfig) => {
    const targetExp = parseFloat(jobConfig.goldStandardBenchmark?.avgYearsExperience ?? 5);
    const candExp = candidate.years_experience || 0;

    let scoreExp = 0;
    if (targetExp > 0) {
        scoreExp = Math.min(candExp / targetExp, 1.5) * 100;
    } else {
        scoreExp = 100;
    }
    scoreExp = Math.min(Math.round(scoreExp), 100);

    const passesExpFilter = candExp >= (jobConfig.minExperience || 0);
    if (!passesExpFilter) {
        scoreExp = 0;
    }

    const activeTags = (jobConfig.skillsList || []).filter(t => t.weight > 0);
    const candidateSkills = (candidate.skills || []).map(s => s.toLowerCase().trim());
    const candidateEmbeddings = candidate.skillEmbeddings || [];

    let scoreSkill = 0;
    let explainability = [];
    const skillEvidence = [];
    const missingMustHaves = [];

    if (activeTags.length > 0) {
        let sumMatchedWeight = 0;
        let sumAllWeight = 0;
        let mustHaveMatchedCount = 0;

        activeTags.forEach(tag => {
            const normalizedTag = tag.tag.toLowerCase().trim();
            sumAllWeight += tag.weight;

            let bestSimilarity = 0;
            let matchedCandidateTag = '';

            // 1. Check semantic matching via Cosine Similarity
            if (tag.embedding && tag.embedding.length > 0 && candidateEmbeddings.length > 0) {
                candidateEmbeddings.forEach(candSkill => {
                    if (candSkill.embedding && candSkill.embedding.length > 0) {
                        const sim = cosineSimilarity(tag.embedding, candSkill.embedding);
                        if (sim > bestSimilarity) {
                            bestSimilarity = sim;
                            matchedCandidateTag = candSkill.tag;
                        }
                    }
                });
            }

            // 2. Fallback to exact string match
            const isExactMatch = candidateSkills.includes(normalizedTag);
            if (isExactMatch && bestSimilarity < 1.0) {
                bestSimilarity = 1.0;
                matchedCandidateTag = normalizedTag;
            }

            // A similarity of 0.82 is our threshold for semantic relevance
            const isMatch = bestSimilarity >= 0.82;

            if (isMatch) {
                // If similarity is very high (>=0.95), treat as 100% match. Otherwise scale by similarity
                const matchFactor = bestSimilarity >= 0.95 ? 1.0 : bestSimilarity;
                sumMatchedWeight += tag.weight * matchFactor;

                if (tag.importance === 'Must-have') {
                    mustHaveMatchedCount++;
                }

                const isSemanticOnly = bestSimilarity < 0.95;
                const pct = Math.round(bestSimilarity * 100);

                explainability.push({
                    type: 'match',
                    tag: tag.tag,
                    scoreEffect: Math.round((tag.weight / 100) * 15 * matchFactor),
                    reason: isSemanticOnly
                        ? `Semantically matched ${tag.importance} skill: "${tag.tag}" with candidate's skill "${matchedCandidateTag}" (${pct}% match)`
                        : `Matched ${tag.importance} skill: ${tag.tag}`
                });

                const evidence = (candidate.prediction?.skillEvidence || []).find(e => 
                    e.tag.toLowerCase().trim() === normalizedTag || 
                    e.tag.toLowerCase().trim() === matchedCandidateTag.toLowerCase().trim()
                );
                
                if (evidence) {
                    skillEvidence.push(evidence);
                } else {
                    skillEvidence.push({ 
                        tag: tag.tag, 
                        quote: isSemanticOnly 
                            ? `Found via semantic relation to candidate skill "${matchedCandidateTag}".`
                            : 'Found in parsed skills profile.' 
                    });
                }
            } else {
                explainability.push({
                    type: 'mismatch',
                    tag: tag.tag,
                    scoreEffect: -Math.round((tag.weight / 100) * 15),
                    reason: `Missing ${tag.importance} skill: ${tag.tag}`
                });
                if (tag.importance === 'Must-have') {
                    missingMustHaves.push(tag.tag);
                }
            }
        });

        let baseSkillScore = (sumMatchedWeight / sumAllWeight) * 100;
        const bonusMultiplier = 1 + (mustHaveMatchedCount * 0.05);
        scoreSkill = Math.min(Math.round(baseSkillScore * bonusMultiplier), 100);
    } else {
        scoreSkill = 100;
    }

    const degreeLevels = { 'None': 0, 'Associate': 1, 'Bachelors': 2, 'Masters': 3, 'PhD': 4 };
    const candDegreeLevel = degreeLevels[candidate.education_degree] ?? 0;
    const targetDegreeLevel = degreeLevels[jobConfig.targetDegree] ?? 2;

    let degreeScore = 10;
    if (candDegreeLevel >= targetDegreeLevel) {
        degreeScore = 100;
    } else if (candDegreeLevel === targetDegreeLevel - 1) {
        degreeScore = 70;
    } else if (candDegreeLevel === targetDegreeLevel - 2) {
        degreeScore = 40;
    }

    let fieldScore = 100;
    if (jobConfig.targetField && jobConfig.targetField.trim() !== '') {
        const target = jobConfig.targetField.toLowerCase().trim();
        const candField = (candidate.education_field || '').toLowerCase().trim();
        if (candField && (candField.includes(target) || target.includes(candField))) {
            fieldScore = 100;
        } else {
            fieldScore = 30;
        }
    }

    const scoreEdu = Math.round((degreeScore * 0.7) + (fieldScore * 0.3));

    return { scoreExp, scoreSkill, scoreEdu, explainability, skillEvidence, fieldScore, missingMustHaves };
};

const generateRadarChartSvg = (scoreExp, scoreSkill, scoreEdu, fieldScore) => {
    const candValues = [scoreExp, scoreSkill, scoreEdu, fieldScore].map(value => value / 10);
    const avgValues = [10, 10, 10, 10];

    const width = 300;
    const height = 300;
    const cx = 150;
    const cy = 150;
    const rMax = 80;

    const getCoords = (values) => {
        return values.map((val, i) => {
            const angle = -Math.PI / 2 + (i * Math.PI / 2);
            const x = cx + (val / 10) * rMax * Math.cos(angle);
            const y = cy + (val / 10) * rMax * Math.sin(angle);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
    };

    const candPoints = getCoords(candValues);
    const avgPoints = getCoords(avgValues);

    let gridPolygons = '';
    const levels = [2.5, 5, 7.5, 10];
    levels.forEach(level => {
        const pts = [
            `${cx},${cy - (level / 10) * rMax}`,
            `${cx + (level / 10) * rMax},${cy}`,
            `${cx},${cy + (level / 10) * rMax}`,
            `${cx - (level / 10) * rMax},${cy}`
        ].join(' ');
        gridPolygons += `  <polygon points="${pts}" fill="none" stroke="#e2e8f0" stroke-width="1" />\n`;
    });

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
${gridPolygons}
  <line x1="${cx}" y1="${cy - rMax}" x2="${cx}" y2="${cy + rMax}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="2,2" />
  <line x1="${cx - rMax}" y1="${cy}" x2="${cx + rMax}" y2="${cy}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="2,2" />
  <polygon points="${avgPoints}" fill="#f59e0b" fill-opacity="0.05" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4,4" />
  <polygon points="${candPoints}" fill="#2563eb" fill-opacity="0.1" stroke="#2563eb" stroke-width="2" />
  <text x="${cx}" y="${cy - rMax - 10}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#475569">Experience</text>
  <text x="${cx + rMax + 8}" y="${cy + 4}" text-anchor="start" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#475569">Skills Match</text>
  <text x="${cx}" y="${cy + rMax + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#475569">Degree Match</text>
  <text x="${cx - rMax - 8}" y="${cy + 4}" text-anchor="end" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#475569">Field Match</text>
</svg>`;

    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
};

// Match literal phrases in the resume itself, never in an AI-written summary.
function customScores(resumeText, components) {
    if (!components?.length) return [];
    const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
    const text = normalize(resumeText || '');
    return components.map(({ label, terms, weight }) => {
        const matched = [];
        const missing = [];
        for (const term of terms) {
            const literal = normalize(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const pattern = new RegExp('(?:^|[^\\p{L}\\p{N}])' + literal + '(?![\\p{L}\\p{N}])', 'u');
            (pattern.test(text) ? matched : missing).push(term);
        }
        return { label, weight, matched, missing, score: Math.round(100 * matched.length / terms.length) };
    });
}

const getPrediction = async (candidateData, jobConfig) => {
    try {
        const defaultWeights = { experienceWeight: 40, skillsWeight: 40, educationWeight: 20 };
        const defaultBenchmark = { avgYearsExperience: 5, educationDegreeTarget: 'Bachelors', educationFieldTarget: '' };

        const config = jobConfig || {
            ...defaultWeights,
            goldStandardBenchmark: defaultBenchmark,
            skillsList: []
        };

        const w_exp   = parseFloat(config.experienceWeight  !== undefined ? config.experienceWeight  : 40);
        const w_skill = parseFloat(config.skillsWeight       !== undefined ? config.skillsWeight       : 40);
        const w_edu   = parseFloat(config.educationWeight    !== undefined ? config.educationWeight    : 20);

        const { scoreExp, scoreSkill, scoreEdu, explainability, skillEvidence, fieldScore, missingMustHaves } = calculateComponentScores(candidateData, config);

        const components = [
            { label: 'Experience', score: scoreExp, weight: w_exp },
            { label: 'Skills', score: scoreSkill, weight: w_skill },
            { label: 'Education', score: scoreEdu, weight: w_edu },
            ...customScores(candidateData.resume_text, config.customComponents)
        ];
        const totalWeight = components.reduce((total, item) => total + item.weight, 0);
        const weighted = components.reduce((total, item) => total + item.weight * item.score, 0);
        const finalScore = totalWeight ? weighted / totalWeight : 0;

        const chartB64 = generateRadarChartSvg(scoreExp, scoreSkill, scoreEdu, fieldScore);

        const analysis = components.map(c => c.label + ' ' + c.score + '/100').join(', ');

        const duplicateFound    = candidateData.prediction?.duplicateFound    || false;
        const authenticityFlag  = candidateData.prediction?.authenticityFlag  || candidateData.is_keyword_stuffed || false;

        return {
            success_score:    Math.round(finalScore * 10) / 10,
            components,
            chart_base64:     chartB64,
            analysis:         analysis,
            explainability:   explainability,
            skillEvidence:    skillEvidence,
            duplicateFound:   duplicateFound,
            authenticityFlag: authenticityFlag,
            disqualified:     missingMustHaves.length > 0,
            missingMustHaves: missingMustHaves,
            debug_details:    { exp: scoreExp, skill: scoreSkill, edu: scoreEdu }
        };

    } catch (error) {
        console.error('ML prediction error:', error);
        return null;
    }
};

async function scoreCandidate(candidate, config) {
    const result = await getPrediction(candidate, config);
    if (!result) throw new Error('Could not calculate the candidate score.');
    // Preserve original evidence so it can be used again when requirements change.
    const { success_score, analysis, chart_base64, explainability, disqualified, missingMustHaves } = result;
    Object.assign(candidate.prediction, {
        success_score, analysis, components: result.components, chart_url: chart_base64, explainability, disqualified, missingMustHaves
    });
}

async function refreshScores(config) {
    const Candidate = require('../models/Candidate');
    for await (const candidate of Candidate.find({ user: config.userId, jobId: config._id }).cursor()) {
        await scoreCandidate(candidate, config);
        await candidate.save();
    }
}

module.exports = { getPrediction, scoreCandidate, refreshScores };
