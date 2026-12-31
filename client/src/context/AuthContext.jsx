import React, { createContext, useState, useEffect, useContext } from 'react';
import { userAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const initAuth = async () => {
      if (localStorage.getItem('token')) {
        try {
          const userData = await userAPI.me(); 
          if (!cancelled) setUser(userData);
        } catch (err) {
          console.error("Auth check failed", err);
          if (!cancelled && err.response?.status === 401) logout();
        }
      }
      if (!cancelled) setLoading(false);
    };
    initAuth();
    return () => { cancelled = true; };
  }, []);

  const login = (newToken, userData) => {
    localStorage.setItem('token', newToken);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
