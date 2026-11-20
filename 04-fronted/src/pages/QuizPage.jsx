// src/pages/QuizPage.jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../api/axios';

function QuizPage() {
    const { id } = useParams(); // 知识点ID
    const navigate = useNavigate();

    const [knowledgePoint, setKnowledgePoint] = useState(null);
    const [question, setQuestion] = useState(null);
    const [questionType, setQuestionType] = useState('single-choice'); // 题型：单选/简答
    const [selectedOption, setSelectedOption] = useState(''); // 单选：所选选项
    const [studentAnswer, setStudentAnswer] = useState(''); // 简答：学生答案
    const [result, setResult] = useState(null); // { isCorrect, explanation }
    const [isLoading, setIsLoading] = useState(true);
    const [isGrading, setIsGrading] = useState(false);

    // 1. 加载知识点内容
    useEffect(() => {
        const fetchKp = async () => {
            try {
                const response = await apiClient.get(`/knowledge-points/${id}`);
                setKnowledgePoint(response.data);
            } catch (error) {
                console.error(error);
            }
        };
        fetchKp();
    }, [id]);

    // 切换题型：清空当前题目和结果
    const selectType = (type) => {
        if (type === questionType) return;
        setQuestionType(type);
        setQuestion(null);
        setResult(null);
        setSelectedOption('');
        setStudentAnswer('');
    };

    // 2. 获取题目（按当前题型）
    const fetchQuestion = async (difficulty) => {
        if (!knowledgePoint) return;
        setIsLoading(true);
        setQuestion(null);
        setResult(null);
        setSelectedOption('');
        setStudentAnswer('');
        try {
            const response = await apiClient.post('/ai/generate-question', {
                knowledgePointContent: knowledgePoint.content,
                difficulty: difficulty,
                type: questionType,
            });
            setQuestion(response.data);
        } catch (error) {
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    // 3. 提交答案
    const handleSubmit = async (e) => {
        e.preventDefault();

        if (question.type === 'single-choice') {
            // 单选：前端直接比较
            if (!selectedOption) {
                alert('请选择一个答案！');
                return;
            }
            const isCorrect = selectedOption === question.answer;
            setResult({ isCorrect, explanation: question.explanation });
            if (!isCorrect) updateReviewStatus(true);
        } else {
            // 简答：调用 AI 评分接口
            if (!studentAnswer.trim()) {
                alert('请先填写你的答案！');
                return;
            }
            setIsGrading(true);
            try {
                const response = await apiClient.post('/ai/grade-answer', {
                    question: question.question,
                    answerKeyPoints: question.answer_key_points,
                    studentAnswer: studentAnswer,
                });
                setResult(response.data);
                if (response.data.isCorrect === false) updateReviewStatus(true);
            } catch (error) {
                console.error('AI评分失败', error);
                alert('AI评分失败，请重试');
            } finally {
                setIsGrading(false);
            }
        }
    };

    const updateReviewStatus = async (needsReview) => {
        try {
            await apiClient.put(`/knowledge-points/${id}`, { reviewList: needsReview });
        } catch (error) {
            console.error('更新复习状态失败', error);
        }
    };

    if (!knowledgePoint) return <p>加载知识点信息...</p>;

    return (
        <div>
            <h1>知识点测评: {knowledgePoint.title}</h1>

            <div>
                <p>选择题型:</p>
                <button onClick={() => selectType('single-choice')} disabled={questionType === 'single-choice'}>
                    单选题
                </button>
                <button onClick={() => selectType('short-answer')} disabled={questionType === 'short-answer'}>
                    简答题
                </button>
            </div>

            <div>
                <p>选择难度:</p>
                <button onClick={() => fetchQuestion('基础')}>基础</button>
                <button onClick={() => fetchQuestion('中等')}>中等</button>
                <button onClick={() => fetchQuestion('困难')}>困难</button>
            </div>
            <hr />

            {isLoading && <p>AI正在出题中...</p>}
            {isGrading && <p>AI正在批改答案...</p>}

            {question && !result && (
                <form onSubmit={handleSubmit}>
                    <h3>{question.question}</h3>

                    {question.type === 'single-choice' ? (
                        <div>
                            {Object.entries(question.options || {}).map(([key, value]) => (
                                <div key={key}>
                                    <input
                                        type="radio"
                                        id={key}
                                        name="option"
                                        value={key}
                                        checked={selectedOption === key}
                                        onChange={(e) => setSelectedOption(e.target.value)}
                                    />
                                    <label htmlFor={key}>{value}</label>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div>
                            <textarea
                                value={studentAnswer}
                                onChange={(e) => setStudentAnswer(e.target.value)}
                                rows={6}
                                style={{ width: '100%', maxWidth: '600px' }}
                                placeholder="请输入你的回答..."
                            />
                        </div>
                    )}

                    <button type="submit">提交答案</button>
                </form>
            )}

            {result && (
                <div>
                    <h2>测评结果</h2>
                    <p style={{ color: result.isCorrect ? 'green' : 'red', fontWeight: 'bold' }}>
                        {result.isCorrect ? '回答正确！' : '回答错误！'}
                    </p>

                    {question.type === 'single-choice' && (
                        <p><strong>正确答案是: {question.answer}</strong></p>
                    )}

                    <p><strong>解释:</strong> {result.explanation}</p>

                    {question.type === 'short-answer' && question.answer_key_points && (
                        <div>
                            <p><strong>答案要点:</strong></p>
                            <ul>
                                {question.answer_key_points.map((p, i) => <li key={i}>{p}</li>)}
                            </ul>
                        </div>
                    )}

                    {!result.isCorrect && <p style={{ color: 'orange' }}>该知识点已加入你的复习列表。</p>}
                    <button onClick={() => fetchQuestion(question.difficulty)}>再来一题</button>
                    <button onClick={() => navigate('/')}>返回主页</button>
                </div>
            )}
        </div>
    );
}
export default QuizPage;
