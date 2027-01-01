import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import API_URL from '../config';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  FeedbackBanner,
  useUITheme,
} from '../components/ui';

const STARTER_PROMPTS = [
  {
    icon: 'home',
    label: 'Boarding Shelters',
    text: 'Which boarding shelters are available in Lahore with home pickup?',
  },
  {
    icon: 'heart',
    label: 'My Pets & Vaccines',
    text: 'Check my registered pets and tell me about their vaccination records.',
  },
  {
    icon: 'shopping-bag',
    label: 'Store Products',
    text: 'What pet food or grooming items are available in the PetLink Store?',
  },
  {
    icon: 'shield',
    label: 'Pet Care Safety',
    text: 'What foods are toxic to dogs and cats, and how do I keep pets safe in summer?',
  },
];

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
}

export default function AiAssistant({ user, onBack, onNavigateTarget }) {
  const { tokens } = useUITheme();
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isConfigured, setIsConfigured] = useState(true);

  const listRef = useRef(null);
  const userId = user?._id || user?.id || '';

  const getHeaders = () => {
    const h = { 'Content-Type': 'application/json' };
    if (user?.token) h.Authorization = `Bearer ${user.token}`;
    if (userId) h['x-requester-id'] = String(userId);
    return h;
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingHistory(true);

    fetch(`${API_URL}/api/ai/history`, { headers: getHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (typeof data.configured === 'boolean') setIsConfigured(data.configured);
        if (Array.isArray(data.messages)) setMessages(data.messages);
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleSend = async (promptOverride) => {
    const text = String(promptOverride !== undefined ? promptOverride : inputText).trim();
    if (!text || sending) return;

    setErrorMsg('');
    if (promptOverride === undefined) setInputText('');

    const optimisticUserMsg = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setSending(true);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await fetch(`${API_URL}/api/ai/chat`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ message: text }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        if (data.configured === false) setIsConfigured(false);
        throw new Error(data.message || 'Unable to reach PetLink AI Assistant.');
      }

      const botMsg = data.message || {
        id: `ai_${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        sources: data.sources || [],
        suggestedActions: data.suggestedActions || [],
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, botMsg]);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err) {
      setErrorMsg(err.message || 'Connection error while contacting PetLink AI.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (clearing || messages.length === 0) return;
    setClearing(true);
    setErrorMsg('');
    try {
      await fetch(`${API_URL}/api/ai/history`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      setMessages([]);
    } catch {
      setErrorMsg('Could not clear conversation right now.');
    } finally {
      setClearing(false);
    }
  };

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
    });
    return () => sub?.remove?.();
  }, []);

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    const sources = Array.isArray(item.sources) ? item.sources : [];
    const actions = Array.isArray(item.suggestedActions) ? item.suggestedActions : [];
    const cleanedContent = String(item.content || '').replace(/\*\*/g, '');

    return (
      <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}>
        {!isUser && (
          <View
            style={[
              styles.botIconWrap,
              { backgroundColor: tokens.primarySoft, borderColor: tokens.border },
            ]}
          >
            <Feather name="cpu" size={14} color={tokens.primary} />
          </View>
        )}

        <View
          style={[
            styles.bubble,
            isUser
              ? { backgroundColor: tokens.primary, borderBottomRightRadius: 4 }
              : {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.border,
                  borderWidth: 1,
                  borderBottomLeftRadius: 4,
                },
          ]}
        >
          <UIText
            size="sm"
            style={{
              color: isUser ? '#FFFFFF' : tokens.text,
              lineHeight: 20,
            }}
          >
            {cleanedContent}
          </UIText>

          {!isUser && sources.length > 0 && (
            <View style={styles.chipWrap}>
              {sources.map((src) => (
                <View
                  key={src}
                  style={[
                    styles.sourceChip,
                    { backgroundColor: tokens.primarySoft, borderColor: tokens.border },
                  ]}
                >
                  <Feather name="database" size={10} color={tokens.primary} />
                  <UIText size="xs" bold style={{ color: tokens.primary, fontSize: 10.5 }}>
                    {src}
                  </UIText>
                </View>
              ))}
            </View>
          )}

          {!isUser && actions.length > 0 && onNavigateTarget && (
            <View style={styles.chipWrap}>
              {actions.map((act) => (
                <TouchableOpacity
                  key={act.id}
                  style={[
                    styles.actionChip,
                    { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.primary },
                  ]}
                  onPress={() => onNavigateTarget(act.target)}
                >
                  <UIText size="xs" bold style={{ color: tokens.primary }}>
                    {act.label}
                  </UIText>
                  <Feather name="arrow-up-right" size={12} color={tokens.primary} />
                </TouchableOpacity>
              ))}
            </View>
          )}

          <UIText
            size="xs"
            style={{
              alignSelf: 'flex-end',
              marginTop: 4,
              fontSize: 10,
              color: isUser ? 'rgba(255,255,255,0.75)' : tokens.textMuted,
            }}
          >
            {formatTime(item.createdAt)}
          </UIText>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 70}
    >
      {/* Top Bar */}
      <Box
        px="lg"
        py="md"
        style={{
          backgroundColor: tokens.surface,
          borderBottomWidth: 1,
          borderBottomColor: tokens.border,
        }}
      >
        <HStack justify="space-between" align="center" space="sm">
          <HStack align="center" space="sm" style={{ flex: 1 }}>
            {onBack && (
              <TouchableOpacity
                onPress={onBack}
                style={[styles.iconBtn, { backgroundColor: tokens.surfaceSubtle }]}
                accessibilityLabel="Back"
              >
                <Feather name="arrow-left" size={18} color={tokens.text} />
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }}>
              <Heading size="md">PetLink AI Assistant</Heading>
              <UIText size="xs" tone="muted">
                Grounded in live PetLink data • Gemini RAG
              </UIText>
            </View>
          </HStack>

          {messages.length > 0 && (
            <TouchableOpacity
              onPress={handleClear}
              disabled={clearing || sending}
              style={[styles.iconBtn, { backgroundColor: tokens.dangerSoft }]}
              accessibilityLabel="Clear chat"
            >
              <Feather name="trash-2" size={16} color={tokens.danger} />
            </TouchableOpacity>
          )}
        </HStack>
      </Box>

      {/* Veterinary Safety Disclaimer */}
      <Box px="lg" pt="sm">
        <View
          style={[
            styles.disclaimerCard,
            { backgroundColor: tokens.warningSoft || '#FFFBEB', borderColor: tokens.warning || '#F59E0B' },
          ]}
        >
          <Feather name="alert-triangle" size={14} color={tokens.warning || '#D97706'} />
          <UIText size="xs" style={{ flex: 1, color: tokens.text, lineHeight: 16 }}>
            Informational guidance only — not a veterinary diagnosis. For urgent medical symptoms, visit a vet immediately.
          </UIText>
        </View>
      </Box>

      {!isConfigured && (
        <Box px="lg" pt="sm">
          <FeedbackBanner
            type="error"
            text="PetLink AI needs GEMINI_API_KEY configured on the backend server."
          />
        </Box>
      )}

      {errorMsg ? (
        <Box px="lg" pt="sm">
          <FeedbackBanner type="error" text={errorMsg} />
        </Box>
      ) : null}

      {/* Chat Messages OR Welcome Starters */}
      {loadingHistory ? (
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={tokens.primary} />
          <UIText size="sm" tone="muted" style={{ marginTop: 10 }}>
            Loading conversation...
          </UIText>
        </View>
      ) : messages.length === 0 ? (
        <FlatList
          data={STARTER_PROMPTS}
          keyExtractor={(item) => item.label}
          contentContainerStyle={styles.startersContainer}
          ListHeaderComponent={
            <VStack space="sm" align="center" style={{ marginBottom: 16, paddingTop: 12 }}>
              <View style={[styles.welcomeCircle, { backgroundColor: tokens.primarySoft }]}>
                <Feather name="cpu" size={26} color={tokens.primary} />
              </View>
              <Heading size="lg" style={{ textAlign: 'center' }}>
                Ask PetLink AI
              </Heading>
              <UIText size="sm" tone="muted" style={{ textAlign: 'center', paddingHorizontal: 12 }}>
                Get real-time help with PetLink shelters, store products, your pets’ vaccinations, orders, and pet welfare.
              </UIText>
            </VStack>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => handleSend(item.text)}
              disabled={sending}
              style={{ marginBottom: 10 }}
            >
              <Card p="md">
                <HStack space="sm" align="center" style={{ marginBottom: 4 }}>
                  <Feather name={item.icon} size={14} color={tokens.primary} />
                  <Badge label={item.label} action="info" />
                </HStack>
                <UIText size="sm" style={{ color: tokens.text }}>
                  {item.text}
                </UIText>
              </Card>
            </TouchableOpacity>
          )}
        />
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item, idx) => String(item.id || idx)}
          renderItem={renderMessage}
          contentContainerStyle={styles.messagesList}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListFooterComponent={
            sending ? (
              <HStack space="sm" align="center" style={{ paddingVertical: 8, paddingLeft: 4 }}>
                <ActivityIndicator size="small" color={tokens.primary} />
                <UIText size="xs" tone="muted">
                  Checking live PetLink records &amp; replying...
                </UIText>
              </HStack>
            ) : null
          }
        />
      )}

      {/* Composer */}
      <View
        style={[
          styles.composerWrap,
          { backgroundColor: tokens.surface, borderTopColor: tokens.border },
        ]}
      >
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: tokens.surfaceSubtle,
              borderColor: tokens.borderStrong || tokens.border,
              color: tokens.text,
            },
          ]}
          placeholder="Ask about shelters, store items, vaccines..."
          placeholderTextColor={tokens.textMuted}
          value={inputText}
          onChangeText={setInputText}
          multiline
          maxLength={1500}
          editable={!sending}
        />
        <TouchableOpacity
          onPress={() => handleSend()}
          disabled={sending || !inputText.trim()}
          style={[
            styles.sendBtn,
            {
              backgroundColor:
                sending || !inputText.trim() ? tokens.borderStrong || '#93C5FD' : tokens.primary,
            },
          ]}
          accessibilityLabel="Send message"
        >
          {sending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Feather name="send" size={16} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startersContainer: {
    padding: 16,
    paddingBottom: 24,
  },
  welcomeCircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesList: {
    padding: 14,
    paddingBottom: 18,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 8,
  },
  msgRowUser: {
    justifyContent: 'flex-end',
  },
  msgRowBot: {
    justifyContent: 'flex-start',
  },
  botIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  composerWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 9,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
