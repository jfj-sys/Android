// src/pages/DashboardPage.jsx
import { useState, useEffect, useRef } from 'react';
import apiClient from '../api/axios';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import mermaid from 'mermaid';

mermaid.initialize({ startOnLoad: false });

// Mermaid 流程图组件：Hooks 只能写在顶层组件里，不能写在 ReactMarkdown 的 code 渲染函数里
function MermaidBlock({ chart }) {
    const [svg, setSvg] = useState('');
    const id = useRef(`mermaid-${Math.random().toString(36).slice(2)}`).current;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { svg: svgCode } = await mermaid.render(id, chart);
                if (!cancelled) setSvg(svgCode);
            } catch (err) {
                console.error('Mermaid 渲染失败:', err);
                if (!cancelled) setSvg('<pre>流程图渲染失败</pre>');
            }
        })();
        return () => { cancelled = true; };
    }, [id, chart]);

    if (!svg) return <div>流程图加载中...</div>;
    return <div dangerouslySetInnerHTML={{ __html: svg }} />;
}

function DashboardPage() {
    const [knowledgePoints, setKnowledgePoints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchKnowledgePoints = async () => {
            try {
                setLoading(true);
                const response = await apiClient.get('/knowledge-points');
                setKnowledgePoints(response.data);
            } catch (err) {
                setError('获取知识点失败');
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchKnowledgePoints();
    }, []);

    const handleDelete = async (id) => {
        if (window.confirm('你确定要删除这个知识点吗？')) {
            try {
                await apiClient.delete(`/knowledge-points/${id}`);
                setKnowledgePoints(knowledgePoints.filter(kp => kp._id !== id));
            } catch (error) {
                console.error('删除失败', error);
            }
        }
    };

    if (loading) return <p>加载中...</p>;
    if (error) return <p style={{ color: 'red' }}>{error}</p>;

    return (
        <div>
            <h1>我的知识点</h1>
            <Link to="/kp/new">
                <button>+ 新建知识点</button>
            </Link>

            <div style={{ marginTop: '20px' }}>
                {knowledgePoints.length === 0 ? (
                    <p>你还没有任何知识点，快去创建一个吧！</p>
                ) : (
                    <ul>
                        {knowledgePoints.map((kp) => (
                            <li key={kp._id}>
                                <h2>{kp.title}</h2>
                                <Link to={`/kp/edit/${kp._id}`}>
                                    <button>编辑</button>
                                </Link>
                                <button onClick={() => handleDelete(kp._id)} style={{ marginLeft: '10px', background: 'red' }}>删除</button>
                                <Link to={`/feynman/${kp._id}`}>开始复述</Link>
                                <Link to={`/quiz/${kp._id}`}>开始测试</Link>

                                <div className="markdown-content" style={{ background: '#f9f9f9', padding: '10px', borderRadius: '5px' }}>
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm, remarkMath]}
                                        rehypePlugins={[rehypeKatex]}
                                        components={{
                                            code({ inline, className, children, ...props }) {
                                                const match = /language-(\w+)/.exec(className || '');
                                                if (!inline && match && match[1] === 'mermaid') {
                                                    return <MermaidBlock chart={String(children).replace(/\n$/, '')} />;
                                                }
                                                return <code className={className} {...props}>{children}</code>;
                                            },
                                        }}
                                    >
                                        {kp.content}
                                    </ReactMarkdown>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
export default DashboardPage;
