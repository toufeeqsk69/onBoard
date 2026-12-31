import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ArrowRight, CheckCircle2, FileText } from 'lucide-react';
import api from '../services/api';
import { useList, PageTitle, JobMeta, Results, Modal, message, date, Refresh } from '../components/Portal';

function Apply({ job, close, submitted }) {
  const matches = useList('jobs/' + job._id + '/matches');
  const [choice, choose] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = matches.items.find(r => r._id === choice) || matches.items[0];
  async function submit(e) {
    e.preventDefault();
    const { name, email } = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api.post('/portal/jobs/' + job._id + '/apply', { resumeId: current._id, name, email });
      await submitted(job);
    } catch (err) { setError(message(err)); setBusy(false); }
  }
  return <Modal title={'Apply for ' + job.jobTitle} close={close} busy={busy}>
    <Results list={matches} empty={<><p className="mb-4 font-semibold">Upload a resume before applying.</p>
      <Link className="btn-primary action" to="/resumes">Go to my resumes</Link></>}>
      {current && <form onSubmit={submit} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="font-semibold">Choose a resume</legend>
          {matches.items.map((r,i) => <label key={r._id} className={'flex gap-3 p-3 sm:p-4 items-center rounded-xl cursor-pointer border ' + (current._id === r._id ? 'bg-blue-50 border-blue-500' : 'border-slate-200')}>
            <input type="radio" checked={current._id === r._id} onChange={() => choose(r._id)} name="resume"/>
            <span className="flex-1 font-semibold text-sm">{r.label}
              {i === 0 && matches.items.length > 1 && <span className="block text-blue-700 text-xs mt-1">Best match</span>}</span>
            <span className="text-sm font-bold">{r.score}% match</span>
          </label>)}
        </fieldset>
        {matches.items.length > 1 && <p className="quiet">The recommendation prioritizes required skills, then the overall match score. You can choose any resume.</p>}
        <div key={current._id} className="grid sm:grid-cols-2 gap-3">
          <label className="field">Full name<input name="name" required maxLength={120} defaultValue={current.name === 'Unknown Candidate' ? '' : current.name}/></label>
          <label className="field">Contact email<input name="email" type="email" required maxLength={254} defaultValue={current.email === 'unknown@example.com' ? '' : current.email}/></label>
        </div>
        <p className="quiet">{job.company} will receive your contact details, this PDF and its extracted profile. You can apply once per job.</p>
        {error && <p className="notice" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
      </form>}
    </Results>
  </Modal>;
}

export default function Explore() {
  const jobs = useList('jobs');
  const applications = useList('applications');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [applying, setApplying] = useState(false);
  const [sent, setSent] = useState('');
  const applied = new Set(applications.items.map(a => a.jobId?._id));
  const filtered = jobs.items.filter(j => [j.company, j.jobTitle, j.location, ...j.skillsList.map(s => s.tag)]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()));

  function close() { setSelected(null); setApplying(false); }
  async function submitted(job) {
    setSent(job.jobTitle);
    close();
    await applications.reload();
  }

  return <main className="workspace">
    <PageTitle title="Find jobs" subtitle="Explore openings and see which of your resumes fits best.">
      <Link className="btn-secondary action" to="/resumes"><FileText size={16}/> Manage resumes</Link>
    </PageTitle>
    {sent && <div role="status" className="mb-6 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 p-4 flex flex-wrap items-center gap-2">
      <CheckCircle2 size={18}/>Application submitted for {sent}. <Link to="/applications" className="font-semibold underline">Track application</Link>
    </div>}
    <div className="relative mb-7">
      <Search className="absolute left-5 top-4 text-slate-400" size={20}/>
      <input className="search-field !pl-14 !py-4 shadow-sm" type="search" aria-label="Search jobs" placeholder="Search jobs, companies or skills" value={query} onChange={e => setQuery(e.target.value)}/>
    </div>
    <div className="flex justify-between items-center mb-4">
      <h2 className="font-bold text-xl">Open roles <span className="text-slate-500 text-base">({filtered.length})</span></h2>
      <Refresh list={{reload: () => { jobs.reload(); applications.reload(); }}}/>
    </div>
    {applications.error && <p className="notice">Could not check application history. Refresh to retry.</p>}
    <Results list={jobs} empty={<><h3 className="font-bold text-lg">No open jobs yet</h3>
      <p className="quiet mt-2">New postings will appear here. You can upload your resumes now.</p></>}>
      {filtered.length === 0 && <div className="panel text-center p-8">No matching jobs. <button className="text-blue-700" onClick={() => setQuery('')}>Clear search</button></div>}
      <div className="grid md:grid-cols-2 gap-5">
        {filtered.map(job => <article className="panel p-5 sm:p-6 flex flex-col gap-4 min-w-0" key={job._id}>
          <div className="flex gap-3 items-start">
            <div className="bg-blue-50 text-blue-700 rounded-xl w-12 h-12 shrink-0 grid place-items-center font-bold">{job.company.slice(0,2).toUpperCase()}</div>
            <div className="min-w-0">
              <p className="text-sm text-slate-500 font-medium">{job.company}</p>
              <h3 className="text-xl font-bold tracking-tight">{job.jobTitle}</h3>
            </div>
          </div>
          <JobMeta job={job}/>
          <p className="quiet line-clamp-2">{job.description}</p>
          <div className="flex gap-2 flex-wrap"><span className="tag">{job.minExperience ? job.minExperience + '+ years' : 'All experience levels'}</span>
            {job.skillsList.slice(0, 4).map(s => <span key={s.tag} className="tag">{s.tag}</span>)}
            {job.skillsList.length > 4 && <span className="tag">+{job.skillsList.length - 4}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-auto pt-4 border-t border-slate-100">
            <button className="action text-slate-600 mr-auto" onClick={() => setSelected(job)}>View details</button>
            {applied.has(job._id) ? <Link className="pill bg-emerald-50 text-emerald-700 gap-2" to="/applications"><CheckCircle2 size={15}/>Applied</Link>
              : <button disabled={applications.pending || !!applications.error} className="btn-primary action" onClick={() => { setSelected(job); setApplying(true); }}>Apply now <ArrowRight size={15}/></button>}
          </div>
        </article>)}
      </div>
    </Results>
    {selected && !applying && <Modal title={selected.jobTitle} close={close}>
      <div className="space-y-5">
        <div><p className="font-bold mb-2">{selected.company}</p><JobMeta job={selected}/></div>
        <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{selected.description}</p>
        <div><h3 className="font-semibold mb-2">Requirements</h3>
          <p className="quiet">{selected.minExperience ? selected.minExperience + '+ years of experience' : 'All experience levels'} · {selected.targetDegree === 'None' ? 'No degree required' : selected.targetDegree} {selected.targetField}</p>
          <div className="flex gap-2 flex-wrap mt-3">{selected.skillsList.map(s => <span className="tag" key={s.tag}>{s.tag} · {s.importance}</span>)}</div>
        </div>
        <p className="quiet">Posted {date(selected.createdAt)}</p>
        {applied.has(selected._id) ? <Link className="text-blue-700" to="/applications">View application →</Link> :
          <button disabled={applications.pending || !!applications.error} onClick={() => setApplying(true)} className="btn-primary w-full">Apply now</button>}
      </div>
    </Modal>}
    {applying && <Apply job={selected} close={close} submitted={submitted}/>}
  </main>;
}
