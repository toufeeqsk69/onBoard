import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import CandidateDetails from './pages/CandidateDetails';
import JobSetup from './pages/JobSetup';
import Login from './pages/Login'; 
import { AuthProvider, useAuth } from './context/AuthContext'; 

import RecruiterJobs from './pages/RecruiterJobs';
import Explore from './pages/Explore';
import { Applications, Resumes } from './pages/Library';
import { useParams } from 'react-router-dom';

function Applicants() {
  const { jobId } = useParams();
  return <Dashboard key={jobId} />;
}

function Workspace() {
  const { user, loading } = useAuth();
  if (loading) return <p className="text-center p-12">Loading your workspace…</p>;
  if (!user) return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>;

  return <>
    <Navbar />
    <Routes>
      {user.role === 'seeker' ? <>
        <Route path="/" element={<Explore />} />
        <Route path="/resumes" element={<Resumes />} />
        <Route path="/applications" element={<Applications />} />
      </> : <>
        <Route path="/" element={<RecruiterJobs />} />
        <Route path="/jobs/:jobId" element={<Applicants />} />
        <Route path="/candidate/:id" element={<CandidateDetails />} />
        <Route path="/create-job" element={<JobSetup />} />
      </>}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </>;
}

export default function App() {
  return <AuthProvider><Router><Workspace /></Router></AuthProvider>;
}
