const { GoogleGenerativeAI } = require("@google/generative-ai");

function isGeminiEnabled() {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
}

const getPrompt = () => `
You are an expert ATS resume parser. Extract the following information from the resume and return it as strictly valid JSON.
IMPORTANT: Return ONLY the JSON object. Do not add markdown formatting (\`\`\`), code blocks, or any conversational text.

Fields to extract:
1. "name": Candidate's full name.
2. "email": Candidate's email.
3. "skills": Array of objects, each containing:
   - "tag": Normalized canonical name of the skill (e.g., lowercased, standard spelling: "react", "docker", "python", "kubernetes", "communication"). Do NOT leave variations like "ReactJS" or "react.js"; resolve them to "react".
   - "category": Categorize into one of: "Language", "Framework", "Tool", "Practice", "Soft-Skill".
4. "years_experience": Total years of experience (integer).
5. "education_degree": Inferred highest degree level achieved. Must be strictly one of: "PhD", "Masters", "Bachelors", "Associate", "None".
6. "education_field": Inferred primary field of study (e.g. "Computer Science", "Finance", "Biology"). Return empty string if none.
7. "skills_evidence": Array of objects showing verifiable evidence for the extracted skills:
   - "tag": Must match one of the tags from the "skills" array.
   - "quote": A direct quote or short context snippet from the resume proving this skill (e.g., "Led a team of 4 engineers using React to build...", "Wrote automated tests in Python..."). Focus on major tools/languages or soft-skills.
8. "summary": A professional 3-sentence summary of the candidate.
9. "is_keyword_stuffed": Set to true if the resume contains a long list/wall of 40+ disconnected skills without supporting text or career details.
`;

async function parseResumeWithGemini(input) {
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY.trim()).getGenerativeModel({
        model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        generationConfig: { responseMimeType: 'application/json' }
    }, { signal: AbortSignal.timeout(60000) });

    const resume = Buffer.isBuffer(input)
        ? { inlineData: { data: input.toString('base64'), mimeType: 'application/pdf' } }
        : { text: input.slice(0, 15000) };

    try {
        const { response } = await model.generateContent([
            getPrompt() + (Buffer.isBuffer(input)
                ? '\n10. "transcript": Transcribe the visible resume text verbatim, including certification names. Do not infer extra text.'
                : ''),
            resume
        ]);
        const parsed = JSON.parse(response.text());
        if (!parsed || !Array.isArray(parsed.skills)) throw new Error('Invalid resume');
        return parsed;
    } catch (err) {
        const message = err.status === 429 ? 'Gemini quota exceeded. Please try again later.'
            : 'Gemini could not parse the resume. Try a different PDF or contact the site administrator.';
        throw Object.assign(new Error(message), { status: 502 });
    }
}

async function getSkillsWithEmbeddings(tags) {
    if (!isGeminiEnabled() || !tags.length) return [];
    const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY.trim()).getGenerativeModel({
        model: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2'
    }, { signal: AbortSignal.timeout(20000) });
    const results = [];
    try {
        for (let i = 0; i < tags.length; i += 100) {
            const batch = tags.slice(i, i + 100);
            const { embeddings } = await model.batchEmbedContents({
                requests: batch.map(tag => ({
                    content: { parts: [{ text: tag }] },
                    outputDimensionality: 768
                }))
            });
            embeddings.forEach(({ values }, index) => results.push({ tag: batch[index], embedding: values }));
        }
    } catch (err) {
        console.warn('Embeddings unavailable. Using exact matches for remaining skills.', err.status);
    }
    return results;
}

module.exports = { isGeminiEnabled, parseResumeWithGemini, getSkillsWithEmbeddings };
