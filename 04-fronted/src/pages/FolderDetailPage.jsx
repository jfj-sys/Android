import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import apiClient from '../api/axios';

const COLOR_CYCLE = ['color-coral', 'color-lavender', 'color-mint', 'color-sky', ''];
const PAGE_SIZE = 4;

function excerpt(md, len = 120) {
    const text = String(md || '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`[^`]*`/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s*#{1,6}\s+/gm, '')
        .replace(/^>\s?/gm, '')
        .replace(/[*_~]/g, '')
        .replace(/\$\$[\s\S]*?\$\$/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > len ? text.slice(0, len) + '…' : text;
}

function statusLabel(s) {
    if (s === 'mastered') return { text: '✓ 已掌握', cls: 'tag-mastered' };
    if (s === 'reviewing') return { text: '↻ 复习中', cls: 'tag-reviewing' };
    return { text: '○ 学习中', cls: 'tag-learning' };
}

function FolderDetailPage() {
    const { folderId } = useParams();
    const navigate = useNavigate();
    const [folder, setFolder] = useState(null);
    const [knowledgePoints, setKnowledgePoints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [currentPage, setCurrentPage] = useState(1);

    const isUncategorized = folderId === 'null';

    useEffect(() => {
        const init = async () => {
            try {
                setLoading(true);
                if (!isUncategorized) {
                    const folderRes = await apiClient.get(`/folders/${folderId}`);
                    setFolder(folderRes.data);
                } else {
                    setFolder({ _id: null, name: '未分类笔记', icon: '📋', description: '还没有归入任何文件夹的笔记' });
                }
                const kpRes = await apiClient.get('/knowledge-points', { params: { folder: folderId } });
                setKnowledgePoints(kpRes.data);
            } catch (err) {
                setError('加载失败');
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        init();
    }, [folderId, isUncategorized]);

    const handleDelete = async (id) => {
        if (window.confirm('确定删除这条知识点？')) {
            try {
                await apiClient.delete(`/knowledge-points/${id}`);
                setKnowledgePoints(knowledgePoints.filter(kp => kp._id !== id));
            } catch (err) {
                console.error('删除失败', err);
            }
        }
    };

    const filtered = useMemo(() => {
        let list = knowledgePoints;
        if (filter !== 'all') list = list.filter(kp => kp.status === filter);
        if (search.trim()) {
            const q = search.toLowerCase();
            list = list.filter(kp =>
                kp.title.toLowerCase().includes(q) ||
                String(kp.content || '').toLowerCase().includes(q)
            );
        }
        return list;
    }, [knowledgePoints, search, filter]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage]);

    useEffect(() => {
        if (currentPage > totalPages) setCurrentPage(1);
    }, [totalPages, currentPage]);

    const stats = useMemo(() => ({
        total: knowledgePoints.length,
        mastered: knowledgePoints.filter(k => k.status === 'mastered').length,
        reviewing: knowledgePoints.filter(k => k.status === 'reviewing').length,
    }), [knowledgePoints]);

    if (loading) return <div className="empty-state"><div className="empty-icon">📂</div><p>加载中...</p></div>;
    if (error) return <div className="empty-state" style={{ color: 'var(--danger)' }}><div className="empty-icon">⚠️</div><p>{error}</p></div>;

    return (
        <div>
            <div className="breadcrumb">
                <Link to="/">主页</Link> <span>/ {folder?.name || '文件夹'}</span>
            </div>

            <div className="folder-detail-header">
                <div className="folder-detail-info" onClick={() => navigate('/')}>
                    <div className="folder-detail-icon">{folder?.icon || '📁'}</div>
                    <div>
                        <h1 className="page-title">{folder?.name}</h1>
                        <p className="page-subtitle">
                            {stats.total} 条笔记 · {stats.mastered} 已掌握
                            {stats.reviewing > 0 ? ` · ${stats.reviewing} 复习中` : ''}
                        </p>
                    </div>
                </div>
                <button
                    className="btn-primary"
                    onClick={() => navigate(isUncategorized ? '/kp/new' : `/kp/new?folder=${folderId}`)}
                >＋ 新建笔记</button>
            </div>

            <div className="search-row">
                <div className="search-box">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                    <input
                        type="text"
                        placeholder="搜索笔记标题、内容..."
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                    />
                </div>
                <div className="filter-group">
                    {[
                        { key: 'all', label: '全部' },
                        { key: 'mastered', label: '已掌握' },
                        { key: 'reviewing', label: '复习中' },
                        { key: 'learning', label: '学习中' },
                    ].map(f => (
                        <button key={f.key} className={`btn-chip ${filter === f.key ? 'active' : ''}`} onClick={() => { setFilter(f.key); setCurrentPage(1); }}>
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            {pageItems.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon">📝</div>
                    <p>这个文件夹里还没有笔记，创建一条吧！</p>
                </div>
            ) : (
                <div className="kp-list">
                    {pageItems.map((kp, idx) => {
                        const sl = statusLabel(kp.status);
                        const colorCls = COLOR_CYCLE[idx % COLOR_CYCLE.length];
                        const dateStr = kp.createdAt
                            ? new Date(kp.createdAt).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
                            : '';
                        return (
                            <div key={kp._id} className={`kp-card ${colorCls}`}>
                                <Link to={`/kp/${kp._id}`} className="kp-title">{kp.title}</Link>
                                <p className="kp-excerpt">{excerpt(kp.content)}</p>
                                <div className="kp-meta">
                                    <span className={`kp-tag ${sl.cls}`}>{sl.text}</span>
                                    {dateStr && <><span className="kp-dot"></span><span className="kp-meta-text">📅 {dateStr}</span></>}
                                    <div className="kp-actions">
                                        <button className="kp-btn" onClick={() => navigate(`/kp/edit/${kp._id}`)}>编辑</button>
                                        <button className="kp-btn primary" onClick={() => navigate(`/feynman/${kp._id}`)}>复述</button>
                                        <button className="kp-btn" onClick={() => navigate(`/quiz/${kp._id}`)}>测试</button>
                                        <button className="kp-btn" onClick={() => handleDelete(kp._id)} style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>删除</button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {totalPages > 1 && (
                <div className="pagination">
                    <button
                        className="page-btn"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage(p => p - 1)}
                    >← 上一页</button>
                    <span className="page-info">{currentPage} / {totalPages}</span>
                    <button
                        className="page-btn"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage(p => p + 1)}
                    >下一页 →</button>
                </div>
            )}
        </div>
    );
}
export default FolderDetailPage;