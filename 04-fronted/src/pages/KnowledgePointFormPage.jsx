import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import apiClient from '../api/axios';
import { useWavRecorder } from '../hooks/useWavRecorder';

function KnowledgePointFormPage() {
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [status, setStatus] = useState('learning');
    const [folderId, setFolderId] = useState(null);
    const [folders, setFolders] = useState([]);
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const isEditing = Boolean(id);
    const [loading, setLoading] = useState(true);
    const [transcribing, setTranscribing] = useState(false);
    const [voiceError, setVoiceError] = useState('');

    useEffect(() => {
        const fetchData = async () => {
            try {
                const folderRes = await apiClient.get('/folders');
                setFolders(folderRes.data.folders);

                if (isEditing) {
                    const response = await apiClient.get(`/knowledge-points/${id}`);
                    setTitle(response.data.title);
                    setContent(response.data.content);
                    setStatus(response.data.status || 'learning');
                    setFolderId(response.data.folder || null);
                } else {
                    const preFolder = searchParams.get('folder');
                    setFolderId(preFolder && preFolder !== 'null' ? preFolder : null);
                }
            } catch (err) {
                console.error('加载数据失败', err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [id, isEditing, searchParams]);

    const uploadAudio = async (wavBlob) => {
        setTranscribing(true);
        setVoiceError('');
        try {
            const audioFile = new File([wavBlob], 'voice-input.wav', { type: 'audio/wav' });
            const formData = new FormData();
            formData.append('audio', audioFile);
            const response = await apiClient.post('/audio/transcribe', formData);
            const text = response.data.result;
            setContent((prev) => (prev ? `${prev}\n${text}` : text));
        } catch (err) {
            console.error('语音转换失败', err);
            setVoiceError(err.response?.data?.msg || '语音转换失败，请重试');
        } finally {
            setTranscribing(false);
        }
    };

    const { status: recStatus, startRecording, stopRecording } = useWavRecorder({ onStop: uploadAudio });

    const handleSubmit = async (e) => {
        e.preventDefault();
        const kpData = { title, content, status, folder: folderId };
        try {
            if (isEditing) {
                await apiClient.put(`/knowledge-points/${id}`, kpData);
            } else {
                await apiClient.post('/knowledge-points', kpData);
            }
            navigate('/');
        } catch (error) {
            console.error('保存知识点失败', error);
        }
    };

    if (loading) return <div className="empty-state"><div className="empty-icon">📝</div><p>加载中...</p></div>;

    const breadcrumbFolder = folders.find(f => f._id === folderId);

    return (
        <div>
            <div className="breadcrumb">
                <Link to="/">主页</Link>
                {breadcrumbFolder && <> <span>/ </span><Link to={`/folder/${breadcrumbFolder._id}`}>{breadcrumbFolder.name}</Link></>}
                <span>/ {isEditing ? '编辑' : '新建'}知识点</span>
            </div>
            <div className="paper-panel">
                <h2 className="panel-title">{isEditing ? '✏️ 编辑知识点' : '✨ 新建知识点'}</h2>
                <form onSubmit={handleSubmit}>
                    <div className="field-block">
                        <label className="field-label">归属文件夹</label>
                        <select
                            className="paper-select"
                            value={folderId || ''}
                            onChange={(e) => setFolderId(e.target.value || null)}
                        >
                            <option value="">📋 未分类</option>
                            {folders.map(f => (
                                <option key={f._id} value={f._id}>
                                    {f.icon || '📁'} {f.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="field-block">
                        <label className="field-label">标题</label>
                        <input className="paper-input" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="给你的知识点起个名字" required />
                    </div>

                    <div className="field-block">
                        <label className="field-label">学习状态</label>
                        <div className="status-group">
                            {[
                                { value: 'learning', label: '○ 学习中' },
                                { value: 'reviewing', label: '↻ 复习中' },
                                { value: 'mastered', label: '✓ 已掌握' },
                            ].map(s => (
                                <button
                                    key={s.value}
                                    type="button"
                                    data-value={s.value}
                                    className={`status-option ${status === s.value ? 'selected' : ''}`}
                                    onClick={() => setStatus(s.value)}
                                >
                                    {s.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="field-block">
                        <label className="field-label">内容（支持 Markdown 与 LaTeX 公式）</label>
                        <textarea
                            className="paper-textarea"
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder={`支持 Markdown:\n# 标题\n**加粗**  *斜体*\n\n行内公式 $E=mc^2$\n\n块级公式:\n$$\\int_a^b f(x) dx = F(b) - F(a)$$`}
                            required
                        />
                        <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                className={`btn-ghost ${recStatus === 'recording' ? 'active' : ''}`}
                                onClick={recStatus === 'recording' ? stopRecording : startRecording}
                                disabled={transcribing}
                            >
                                {recStatus === 'recording' ? '⏹ 停止录音' : '🎙 语音输入'}
                            </button>
                            {recStatus === 'recording' && <span style={{ color: 'var(--danger)', fontWeight: 600 }}>● 录音中...</span>}
                            {transcribing && <span style={{ color: 'var(--ink-3)' }}>✍️ 识别中...</span>}
                            {voiceError && <span style={{ color: 'var(--danger)' }}>{voiceError}</span>}
                        </div>
                    </div>

                    <div className="form-actions">
                        <button type="button" className="btn-ghost" onClick={() => navigate('/')}>取消</button>
                        <button type="submit" className="btn-primary">
                            {isEditing ? '💾 更新' : '✨ 创建'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
export default KnowledgePointFormPage;