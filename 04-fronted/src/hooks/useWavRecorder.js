// src/hooks/useWavRecorder.js
import { useRef, useState, useCallback } from 'react';

const TARGET_SAMPLE_RATE = 16000; // 百度语音识别要求 16kHz

// Float32Array -> 16bit PCM
function floatTo16BitPCM(float32Array) {
    const buffer = new ArrayBuffer(float32Array.length * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < float32Array.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Array[i]));
        view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Uint8Array(buffer);
}

// 线性插值降采样（设备实际采样率 -> 16kHz）
function resample(samples, fromRate, toRate) {
    if (fromRate === toRate) return samples;
    const ratio = fromRate / toRate;
    const newLength = Math.round(samples.length / ratio);
    const result = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
        const pos = i * ratio;
        const left = Math.floor(pos);
        const right = Math.min(left + 1, samples.length - 1);
        const frac = pos - left;
        result[i] = samples[left] + (samples[right] - samples[left]) * frac;
    }
    return result;
}

// 编码为 16bit 单声道 WAV 文件（含 44 字节头）
function encodeWav(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true); // fmt chunk 长度
    view.setUint16(20, 1, true); // PCM 格式
    view.setUint16(22, 1, true); // 单声道
    view.setUint32(24, sampleRate, true); // 采样率
    view.setUint32(28, sampleRate * 2, true); // 字节率
    view.setUint16(32, 2, true); // 块对齐
    view.setUint16(34, 16, true); // 位深
    writeString(36, 'data');
    view.setUint32(40, samples.length * 2, true);

    new Uint8Array(buffer, 44).set(floatTo16BitPCM(samples));
    return new Blob([buffer], { type: 'audio/wav' });
}

// 录音 Hook：采集 PCM、降采样到 16kHz、编码成 WAV，停止时通过 onStop(wavBlob) 回调
export function useWavRecorder({ onStop }) {
    const [status, setStatus] = useState('idle'); // idle | recording | error
    const onStopRef = useRef(onStop);
    onStopRef.current = onStop;

    const audioContextRef = useRef(null);
    const streamRef = useRef(null);
    const sourceRef = useRef(null);
    const processorRef = useRef(null);
    const chunksRef = useRef([]);
    const sampleRateRef = useRef(TARGET_SAMPLE_RATE);

    const startRecording = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            const audioContext = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
            if (audioContext.state === 'suspended') await audioContext.resume();
            sampleRateRef.current = audioContext.sampleRate; // 设备可能不支持 16k，记录实际采样率

            const source = audioContext.createMediaStreamSource(stream);
            // ScriptProcessorNode 已弃用，但兼容性好；学习项目够用
            const processor = audioContext.createScriptProcessor(4096, 1, 1);

            chunksRef.current = [];
            processor.onaudioprocess = (e) => {
                const input = e.inputBuffer.getChannelData(0);
                chunksRef.current.push(new Float32Array(input));
            };
            source.connect(processor);
            processor.connect(audioContext.destination);

            audioContextRef.current = audioContext;
            streamRef.current = stream;
            sourceRef.current = source;
            processorRef.current = processor;
            setStatus('recording');
        } catch (err) {
            console.error('无法访问麦克风', err);
            setStatus('error');
        }
    }, []);

    const stopRecording = useCallback(() => {
        const audioContext = audioContextRef.current;
        const stream = streamRef.current;
        const source = sourceRef.current;
        const processor = processorRef.current;
        if (!audioContext || !processor) return;

        try { processor.disconnect(); } catch (e) { /* ignore */ }
        try { source.disconnect(); } catch (e) { /* ignore */ }
        stream?.getTracks().forEach((t) => t.stop());
        audioContext.close();

        // 合并所有 PCM 块
        let total = 0;
        for (const chunk of chunksRef.current) total += chunk.length;
        const merged = new Float32Array(total);
        let offset = 0;
        for (const chunk of chunksRef.current) {
            merged.set(chunk, offset);
            offset += chunk.length;
        }

        const resampled = resample(merged, sampleRateRef.current, TARGET_SAMPLE_RATE);
        const wavBlob = encodeWav(resampled, TARGET_SAMPLE_RATE);

        setStatus('idle');
        onStopRef.current(wavBlob);
    }, []);

    return { status, startRecording, stopRecording };
}
