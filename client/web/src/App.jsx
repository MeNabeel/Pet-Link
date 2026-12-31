import React, { useState, useEffect } from 'react';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import Dashboard from './pages/Dashboard';
import UserCursor from './components/ui/user-cursor';
import ToastContainer from './components/ToastContainer';
import FloatingAiAssistant from './components/FloatingAiAssistant';

import { safeSetUserStorage } from './utils/storage';

function App() {
  const [screen, setScreen] = useState('landing');
  const [signupInitialRole, setSignupInitialRole] = useState('user');
  const [user, setUser] = useState(null);

  // Auto-restore session from LocalStorage
  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser));
        setScreen('dashboard');
      } catch (e) {
        console.error('Error parsing session user:', e);
      }
    }
  }, []);

  const handleLoginSuccess = (userData) => {
    setUser(userData);
    safeSetUserStorage(userData);
    setScreen('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    setUser(null);
    setScreen('landing');
  };

  return (
    <div className="App">
      <ToastContainer />
      <UserCursor user={user} />
      {screen === 'landing' && (
        <>
          <LandingPage
            onNavigateToLogin={() => setScreen('login')}
            onNavigateToSignup={(role = 'user') => {
              setSignupInitialRole(role);
              setScreen('signup');
            }}
          />
          <FloatingAiAssistant user={null} />
        </>
      )}
      
      {screen === 'login' && (
        <Login 
          onNavigateToSignup={() => {
            setSignupInitialRole('user');
            setScreen('signup');
          }}
          onNavigateToForgot={() => setScreen('forgot')}
          onBackToHome={() => setScreen('landing')}
          onLoginSuccess={handleLoginSuccess}
        />
      )}
      
      {screen === 'signup' && (
        <Signup 
          initialRole={signupInitialRole}
          onNavigateToLogin={() => setScreen('login')}
          onBackToHome={() => setScreen('landing')}
          onSignupSuccess={handleLoginSuccess}
        />
      )}
      
      {screen === 'forgot' && (
        <ForgotPassword 
          onNavigateToLogin={() => setScreen('login')}
          onBackToHome={() => setScreen('landing')}
        />
      )}

      {screen === 'dashboard' && (
        <Dashboard 
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}

export default App;
