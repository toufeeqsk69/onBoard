import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Briefcase, 
  GraduationCap, 
  Sparkles,
  Loader2,
  AlertCircle,
  Trash2,
  FileText,
  ShieldAlert,
  AlertTriangle,
  FileCheck,
  Plus,
  Minus
} from 'lucide-react';
import { candidateAPI, stages, downloadPdf } from '../services/api';
import AnalyticsChart from '../components/AnalyticsChart';
import GlowCard from '../components/ui/GlowCard';

const CandidateDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  
  const [updating, setUpdating] = useState(false);
  const [candidate, setCandidate] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchCandidate();
  }, [id]);

  const fetchCandidate = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await candidateAPI.getCandidateById(id);
      
      const candidateData = data.candidate || data;
      setCandidate(candidateData);
      
      setPrediction(candidateData.prediction?.chart_url ? candidateData.prediction : null);

    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load candidate');
      console.error('Error fetching candidate:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePrediction = async () => {
    try {
      setPredicting(true);
      const updatedCandidate = await candidateAPI.generatePrediction(id);
      
      if (updatedCandidate && updatedCandidate.prediction) {
          setPrediction(updatedCandidate.prediction);
          setCandidate(updatedCandidate); 
      } else {
          setError('Prediction generated but no data returned');
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to generate prediction');
      console.error('Error generating prediction:', err);
    } finally {
      setPredicting(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this candidate?')) {
      try {
        await candidateAPI.deleteCandidate(id);
        navigate(candidate?.jobId ? '/jobs/' + candidate.jobId : '/');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to delete candidate');
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-slate-600">Loading candidate details...</p>
        </div>
      </div>
    );
  }

  if (error || !candidate) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <GlowCard className="max-w-md text-center p-8">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            Error Loading Candidate
          </h2>
          <p className="text-slate-600 mb-4">{error || 'Candidate not found'}</p>
          <button onClick={() => navigate(candidate?.jobId ? '/jobs/' + candidate.jobId : '/')} className="btn-primary">
            Back to Dashboard
          </button>
        </GlowCard>
      </div>
    );
  }

  const { name, email, summary, resume_text: resumeText } = candidate;

  // Split matches vs gaps in explainability
  const matches = (prediction?.explainability || []).filter(e => e.type === 'match' || e.type === 'bonus');
  const gaps = (prediction?.explainability || []).filter(e => e.type === 'mismatch' || e.type === 'penalty');

  const expYears = candidate.years_experience !== undefined ? candidate.years_experience : (candidate.experience_years || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      
      {/* Navigation & Actions Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <button
          onClick={() => navigate(candidate?.jobId ? '/jobs/' + candidate.jobId : '/')}
          className="flex items-center space-x-2 text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm font-semibold">Back to Dashboard</span>
        </button>

        <div className="flex items-center gap-2">
          {!candidate.applicantId && (<button
            onClick={handleDelete}
            className="text-red-600 hover:text-red-700 p-2 rounded-lg hover:bg-red-50 transition-colors"
            title="Delete Candidate"
          >
            <Trash2 className="w-5 h-5" />
          </button>)}
        </div>
      </div>

      {/* Candidate identity card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">{name}</h1>
        <p className="text-sm text-slate-500 font-mono mb-4">{email}</p>

        <div className="mb-4 flex flex-wrap gap-4 items-center">
          <label className="text-sm font-medium">Hiring stage
            <select aria-label="Hiring stage" disabled={updating} value={candidate.pipelineStatus} className="ml-3 border rounded-lg p-2"
              onChange={async e => {
                setUpdating(true);
                try { setCandidate(await candidateAPI.updateStatus(candidate._id, e.target.value)); }
                catch { alert('Could not update the stage.'); }
                finally { setUpdating(false); }
              }}>
              {stages.map(stage => <option key={stage}>{stage}</option>)}
            </select>
          </label>
          {candidate.resumeName && <button className="btn-secondary text-sm break-all"
            onClick={() => downloadPdf('candidates', candidate._id, candidate.resumeName)}>Download PDF · {candidate.resumeName}</button>}
          {candidate.applicantId && <span className="text-sm text-slate-500">Stage visible to applicant</span>}
        </div>

        {candidate.prediction?.disqualified && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg text-sm font-semibold flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-red-800 font-bold">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Candidate Disqualified
            </span>
            <p className="text-xs text-red-700 font-medium">
              This candidate is missing one or more required "Must-have" skills:
            </p>
            <p className="text-xs font-mono bg-red-100/50 px-2.5 py-1 rounded mt-1 border border-red-200 text-red-800 w-fit">
              {candidate.prediction.missingMustHaves?.join(', ') || 'None'}
            </p>
          </div>
        )}
        
        {/* Status flags */}
        <div className="flex flex-wrap gap-3">
          {candidate.prediction?.duplicateFound && (
            <div className="flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-lg text-xs font-bold shadow-sm">
              <AlertTriangle className="w-4 h-4" />
              Duplicate Record Detected
            </div>
          )}
          {candidate.prediction?.authenticityFlag && (
            <div className="flex items-center gap-1.5 bg-red-50 text-red-800 border border-red-200 px-3 py-1 rounded-lg text-xs font-bold shadow-sm">
              <ShieldAlert className="w-4 h-4" />
              Keyword-Stuffing Anomaly Flag
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column (Information & Evidence) */}
        <div className="lg:col-span-2 space-y-6">
          
          {candidate.parsingMode === 'local' && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Local text extraction can miss skills, degrees and years of experience. Verify these details against the resume before using the score.
            </p>
          )}

          {/* Quick Overview */}
          <GlowCard className="p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-primary-600" />
              Profile Breakdown
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                <p className="text-xs font-bold text-slate-500 uppercase">Experience</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">{expYears} Years</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                <p className="text-xs font-bold text-slate-500 uppercase">Degree</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">{candidate.education_degree || 'Bachelors'}</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                <p className="text-xs font-bold text-slate-500 uppercase">Field of Study</p>
                <p className="text-lg font-extrabold text-slate-900 mt-1 truncate">{candidate.education_field || 'N/A'}</p>
              </div>
            </div>
          </GlowCard>

          {/* Professional Summary */}
          {summary && (
            <GlowCard className="p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-600" />
                Professional Summary
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed italic bg-slate-50 p-4 rounded-lg border border-slate-100">
                "{summary}"
              </p>
            </GlowCard>
          )}

          {/* Skills Verification Evidence table */}
          {prediction?.skillEvidence && prediction.skillEvidence.length > 0 && (
            <GlowCard className="p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-green-600" />
                Skills Authenticity & Evidence
              </h2>
              <p className="text-[10px] text-slate-500 mb-4 font-medium leading-relaxed">
                Direct quotes parsed from the candidate's resume to verify keyword legitimacy and prevent gaming.
              </p>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="p-3 font-bold text-slate-700 w-1/4">Skill Tag</th>
                      <th className="p-3 font-bold text-slate-700 w-3/4">Verifiable Evidence Quote</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prediction.skillEvidence.map((item, idx) => (
                      <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                        <td className="p-3 font-extrabold text-primary-700 capitalize">{item.tag}</td>
                        <td className="p-3 text-slate-600 italic">"{item.quote}"</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlowCard>
          )}

          {/* Resume Raw Text */}
          {resumeText && (
            <GlowCard className="p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-3">Resume Original Content</h2>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 max-h-72 overflow-y-auto text-xs font-mono text-slate-600 leading-relaxed whitespace-pre-wrap">
                {resumeText}
              </div>
            </GlowCard>
          )}
        </div>

        {/* Scoring */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* AI Prediction & Radar Chart */}
          {!prediction ? (
            <GlowCard className="text-center p-6">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
                <Sparkles className="w-8 h-8 text-primary-600" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Success Prediction
              </h3>
              <p className="text-slate-600 text-xs mb-6 leading-relaxed">
                Analyze this candidate's profile credentials against the active job config metrics.
              </p>
              <button
                onClick={handleGeneratePrediction}
                disabled={predicting}
                className="btn-primary w-full flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {predicting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing Profile...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analyze Profile</span>
                  </>
                )}
              </button>
            </GlowCard>
          ) : (
            <div className="space-y-6">
              {/* Radar Chart */}
              <AnalyticsChart prediction={prediction} />
              
              {prediction.components?.length > 0 && (
                <GlowCard className="p-5">
                  <h3 className="font-semibold text-slate-900 mb-4">Score by component</h3>
                  <div className="space-y-4">
                    {prediction.components.map(component => (
                      <div key={component.label} className="text-sm break-words">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium">{component.label}</span>
                          <strong>{component.score}%</strong>
                        </div>
                        <p className="text-xs text-slate-500">Weight {component.weight}</p>
                        {component.matched.length > 0 && <p className="text-xs text-emerald-700 mt-1">Found · {component.matched.join(', ')}</p>}
                        {component.missing.length > 0 && <p className="text-xs text-slate-600 mt-1">Not found · {component.missing.join(', ')}</p>}
                      </div>
                    ))}
                  </div>
                  {prediction.components.length > 3 && <p className="text-xs text-slate-500 mt-4">Custom scores reflect phrases found in the resume. Verify credentials separately.</p>}
                </GlowCard>
              )}

              {/* Explainability Matches Panel */}
              {prediction.explainability && prediction.explainability.length > 0 && (
                <GlowCard className="p-5">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-4 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-primary-600" />
                    Why This Score
                  </h4>
                  
                  <div className="space-y-4">
                    {/* Strong Matches */}
                    {matches.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[10px] font-bold text-green-700 uppercase tracking-wider bg-green-50 px-2 py-0.5 rounded w-max">
                          Matched skills
                        </div>
                        {matches.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-start text-xs bg-green-50/30 p-2 rounded border border-green-100">
                            <span className="font-semibold text-slate-700 flex items-center gap-1">
                              <Plus className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                              {item.tag}
                            </span>
                            <span className="max-w-[60%] text-right text-slate-600">{item.reason}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Gap Mismatches */}
                    {gaps.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[10px] font-bold text-red-700 uppercase tracking-wider bg-red-50 px-2 py-0.5 rounded w-max">
                          Missing skills
                        </div>
                        {gaps.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-start text-xs bg-red-50/30 p-2 rounded border border-red-100">
                            <span className="font-semibold text-slate-700 flex items-center gap-1">
                              <Minus className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
                              {item.tag}
                            </span>
                            <span className="max-w-[60%] text-right text-slate-600">{item.reason}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </GlowCard>
              )}
              
              {/* Analysis Text Card */}
              {!prediction.components?.length && prediction.analysis && (
                  <GlowCard className="p-5 border-l-4 border-primary-500">
                      <h4 className="flex items-center gap-2 font-semibold text-slate-900 mb-2 text-xs uppercase tracking-wide">
                          <FileText className="w-4 h-4 text-primary-600" />
                          Score breakdown
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed font-semibold">
                          {prediction.analysis}
                      </p>
                  </GlowCard>
              )}
              
              {/* Re-run button */}
              <button 
                  onClick={handleGeneratePrediction}
                  disabled={predicting}
                  className="w-full py-2 text-xs font-semibold text-primary-600 hover:bg-primary-50 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                  {predicting ? <Loader2 className="w-3 h-3 animate-spin"/> : <Sparkles className="w-3 h-3"/>}
                  Regenerate Prediction
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CandidateDetails;
