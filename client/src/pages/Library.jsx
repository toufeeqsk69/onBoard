import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileText, Trash2, Edit2, Upload, Lock, Loader2 } from 'lucide-react';
import api, { downloadPdf } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useList, PageTitle, Results, Refresh, message, date } from '../components/Portal';

export function Resumes() {
  const list = useList('resumes');
  const { user } = useAuth();
  const input = useRef();
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState('');
  const [label, setLabel] = useState('');

  async function upload(e) {
    const files = Array.from(e.target.files);
    e.target.value = '';
    const errors = [];
    setError('');
    for (const [index, file] of files.entries()) {
      if (file.size > 10 * 1024 * 1024 || !/\.pdf$/i.test(file.name)) {
        errors.push(file.name + ' must be a PDF up to 10 MB.');
        continue;
      }
      setProgress('Processing ' + (index + 1) + ' of ' + files.length);
      try {
        const form = new FormData();
        form.append('resume', file);
        await api.post('/portal/resumes', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      } catch (err) { errors.push(file.name + ' — ' + message(err)); }
    }
    await list.reload();
    setProgress('');
    setError(errors.join(' '));
  }

  async function modify(id, remove) {
    if (remove && !confirm('Remove this PDF from your library? Submitted applications keep their original copy.')) return;
    setError('');
    try {
      if (remove) await api.delete('/portal/resumes/' + id);
      else await api.patch('/portal/resumes/' + id, { label });
      setEditing('');
      await list.reload();
    } catch (err) { setError(message(err)); }
  }

  return <main className="workspace">
    <PageTitle title="My resumes" subtitle="Keep a different version for each kind of role."/>
    <section className="border border-dashed border-blue-300 rounded-2xl bg-blue-50/60 p-6 flex flex-wrap justify-between items-center gap-4 mb-8">
      <div className="max-w-lg">
        <h2 className="font-semibold">Upload one or more PDFs</h2>
        <p className="quiet mt-1">Up to 10 MB each. {user.geminiEnabled ? 'Google Gemini will process these files.' :
          'Local mode reads text PDFs. Check the extracted skills before applying.'}</p>
        <p className="flex gap-1.5 items-center mt-3 text-xs font-medium text-blue-800"><Lock size={14}/>Recruiters only get the resume you submit.</p>
      </div>
      <input type="file" aria-label="Choose resumes" accept=".pdf" multiple hidden ref={input} onChange={upload}/>
      <button className="btn-primary action" disabled={!!progress} onClick={() => input.current.click()}>
        {progress ? <Loader2 className="animate-spin" size={17}/> : <Upload size={17}/>}{progress || 'Upload resumes'}
      </button>
    </section>
    {error && <p className="notice mb-5" role="alert">{error}</p>}
    <Results list={list} empty={<h2 className="text-lg font-semibold">Your resume library is empty</h2>}>
      <div className="grid md:grid-cols-2 gap-5">{list.items.map(r =>
        <article className="panel p-5 sm:p-6 flex flex-col gap-4 min-w-0" key={r._id}>
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-blue-50 text-blue-600 p-3"><FileText size={23}/></span>
            <div className="min-w-0 flex-1">
              {editing === r._id ? <form className="flex gap-2 flex-wrap" onSubmit={e => {e.preventDefault(); modify(r._id, false);}}>
                <input className="border p-1.5 rounded min-w-0 w-full" aria-label="Resume name" maxLength={160} required autoFocus value={label} onChange={e => setLabel(e.target.value)}/>
                <button className="text-blue-700 text-sm font-semibold">Save</button>
                <button type="button" className="quiet" onClick={() => setEditing('')}>Cancel</button>
              </form> : <div className="flex items-center gap-2">
                <h2 className="font-bold text-lg">{r.label}</h2>
                <button className="text-slate-500" title="Rename resume" onClick={() => { setLabel(r.label); setEditing(r._id); }}><Edit2 size={15}/></button>
              </div>}
              <p className="quiet">Added {date(r.createdAt)} · {r.parsingMode === 'local' ? 'Local extraction' : 'Gemini'}</p>
            </div>
          </div>
          <p className="text-sm">{r.name} · {r.years_experience} years · {r.education_degree === 'None' ? 'Degree unknown' : r.education_degree}</p>
          <div className="flex gap-2 flex-wrap">{r.skills.length ? r.skills.map(tag => <span className="tag" key={tag}>{tag}</span>)
            : <p className="quiet">No skills detected. A clearly labeled Skills section helps local extraction.</p>}</div>
          <div className="mt-auto pt-4 border-t flex justify-between">
            <button className="action text-blue-700" onClick={() => downloadPdf('resumes', r._id, r.label)}><Download size={16}/>Download PDF</button>
            <button className="action text-slate-500 hover:text-red-700" onClick={() => modify(r._id, true)}><Trash2 size={16}/>Remove</button>
          </div>
        </article>)}</div>
    </Results>
  </main>;
}

export function Applications() {
  const list = useList('applications');
  return <main className="workspace">
    <PageTitle title="My applications" subtitle="Check which resume you submitted and where you are in the hiring process."><Refresh list={list}/></PageTitle>
    <Results list={list} empty={<><h2 className="font-semibold text-lg mb-3">No applications yet</h2><Link className="text-blue-700" to="/">Explore open jobs →</Link></>}>
      <div className="space-y-4">{list.items.map(a => {
        const job = a.jobId;
        const color = a.pipelineStatus === 'Rejected' ? 'bg-rose-50 text-rose-800' : ['Offer','Shortlisted','Selected'].includes(a.pipelineStatus)
          ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-700';
        return <article key={a._id} className="panel p-6 flex flex-wrap justify-between items-center gap-5">
          <div className="sm:flex-1">
            <p className="text-sm text-slate-500">{job?.company} · {job?.location}</p>
            <h2 className="text-xl font-bold mt-1">{job?.jobTitle || 'Job unavailable'}</h2>
            <p className="quiet mt-2">Applied {date(a.createdAt)} · {a.resumeName} · {a.prediction?.success_score}% match</p>
          </div>
          <div className="sm:text-right">
            <span className={'pill ' + color}>{a.pipelineStatus === 'New' ? 'Applied' : a.pipelineStatus}</span>
            <p className="quiet mt-2">{a.statusUpdatedAt ? 'Updated ' + date(a.statusUpdatedAt) : 'Awaiting review'}</p>
          </div>
        </article>;
      })}</div>
    </Results>
  </main>;
}
