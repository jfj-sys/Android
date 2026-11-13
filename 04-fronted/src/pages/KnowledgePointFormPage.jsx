// src/pages/KnowledgePointFormPage.jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../api/axios';
import { useWavRecorder } from '../hooks/useWavRecorder';

function KnowledgePointFormPage() {
    const [title, setTitle] = useState('');
    const [content, setContent] = useState(''); // content 存储 Markdown / LaTeX 原始内容
    const { id } = useParams();
    const navigate = useNavigate();
    const isEditing = Boolean(id);
    const [loading, setLoading] = useState(isEditing);
    const [transcribing, setTranscribing] = useState(false);
    const [voiceError, setVoiceError] = useState('');

    useEffect(() => {
        if (!isEditing) return;
        const fetchKp = async () => {
            try {
                setLoading(true);
                const response = await apiClient.get(`/knowledge-points/${id}`);
                setTitle(response.data.title);
                setContent(response.data.content);
            } catch (err) {
                console.error('加载知识点失败', err);
            } finally {
                setLoading(false);
            }
        };
        fetchKp();
    }, [id, isEditing]);

    const uploadAudio = async (wavBlob) => {
        setTranscribing(true);
        setVoiceError('');
        try {
            const audioFile = new File([wavBlob], 'voice-input.wav', { type: 'audio/wav' });
            const formData = new FormData();
            formData.append('audio', audioFile);
            // 不要手动设置 Content-Type，让 axios 自动带上正确的 multipart boundary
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

    const { status, startRecording, stopRecording } = useWavRecorder({ onStop: uploadAudio });

    const handleSubmit = async (e) => {
        e.preventDefault();
        const kpData = { title, content };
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

    if (loading) return <p>加载中...</p>;

    return (
        <div>
            <h1>{isEditing ? '编辑知识点' : '新建知识点'}</h1>
            <form onSubmit={handleSubmit}>
                <div>
                    <label>标题:</label>
                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%', padding: '8px' }} />
                </div>
                <div style={{ marginTop: '1rem', marginBottom: '1rem' }}>
                    <label>内容 (支持 Markdown 与 LaTeX 公式):</label>
                    <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        rows={15}
                        placeholder={`支持 Markdown 语法:\n# 标题\n**加粗**\n行内公式 $E=mc^2$\n块级公式:\n$$\n\\int_a^b f(x) dx = F(b) - F(a)\n$$`}
                        style={{ width: '100%', padding: '8px' }}
                    />
                    <div style={{ marginTop: '0.5rem' }}>
                        <button
                            type="button"
                            onClick={status === 'recording' ? stopRecording : startRecording}
                            disabled={transcribing}
                        >
                            {status === 'recording' ? '停止录音' : '语音输入'}
                        </button>
                        {status === 'recording' && <span style={{ marginLeft: '0.5rem', color: 'red' }}>录音中...</span>}
                        {transcribing && <span style={{ marginLeft: '0.5rem' }}>识别中...</span>}
                        {voiceError && <span style={{ marginLeft: '0.5rem', color: 'red' }}>{voiceError}</span>}
                    </div>
                </div>
                <button type="submit" style={{ marginTop: '1rem' }}>{isEditing ? '更新' : '创建'}</button>
            </form>
        </div>
    );
}
export default KnowledgePointFormPage;
