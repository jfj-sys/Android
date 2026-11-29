import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import apiClient from '../api/axios';

const Q_TYPES = [
    { key: 'single-choice', label: '单选题' },
    { key: 'multiple-choice', label: '多选题' },
    { key: 'fill-blank', label: '填空题' },
    { key: 'short-answer', label: '简答题' },
];
const DIFFICULTIES = ['基础', '中等', '困难'];

function QuizPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [kp, setKp] = useState(null);
    const [question, setQuestion] = useState(null);
    const [qType, setQType] = useState('single-choice');
    const [difficulty, setDifficulty] = useState(null);
    const [selected, setSelected] = useState([]);
    const [blankAnswers, setBlankAnswers] = useState([]);
    const [studentAnswer, setStudentAnswer] = useState('');
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [grading, setGrading] = useState(false);

    useEffect(() => {
        apiClient.get(`/knowledge-points/${id}`).then(r => setKp(r.data)).catch(console.error);
    }, [id]);

    const resetQuestion = () => {
        setQuestion(null); setResult(null); setSelected([]); setBlankAnswers([]); setStudentAnswer('');
    };

    const selectType = (t) => {
        if (t === qType) return;
        setQType(t); resetQuestion();
    };

    const selectDifficulty = (d) => {
        if (!kp) return;
        setDifficulty(d);
        setLoading(true); resetQuestion();
        apiClient.post('/ai/generate-question', {
            knowledgePointContent: kp.content, difficulty: d, type: qType
        }).then(r => {
            setQuestion(r.data);
            if (r.data.type === 'multiple-choice') setSelected([]);
            if (r.data.type === 'fill-blank' && Array.isArray(r.data.answer)) setBlankAnswers(new Array(r.data.answer.length).fill(''));
        }).catch(e => console.error(e)).finally(() => setLoading(false));
    };

    const toggleOption = (key) => {
        setSelected(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    };

    const checkSingleChoice = () => {
        const correct = selected.length === 1 && selected[0] === question.answer;
        setResult({ isCorrect: correct, explanation: question.explanation });
        if (!correct) markReview();
    };

    const checkMultipleChoice = () => {
        const ans = [...selected].sort().join(',');
        const correct = [...(question.answer || [])].sort().join(',');
        const isCorrect = ans === correct && selected.length > 0;
        setResult({ isCorrect, explanation: question.explanation });
        if (!isCorrect) markReview();
    };

    const checkFillBlank = () => {
        const userAns = blankAnswers.map(s => (s || '').trim().toLowerCase());
        const correctAns = (question.answer || []).map(s => (s || '').trim().toLowerCase());
        const allRight = userAns.length === correctAns.length && userAns.every((a, i) => a === correctAns[i]);
        setResult({ isCorrect: allRight, explanation: question.explanation });
        if (!allRight) markReview();
    };

    const markReview = () => {
        try { apiClient.put(`/knowledge-points/${id}`, { reviewList: true }); } catch {}
    };

    const submitEssay = async (e) => {
        e.preventDefault();
        if (!studentAnswer.trim()) { alert('请填写答案'); return; }
        setGrading(true);
        try {
            const r = await apiClient.post('/ai/grade-answer', {
                question: question.question,
                answerKeyPoints: question.answer_key_points,
                studentAnswer
            });
            setResult(r.data);
            if (r.data.isCorrect === false) markReview();
        } catch (err) { alert('AI评分失败'); } finally { setGrading(false); }
    };

    const fillBlankInputs = (() => {
        if (!question || question.type !== 'fill-blank') return null;
        const parts = question.question.split('____');
        const n = (question.answer || []).length;
        let blankIdx = 0;
        const elements = [];
        for (let i = 0; i < parts.length; i++) {
            elements.push(<span key={`t${i}`}>{parts[i]}</span>);
            if (blankIdx < n) {
                elements.push(
                    <input
                        key={`b${blankIdx}`}
                        type="text"
                        className="fill-blank-input"
                        value={blankAnswers[blankIdx] || ''}
                        onChange={(e) => {
                            const next = [...blankAnswers]; next[blankIdx] = e.target.value;
                            setBlankAnswers(next);
                        }}
                        placeholder={`空${blankIdx + 1}`}
                    />
                );
                blankIdx++;
            }
        }
        return elements;
    })();

    if (!kp) return <div className="empty-state"><div className="empty-icon">📝</div><p>加载中...</p></div>;

    return (
        <div>
            <div className="breadcrumb"><Link to="/">主页</Link> <span>/ 测试：{kp.title}</span></div>
            <div className="paper-panel">
                <h2 className="panel-title">📝 AI 出题测验</h2>
                <p className="page-subtitle">针对 <strong>{kp.title}</strong> 练习一下吧！</p>

                <div className="quiz-control-row">
                    <div className="quiz-control-label">题型</div>
                    {Q_TYPES.map(t => (
                        <button key={t.key} className={`btn-chip ${qType === t.key ? 'active' : ''}`} onClick={() => selectType(t.key)}>{t.label}</button>
                    ))}
                </div>
                <div className="quiz-control-row">
                    <div className="quiz-control-label">难度</div>
                    {DIFFICULTIES.map(d => (
                        <button key={d} className={`btn-chip ${difficulty === d ? 'active' : ''}`} onClick={() => selectDifficulty(d)}>{d}</button>
                    ))}
                </div>
            </div>

            {!difficulty && (
                <div className="paper-panel quiz-empty-hint" style={{ marginTop: 20 }}>
                    <div className="quiz-empty-icon">🎯</div>
                    <div className="quiz-empty-text">选择上面的题型和难度开始出题吧</div>
                </div>
            )}

            {loading && <div className="paper-panel" style={{ marginTop: 20 }}><div className="loading-strip">🤖 AI 正在出题中...</div></div>}
            {grading && <div className="paper-panel" style={{ marginTop: 20 }}><div className="loading-strip">🤖 AI 正在批改中...</div></div>}

            {question && !loading && !result && (
                <div className="paper-panel" style={{ marginTop: 20 }}>
                    <div className="quiz-q">
                        <span className="quiz-q-type-tag">
                            {Q_TYPES.find(t => t.key === question.type)?.label || question.type}
                        </span>
                        {question.question}
                    </div>

                    {question.type === 'single-choice' && (
                        <div className="quiz-options">
                            {Object.entries(question.options || {}).map(([k, v]) => (
                                <label key={k} className={`quiz-option ${selected.includes(k) ? 'selected' : ''}`}>
                                    <input type="radio" name="qopt" value={k} checked={selected.includes(k)} onChange={() => setSelected([k])} />
                                    <span className="quiz-opt-key">{k}.</span>
                                    <span>{v}</span>
                                </label>
                            ))}
                        </div>
                    )}

                    {question.type === 'multiple-choice' && (
                        <div className="quiz-options">
                            <div className="quiz-multi-hint">（多选 · 至少选两个）</div>
                            {Object.entries(question.options || {}).map(([k, v]) => (
                                <label key={k} className={`quiz-option multi ${selected.includes(k) ? 'selected' : ''}`}>
                                    <input type="checkbox" checked={selected.includes(k)} onChange={() => toggleOption(k)} />
                                    <span className="quiz-opt-key">{k}.</span>
                                    <span>{v}</span>
                                </label>
                            ))}
                        </div>
                    )}

                    {question.type === 'fill-blank' && (
                        <div className="quiz-blank-wrap">{fillBlankInputs}</div>
                    )}

                    {question.type === 'short-answer' && (
                        <form onSubmit={submitEssay}>
                            <textarea className="paper-textarea" value={studentAnswer} onChange={(e) => setStudentAnswer(e.target.value)} rows={6} placeholder="请输入你的回答..." />
                            <div className="form-actions"><button type="submit" className="btn-primary" disabled={grading}>提交答案</button></div>
                        </form>
                    )}

                    {question.type !== 'short-answer' && (
                        <div className="form-actions">
                            {question.type === 'single-choice' && (
                                <button className="btn-primary" onClick={checkSingleChoice} disabled={selected.length === 0}>提交答案</button>
                            )}
                            {question.type === 'multiple-choice' && (
                                <button className="btn-primary" onClick={checkMultipleChoice} disabled={selected.length === 0}>提交答案</button>
                            )}
                            {question.type === 'fill-blank' && (
                                <button className="btn-primary" onClick={checkFillBlank} disabled={blankAnswers.some(a => !a || !a.trim())}>提交答案</button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {result && (
                <div className={`paper-panel ${result.isCorrect ? 'color-mint' : 'color-coral'}`} style={{ marginTop: 20 }}>
                    <h3 className="panel-title" style={{ fontSize: '1.1rem' }}>
                        {result.isCorrect ? '🎉 回答正确！' : '💔 回答错误'}
                    </h3>

                    {question.type === 'single-choice' && (
                        <p className="quiz-result-answer">正确答案：<strong>{question.answer}</strong></p>
                    )}
                    {question.type === 'multiple-choice' && (
                        <p className="quiz-result-answer">正确答案：<strong>{(question.answer || []).join('、')}</strong></p>
                    )}
                    {question.type === 'fill-blank' && (
                        <div className="quiz-result-answer">
                            <p><strong>正确答案：</strong></p>
                            <ol className="quiz-blank-answer-list">
                                {(question.answer || []).map((a, i) => (
                                    <li key={i}>第 {i + 1} 空：<strong>{a}</strong>{blankAnswers[i]?.trim() && blankAnswers[i].trim().toLowerCase() !== a.trim().toLowerCase() && <span className="quiz-blank-your">(你填的：{blankAnswers[i]})</span>}</li>
                                ))}
                            </ol>
                        </div>
                    )}

                    <p className="quiz-result-explanation"><strong>解释：</strong>{result.explanation}</p>
                    {question.type === 'short-answer' && question.answer_key_points && (
                        <div className="quiz-result-points">
                            <strong>答案要点：</strong>
                            <ul>{question.answer_key_points.map((p, i) => <li key={i}>{p}</li>)}</ul>
                        </div>
                    )}

                    {!result.isCorrect && <p style={{ color: 'var(--danger)', marginTop: 8, fontSize: 13 }}>⚠️ 已加入复习列表</p>}
                    <div className="form-actions">
                        <button className="btn-ghost" onClick={() => navigate('/')}>返回主页</button>
                        <button className="btn-primary" onClick={() => selectDifficulty(question.difficulty)}>再来一题</button>
                    </div>
                </div>
            )}
        </div>
    );
}
export default QuizPage;
