const { parseResume } = require('../utils/resumeParser');
const { getSkillsWithEmbeddings } = require('./geminiService');

async function resumeProfile(buffer) {
    const data = await parseResume(buffer);
    const skills = data.skills.map(s => s.tag);
    return {
        name: data.name || 'Unknown Candidate',
        email: data.email || 'unknown@example.com',
        skills,
        skillEmbeddings: await getSkillsWithEmbeddings(skills),
        years_experience: data.years_experience,
        education_degree: data.education_degree || 'None',
        education_field: data.education_field || '',
        summary: data.summary || '',
        resume_text: data.resume_text,
        parsingMode: data.parsingMode,
        prediction: {
            analysis: 'Not yet analyzed.',
            skillEvidence: data.skills_evidence.map(e => ({ tag: e.tag.trim().toLowerCase(), quote: e.quote })),
            authenticityFlag: Boolean(data.is_keyword_stuffed)
        }
    };
}

module.exports = resumeProfile;
