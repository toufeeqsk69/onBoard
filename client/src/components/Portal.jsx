import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Briefcase, X, RefreshCw, MapPin, Wallet } from 'lucide-react';
import api from '../services/api';

export const message = err => err.response?.data?.error || 'Could not complete the request. Try again.';
export const date = value => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function useList(path) {
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const version = useRef(0);
  const reload = useCallback(async () => {
    const id = ++version.current;
    setError('');
    try {
      const { data } = await api.get('/portal/' + path);
      if (version.current === id) setItems(data);
    } catch (err) {
      if (version.current === id) setError(message(err));
    } finally { if (version.current === id) setPending(false); }
  }, [path]);
  useEffect(() => {
    reload();
    window.addEventListener('focus', reload);
    return () => { version.current++; window.removeEventListener('focus', reload); };
  }, [reload]);
  return { items, reload, pending, error };
}

export function PageTitle({ title, subtitle, children }) {
  return <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
    <div><h1 className="text-3xl font-bold tracking-tight">{title}</h1>
    <p className="mt-2 text-slate-500">{subtitle}</p></div>
    {children}
  </div>;
}

export function Results({ list, empty, children }) {
  if (list.pending) return <p className="quiet" role="status">Loading…</p>;
  if (list.error) return <div className="notice">{list.error} <button className="underline" onClick={list.reload}>Retry</button></div>;
  return list.items.length ? children : <div className="panel py-14 px-6 text-center">
    <Briefcase size={32} className="mx-auto text-blue-500 mb-4"/>{empty}</div>;
}

export function Refresh({ list }) {
  return <button className="btn-secondary action" onClick={list.reload}><RefreshCw size={15}/> Refresh</button>;
}

export function Modal({ title, children, close, busy }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={e => {e.preventDefault(); if (!busy) close();}}
    className="w-[94%] max-w-xl rounded-2xl shadow-2xl text-slate-900">
    <div className="sticky top-0 z-10 border-b bg-white flex justify-between items-center gap-3 px-6 py-4">
      <h2 className="font-bold text-lg">{title}</h2>
      <button aria-label="Close" disabled={busy} onClick={close} className="text-slate-500 p-1 hover:bg-slate-100 rounded"><X size={19}/></button>
    </div>
    <div className="p-5 sm:p-6">{children}</div>
  </dialog>;
}

export function JobMeta({ job }) {
  return <div className="flex gap-x-4 gap-y-2 flex-wrap items-center text-sm text-slate-500">
    {job.location && <span className="action !font-normal"><MapPin size={15}/>{job.location}</span>}
    {job.salary && <span className="action !font-normal"><Wallet size={15}/>{job.salary}</span>}
  </div>;
}

export function JobFields({ value, change }) {
  const props = (key, placeholder, maxLength) => ({
    required: true, maxLength, placeholder, value: value[key] || '',
    onChange: e => change({ ...value, [key]: e.target.value })
  });
  return <div className="grid gap-4 sm:grid-cols-2">
    <label className="field sm:col-span-2">Job title<input {...props('jobTitle','e.g. Senior Backend Engineer',140)} /></label>
    <label className="field sm:col-span-2">Company<input {...props('company','Company name',120)} /></label>
    <label className="field">Location<input {...props('location','Bengaluru or Remote',120)} /></label>
    <label className="field">Salary range<input {...props('salary','₹6–10 LPA or Negotiable',100)} /></label>
    <label className="field sm:col-span-2">Job description<textarea rows={5} {...props('description','Describe the work, team and requirements',8000)} /></label>
  </div>;
}
