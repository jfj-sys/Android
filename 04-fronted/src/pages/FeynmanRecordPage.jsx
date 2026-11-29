import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import apiClient from '../api/axios';
import { useWavRecorder } from '../hooks/useWavRecorder';

function FeynmanRecordPage() {
    const { id } = useParams();
    const [kpTitle, setKpTitle] = useState('');
    const [transcribedText, setTranscribedText] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [error, setError] = useState('');
    const [aiFeedback, setAiFeedback] = useState(null);
    const [isEvaluating, setIsEvaluating] = useState(false);

    useEffect(() => {
        apiClient.get(`/knowledge-points/${id}`).then(r => setKpTitle(r.data.title)).catch(err => console.error(err));
    }, [id]);

    const getAiEvaluation = async (transcribed) => {
        setIsEvaluating(true); setAiFeedback(null);
        try {
            const kr = await apiClient.get(`/knowledge-points/${id}`);
            const fr = await apiClient.post('/audio/evaluate', {
                originalContent: kr.data.content, transcribedText: transcribed
            });
            setAiFeedback(fr.data);
        } catch (err) { console.error(err); }
        finally { setIsEvaluating(false); }
    };

    const uploadAudio = async (wavBlob) => {
        setIsUploading(true); setTranscribedText(''); setError('');
        try {
            const fd = new FormData();
            fd.append('audio', new File([wavBlob], `feynman-record-${id}.wav`, { type: 'audio/wav' }));
            const r = await apiClient.post('/audio/transcribe', fd);
            if (r.data.result) { setTranscribedText(r.data.result); getAiEvaluation(r.data.result); }
        } catch (err) {
            console.error(err); setError(err.response?.data?.msg || '转录失败');
        } finally { setIsUploading(false); }
    };

    const { status, startRecording, stopRecording } = useWavRecorder({ onStop: uploadAudio });

    return (
        <div>
            <div className="breadcrumb">
                <Link to="/">主页</Link> <span>/ 复述：{kpTitle}</span>
            </div>
            <div className="paper-panel">
                <h2 className="panel-title">🎤 费曼复述</h2>
                <p className="page-subtitle">用自己的话讲一遍 <strong>{kpTitle}</strong> —— 像教给完全不懂的朋友。</p>
                <div className="record-block">
                    <button className={`record-btn ${status === 'recording' ? 'recording' : ''}`}
                        onClick={status === 'recording' ? stopRecording : startRecording} disabled={isUploading}>
                        <span className="record-pulse"></span>
                        <span>{status === 'recording' ? '⏹ 停止录音' : '🎙 开始录音'}</span>
                    </button>
                    <div className="record-status">状态：<strong>{status}</strong></div>
                </div>
                {isUploading && <div className="loading-strip">📡 转录中...</div>}
                {error && <div className="error-strip">⚠️ {error}</div>}
            </div>
            {transcribedText && (
                <div className="paper-panel" style={{ marginTop: 24 }}>
                    <h3 className="panel-title" style={{ fontSize: '1.1rem' }}>📝 AI 转录结果</h3>
                    <div className="transcript-box">{transcribedText}</div>
                </div>
            )}
            {isEvaluating && <div className="paper-panel" style={{ marginTop: 24 }}><div className="loading-strip">🤖 AI 教练批阅中...</div></div>}
            {aiFeedback && (
                <div className="paper-panel color-mint" style={{ marginTop: 24 }}>
                    <h3 className="panel-title" style={{ fontSize: '1.1rem' }}>🤖 AI 教练反馈</h3>
                    <div className="feedback-grid">
                        <div className="feedback-main">
                            <div className="feedback-section"><h4>✨ AI 润色</h4><div className="polished-box">{aiFeedback.polishedText}</div></div>
                            <div className="feedback-section"><h4>📋 综合评价</h4><p>{aiFeedback.evaluation}</p></div>
                            <div className="feedback-columns">
                                <div className="feedback-col good"><h4>👍 优点</h4><ul>{aiFeedback.strengths.map((it,i)=><li key={i}>{it}</li>)}</ul></div>
                                <div className="feedback-col bad"><h4>👇 待改进</h4><ul>{aiFeedback.weaknesses.map((it,i)=><li key={i}>{it}</li>)}</ul></div>
                            </div>
                        </div>
                        <div className="score-card">
                            <div className="score-label">综合得分</div>
                            <div className={`score-num ${aiFeedback.score>=80?"high":aiFeedback.score>=60?"mid":"low"}`}>{aiFeedback.score}</div>
                            <div className="score-bar-bg"><div className="score-bar-fill" style={{width:`${aiFeedback.score}%`}}></div></div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
export default FeynmanRecordPage;