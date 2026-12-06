import React, { createContext, useContext, useState, useEffect } from 'react';
import { auth } from '../services/firebase';
import { onAuthStateChanged } from 'firebase/auth';

const ADMIN_EMAIL = process.env.REACT_APP_ADMIN_EMAIL;

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(
    () =>
      onAuthStateChanged(auth, (user) => {
        setCurrentUser(user);
        setLoading(false);
      }),
    []
  );

  const value = {
    currentUser,
    isAuthenticated: !!currentUser,
    isColumbiaEmail: currentUser?.email?.endsWith('@columbia.edu') || false,
    isBarnardEmail: currentUser?.email?.endsWith('@barnard.edu') || false,
    isAdmin: !!ADMIN_EMAIL && currentUser?.email === ADMIN_EMAIL,
    email: currentUser?.email || '',
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);

export default AuthContext;
