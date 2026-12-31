import axios from 'axios';


const origin = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE_URL = origin.endsWith('/api') ? origin : `${origin}/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add the JWT token to headers
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const candidateAPI = {
  updateStatus: async (id, status) => {
    const response = await api.patch(`/candidates/${id}/status`, { status });
    return response.data;
  },
  // Upload and parse resume
  uploadResume: async (file, jobId) => {
    const formData = new FormData();
    formData.append('resume', file);
    
    const response = await api.post('/candidates/upload', formData, {
      params: { jobId },
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // Get all candidates
  getAllCandidates: async (jobId) => {
    const response = await api.get('/candidates', { params: { jobId } });
    return response.data;
  },

  // Get single candidate by ID
  getCandidateById: async (id) => {
    const response = await api.get(`/candidates/${id}`);
    return response.data;
  },

  // Generate prediction for candidate
  generatePrediction: async (id) => {
    const response = await api.post(`/candidates/${id}/predict`);
    return response.data;
  },

  // Delete candidate
  deleteCandidate: async (id) => {
    const response = await api.delete(`/candidates/${id}`);
    return response.data;
  },

  // --- JOB CONFIGURATION ENDPOINTS ---

  // Create & Train
  createJobConfig: async (data) => {
    const response = await api.post('/job-config', data);
    return response.data;
  },

  // Parse Benchmarks without saving yet
  parseBenchmarks: async (formData) => {
    const response = await api.post('/job-config/parse-benchmarks', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // Get Active Config (Weights & Filters)
  getActiveJobConfig: async (jobId) => {
    const response = await api.get('/job-config/active', { params: { jobId } });
    return response.data;
  },

  // Update Config (Feature 3: Tweak Weights)
  updateJobConfig: async (data, jobId) => {
    const response = await api.put('/job-config/active', data, { params: { jobId } });
    return response.data;
  },

  // Rollback Job Config
  rollbackJobConfig: async (jobId) => {
    const response = await api.post('/job-config/rollback', {}, { params: { jobId } });
    return response.data;
  }
};

// User & Auth APIs
export const userAPI = {
  login: async (username, password) => {
    const response = await api.post('/auth/login', { username, password });
    return response.data;
  },
  register: async (username, password, role) => {
    const response = await api.post('/auth/register', { username, password, role });
    return response.data;
  },
  resetJob: async (jobId) => {
    const response = await api.delete('/user/reset-job', { params: { jobId } });
    return response.data;
  },
  getTopCandidates: async (jobId) => {
    const response = await api.get('/user/top-candidates', { params: { jobId } });
    return response.data;
  },
  me: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  }
};

export const stages = ['New', 'Screening', 'Shortlisted', 'Interview', 'Offer', 'Selected', 'Rejected'];

export async function downloadPdf(kind, id, label) {
  try {
    const { data } = await api.get(`/portal/${kind}/${id}/pdf`, { responseType: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(data);
    link.download = label.replace(/\.pdf$/i, '') + '.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } catch {
    alert('Could not download this PDF.');
  }
}

export default api;
