import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, Briefcase, Users, FileText } from 'lucide-react';
import api from '../services/api';
import { useList, Results, PageTitle, JobFields, JobMeta, Modal, message, date, Refresh } from '../components/Portal';

function EditJob({ job, close, refresh }) {
  const [fields, setFields] = useState(job);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const publish = job.visibility === 'private';
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    const { jobTitle, company, location, salary, description } = fields;
    try {
      await api.patch('/portal/jobs/' + job._id, {
        jobTitle, company, location, salary, description, ...(publish ? { visibility: 'open' } : {})
      });
      await refresh();
      close();
    } catch (err) { setError(message(err)); setBusy(false); }
  }
  return <Modal title={publish ? 'Publish private job' : 'Edit job details'} close={close} busy={busy}>
    <form onSubmit={save} className="space-y-5">
      <JobFields value={fields} change={setFields}/>
      {error && <p className="notice">{error}</p>}
      <button disabled={busy} className="btn-primary w-full">{publish ? 'Publish job' : 'Save changes'}</button>
    </form>
  </Modal>;
}

export default function RecruiterJobs() {
  const list = useList('jobs');
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function toggle(job) {
    const open = job.visibility === 'open';
    if (open && !confirm('Close this posting to new applications? Existing applications will remain available.')) return;
    setError(''); setBusy(true);
    try {
      await api.patch('/portal/jobs/' + job._id, { visibility: open ? 'closed' : 'open' });
      await list.reload();
    } catch (err) { setError(message(err)); }
    finally { setBusy(false); }
  }
  const jobs = list.items;
  const metrics = [
    [Briefcase, 'Open jobs', jobs.filter(j => j.visibility === 'open').length, 'bg-blue-50 text-blue-700'],
    [Users, 'Applications', jobs.reduce((sum, j) => sum + j.applications, 0), 'bg-emerald-50 text-emerald-700'],
    [FileText, 'Manual imports', jobs.reduce((sum, j) => sum + j.total - j.applications, 0), 'bg-violet-50 text-violet-700']
  ];
  return <main className="workspace">
    <PageTitle title="My jobs" subtitle="Manage your postings and review applicants for each role.">
      <Link className="btn-primary action" to="/create-job"><Plus size={17}/> Post a job</Link>
    </PageTitle>
    <div className="grid grid-cols-3 gap-2 sm:gap-5 mb-9">
      {metrics.map(([Icon,label,value,color]) => <div key={label} className="panel p-3 sm:p-6 flex flex-col sm:flex-row gap-3 sm:items-center">
        <span className={'w-fit p-3 rounded-xl ' + color}><Icon size={20}/></span>
        <div><p className="text-2xl font-bold">{list.pending ? '–' : value}</p><p className="text-slate-500 text-xs sm:text-sm">{label}</p></div>
      </div>)}
    </div>
    <div className="flex items-center justify-between mb-4"><h2 className="font-bold text-xl">All postings</h2><Refresh list={list}/></div>
    {error && <p className="notice mb-3">{error}</p>}
    <Results list={list} empty={<><h3 className="font-semibold text-lg">Post your first job</h3><p className="quiet mt-2">Add the details and skills you need. Applicants will appear here.</p></>}>
      <div className="space-y-4">{jobs.map(job => <article key={job._id} className="panel p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <Link className="text-lg font-bold hover:text-blue-700" to={'/jobs/' + job._id}>{job.jobTitle}</Link>
              <span className={'pill capitalize ' + (job.visibility === 'open' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>{job.visibility}</span>
            </div>
            <p className="quiet my-2">{job.company || 'Private screening'} · Created {date(job.createdAt)}</p>
            <JobMeta job={job}/>
          </div>
          <Link className="btn-secondary action text-blue-700" to={'/jobs/' + job._id}>View applicants ({job.total}) <ArrowRight size={16}/></Link>
        </div>
        <div className="flex flex-wrap mt-5 pt-4 border-t border-slate-100 gap-4 items-center text-sm">
          <p className="mr-auto text-slate-500">{job.applications} applied · {job.total - job.applications} imported</p>
          <button className="font-semibold text-blue-700" onClick={() => setEdit(job)}>{job.visibility === 'private' ? 'Publish job' : 'Edit details'}</button>
          {job.visibility !== 'private' && <button disabled={busy} className="text-slate-600 font-medium" onClick={() => toggle(job)}>{job.visibility === 'open' ? 'Close job' : 'Reopen job'}</button>}
        </div>
      </article>)}</div>
    </Results>
    {edit && <EditJob job={edit} close={() => setEdit(null)} refresh={list.reload}/>}
  </main>;
}
