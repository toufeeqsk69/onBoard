import React, { useState } from 'react';
import { Briefcase, User, ArrowRight, CheckCircle2 } from 'lucide-react';
import { userAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Brand } from '../components/Navbar';

export default function Login() {
  const { login } = useAuth();
  const [register, setRegister] = useState(false);
  const [role, setRole] = useState('seeker');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { username, password } = e.currentTarget.elements;
    try {
      const data = register ? await userAPI.register(username.value.trim(), password.value, role)
        : await userAPI.login(username.value.trim(), password.value);
      login(data.token, data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reach OnBoard. Try again.');
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen grid lg:grid-cols-2 bg-white">
    <section className="relative overflow-hidden bg-slate-950 text-white px-6 py-5 sm:px-12 lg:p-16 flex flex-col">
      <Brand />
      <div className="hidden lg:block my-auto relative z-10 max-w-lg">
        <h1 className="text-5xl xl:text-6xl font-semibold leading-[1.12] tracking-tight">The right resume<br/>for the <span className="text-blue-400">right role.</span></h1>
        <p className="mt-6 leading-7 text-slate-300 text-lg">Compare your resumes with job requirements, or review applicants and manage your hiring process.</p>
        <div className="mt-10 rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <span className="rounded-xl bg-blue-600 p-3"><Briefcase/></span>
            <div><p className="text-xs text-blue-200 font-semibold uppercase tracking-widest">Example match</p>
            <p className="font-semibold text-lg">Frontend developer</p></div>
            <span className="ml-auto text-2xl text-emerald-300 font-bold">92%</span>
          </div>
          <div className="my-5 h-1.5 rounded-full bg-slate-700"><div className="h-full w-[92%] rounded-full bg-emerald-300" /></div>
          <div className="flex gap-5 text-sm text-slate-200">{['React','JavaScript','CSS'].map(s => <span key={s} className="inline-flex gap-1 items-center"><CheckCircle2 size={15} className="text-emerald-300"/>{s}</span>)}</div>
        </div>
      </div>
      <div className="pointer-events-none absolute -bottom-60 -right-60 w-[700px] h-[700px] rounded-full bg-blue-600/40 blur-3xl"/>
    </section>
    <section className="grid place-items-center px-6 py-12">
      <div className="max-w-md w-full">
        <h2 className="text-3xl font-bold tracking-tight">{register ? 'Create your account' : 'Welcome back'}</h2>
        <p className="mt-2 mb-7 text-slate-500">{register ? 'Choose how you’ll use OnBoard.' : 'Sign in to your OnBoard workspace.'}</p>
        <form onSubmit={submit} className="space-y-5">
          {register && <fieldset className="grid grid-cols-2 gap-3"><legend className="sr-only">Account type</legend>
            {[['seeker','Job seeker',User], ['recruiter','Recruiter',Briefcase]].map(([value,label,Icon]) =>
              <label key={value} className={'flex cursor-pointer gap-2 items-center border px-3 py-4 rounded-xl text-sm font-semibold ' + (role === value ? 'bg-blue-50 border-blue-600 text-blue-700' : 'border-slate-200')}>
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                <Icon size={18}/>{label}
              </label>)}
          </fieldset>}
          <label className="field">Username<input name="username" autoComplete="username" placeholder="Username" required /></label>
          <label className="field">Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} placeholder="Password" required /></label>
          {error && <p className="notice" role="alert">{error}</p>}
          <button disabled={busy} className="btn-primary w-full flex justify-center items-center gap-3 !py-3">{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}<ArrowRight size={18}/></button>
        </form>
        <p className="text-sm text-slate-500 mt-6 text-center">{register ? 'Already have an account?' : 'New to OnBoard?'}{' '}
          <button className="text-blue-700 font-semibold" disabled={busy} onClick={() => { setError(''); setRegister(!register); }}>{register ? 'Sign in' : 'Sign up'}</button>
        </p>
      </div>
    </section>
  </main>;
}
