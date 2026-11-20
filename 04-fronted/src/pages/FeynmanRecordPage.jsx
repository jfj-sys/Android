// src/pages/FeynmanRecordPage.jsx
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
        const fetchKpTitle = async () => {
            try {
                const response = await apiClient.get(`/knowledge-points/${id}`);
                setKpTitle(response.data.title);
            } catch (err) {
                console.error('加载知识点失败', err);
            }
        };
        fetchKpTitle();
    }, [id]);

    // 新增一个函数来处理AI评价
    const getAiEvaluation = async (transcribed) => {
        setIsEvaluating(true);
        setAiFeedback(null);
        try {
            // 获取原始知识点内容
            const kpResponse = await apiClient.get(`/knowledge-points/${id}`);
            const originalContent = kpResponse.data.content;

            const feedbackResponse = await apiClient.post('/audio/evaluate', {
                originalContent: originalContent,
                transcribedText: transcribed
            });

            setAiFeedback(feedbackResponse.data);

        } catch (error) {
            console.error('获取AI评价失败', error);
        } finally {
            setIsEvaluating(false);
        }
    };

    const uploadAudio = async (wavBlob) => {
        setIsUploading(true);
        setTranscribedText('');
        setError('');
        try {
            const audioFile = new File([wavBlob], `feynman-record-${id}.wav`, { type: 'audio/wav' });
            const formData = new FormData();
            formData.append('audio', audioFile);
            const response = await apiClient.post('/audio/transcribe', formData);
            if (response.data.result) {
                setTranscribedText(response.data.result);
                // 触发AI评价
                getAiEvaluation(response.data.result);
            }
        } catch (err) {
            console.error('上传或转录失败', err);
            setError(err.response?.data?.msg || '转录失败，请重试。');
        } finally {
            setIsUploading(false);
        }
        
    };

   

    const { status, startRecording, stopRecording } = useWavRecorder({ onStop: uploadAudio });

    return (
        <div>
            <Link to="/">← 返回列表</Link>
            <h1>复述知识点: {kpTitle}</h1>
            <p>录音状态: {status}</p>

            <button onClick={startRecording} disabled={status === 'recording'}>开始录音</button>
            <button onClick={stopRecording} disabled={status !== 'recording'}>停止录音</button>

            <hr />

            <h2>AI 转录结果:</h2>
            {isUploading && <p>正在上传并转录，请稍候...</p>}
            {error && <p style={{ color: 'red' }}>{error}</p>}
            <div style={{ border: '1px solid #ccc', padding: '1rem', minHeight: '100px' }}>
                {transcribedText}
            </div>

            <hr />
            <h2>AI 教练反馈:</h2>
            {isEvaluating && <p>AI教练正在批阅您的答卷...</p>}
            {aiFeedback && (
                <div className="ai-feedback" style={{ display: 'flex', gap: '2rem' }}>
                    <div style={{ flex: 1 }}>
                        <h3>AI 润色后的文本</h3>
                        <p style={{ background: '#eef', padding: '1rem' }}>{aiFeedback.polishedText}</p>

                        <h3>综合评价</h3>
                        <p>{aiFeedback.evaluation}</p>

                        <h3>优点 👍</h3>
                        <ul>
                            {aiFeedback.strengths.map((item, index) => <li key={index}>{item}</li>)}
                        </ul>

                        <h3>待改进 👇</h3>
                        <ul>
                            {aiFeedback.weaknesses.map((item, index) => <li key={index}>{item}</li>)}
                        </ul>
                    </div>
                    <div style={{ flex: '0 0 150px', textAlign: 'center' }}>
                        <h3>综合得分</h3>
                        <div style={{ fontSize: '3rem', fontWeight: 'bold', color: aiFeedback.score > 80 ? 'green' : 'orange' }}>
                            {aiFeedback.score}
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}
export default FeynmanRecordPage;
