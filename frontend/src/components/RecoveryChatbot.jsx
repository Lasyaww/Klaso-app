import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Send,
  X,
  Minimize2,
  Maximize2,
  RefreshCw,
  AlertCircle,
  Sparkles,
  BookOpen
} from 'lucide-react';
import api from '../services/api';
import { MarkdownRenderer } from './MarkdownRenderer';

/**
 * Klaso AI – Missed Class Recovery Assistant Chatbot
 * Modern pastel aesthetic, real Groq AI backend, safe Markdown rendering,
 * persistent conversation history, robust error handling with 1-click retry.
 */
export const RecoveryChatbot = ({
  isOpen,
  onClose,
  missedClass = null,
  subjectId = null,
  subjectName = '',
  lectureTopic = ''
}) => {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeConvId, setActiveConvId] = useState(null);
  const [lastFailedMessage, setLastFailedMessage] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const resolvedSubjectId = subjectId || missedClass?.subject_id || missedClass?.subject?.id;
  const resolvedSubjectName = subjectName || missedClass?.subject_name || missedClass?.subject?.name || 'Class Subject';
  const resolvedTopic = lectureTopic || missedClass?.lecture_topic || missedClass?.session?.topic || 'Lecture Notes';
  const resolvedMissedId = missedClass?.id || missedClass?.missed_class_id;

  // Auto-scroll to bottom of conversation
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, isMinimized]);

  // Load conversation history whenever opened or subject/missedClass changes
  useEffect(() => {
    if (!isOpen) return;

    loadConversationHistory();
  }, [isOpen, resolvedSubjectId, resolvedMissedId]);

  const loadConversationHistory = async () => {
    try {
      const params = {};
      if (resolvedSubjectId) params.subject_id = resolvedSubjectId;
      if (activeConvId) params.conversation_id = activeConvId;

      const res = await api.get('/ai/chat/history', { params });
      if (res && res.messages && res.messages.length > 0) {
        setActiveConvId(res.conversation_id);
        setMessages(
          res.messages.map((m) => ({
            id: m.id,
            sender: m.sender,
            text: m.text,
            createdAt: m.created_at
          }))
        );
      } else {
        // Initialize with default recovery greeting containing formatted Markdown
        setActiveConvId(null);
        setMessages([
          {
            id: 'init-greeting',
            sender: 'ai',
            text: `Hello! I'm your Missed Class Recovery Assistant for **${resolvedSubjectName}** (${resolvedTopic}).\n\nIf you have any questions while reviewing your lecture notes, ask me below! You can ask for:\n- **Key concepts** breakdown\n- **Step-by-step** explanations\n- **Practice questions** to test yourself`,
            createdAt: new Date().toISOString()
          }
        ]);
      }
    } catch (err) {
      console.warn('Could not fetch chat history, initializing fresh session:', err);
      setMessages([
        {
          id: 'init-greeting',
          sender: 'ai',
          text: `Hello! I'm your Missed Class Recovery Assistant for **${resolvedSubjectName}** (${resolvedTopic}).\n\nIf you have any questions while reviewing your lecture notes, ask me below!`,
          createdAt: new Date().toISOString()
        }
      ]);
    }
  };

  // Send message to backend Groq AI
  const handleSendMessage = async (e, retryText = null) => {
    if (e) e.preventDefault();

    const textToSend = (retryText || inputValue).trim();
    if (!textToSend || isLoading) return;

    // Clear failed state
    setLastFailedMessage(null);
    if (!retryText) setInputValue('');

    const userMsgId = 'user-' + Date.now();
    const newUserMsg = {
      id: userMsgId,
      sender: 'user',
      text: textToSend,
      createdAt: new Date().toISOString()
    };

    // If retrying, remove previous error message
    if (retryText) {
      setMessages((prev) => prev.filter((m) => m.sender !== 'error'));
    } else {
      setMessages((prev) => [...prev, newUserMsg]);
    }

    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('message', textToSend);
      formData.append('is_missed_class_context', 'true');
      if (resolvedSubjectId) formData.append('subject_id', resolvedSubjectId);
      if (resolvedMissedId) formData.append('missed_class_id', resolvedMissedId);
      if (activeConvId) formData.append('conversation_id', activeConvId);

      const response = await api.post('/ai/chat', formData);

      if (response && response.reply) {
        if (response.conversation_id) {
          setActiveConvId(response.conversation_id);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: response.message_id || 'ai-' + Date.now(),
            sender: 'ai',
            text: response.reply,
            createdAt: response.created_at || new Date().toISOString()
          }
        ]);
      } else {
        throw new Error('Empty response received from AI service.');
      }
    } catch (err) {
      console.error('Chat error:', err);
      setLastFailedMessage(textToSend);
      setMessages((prev) => [
        ...prev,
        {
          id: 'err-' + Date.now(),
          sender: 'error',
          text:
            err?.response?.data?.detail ||
            err?.message ||
            'Unable to connect to the AI assistant right now. Please check your network and try again.',
          failedText: textToSend
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Start fresh conversation session
  const handleResetChat = () => {
    setActiveConvId(null);
    setLastFailedMessage(null);
    setMessages([
      {
        id: 'new-greeting-' + Date.now(),
        sender: 'ai',
        text: `Fresh session started for **${resolvedSubjectName}** (${resolvedTopic}). What would you like to review from this lecture?`,
        createdAt: new Date().toISOString()
      }
    ]);
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        width: '390px',
        maxWidth: 'calc(100vw - 32px)',
        height: isMinimized ? '56px' : '530px',
        maxHeight: 'calc(100vh - 100px)',
        backgroundColor: '#ffffff',
        borderRadius: '20px',
        boxShadow: '0 12px 36px rgba(124, 58, 237, 0.16), 0 4px 12px rgba(0, 0, 0, 0.06)',
        border: '1px solid var(--pastel-lavender-border, #ddd6fe)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 1050,
        overflow: 'hidden',
        transition: 'height 0.24s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease',
        fontFamily: 'inherit'
      }}
    >
      {/* 1. Pastel Chatbot Header */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)',
          borderBottom: '1px solid var(--pastel-lavender-border, #ddd6fe)',
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          userSelect: 'none'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              backgroundColor: 'var(--primary, #7c3aed)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(124, 58, 237, 0.3)'
            }}
          >
            <Bot size={18} />
          </div>
          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.88rem',
                color: 'var(--text-main, #1e293b)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              Klaso Recovery Assistant
              <Sparkles size={13} style={{ color: 'var(--primary, #7c3aed)' }} />
            </div>
            <div
              style={{
                fontSize: '0.72rem',
                color: 'var(--text-muted, #64748b)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '200px'
              }}
            >
              {resolvedSubjectName} • {resolvedTopic}
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {!isMinimized && (
            <button
              type="button"
              onClick={handleResetChat}
              title="Start New Chat Session"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted, #64748b)',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'background 0.15s'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(124, 58, 237, 0.08)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              <RefreshCw size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMinimized(!isMinimized)}
            title={isMinimized ? 'Expand Assistant' : 'Minimize Assistant'}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted, #64748b)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.15s'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(124, 58, 237, 0.08)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            {isMinimized ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Assistant"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted, #64748b)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.15s'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* 2. Messages Scroll Area */}
      {!isMinimized && (
        <>
          <div
            style={{
              flex: 1,
              padding: '16px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              backgroundColor: 'var(--bg-canvas, #faf9f6)'
            }}
          >
            {/* Subject pill banner */}
            <div
              style={{
                alignSelf: 'center',
                backgroundColor: 'var(--pastel-lavender-bg, #f5f3ff)',
                border: '1px solid var(--pastel-lavender-border, #ddd6fe)',
                color: 'var(--pastel-lavender-text, #6d28d9)',
                padding: '4px 12px',
                borderRadius: '16px',
                fontSize: '0.72rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                marginBottom: '4px'
              }}
            >
              <BookOpen size={12} />
              Reviewing: {resolvedSubjectName}
            </div>

            {/* Rendered Messages */}
            {messages.map((m) => {
              const isUser = m.sender === 'user';
              const isError = m.sender === 'error';

              if (isError) {
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: 'flex-start',
                      width: '100%',
                      maxWidth: '92%',
                      backgroundColor: 'var(--pastel-rose-bg, #fff1f2)',
                      border: '1px solid var(--pastel-rose-border, #fecdd3)',
                      color: 'var(--pastel-rose-text, #be123c)',
                      padding: '10px 14px',
                      borderRadius: '14px',
                      fontSize: '0.84rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <AlertCircle size={16} />
                      Connection Error
                    </div>
                    <div>{m.text}</div>
                    {m.failedText && (
                      <button
                        type="button"
                        onClick={() => handleSendMessage(null, m.failedText)}
                        style={{
                          alignSelf: 'flex-start',
                          padding: '5px 12px',
                          borderRadius: '8px',
                          backgroundColor: '#be123c',
                          color: '#ffffff',
                          border: 'none',
                          fontWeight: 600,
                          fontSize: '0.76rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          marginTop: '2px'
                        }}
                      >
                        <RefreshCw size={12} /> Retry Sending
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isUser ? 'flex-end' : 'flex-start',
                    gap: '4px'
                  }}
                >
                  <div
                    style={{
                      padding: isUser ? '10px 14px' : '12px 15px',
                      borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                      backgroundColor: isUser ? 'var(--primary, #7c3aed)' : '#ffffff',
                      color: isUser ? '#ffffff' : 'var(--text-main, #1e293b)',
                      border: isUser ? 'none' : '1px solid var(--border-light, #e2e8f0)',
                      boxShadow: isUser
                        ? '0 3px 10px rgba(124, 58, 237, 0.22)'
                        : '0 2px 8px rgba(0, 0, 0, 0.04)',
                      fontSize: '0.86rem'
                    }}
                  >
                    <MarkdownRenderer content={m.text} isUser={isUser} />
                  </div>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      color: 'var(--text-muted, #94a3b8)',
                      padding: '0 4px'
                    }}
                  >
                    {isUser ? 'You' : 'Klaso AI'}
                  </span>
                </div>
              );
            })}

            {/* 3. Thinking / Loading Indicator */}
            {isLoading && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  maxWidth: '80%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 14px',
                  borderRadius: '16px 16px 16px 4px',
                  backgroundColor: '#ffffff',
                  border: '1px solid var(--border-light, #e2e8f0)',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04)'
                }}
              >
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--primary, #7c3aed)',
                      animation: 'pulse 1s infinite alternate'
                    }}
                  />
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--primary, #7c3aed)',
                      animation: 'pulse 1s infinite alternate 0.2s'
                    }}
                  />
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--primary, #7c3aed)',
                      animation: 'pulse 1s infinite alternate 0.4s'
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-muted, #64748b)',
                    fontStyle: 'italic'
                  }}
                >
                  Assistant is thinking...
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* 4. Input & Send Bar */}
          <form
            onSubmit={(e) => handleSendMessage(e)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 14px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid var(--border-light, #e2e8f0)',
              flexShrink: 0
            }}
          >
            <input
              ref={inputRef}
              type="text"
              placeholder="Ask a question about this lecture..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isLoading}
              style={{
                flex: 1,
                padding: '10px 14px',
                borderRadius: '12px',
                border: '1px solid var(--border-medium, #cbd5e1)',
                backgroundColor: isLoading ? '#f8fafc' : '#ffffff',
                fontSize: '0.85rem',
                color: 'var(--text-main, #1e293b)',
                outline: 'none',
                transition: 'border-color 0.15s, box-shadow 0.15s'
              }}
              onFocus={(e) => {
                e.target.style.borderColor = 'var(--primary, #7c3aed)';
                e.target.style.boxShadow = '0 0 0 3px rgba(124, 58, 237, 0.12)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = 'var(--border-medium, #cbd5e1)';
                e.target.style.boxShadow = 'none';
              }}
            />

            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              title="Send message"
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                backgroundColor: !inputValue.trim() || isLoading ? '#e2e8f0' : 'var(--primary, #7c3aed)',
                color: !inputValue.trim() || isLoading ? '#94a3b8' : '#ffffff',
                border: 'none',
                cursor: !inputValue.trim() || isLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'background 0.15s, transform 0.1s',
                boxShadow: !inputValue.trim() || isLoading ? 'none' : '0 2px 6px rgba(124, 58, 237, 0.3)'
              }}
            >
              <Send size={15} />
            </button>
          </form>
        </>
      )}
    </div>
  );
};

