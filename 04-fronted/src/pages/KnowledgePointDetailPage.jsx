import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import apiClient from '../api/axios';
import MarkdownView from '../components/MarkdownView';

function KnowledgePointDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const [kp, setKp] = useState(null);
    const [folder, setFolder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fromAgent = location.state?.from === 'agent';
    const fromAgentSessionId = location.state?.sessionId;
    const fromGraph = location.state?.from === 'graph';
    const from3D = location.state?.from === '3d';

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const kpRes = await apiClient.get(`/knowledge-points/${id}`);
                setKp(kpRes.data);

                if (kpRes.data.folder) {
                    try {
                        const folderRes = await apiClient.get(`/folders/${kpRes.data.folder}`);
                        setFolder(folderRes.data);
                    } catch (e) { /* folder may have been deleted */ }
                }
            } catch (err) {
                setError('加载知识点失败');
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [id]);

    const handleBack = () => {
        if (fromAgent) {
            navigate('/agent', { state: { sessionId: fromAgentSessionId } });
        } else if (fromGraph) {
            navigate('/graph');
        } else if (from3D) {
            navigate('/3d-world');
        } else {
            navigate(folder ? `/folder/${folder._id}` : '/folder/null');
        }
    };

    if (loading) return <div className="empty-state"><div className="empty-icon">📖</div><p>加载中...</p></div>;
    if (error) return <div className="empty-state" style={{ color: 'var(--danger)' }}><div className="empty-icon">⚠️</div><p>{error}</p></div>;
    if (!kp) return <div className="empty-state"><div className="empty-icon">❓</div><p>知识点不存在</p></div>;

    const statusLabelMap = {
        mastered: { text: '✓ 已掌握', cls: 'tag-mastered' },
        reviewing: { text: '↻ 复习中', cls: 'tag-reviewing' },
        learning: { text: '○ 学习中', cls: 'tag-learning' },
    };
    const sl = statusLabelMap[kp.status] || statusLabelMap.learning;
    const dateStr = kp.createdAt
        ? new Date(kp.createdAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
        : '';

    return (
        <div>
            <div className="breadcrumb">
                <Link to="/">主页</Link>
                {(fromGraph || from3D) && <> <span>/ </span><Link to={fromGraph ? '/graph' : '/3d-world'}>{fromGraph ? '🕸️ 知识图谱' : '🌌 3D 知识宇宙'}</Link></>}
                {!fromGraph && !from3D && folder && <> <span>/ </span><Link to={`/folder/${folder._id}`}>{folder.name}</Link></>}
                {!fromGraph && !from3D && !folder && kp.folder === null && <> <span>/ </span><Link to="/folder/null">未分类笔记</Link></>}
                {fromAgent && <> <span>/ </span><Link to="/agent" className="breadcrumb-agent-link">🤖 AI 助手</Link></>}
                <span>/ 知识点 / {kp.title}</span>
            </div>
            <div className="paper-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, marginBottom: 8, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <h1 className="panel-title" style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 12 }}>{kp.title}</h1>
                        <div className="kp-meta" style={{ justifyContent: 'flex-start' }}>
                            <span className={`kp-tag ${sl.cls}`}>{sl.text}</span>
                            {!fromGraph && !from3D && folder && <><span className="kp-dot"></span><Link to={`/folder/${folder._id}`} className="kp-meta-text" style={{ fontWeight: 600, color: 'var(--coral-deep)' }}>{folder.icon || '📁'} {folder.name}</Link></>}
                            {dateStr && <><span className="kp-dot"></span><span className="kp-meta-text">📅 {dateStr}</span></>}
                        </div>
                        {fromAgent && (
                            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--coral-deep)' }}>
                                <span style={{ background: 'var(--coral-soft)', padding: '3px 8px', border: '1.5px solid var(--ink)', borderRadius: 4 }}>
                                    🤖 来自 AI 助手的推荐
                                </span>
                            </div>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
                        <button className="kp-btn primary" onClick={() => navigate(`/feynman/${kp._id}`)}>🎤 复述</button>
                        <button className="kp-btn primary" onClick={() => navigate(`/quiz/${kp._id}`)}>📝 测试</button>
                        <button className="kp-btn" onClick={() => navigate(`/kp/edit/${kp._id}`)}>✏️ 编辑</button>
                        {fromAgent ? (
                            <button className="kp-btn" onClick={handleBack} style={{ background: 'var(--coral)', color: 'var(--paper)', borderColor: 'var(--coral-deep)' }}>🤖 ← 返回 AI</button>
                        ) : fromGraph ? (
                            <button className="kp-btn" onClick={handleBack}>🕸️ ← 返回图谱</button>
                        ) : from3D ? (
                            <button className="kp-btn" onClick={handleBack}>🌌 ← 返回 3D</button>
                        ) : (
                            <button className="kp-btn" onClick={handleBack}>← 返回</button>
                        )}
                    </div>
                </div>
                <div style={{ borderTop: '2px dashed var(--ink-4)', paddingTop: 20 }}>
                    <MarkdownView content={kp.content} />
                </div>
            </div>
        </div>
    );
}
export default KnowledgePointDetailPage;