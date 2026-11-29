// src/components/MarkdownView.jsx
// 统一的 Markdown 渲染组件：支持 GFM、LaTeX 公式（KaTeX）、Mermaid 流程图
import { useState, useRef, useEffect } from 'react';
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

function MarkdownView({ content }) {
    return (
        <div className="markdown-content">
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
                {content}
            </ReactMarkdown>
        </div>
    );
}

export default MarkdownView;
