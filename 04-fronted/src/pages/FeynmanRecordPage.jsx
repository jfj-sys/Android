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

    const uploadAudio = async (wavBlob) => {
        setIsUploading(true);
        setTranscribedText('');
        setError('');
        try {
            const audioFile = new File([wavBlob], `feynman-record-${id}.wav`, { type: 'audio/wav' });
            const formData = new FormData();
            formData.append('audio', audioFile);
            const response = await apiClient.post('/audio/transcribe', formData);
            setTranscribedText(response.data.result);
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
        </div>
    );
}
export default FeynmanRecordPage;
