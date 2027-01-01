import API_URL from '../config';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import UserAvatar from '../components/UserAvatar';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  UIButton,
  SkeletonBox,
  useUITheme,
} from '../components/ui';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
}

/** Reusable Chat Bubble Component */
function ChatBubble({ message, isMine }) {
  const { tokens } = useUITheme();
  return (
    <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
      <View
        style={[
          styles.bubble,
          isMine
            ? { backgroundColor: tokens.primary, borderBottomRightRadius: 4 }
            : { backgroundColor: tokens.surface, borderColor: tokens.border, borderWidth: 1, borderBottomLeftRadius: 4 },
        ]}
      >
        <UIText size="sm" tone={isMine ? 'inverse' : 'default'} style={{ lineHeight: 19 }}>
          {message.text}
        </UIText>
        <UIText
          size="2xs"
          style={{
            marginTop: 4,
            textAlign: 'right',
            color: isMine ? 'rgba(219, 234, 254, 0.85)' : tokens.textMuted,
          }}
        >
          {formatTime(message.createdAt)}
        </UIText>
      </View>
    </View>
  );
}

/** Reusable Conversation Inbox Row */
function ConversationRow({ conv, onPress }) {
  const { tokens } = useUITheme();
  const partner = conv.otherUser || {};
  const pet = conv.pet || {};
  const unreadCount = Number(conv.unreadCount || 0);
  const hasUnread = unreadCount > 0;

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
      <Card
        p="md"
        style={
          hasUnread
            ? {
                backgroundColor: tokens.primarySoft,
                borderColor: tokens.danger,
                borderLeftWidth: 3,
              }
            : undefined
        }
      >
        <HStack space="md" align="center">
          <UserAvatar
            src={partner.profilePic}
            name={partner.name || 'Pet Owner'}
            email={partner.email}
            size={44}
          />
          <View style={{ flex: 1 }}>
            <HStack justify="space-between" align="center" space="xs">
              <HStack align="center" space="xs" style={{ flex: 1 }}>
                <Heading size="xs" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {partner.name || 'Pet Owner'}
                </Heading>
                {hasUnread && <Badge label="NEW" action="error" />}
              </HStack>
              <UIText
                size="2xs"
                bold={hasUnread}
                tone={hasUnread ? 'danger' : 'muted'}
              >
                {formatTime(conv.updatedAt || conv.lastMessageAt)}
              </UIText>
            </HStack>
            {pet.name ? (
              <UIText size="2xs" bold tone="primary" numberOfLines={1} style={{ marginTop: 1 }}>
                Regarding: {pet.name} ({pet.breed || pet.species || 'Pet'})
              </UIText>
            ) : null}
            <UIText
              size="xs"
              bold={hasUnread}
              tone={hasUnread ? 'default' : 'muted'}
              numberOfLines={1}
              style={{ marginTop: 2 }}
            >
              {conv.lastMessage || 'Tap to open conversation'}
            </UIText>
          </View>
          {hasUnread ? (
            <View
              style={{
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                paddingHorizontal: 6,
                backgroundColor: tokens.danger,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UIText size="2xs" bold style={{ color: '#FFFFFF' }}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </UIText>
            </View>
          ) : (
            <Feather name="chevron-right" size={16} color={tokens.textMuted} />
          )}
        </HStack>
      </Card>
    </TouchableOpacity>
  );
}

/**
 * Marketplace Pet Chat Screen
 * Uses existing backend `/api/chat/*` endpoints with `?since=` delta polling.
 */
export default function PetChat({ user, initialPet, initialOwner, onBack, onUnreadChatChange }) {
  const { tokens } = useUITheme();
  const listRef = useRef(null);
  const latestMsgAtRef = useRef('');

  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [activePet, setActivePet] = useState(initialPet || null);
  const [activeOwner, setActiveOwner] = useState(initialOwner || initialPet?.owner || null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');

  const [loadingInbox, setLoadingInbox] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [refreshingInbox, setRefreshingInbox] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = userId;
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  useEffect(() => {
    latestMsgAtRef.current = messages.length > 0 ? (messages[messages.length - 1]?.createdAt || '') : '';
  }, [messages]);

  const markConversationRead = useCallback(
    (convId) => {
      if (!convId || !userId) return;
      setConversations((prev) => {
        const next = prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c));
        if (onUnreadChatChange) {
          const totalUnread = next.reduce((acc, c) => acc + Number(c.unreadCount || 0), 0);
          onUnreadChatChange(totalUnread);
        }
        return next;
      });
      fetch(`${API_URL}/api/chat/conversation/${encodeURIComponent(convId)}/read`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ userId: String(userId) }),
      }).catch(() => {});
    },
    [userId, authHeaders, onUnreadChatChange]
  );

  const loadInbox = useCallback(async (isRefresh = false) => {
    if (!userId) return;
    if (isRefresh) setRefreshingInbox(true);
    else setLoadingInbox(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/chat/user/${userId}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
        if (onUnreadChatChange) {
          const totalUnread = data.conversations.reduce(
            (acc, c) => acc + Number(c.unreadCount || 0),
            0
          );
          onUnreadChatChange(totalUnread);
        }
      }
    } catch (err) {
      setError('Could not load your conversations.');
    } finally {
      setLoadingInbox(false);
      setRefreshingInbox(false);
    }
  }, [userId, authHeaders, onUnreadChatChange]);

  const loadConversationMessages = useCallback(async (convId) => {
    if (!convId) return;
    setLoadingMsgs(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/chat/messages/${convId}?limit=50`, {
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.messages)) {
        setMessages(data.messages);
        markConversationRead(convId);
        setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 80);
      }
    } catch (err) {
      setError('Unable to load message history.');
    } finally {
      setLoadingMsgs(false);
    }
  }, [authHeaders, markConversationRead]);

  // Initialize explicit conversation if opened from Marketplace Pet Details
  useEffect(() => {
    const explicitPetId = initialPet?._id || initialPet?.id;
    const explicitOwnerId =
      initialOwner?._id ||
      initialOwner?.id ||
      initialPet?.ownerId ||
      (typeof initialPet?.owner === 'string'
        ? initialPet.owner
        : initialPet?.owner?._id || initialPet?.owner?.id);

    loadInbox();

    if (!userId || !explicitPetId || !explicitOwnerId) return;
    if (String(explicitOwnerId) === String(userId)) {
      setError('This is your own pet listing.');
      return;
    }

    let cancelled = false;
    setLoadingMsgs(true);
    fetch(`${API_URL}/api/chat/conversation`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        senderId: userId,
        receiverId: explicitOwnerId,
        petId: explicitPetId,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.conversation?.id) {
          setActiveConv(data.conversation);
          setActivePet(initialPet);
          setActiveOwner(initialOwner || initialPet?.owner || data.conversation.otherUser || null);
          loadConversationMessages(data.conversation.id);
        } else {
          setError(data.message || 'Could not start conversation.');
          setLoadingMsgs(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not connect to chat service.');
          setLoadingMsgs(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId, initialPet, initialOwner, authHeaders, loadInbox, loadConversationMessages]);

  // Delta (?since=) polling every 6 seconds for active conversation
  useEffect(() => {
    if (!activeConv?.id) return undefined;
    const interval = setInterval(async () => {
      try {
        const since = latestMsgAtRef.current;
        const qs = since ? `?since=${encodeURIComponent(since)}` : '?limit=50';
        const res = await fetch(`${API_URL}/api/chat/messages/${activeConv.id}${qs}`, {
          headers: authHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (!Array.isArray(data.messages) || data.messages.length === 0) return;

        if (data.delta) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => String(m.id)));
            const incoming = data.messages.filter((m) => !seen.has(String(m.id)));
            if (incoming.length === 0) return prev;
            if (incoming.some((m) => String(m.senderId) !== String(userId))) {
              markConversationRead(activeConv.id);
            }
            setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
            return [...prev, ...incoming];
          });
        } else {
          setMessages(data.messages);
        }
      } catch {
        // Silent background poll retry
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [activeConv?.id, authHeaders, userId, markConversationRead]);

  const handleSendMessage = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || !activeConv?.id || sending) return;

    setInputText('');
    setSending(true);
    setError('');

    const tempId = `temp-${Date.now()}`;
    const optimistic = {
      id: tempId,
      conversationId: activeConv.id,
      senderId: userId,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      const res = await fetch(`${API_URL}/api/chat/message`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          conversationId: activeConv.id,
          senderId: userId,
          text: trimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to send message.');
      if (data.message) {
        setMessages((prev) => prev.map((m) => (m.id === tempId ? data.message : m)));
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInputText(trimmed);
      setError(err.message || 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  // Auto-scroll to latest message whenever the mobile keyboard opens so messages never sit hidden behind the typepad
  useEffect(() => {
    if (!activeConv?.id) return undefined;
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
    });
    return () => sub?.remove?.();
  }, [activeConv?.id]);

  // ACTIVE CONVERSATION THREAD VIEW
  if (activeConv) {
    const partner = activeOwner || activeConv.otherUser || {};
    const petRef = activePet || activeConv.pet;

    return (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: tokens.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 70}
      >
        {/* Chat Thread Header */}
        <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
          <HStack space="sm" align="center">
            <TouchableOpacity
              onPress={() => {
                setActiveConv(null);
                setMessages([]);
                loadInbox(true);
              }}
              style={[styles.iconBtn, { backgroundColor: tokens.surfaceSubtle }]}
            >
              <Feather name="arrow-left" size={18} color={tokens.text} />
            </TouchableOpacity>
            <UserAvatar
              src={partner.profilePic}
              name={partner.name || 'Pet Owner'}
              email={partner.email}
              size={38}
            />
            <View style={{ flex: 1 }}>
              <Heading size="sm" numberOfLines={1}>{partner.name || 'Pet Owner'}</Heading>
              {petRef?.name ? (
                <UIText size="2xs" bold tone="primary" numberOfLines={1}>
                  {petRef.name} • {petRef.breed || petRef.species || 'Marketplace'}
                </UIText>
              ) : (
                <UIText size="2xs" tone="muted">PetLink Direct Chat</UIText>
              )}
            </View>
            <Badge label="Live" action="success" />
          </HStack>
        </Box>

        {error ? (
          <Box
            px="md"
            py="sm"
            style={{ backgroundColor: tokens.dangerSoft, borderBottomWidth: 1, borderBottomColor: tokens.dangerBorder }}
          >
            <UIText size="xs" semibold tone="danger">{error}</UIText>
          </Box>
        ) : null}

        {loadingMsgs ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={tokens.primary} />
            <UIText size="xs" tone="muted" style={{ marginTop: 8 }}>Loading messages...</UIText>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item, idx) => String(item.id || idx)}
            contentContainerStyle={styles.messagesList}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={
              <Card p="xl" variant="outline" style={{ marginTop: 28 }}>
                <VStack space="xs" align="center">
                  <Feather name="message-circle" size={26} color={tokens.textMuted} />
                  <Heading size="sm" center>Start the Conversation</Heading>
                  <UIText size="xs" tone="muted" center>
                    Ask about vaccinations, health history, or schedule a visit.
                  </UIText>
                </VStack>
              </Card>
            }
            renderItem={({ item }) => (
              <ChatBubble message={item} isMine={String(item.senderId) === String(userId)} />
            )}
          />
        )}

        {/* Reusable Message Input Bar */}
        <Box px="md" py="sm" bg="surface" style={{ borderTopWidth: 1, borderTopColor: tokens.border }}>
          <HStack space="sm" align="center">
            <TextInput
              style={[
                styles.msgInput,
                {
                  backgroundColor: tokens.surfaceSubtle,
                  borderColor: tokens.borderStrong,
                  color: tokens.text,
                },
              ]}
              placeholder="Write a message..."
              placeholderTextColor={tokens.textMuted}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={1000}
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                {
                  backgroundColor: inputText.trim() ? tokens.primary : tokens.surfaceSubtle,
                },
              ]}
              disabled={!inputText.trim() || sending}
              onPress={handleSendMessage}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Feather name="send" size={16} color={inputText.trim() ? '#FFFFFF' : tokens.textMuted} />
              )}
            </TouchableOpacity>
          </HStack>
        </Box>
      </KeyboardAvoidingView>
    );
  }

  // CONVERSATIONS INBOX VIEW
  return (
    <Box flex={1} bg="bg">
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <HStack space="md" align="center">
          <TouchableOpacity
            onPress={onBack}
            style={[styles.iconBtn, { backgroundColor: tokens.surfaceSubtle }]}
          >
            <Feather name="arrow-left" size={18} color={tokens.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Heading size="md">Pet Messages</Heading>
            <UIText size="xs" tone="muted">Direct conversations with marketplace pet owners</UIText>
          </View>
        </HStack>
      </Box>

      {error ? (
        <Box px="lg" py="sm">
          <Card p="md" variant="outline" style={{ borderColor: tokens.dangerBorder }}>
            <UIText size="xs" tone="danger">{error}</UIText>
          </Card>
        </Box>
      ) : null}

      {loadingInbox ? (
        <VStack space="md" style={{ padding: 16 }}>
          {[1, 2, 3].map((k) => (
            <Card key={k} p="md">
              <HStack space="md" align="center">
                <SkeletonBox width={44} height={44} radius={22} />
                <View style={{ flex: 1, gap: 6 }}>
                  <SkeletonBox width="55%" height={13} />
                  <SkeletonBox width="85%" height={11} />
                </View>
              </HStack>
            </Card>
          ))}
        </VStack>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item, idx) => String(item.id || idx)}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          refreshControl={
            <RefreshControl refreshing={refreshingInbox} onRefresh={() => loadInbox(true)} tintColor={tokens.primary} />
          }
          ListEmptyComponent={
            <Card p="2xl" variant="outline" style={{ marginTop: 24 }}>
              <VStack space="sm" align="center">
                <Box p="md" rounded="full" bg={tokens.primarySoft}>
                  <Feather name="message-square" size={26} color={tokens.primary} />
                </Box>
                <Heading size="md" center>No Messages Yet</Heading>
                <UIText size="sm" tone="muted" center>
                  Open any pet in the Marketplace and tap Message Owner to start chatting.
                </UIText>
                <UIButton title="Back" action="outline" onPress={onBack} />
              </VStack>
            </Card>
          }
          renderItem={({ item }) => (
            <ConversationRow
              conv={item}
              onPress={() => {
                setActiveConv(item);
                setActivePet(item.pet || null);
                setActiveOwner(item.otherUser || null);
                if (Number(item.unreadCount || 0) > 0) {
                  markConversationRead(item.id);
                }
                loadConversationMessages(item.id);
              }}
            />
          )}
        />
      )}
    </Box>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesList: {
    padding: 16,
    gap: 10,
    flexGrow: 1,
  },
  bubbleRow: {
    flexDirection: 'row',
    width: '100%',
  },
  bubbleRowMine: {
    justifyContent: 'flex-end',
  },
  bubbleRowTheirs: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 16,
  },
  msgInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxHeight: 100,
    fontSize: 14,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
