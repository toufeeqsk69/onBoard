import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Layers, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Brand() {
  return <Link to="/" className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight">
    <span className="rounded-xl bg-blue-600 p-2 text-white shadow-sm"><Layers size={22} /></span>OnBoard
  </Link>;
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const seeker = user.role === 'seeker';
  const links = seeker ? [['/', 'Find jobs'], ['/resumes', 'My resumes'], ['/applications', 'Applications']]
    : [['/', 'My jobs'], ['/create-job', 'Post a job']];

  return <header className="border-b border-slate-200 bg-white">
    <nav className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-4 sm:px-8">
      <div className="py-4"><Brand /></div>
      <div className="flex order-last md:order-none w-full md:w-auto gap-6 md:ml-5">
        {links.map(([url, label]) => <NavLink end to={url} key={url} className={({isActive}) =>
          'border-b-2 py-3 md:py-6 text-sm font-semibold ' + (isActive ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900')
        }>{label}</NavLink>)}
      </div>
      <div className="ml-auto flex items-center gap-2 md:gap-4">
        <div className="hidden sm:block text-right">
          <p className="text-sm font-semibold max-w-[128px] truncate">{user.username}</p>
          <p className="text-xs text-slate-500">{seeker ? 'Job seeker' : 'Recruiter'}</p>
        </div>
        <button title="Sign out" aria-label="Sign out" onClick={logout} className="p-2 text-slate-500 hover:text-red-600"><LogOut size={19}/></button>
      </div>
    </nav>
  </header>;
}
