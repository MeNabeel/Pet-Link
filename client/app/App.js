import API_URL from './src/config';
import React, { useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, SafeAreaView, Image, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { 
  Outfit_400Regular, 
  Outfit_600SemiBold, 
  Outfit_700Bold, 
  Outfit_800ExtraBold 
} from '@expo-google-fonts/outfit';
import Splash from './src/screens/Splash';
import Login from './src/screens/Login';
import Signup from './src/screens/Signup';
import ForgotPassword from './src/screens/ForgotPassword';
import Dashboard from './src/screens/Dashboard';
import Profile from './src/screens/Profile';
import AccountSettings from './src/screens/AccountSettings';
import MyPets from './src/screens/MyPets';
import PetForm from './src/screens/PetForm';
import PetDetails from './src/screens/PetDetails';
import Store from './src/screens/Store';
import FindShelters from './src/screens/FindShelters';
import ShelterDetails from './src/screens/ShelterDetails';
import ServicesChooser from './src/screens/ServicesChooser';
import FindClinics from './src/screens/FindClinics';
import ClinicDetails from './src/screens/ClinicDetails';
import Notifications from './src/screens/Notifications';
import { UIThemeProvider, useUITheme } from './src/components/ui';
import { COLORS } from './src/constants/theme';

// Override global Text rendering styles to map standard font family and weights
const oldRender = Text.render;
Text.render = function (...args) {
  const origin = oldRender.call(this, ...args);
  if (typeof window !== 'undefined') {
    return origin;
  }
  const flatStyle = StyleSheet.flatten(origin.props.style) || {};
  
  let family = 'Outfit-Regular';
  if (flatStyle.fontWeight === 'bold' || flatStyle.fontWeight === '700' || flatStyle.fontWeight === '800' || flatStyle.fontWeight === '900') {
    family = 'Outfit-Bold';
  } else if (flatStyle.fontWeight === '600' || flatStyle.fontWeight === '500') {
    family = 'Outfit-SemiBold';
  }
  
  if (flatStyle.fontFamily === 'monospace') {
    family = 'monospace';
  }

  return React.cloneElement(origin, {
    style: [{ fontFamily: family }, origin.props.style]
  });
};

function AppContent() {
  const { tokens, isDark } = useUITheme();
  const [screen, setScreen] = useState('splash');
  const [user, setUser] = useState(null);
  const [petSubView, setPetSubView] = useState('list');
  const [selectedPetId, setSelectedPetId] = useState(null);
  const [selectedShelterId, setSelectedShelterId] = useState(null);
  const [selectedClinicId, setSelectedClinicId] = useState(null);
  const [storeInitialMode, setStoreInitialMode] = useState('products');
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [fontsLoaded] = useFonts({
    'Outfit-Regular': Outfit_400Regular,
    'Outfit-SemiBold': Outfit_600SemiBold,
    'Outfit-Bold': Outfit_700Bold,
    'Outfit-ExtraBold': Outfit_800ExtraBold,
  });

  const handleLoginSuccess = (userData) => {
    setUser({
      ...userData,
      username: userData.username || userData.email.split('@')[0],
      recoveryEmail: userData.recoveryEmail || 'recovery@petlink.com',
      gender: userData.gender || 'Male',
      dob: userData.dob || '1998-05-12',
      city: userData.city || 'Lahore',
      province: userData.province || 'Punjab',
      country: userData.country || 'Pakistan',
      bio: userData.bio || 'Pet lover and active supporter of shelters.',
      createdAt: userData.createdAt || new Date().toISOString(),
    });
    setScreen('dashboard');
  };

  const handleLogout = () => {
    setUser(null);
    setScreen('login');
  };

  const handleUpdateUser = async (updatedUser) => {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      const response = await fetch(`${API_URL}/api/auth/profile`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          userId: updatedUser._id,
          name: updatedUser.name,
          username: updatedUser.username,
          recoveryEmail: updatedUser.recoveryEmail,
          phone: updatedUser.phone,
          gender: updatedUser.gender,
          dob: updatedUser.dob,
          address: updatedUser.address,
          city: updatedUser.city,
          province: updatedUser.province,
          country: updatedUser.country,
          bio: updatedUser.bio,
          profilePic: updatedUser.profilePic,
          coverPhoto: updatedUser.coverPhoto,
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setUser((prev) => ({ ...data, token: data.token || prev?.token }));
      } else {
        alert(data.message || 'Failed to update profile details on server');
      }
    } catch (err) {
      console.log('Mobile profile update error:', err);
      // Fallback local update
      setUser(updatedUser);
    }
  };

  const handleSaveProfile = async (updatedUser) => {
    await handleUpdateUser(updatedUser);
    setScreen('profile');
  };

  // Sync profile (preserving JWT token) + lightweight unread notification count
  React.useEffect(() => {
    if (user && user._id && ['dashboard', 'profile'].includes(screen)) {
      fetch(`${API_URL}/api/auth/profile/${user._id}`)
        .then(res => res.json())
        .then(data => {
          if (data && data._id) {
            setUser((prev) => ({ ...data, token: data.token || prev?.token }));
          }
        })
        .catch(err => console.log('Error syncing profile:', err));

      fetch(`${API_URL}/api/notifications/unread-count/${user._id}`)
        .then(res => res.json())
        .then(data => {
          if (typeof data?.count === 'number') setUnreadNotifications(data.count);
        })
        .catch(() => {});
    }
  }, [screen]);

  if (!fontsLoaded) {
    return null;
  }

  const showNav = [
    'dashboard', 'profile', 'settings', 'mypets', 'store',
    'findShelters', 'shelterDetails', 'services', 'findClinics', 'clinicDetails', 'notifications'
  ].includes(screen);

  const handleTabPress = (tabName) => {
    if (tabName === 'home') {
      setScreen('dashboard');
    } else if (tabName === 'profile') {
      setScreen('profile');
    } else if (tabName === 'pets') {
      setPetSubView('list');
      setScreen('mypets');
    } else if (tabName === 'store') {
      setStoreInitialMode('products');
      setScreen('store');
    } else if (tabName === 'services') {
      setScreen('services');
    }
  };

  // Identify active tab based on screen state
  const getActiveTab = () => {
    if (screen === 'dashboard') return 'home';
    if (screen === 'profile' || screen === 'settings') return 'profile';
    if (screen === 'mypets') return 'pets';
    if (screen === 'store') return 'store';
    if (screen === 'findShelters' || screen === 'shelterDetails' || screen === 'services' || screen === 'findClinics' || screen === 'clinicDetails') return 'services';
    return '';
  };

  const activeTab = getActiveTab();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: tokens.bg }]}>
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        {showNav && user && (
          <View style={[styles.headerBar, { backgroundColor: tokens.surface, borderBottomColor: tokens.border }]}>
            <TouchableOpacity style={styles.headerBrandRow} onPress={() => setScreen('dashboard')}>
              <Image source={require('./assets/logo/logo.jpeg')} style={styles.headerLogo} />
              <Text style={[styles.headerTitle, { color: tokens.text }]}>PetLink</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.headerNotification, { backgroundColor: tokens.surfaceSubtle }]}
              onPress={() => setScreen('notifications')}
            >
              <Feather name="bell" size={18} color={tokens.text} />
              {unreadNotifications > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Screens Coordinates Switch */}
        <View style={styles.screenWrapper}>
          {screen === 'splash' && (
            <Splash onProceed={() => setScreen('login')} />
          )}

          {screen === 'login' && (
            <Login
              onNavigateToSignup={() => setScreen('signup')}
              onNavigateToForgot={() => setScreen('forgot')}
              onLoginSuccess={handleLoginSuccess}
            />
          )}

          {screen === 'signup' && (
            <Signup
              onNavigateToLogin={() => setScreen('login')}
              onSignupSuccess={handleLoginSuccess}
            />
          )}

          {screen === 'forgot' && (
            <ForgotPassword
              onNavigateToLogin={() => setScreen('login')}
            />
          )}

          {screen === 'dashboard' && (
            <Dashboard
              user={user}
              onLogout={handleLogout}
              onNavigate={(scr, subView = 'list') => {
                setScreen(scr);
                if (scr === 'mypets') {
                  setPetSubView(subView);
                } else if (scr === 'store') {
                  setStoreInitialMode(subView);
                }
              }}
            />
          )}

          {screen === 'notifications' && (
            <Notifications
              user={user}
              onBack={() => setScreen('dashboard')}
              onUnreadChange={setUnreadNotifications}
            />
          )}

          {screen === 'profile' && (
            <Profile
              user={user}
              onNavigateToSettings={() => setScreen('settings')}
              onLogout={handleLogout}
              onUpdateUser={handleUpdateUser}
            />
          )}

          {screen === 'mypets' && (
            <>
              {petSubView === 'list' && (
                <MyPets
                  user={user}
                  onViewDetails={(id) => {
                    setSelectedPetId(id);
                    setPetSubView('details');
                  }}
                  onAddPet={() => {
                    setSelectedPetId(null);
                    setPetSubView('form');
                  }}
                  onEditPet={(id) => {
                    setSelectedPetId(id);
                    setPetSubView('form');
                  }}
                />
              )}

              {petSubView === 'form' && (
                <PetForm
                  user={user}
                  petId={selectedPetId}
                  onCancel={() => setPetSubView('list')}
                  onSaveSuccess={() => {
                    setPetSubView('list');
                  }}
                />
              )}

              {petSubView === 'details' && (
                <PetDetails
                  user={user}
                  petId={selectedPetId}
                  onBack={() => setPetSubView('list')}
                  onEdit={(id) => {
                    setSelectedPetId(id);
                    setPetSubView('form');
                  }}
                  onDeleteSuccess={() => setPetSubView('list')}
                />
              )}
            </>
          )}

          {screen === 'settings' && (
            <AccountSettings
              user={user}
              onSave={handleSaveProfile}
              onCancel={() => setScreen('profile')}
            />
          )}

          {screen === 'store' && (
            <Store
              user={user}
              onBack={() => setScreen('dashboard')}
              initialMode={storeInitialMode}
            />
          )}

          {screen === 'findShelters' && (
            <FindShelters
              user={user}
              onNavigate={(scr, id) => {
                setSelectedShelterId(id);
                setScreen(scr);
              }}
            />
          )}

          {screen === 'shelterDetails' && (
            <ShelterDetails
              user={user}
              shelterId={selectedShelterId}
              onBack={() => setScreen('findShelters')}
            />
          )}

          {screen === 'services' && (
            <ServicesChooser
              onNavigate={(scr) => setScreen(scr)}
            />
          )}

          {screen === 'findClinics' && (
            <FindClinics
              user={user}
              onNavigate={(scr, id) => {
                setSelectedClinicId(id);
                setScreen(scr);
              }}
            />
          )}

          {screen === 'clinicDetails' && (
            <ClinicDetails
              user={user}
              clinicId={selectedClinicId}
              onBack={() => setScreen('findClinics')}
            />
          )}
        </View>

        {/* Bottom Navigation Tab Bar — adapts cleanly to Light & Dark mode */}
        {showNav && user && (
          <View style={[styles.bottomTabBar, { backgroundColor: tokens.surface, borderTopColor: tokens.border }]}>
            {/* Tab 1: Home */}
            <TouchableOpacity 
              style={[styles.tabItem, activeTab === 'home' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]} 
              onPress={() => handleTabPress('home')}
            >
              <Feather 
                name="home" 
                size={20} 
                color={activeTab === 'home' ? COLORS.white : tokens.textMuted} 
              />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'home' && styles.tabTextActive]}>Home</Text>
            </TouchableOpacity>

            {/* Tab 2: Store */}
            <TouchableOpacity 
              style={[styles.tabItem, activeTab === 'store' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]} 
              onPress={() => handleTabPress('store')}
            >
              <Feather 
                name="shopping-bag" 
                size={20} 
                color={activeTab === 'store' ? COLORS.white : tokens.textMuted} 
              />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'store' && styles.tabTextActive]}>Store</Text>
            </TouchableOpacity>

            {/* Tab 3: My Pets */}
            <TouchableOpacity 
              style={[styles.tabItem, activeTab === 'pets' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]} 
              onPress={() => handleTabPress('pets')}
            >
              <FontAwesome 
                name="paw" 
                size={22} 
                color={activeTab === 'pets' ? COLORS.white : tokens.textMuted} 
              />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'pets' && styles.tabTextActive]}>My Pets</Text>
            </TouchableOpacity>

            {/* Tab 4: Services */}
            <TouchableOpacity 
              style={[styles.tabItem, activeTab === 'services' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]} 
              onPress={() => handleTabPress('services')}
            >
              <FontAwesome 
                name="medkit" 
                size={20} 
                color={activeTab === 'services' ? COLORS.white : tokens.textMuted} 
              />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'services' && styles.tabTextActive]}>Services</Text>
            </TouchableOpacity>

            {/* Tab 5: Profile */}
            <TouchableOpacity 
              style={[styles.tabItem, activeTab === 'profile' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]} 
              onPress={() => handleTabPress('profile')}
            >
              <Feather 
                name="user" 
                size={20} 
                color={activeTab === 'profile' ? COLORS.white : tokens.textMuted} 
              />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'profile' && styles.tabTextActive]}>Profile</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <UIThemeProvider>
      <AppContent />
    </UIThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgLight,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.bgLight,
  },
  headerBar: {
    height: 52,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 99,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerLogo: {
    width: 26,
    height: 26,
    borderRadius: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.dark,
    letterSpacing: -0.5,
  },
  headerNotification: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  screenWrapper: {
    flex: 1,
  },
  bottomTabBar: {
    flexDirection: 'row',
    height: 60,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    paddingBottom: 4,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    minWidth: 60,
  },
  tabItemActive: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  tabText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5C6B73',
    marginTop: 2,
  },
  tabTextActive: {
    color: COLORS.white,
  },
});
