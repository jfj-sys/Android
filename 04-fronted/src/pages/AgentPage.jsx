import { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import apiClient from '../api/axios';
import './AgentPage.css';

const WELCOME_MSG = {
    sender: 'bot',
    text: '你好！我是你的专属知识库AI助手。有什么可以帮你的吗？',
    sources: []
};

function AgentPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const [sessions, setSessions] = useState([]);
    const [activeSessionId, setActiveSessionId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [inputValue, setInputValue] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const messagesEndRef = useRef(null);
    const pendingSourcesRef = useRef(null);
    const lastBotTextRef = useRef('');
    const activeSessionIdRef = useRef(null);
    const skipNextLoadRef = useRef(false);

    const loadSessions = useCallback(async () => {
        try {
            const res = await apiClient.get('/ai/sessions');
            setSessions(res.data);
        } catch (e) {
            console.error('加载会话列表失败', e);
        }
    }, []);

    const loadSessionMessages = useCallback(async (sessionId) => {
        try {
            const res = await apiClient.get(`/ai/sessions/${sessionId}`);
            const msgs = res.data.messages.map(m => ({
                sender: m.role,
                text: m.content,
                sources: m.sources || [],
                _id: m._id
            }));
            setMessages(msgs.length > 0 ? msgs : [WELCOME_MSG]);
        } catch (e) {
            console.error('加载消息失败', e);
            setMessages([WELCOME_MSG]);
        }
    }, []);

    useEffect(() => {
        loadSessions();
    }, [loadSessions]);

    useEffect(() => {
        activeSessionIdRef.current = activeSessionId;
        if (activeSessionId && !skipNextLoadRef.current) {
            loadSessionMessages(activeSessionId);
        }
        skipNextLoadRef.current = false;
    }, [activeSessionId, loadSessionMessages]);

    useEffect(() => {
        if (location.state?.sessionId && location.state.sessionId !== activeSessionId) {
            setActiveSessionId(location.state.sessionId);
        }
    }, [location.state?.sessionId]);

    const createNewSession = async () => {
        try {
            const res = await apiClient.post('/ai/sessions', { title: '新对话' });
            setActiveSessionId(res.data._id);
            setMessages([WELCOME_MSG]);
            setSessions(prev => [res.data, ...prev]);
        } catch (e) {
            console.error('创建会话失败', e);
        }
    };

    const deleteSession = async (sessionId, e) => {
        e.stopPropagation();
        if (!confirm('确定删除这个对话？')) return;
        try {
            await apiClient.delete(`/ai/sessions/${sessionId}`);
            setSessions(prev => prev.filter(s => s._id !== sessionId));
            if (activeSessionId === sessionId) {
                setActiveSessionId(null);
                setMessages([]);
            }
        } catch (e) {
            console.error('删除会话失败', e);
        }
    };

    const switchSession = (sessionId) => {
        if (isLoading) return;
        setActiveSessionId(sessionId);
    };

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const updateLastMessage = (updater) => {
        setMessages(prev => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (!last) return prev;
            const updated = { ...last, ...updater(last) };
            next[next.length - 1] = updated;
            if (updated.sender === 'bot') lastBotTextRef.current = updated.text || '';
            return next;
        });
    };

    const saveMessagePair = async (sessionId, userMsg, botMsg) => {
        if (!sessionId) return;
        try {
            await apiClient.post(`/ai/sessions/${sessionId}/messages`, {
                messages: [
                    { role: 'user', content: userMsg.text },
                    { role: 'bot', content: botMsg.text, sources: botMsg.sources }
                ]
            });
            await loadSessions();
        } catch (e) {
            console.error('保存消息失败', e);
        }
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        const text = inputValue.trim();
        if (!text || isLoading) return;

        let sessionId = activeSessionId;
        if (!sessionId) {
            try {
                const res = await apiClient.post('/ai/sessions', { title: text.slice(0, 30) });
                sessionId = res.data._id;
                skipNextLoadRef.current = true;
                setActiveSessionId(sessionId);
                activeSessionIdRef.current = sessionId;
                setSessions(prev => [res.data, ...prev]);
            } catch (err) {
                console.error('创建会话失败', err);
                return;
            }
        }

        const userMsg = { sender: 'user', text, sources: [] };
        const botPlaceholder = { sender: 'bot', text: '', sources: [] };
        setMessages(prev => {
            const filtered = prev.length === 1 && prev[0].sender === 'bot' && prev[0].text === WELCOME_MSG.text ? [] : prev;
            return [...filtered, userMsg, botPlaceholder];
        });
        setInputValue('');
        setIsLoading(true);
        pendingSourcesRef.current = null;
        lastBotTextRef.current = '';

        const token = localStorage.getItem('token');
        const url = `${apiClient.defaults.baseURL}/ai/rag-qa-stream`;

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ question: text }),
            });

            if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';

            const dispatchEvent = (eventName, data) => {
                if (eventName === 'sources') {
                    pendingSourcesRef.current = Array.isArray(data) ? data : [];
                } else if (eventName === 'delta') {
                    updateLastMessage((last) => ({ text: (last.text || '') + (data || '') }));
                } else if (eventName === 'error') {
                    pendingSourcesRef.current = null;
                    updateLastMessage((last) => ({
                        text: (last.text || '') || (data || '抱歉，我遇到了一些问题，请稍后再试。'),
                    }));
                }
            };

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });

                let boundary;
                while ((boundary = buffer.indexOf('\n\n')) !== -1) {
                    const block = buffer.slice(0, boundary);
                    buffer = buffer.slice(boundary + 2);

                    let eventName = 'message';
                    let dataStr = '';
                    for (const line of block.split('\n')) {
                        if (line.startsWith('event:')) eventName = line.slice(6).trim();
                        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
                    }
                    if (!dataStr) continue;

                    let data;
                    try { data = JSON.parse(dataStr); } catch { data = dataStr; }
                    dispatchEvent(eventName, data);
                }
            }

            const finalSources = pendingSourcesRef.current || [];
            updateLastMessage(() => ({ sources: finalSources }));

            const finalBotText = lastBotTextRef.current || '抱歉，我没有生成回答。';

            await saveMessagePair(
                sessionId,
                userMsg,
                { text: finalBotText, sources: finalSources }
            );
        } catch (error) {
            console.error('Error fetching AI response:', error);
            updateLastMessage((last) => ({
                text: (last.text || '') || '抱歉，我遇到了一些问题，请稍后再试。',
            }));
        } finally {
            setIsLoading(false);
        }
    };

    const quickPrompts = [
        '帮我总结本周学习的知识点',
        'Python 和 Java 的区别是什么？',
        '用简单的话解释一下面向对象',
    ];

    const formatDate = (dateStr) => {
        const d = new Date(dateStr);
        const now = new Date();
        const diff = (now - d) / 1000;
        if (diff < 60) return '刚刚';
        if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
        if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}天前`;
        return d.toLocaleDateString('zh-CN');
    };

    const showWelcome = messages.length === 0 || (messages.length === 1 && messages[0].sender === 'bot' && messages[0].text === WELCOME_MSG.text && !activeSessionId);

    return (
        <div className="agent-layout">
            <aside className={`agent-sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
                <div className="sidebar-head">
                    <button className="new-chat-btn" onClick={createNewSession}>
                        <span className="plus-icon">＋</span> 新对话
                    </button>
                </div>
                <div className="sidebar-section-title">历史对话</div>
                <div className="session-list">
                    {sessions.length === 0 && (
                        <div className="empty-sessions">
                            <div className="empty-sessions-icon">💬</div>
                            <div className="empty-sessions-text">还没有对话</div>
                            <div className="empty-sessions-hint">点击上方按钮开始</div>
                        </div>
                    )}
                    {sessions.map(s => (
                        <div
                            key={s._id}
                            className={`session-item ${activeSessionId === s._id ? 'active' : ''}`}
                            onClick={() => switchSession(s._id)}
                        >
                            <div className="session-title">{s.title || '新对话'}</div>
                            <div className="session-meta">
                                <span>{formatDate(s.updatedAt)}</span>
                                <button className="session-delete" onClick={(e) => deleteSession(s._id, e)} title="删除对话">✕</button>
                            </div>
                        </div>
                    ))}
                </div>
            </aside>

            <main className="agent-main">
                <div className="agent-page">
                    <div className="chat-header">
                        <button className="sidebar-toggle" onClick={() => setSidebarOpen(v => !v)} title={sidebarOpen ? '收起会话列表' : '展开会话列表'}>
                            {sidebarOpen ? '◀' : '▶'}
                        </button>
                        <div className="header-avatar">
                            <div className="avatar-ring"></div>
                            <div className="avatar-core">AI</div>
                        </div>
                        <div className="header-info">
                            <h2 className="header-title">Feynman AI</h2>
                            <p className="header-sub">基于你的私人知识库 · RAG 增强</p>
                        </div>
                        <div className="header-decoration">
                            <span className="deco-clip">CLIP</span>
                            <span className="deco-issue">ISSUE · 01</span>
                        </div>
                    </div>

                    <div className="chat-window">
                        {showWelcome && (
                            <div className="welcome-block">
                                <div className="welcome-title">有什么想聊的？</div>
                                <div className="welcome-hint">试试这些问题 ↓</div>
                                <div className="quick-prompts">
                                    {quickPrompts.map((q, i) => (
                                        <button key={i} type="button" className="quick-prompt" onClick={() => setInputValue(q)}>
                                            <span className="prompt-arrow">→</span>{q}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {messages.map((msg, index) => {
                            const isStreamingEmpty = msg.sender === 'bot' && isLoading && index === messages.length - 1 && !msg.text;
                            return (
                                <div key={msg._id || index} className={`message ${msg.sender}`}>
                                    <div className="msg-avatar">
                                        {msg.sender === 'bot' ? <div className="msg-avatar-bot">AI</div> : <div className="msg-avatar-user">你</div>}
                                    </div>
                                    <div className={`message-bubble${isStreamingEmpty ? ' typing' : ''}`}>
                                        {isStreamingEmpty ? (
                                            <div className="typing-row"><span></span><span></span><span></span></div>
                                        ) : (
                                            <>
                                                <div className="message-text">
                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                                                </div>
                                                {msg.sender === 'bot' && msg.sources && msg.sources.length > 0 && (
                                                    <div className="message-sources">
                                                        <div className="sources-label">
                                                            <span className="sources-badge">📎</span>参考了 {msg.sources.length} 条笔记
                                                        </div>
                                                        <div className="sources-list">
                                                            {msg.sources.map((s, i) => (
                                                                <Link key={i} to={`/kp/${s._id}`} state={{ from: 'agent', sessionId: activeSessionId }} className="source-chip">
                                                                    {s.title || '原笔记'}
                                                                </Link>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        <div ref={messagesEndRef} />
                    </div>

                    <form className="chat-input-form" onSubmit={handleSendMessage}>
                        <div className="input-wrapper">
                            <input
                                type="text"
                                value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)}
                                placeholder="问点什么... 比如 '帮我解释一下闭包'"
                                disabled={isLoading}
                            />
                        </div>
                        <button type="submit" disabled={isLoading} className="send-btn">
                            {isLoading ? (
                                <span className="send-loading"></span>
                            ) : (
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="22" y1="2" x2="11" y2="13"></line>
                                    <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                                </svg>
                            )}
                        </button>
                    </form>

                    <div className="chat-footer">
                        AI 助手可能出错，重要信息请核对原笔记 · Powered by Feynman RAG
                    </div>
                </div>
            </main>
        </div>
    );
}

export default AgentPage;