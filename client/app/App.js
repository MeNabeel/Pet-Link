import API_URL from './src/config';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Keyboard,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import {
  Outfit_400Regular,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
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
import PetChat from './src/screens/PetChat';
import AiAssistant from './src/screens/AiAssistant';
import FloatingAiButton from './src/components/FloatingAiButton';
import { UIThemeProvider, useUITheme } from './src/components/ui';
import { saveAuthSession, loadAuthSession, clearAuthSession } from './src/utils/storage';
import { COLORS } from './src/constants/theme';

// Override global Text rendering styles to map Outfit font family and weights
const oldRender = Text.render;
if (oldRender) {
  Text.render = function (...args) {
    const origin = oldRender.call(this, ...args);
    if (typeof window !== 'undefined') {
      return origin;
    }
    const flatStyle = StyleSheet.flatten(origin.props.style) || {};

    let family = 'Outfit-Regular';
    if (
      flatStyle.fontWeight === 'bold' ||
      flatStyle.fontWeight === '700' ||
      flatStyle.fontWeight === '800' ||
      flatStyle.fontWeight === '900'
    ) {
      family = 'Outfit-Bold';
    } else if (flatStyle.fontWeight === '600' || flatStyle.fontWeight === '500') {
      family = 'Outfit-SemiBold';
    }

    if (flatStyle.fontFamily === 'monospace') {
      family = 'monospace';
    }

    return React.cloneElement(origin, {
      style: [{ fontFamily: family }, origin.props.style],
    });
  };
}

function AppContent() {
  const { tokens, isDark, themeReady } = useUITheme();
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState('splash');
  const [user, setUser] = useState(null);
  const [petSubView, setPetSubView] = useState('list');
  const [selectedPetId, setSelectedPetId] = useState(null);
  const [selectedShelterId, setSelectedShelterId] = useState(null);
  const [shelterInitialTab, setShelterInitialTab] = useState('explore');
  const [selectedClinicId, setSelectedClinicId] = useState(null);
  const [storeInitialMode, setStoreInitialMode] = useState('products');
  const [storeInitialProductId, setStoreInitialProductId] = useState(null);
  const [profileInitialSubView, setProfileInitialSubView] = useState('main');
  const [chatTargetPet, setChatTargetPet] = useState(null);
  const [chatReturnScreen, setChatReturnScreen] = useState('dashboard');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadChats, setUnreadChats] = useState(0);
  const [aiReturnScreen, setAiReturnScreen] = useState('services');
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Hide Bottom Tab Bar & Floating AI widget whenever the soft keyboard is open so chat composers stay 100% visible
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub?.remove?.();
      hideSub?.remove?.();
    };
  }, []);

  const [fontsLoaded] = useFonts({
    'Outfit-Regular': Outfit_400Regular,
    'Outfit-SemiBold': Outfit_600SemiBold,
    'Outfit-Bold': Outfit_700Bold,
    'Outfit-ExtraBold': Outfit_800ExtraBold,
  });

  // Restore persisted login session on app startup & validate against backend
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await loadAuthSession();
        if (!active) return;

        if (stored?.user && (stored.user._id || stored.user.id)) {
          // Enforce Pet Parent (user) only on mobile
          if (stored.user.role === 'admin' || stored.user.role === 'shelter_provider') {
            await clearAuthSession();
            setScreen('splash');
            return;
          }

          const uid = stored.user._id || stored.user.id;
          try {
            const headers = {};
            if (stored.token) headers.Authorization = `Bearer ${stored.token}`;
            const res = await fetch(`${API_URL}/api/auth/profile/${uid}`, { headers });

            if (res.status === 401 || res.status === 403 || res.status === 404) {
              // Expired or invalid session -> clear cleanly and send to login
              await clearAuthSession();
              if (active) {
                setUser(null);
                setScreen('login');
              }
              return;
            }

            if (res.ok) {
              const freshUser = await res.json();
              const merged = {
                ...stored.user,
                ...freshUser,
                token: freshUser.token || stored.token || stored.user.token,
              };
              await saveAuthSession(merged);
              if (active) {
                setUser(merged);
                setScreen('dashboard');
              }
              return;
            }
          } catch {
            // Offline fallback: restore cached session without blocking startup
          }

          if (active) {
            setUser(stored.user);
            setScreen('dashboard');
          }
        }
      } finally {
        if (active) setBooting(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleLoginSuccess = async (userData) => {
    const hydrated = {
      ...userData,
      username: userData.username || (userData.email ? userData.email.split('@')[0] : ''),
      city: userData.city || 'Lahore',
      province: userData.province || 'Punjab',
      country: userData.country || 'Pakistan',
      createdAt: userData.createdAt || new Date().toISOString(),
    };
    setUser(hydrated);
    await saveAuthSession(hydrated);
    setScreen('dashboard');
  };

  const handleLogout = async () => {
    await clearAuthSession();
    setUser(null);
    setUnreadNotifications(0);
    setUnreadChats(0);
    setChatTargetPet(null);
    setScreen('login');
  };

  const handleUpdateUser = async (updatedUser) => {
    try {
      const headers = { 'Content-Type': 'application/json' };
      const uid = updatedUser._id || updatedUser.id || user?._id || user?.id;
      if (uid) headers['x-requester-id'] = String(uid);
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      const response = await fetch(`${API_URL}/api/auth/profile`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          userId: uid,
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

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const merged = { ...user, ...data, token: data.token || user?.token };
        setUser(merged);
        await saveAuthSession(merged);
        return { ok: true, user: merged };
      }
      const errMsg = data.message || 'Failed to update profile details on server.';
      Alert.alert('Update Failed', errMsg);
      return { ok: false, error: errMsg };
    } catch (err) {
      console.log('Mobile profile update error:', err);
      const errMsg = 'Network error while saving profile. Please check your connection and try again.';
      Alert.alert('Connection Error', errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const handleSaveProfile = async (updatedUser) => {
    const result = await handleUpdateUser(updatedUser);
    if (result?.ok) {
      setScreen('profile');
    }
    return result;
  };

  // Sync profile (preserving JWT token) + lightweight unread notification count with auth headers
  useEffect(() => {
    const uid = user?._id || user?.id;
    if (uid && ['dashboard', 'profile', 'notifications'].includes(screen)) {
      const headers = { 'x-requester-id': String(uid) };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      fetch(`${API_URL}/api/auth/profile/${uid}`, { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && (data._id || data.id)) {
            setUser((prev) => {
              const merged = { ...prev, ...data, token: data.token || prev?.token };
              saveAuthSession(merged);
              return merged;
            });
          }
        })
        .catch(() => {});

      fetch(`${API_URL}/api/notifications/unread-count`, { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const countVal = typeof data?.unreadCount === 'number' ? data.unreadCount : data?.count;
          if (typeof countVal === 'number') setUnreadNotifications(countVal);
        })
        .catch(() => {});

      fetch(`${API_URL}/api/chat/unread-count/${encodeURIComponent(uid)}`, { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (typeof data?.unreadCount === 'number') setUnreadChats(data.unreadCount);
        })
        .catch(() => {});
    }
  }, [screen, user?._id, user?.id, user?.token]);

  // Keep unread chat count fresh across tabs
  useEffect(() => {
    const uid = user?._id || user?.id;
    if (!uid) return undefined;
    const headers = { 'x-requester-id': String(uid) };
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;

    const fetchChatUnread = () => {
      fetch(`${API_URL}/api/chat/unread-count/${encodeURIComponent(uid)}`, { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (typeof data?.unreadCount === 'number') setUnreadChats(data.unreadCount);
        })
        .catch(() => {});
    };

    fetchChatUnread();
    const timer = setInterval(fetchChatUnread, 20000);
    return () => clearInterval(timer);
  }, [user?._id, user?.id, user?.token]);

  if (!fontsLoaded || booting || !themeReady) {
    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.bootContainer, { backgroundColor: tokens.heroBg }]}>
        <StatusBar style="light" />
        <Image source={require('./assets/logo/logo.jpeg')} style={styles.bootLogo} />
        <Text style={styles.bootTitle}>PetLink</Text>
        <ActivityIndicator size="small" color="#FFFFFF" style={{ marginTop: 18 }} />
      </SafeAreaView>
    );
  }

  const showNav = [
    'dashboard',
    'profile',
    'settings',
    'mypets',
    'store',
    'findShelters',
    'shelterDetails',
    'services',
    'findClinics',
    'clinicDetails',
    'notifications',
    'petChat',
    'aiAssistant',
  ].includes(screen);

  const handleTabPress = (tabName) => {
    if (tabName === 'home') {
      setScreen('dashboard');
    } else if (tabName === 'profile') {
      setProfileInitialSubView('main');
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

  const getActiveTab = () => {
    if (screen === 'dashboard') return 'home';
    if (screen === 'profile' || screen === 'settings') return 'profile';
    if (screen === 'mypets') return 'pets';
    if (screen === 'store' || screen === 'petChat') return 'store';
    if (
      screen === 'findShelters' ||
      screen === 'shelterDetails' ||
      screen === 'services' ||
      screen === 'findClinics' ||
      screen === 'clinicDetails' ||
      screen === 'aiAssistant'
    ) {
      return 'services';
    }
    return '';
  };

  const activeTab = getActiveTab();

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.safeArea, { backgroundColor: tokens.surface }]}>
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        {showNav && user && (
          <View style={[styles.headerBar, { backgroundColor: tokens.surface, borderBottomColor: tokens.border }]}>
            <TouchableOpacity style={styles.headerBrandRow} onPress={() => setScreen('dashboard')}>
              <Image source={require('./assets/logo/logo.jpeg')} style={styles.headerLogo} />
              <Text style={[styles.headerTitle, { color: tokens.text }]}>PetLink</Text>
            </TouchableOpacity>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.headerNotification, { backgroundColor: tokens.surfaceSubtle }]}
                onPress={() => {
                  if (screen !== 'petChat') setChatReturnScreen(screen);
                  setChatTargetPet(null);
                  setScreen('petChat');
                }}
                accessibilityLabel="Pet Messages"
              >
                <Feather name="message-circle" size={17} color={tokens.text} />
                {unreadChats > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifBadgeText}>
                      {unreadChats > 9 ? '9+' : unreadChats}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.headerNotification, { backgroundColor: tokens.surfaceSubtle }]}
                onPress={() => setScreen('notifications')}
                accessibilityLabel="Notifications"
              >
                <Feather name="bell" size={17} color={tokens.text} />
                {unreadNotifications > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifBadgeText}>
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Active Screen */}
        <View style={styles.screenWrapper}>
          {screen === 'splash' && <Splash onProceed={() => setScreen('login')} />}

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
            <ForgotPassword onNavigateToLogin={() => setScreen('login')} />
          )}

          {screen === 'dashboard' && (
            <Dashboard
              user={user}
              onLogout={handleLogout}
              onNavigate={(scr, subView = 'list', payload = null) => {
                if (scr === 'mypets') {
                  setSelectedPetId(subView === 'details' || subView === 'form' ? payload : null);
                  setPetSubView(subView);
                } else if (scr === 'store') {
                  setStoreInitialMode(subView || 'products');
                  setStoreInitialProductId(payload || null);
                } else if (scr === 'findShelters') {
                  setShelterInitialTab(subView === 'my_pets' ? 'my_pets' : 'explore');
                }
                setScreen(scr);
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

          {screen === 'petChat' && (
            <PetChat
              user={user}
              initialPet={chatTargetPet}
              initialOwner={chatTargetPet?.owner || null}
              onUnreadChatChange={setUnreadChats}
              onBack={() => {
                setChatTargetPet(null);
                setScreen(chatReturnScreen || 'dashboard');
              }}
            />
          )}

          {screen === 'aiAssistant' && (
            <AiAssistant
              user={user}
              onBack={() => setScreen(aiReturnScreen || 'services')}
              onNavigateTarget={(target) => {
                if (target === 'clinics') {
                  setScreen('findClinics');
                } else if (target === 'shelter-stays') {
                  setShelterInitialTab('my_pets');
                  setScreen('findShelters');
                } else if (target === 'shelter') {
                  setShelterInitialTab('explore');
                  setScreen('findShelters');
                } else if (target === 'shop') {
                  setStoreInitialMode('products');
                  setScreen('store');
                } else if (target === 'marketplace') {
                  setStoreInitialMode('marketplace');
                  setScreen('store');
                } else if (target === 'pets') {
                  setPetSubView('list');
                  setScreen('mypets');
                } else if (target === 'profile') {
                  setProfileInitialSubView('orders');
                  setScreen('profile');
                } else if (target === 'chat') {
                  setScreen('petChat');
                }
              }}
            />
          )}

          {screen === 'profile' && (
            <Profile
              user={user}
              initialSubView={profileInitialSubView}
              onNavigateToSettings={() => setScreen('settings')}
              onNavigateToMyPets={() => {
                setPetSubView('list');
                setScreen('mypets');
              }}
              onNavigateToShelteredPets={() => {
                setShelterInitialTab('my_pets');
                setScreen('findShelters');
              }}
              onNavigateToStore={(mode = 'products') => {
                setStoreInitialMode(mode);
                setStoreInitialProductId(null);
                setScreen('store');
              }}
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
                  onSaveSuccess={() => setPetSubView('list')}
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
              initialProductId={storeInitialProductId}
              onConsumeInitialProduct={() => setStoreInitialProductId(null)}
              onOpenOrders={() => {
                setProfileInitialSubView('orders');
                setScreen('profile');
              }}
              onOpenChat={(targetPet) => {
                setChatReturnScreen('store');
                setChatTargetPet(targetPet);
                setScreen('petChat');
              }}
            />
          )}

          {screen === 'findShelters' && (
            <FindShelters
              user={user}
              initialTab={shelterInitialTab}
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
              onBack={() => {
                setShelterInitialTab('explore');
                setScreen('findShelters');
              }}
              onBookingComplete={() => {
                setShelterInitialTab('my_pets');
                setScreen('findShelters');
              }}
            />
          )}

          {screen === 'services' && (
            <ServicesChooser
              onNavigate={(scr, tab = 'explore') => {
                if (scr === 'findShelters') setShelterInitialTab(tab === 'my_pets' ? 'my_pets' : 'explore');
                setScreen(scr);
              }}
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

        {/* Draggable Floating PetLink AI Assistant Button across all mobile tabs */}
        <FloatingAiButton
          visible={Boolean(showNav && user && !keyboardVisible && screen !== 'aiAssistant' && screen !== 'petChat')}
          onPress={() => {
            setAiReturnScreen(screen);
            setScreen('aiAssistant');
          }}
        />

        {/* Bottom Navigation Tab Bar — hidden automatically while keyboard is open */}
        {showNav && user && !keyboardVisible && (
          <View style={[styles.bottomTabBar, { backgroundColor: tokens.surface, borderTopColor: tokens.border }]}>
            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'home' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]}
              onPress={() => handleTabPress('home')}
            >
              <Feather name="home" size={20} color={activeTab === 'home' ? COLORS.white : tokens.textMuted} />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'home' && styles.tabTextActive]}>
                Home
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'store' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]}
              onPress={() => handleTabPress('store')}
            >
              <Feather name="shopping-bag" size={20} color={activeTab === 'store' ? COLORS.white : tokens.textMuted} />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'store' && styles.tabTextActive]}>
                Store
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'pets' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]}
              onPress={() => handleTabPress('pets')}
            >
              <FontAwesome name="paw" size={22} color={activeTab === 'pets' ? COLORS.white : tokens.textMuted} />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'pets' && styles.tabTextActive]}>
                My Pets
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'services' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]}
              onPress={() => handleTabPress('services')}
            >
              <FontAwesome name="medkit" size={20} color={activeTab === 'services' ? COLORS.white : tokens.textMuted} />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'services' && styles.tabTextActive]}>
                Services
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'profile' && [styles.tabItemActive, { backgroundColor: tokens.primary }]]}
              onPress={() => handleTabPress('profile')}
            >
              <Feather name="user" size={20} color={activeTab === 'profile' ? COLORS.white : tokens.textMuted} />
              <Text style={[styles.tabText, { color: tokens.textMuted }, activeTab === 'profile' && styles.tabTextActive]}>
                Profile
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <UIThemeProvider>
        <AppContent />
      </UIThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bootLogo: {
    width: 88,
    height: 88,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.32)',
    marginBottom: 12,
  },
  bootTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  headerBar: {
    height: 54,
    borderBottomWidth: 1,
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
    width: 28,
    height: 28,
    borderRadius: 7,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerNotification: {
    width: 36,
    height: 36,
    borderRadius: 10,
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
    height: 62,
    borderTopWidth: 1,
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
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  tabText: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  tabTextActive: {
    color: COLORS.white,
  },
});
