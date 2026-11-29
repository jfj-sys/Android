import { useState, useEffect, useMemo } from 'react';
import apiClient from '../api/axios';
import { Link, useNavigate } from 'react-router-dom';

const COLOR_CYCLE = ['color-coral', 'color-lavender', 'color-mint', 'color-sky', ''];
const ICON_OPTIONS = ['📁', '📚', '🐍', '☕', '🗄️', '🎨', '🧮', '🔬', '💡', '🚀', '📝', '🎯'];
const PAGE_SIZE = 6;

function DashboardPage() {
    const [folders, setFolders] = useState([]);
    const [uncategorizedCount, setUncategorizedCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingFolder, setEditingFolder] = useState(null);
    const [newFolder, setNewFolder] = useState({ name: '', description: '', icon: '📁' });
    const [currentPage, setCurrentPage] = useState(1);
    const navigate = useNavigate();

    useEffect(() => {
        fetchFolders();
    }, []);

    const fetchFolders = async () => {
        try {
            setLoading(true);
            const response = await apiClient.get('/folders');
            setFolders(response.data.folders);
            setUncategorizedCount(response.data.uncategorizedCount);
        } catch (err) {
            setError('获取文件夹失败');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const openCreateModal = () => {
        setEditingFolder(null);
        setNewFolder({ name: '', description: '', icon: '📁' });
        setShowModal(true);
    };

    const openEditModal = (folder) => {
        setEditingFolder(folder);
        setNewFolder({ name: folder.name, description: folder.description || '', icon: folder.icon || '📁' });
        setShowModal(true);
    };

    const handleSubmitFolder = async (e) => {
        e.preventDefault();
        try {
            if (editingFolder) {
                await apiClient.put(`/folders/${editingFolder._id}`, newFolder);
            } else {
                await apiClient.post('/folders', newFolder);
            }
            setShowModal(false);
            fetchFolders();
        } catch (err) {
            alert(err.response?.data?.msg || '保存失败');
        }
    };

    const handleDeleteFolder = async (id) => {
        if (window.confirm('删除文件夹后，其中的笔记将变为未分类状态，确定删除？')) {
            try {
                await apiClient.delete(`/folders/${id}`);
                fetchFolders();
            } catch (err) {
                console.error('删除失败', err);
            }
        }
    };

    const filtered = useMemo(() => {
        if (!search.trim()) return folders;
        const q = search.toLowerCase();
        return folders.filter(f =>
            f.name.toLowerCase().includes(q) ||
            (f.description || '').toLowerCase().includes(q)
        );
    }, [folders, search]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage]);

    useEffect(() => {
        if (currentPage > totalPages) setCurrentPage(1);
    }, [totalPages, currentPage]);

    const totalPoints = folders.reduce((s, f) => s + (f.pointCount || 0), 0) + uncategorizedCount;

    if (loading) return <div className="empty-state"><div className="empty-icon">📁</div><p>加载中...</p></div>;
    if (error) return <div className="empty-state" style={{ color: 'var(--danger)' }}><div className="empty-icon">⚠️</div><p>{error}</p></div>;

    return (
        <div>
            <div className="search-row">
                <div className="search-box">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                    <input type="text" placeholder="搜索文件夹名称..." value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }} />
                </div>
                <button className="btn-primary" onClick={openCreateModal}>＋ 新建文件夹</button>
            </div>

            <div className="page-header">
                <div>
                    <h1 className="page-title">我的知识库</h1>
                    <p className="page-subtitle">
                        {folders.length} 个文件夹 · 共 {totalPoints} 条笔记
                        {uncategorizedCount > 0 && ` · ${uncategorizedCount} 条未分类`}
                    </p>
                </div>
            </div>

            <div
                className="folder-card uncategorized"
                onClick={() => navigate('/folder/null')}
            >
                <div className="folder-icon">📋</div>
                <div className="folder-info">
                    <h3 className="folder-name">未分类笔记</h3>
                    <p className="folder-desc">还没有归入任何文件夹的笔记</p>
                </div>
                <div className="folder-count">{uncategorizedCount} 条</div>
            </div>

            {pageItems.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon">📭</div>
                    <p>{folders.length === 0 ? '还没有文件夹，创建一个开始整理吧！' : '没有找到匹配项'}</p>
                </div>
            ) : (
                <div className="folder-grid">
                    {pageItems.map((folder, idx) => {
                        const colorCls = COLOR_CYCLE[idx % COLOR_CYCLE.length];
                        return (
                            <div key={folder._id} className={`folder-card ${colorCls}`}>
                                <div className="folder-icon">{folder.icon || '📁'}</div>
                                <div className="folder-info" onClick={() => navigate(`/folder/${folder._id}`)}>
                                    <h3 className="folder-name">{folder.name}</h3>
                                    <p className="folder-desc">{folder.description || '暂无描述'}</p>
                                </div>
                                <div className="folder-meta">
                                    <span className="folder-count">{folder.pointCount || 0} 条笔记</span>
                                    <div className="folder-actions">
                                        <button className="kp-btn" onClick={() => openEditModal(folder)}>✏️</button>
                                        <button className="kp-btn" onClick={() => handleDeleteFolder(folder._id)} style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>🗑️</button>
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

            {showModal && (
                <div className="modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <h2 className="panel-title">{editingFolder ? '✏️ 编辑文件夹' : '📁 新建文件夹'}</h2>
                        <form onSubmit={handleSubmitFolder}>
                            <div className="field-block">
                                <label className="field-label">图标</label>
                                <div className="icon-picker">
                                    {ICON_OPTIONS.map(icon => (
                                        <button
                                            key={icon}
                                            type="button"
                                            className={`icon-option ${newFolder.icon === icon ? 'selected' : ''}`}
                                            onClick={() => setNewFolder({ ...newFolder, icon })}
                                        >{icon}</button>
                                    ))}
                                </div>
                            </div>
                            <div className="field-block">
                                <label className="field-label">文件夹名称</label>
                                <input
                                    className="paper-input"
                                    type="text"
                                    value={newFolder.name}
                                    onChange={(e) => setNewFolder({ ...newFolder, name: e.target.value })}
                                    placeholder="例如：Python 学习"
                                    required
                                />
                            </div>
                            <div className="field-block">
                                <label className="field-label">描述（可选）</label>
                                <input
                                    className="paper-input"
                                    type="text"
                                    value={newFolder.description}
                                    onChange={(e) => setNewFolder({ ...newFolder, description: e.target.value })}
                                    placeholder="这个文件夹主要收集什么内容？"
                                />
                            </div>
                            <div className="form-actions">
                                <button type="button" className="btn-ghost" onClick={() => setShowModal(false)}>取消</button>
                                <button type="submit" className="btn-primary">
                                    {editingFolder ? '💾 保存' : '✨ 创建'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
export default DashboardPage;