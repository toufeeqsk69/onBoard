const pdfParse = require('pdf-parse');

const { isGeminiEnabled, parseResumeWithGemini } = require('../services/geminiService');

function parseLocalText(text) {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const headings = lines.map(line => line.toLowerCase().replace(/[\s:]/g, ''));
    const section = pattern => {
        const start = headings.findIndex(h => pattern.test(h));
        if (start < 0) return [];
        let end = start + 1;
        while (end < lines.length && !/^(skills|technicalskills|hobbies|languages|profile|summary|education|employmenthistory|workexperience|experience|projects|accomplishments|achievements|awards|certifications|references|details|interests|links)$/.test(headings[end])) end++;
        return lines.slice(start + 1, end);
    };

    const name = lines.slice(0, 5).find(line => !/[\d@:/]/.test(line) && line.length < 80);
    const skills = new Map();
    const skillLines = section(/^(technical|core|key|professional)?skills$/);
    skillLines.push(...lines.filter(line => /^(?:(?:technical|core|key) )?skills\s*:/i.test(line)));
    for (const line of skillLines) {
        for (const value of line.replace(/^[^:]*:/, '').split(/[,;|•]/)) {
            const tag = value.trim().toLowerCase();
            if (tag && tag.length <= 60 && !/^(expert|experienced|intermediate|beginner|advanced|proficient)$/.test(tag)) {
                skills.set(tag, line);
            }
        }
    }
    const numbers = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
    const years = text.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\+?[- ]years?\b/i)?.[1];
    const education = section(/^education$/).join('\n') || text;
    const degree = /\b(ph\.?d|doctorate)\b/i.test(education) ? 'PhD'
        : /\b(master(?:['’]?s)?|m\.?sc|mba)\b/i.test(education) ? 'Masters'
        : /\b(bachelor(?:['’]?s)?|b\.?sc|b\.?tech)\b/i.test(education) ? 'Bachelors'
        : /\bassociate(?:['’]?s)? (degree|of)\b/i.test(education) ? 'Associate' : 'None';

    return {
        name: name?.split(/[,|]/)[0].trim(),
        email: text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0],
        years_experience: years ? Number(years) || Math.max(0, numbers.indexOf(years.toLowerCase())) : 0,
        education_degree: degree,
        education_field: education.match(/(?:bachelor|master|associate|degree|b\.?tech|ph\.?d)[^\n,]{0,30}?\bin ([^,\n]+)/i)?.[1]?.trim(),
        summary: section(/^(professional)?(profile|summary)$/).join(' ').slice(0, 500),
        skills: Array.from(skills.keys(), tag => ({ tag })),
        skills_evidence: Array.from(skills, ([tag, quote]) => ({ tag, quote }))
    };
}

async function parseResume(buffer) {
    const geminiEnabled = isGeminiEnabled();
    if (!buffer.subarray(0, 1024).includes('%PDF-')) {
        throw Object.assign(new Error('Please upload a valid PDF.'), { status: 400 });
    }
    let text = '';
    try {
        text = (await pdfParse(buffer)).text.trim();
    } catch {
        // Gemini can read some PDFs that the local text extractor cannot.
    }
    if (!geminiEnabled && text.length < 50) {
        throw Object.assign(new Error('No readable PDF text. Upload a PDF with selectable text.'), { status: 422 });
    }
    const data = geminiEnabled
        ? await parseResumeWithGemini(text.length < 50 ? buffer : text)
        : parseLocalText(text);

    const normalized = new Map();
    for (const item of data.skills) {
        const tag = (typeof item === 'string' ? item : item?.tag)?.toString().trim().toLowerCase();
        if (tag) normalized.set(tag, { tag, category: item.category || 'Tool' });
    }
    return {
        ...data,
        name: String(data.name || '').trim(),
        email: String(data.email || '').trim().toLowerCase(),
        years_experience: Math.max(0, Number(data.years_experience) || 0),
        skills: [...normalized.values()],
        skills_evidence: Array.isArray(data.skills_evidence)
            ? data.skills_evidence.filter(e => typeof e?.tag === 'string' && typeof e.quote === 'string') : [],
        resume_text: text.length < 50 && typeof data.transcript === 'string' ? data.transcript : text || '[Scanned PDF]',
        parsingMode: geminiEnabled ? 'gemini' : 'local'
    };
}

module.exports = { parseResume, parseLocalText };
