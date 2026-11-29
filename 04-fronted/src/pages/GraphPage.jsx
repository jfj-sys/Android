// src/pages/GraphPage.jsx
// 知识图谱页面：用 echarts 力导向图展示知识点之间的引用关系。
// 说明：不用文档里的 echarts-for-react（其 peerDeps 声明旧版 React，会和 React 18 冲突），
// 直接封装 echarts 实例，同样能实现 hover/拖拽/缩放/点击跳转。
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as echarts from 'echarts';
import apiClient from '../api/axios';

// 节点颜色：已掌握=绿，复习中=橙，其他=蓝
function nodeColor(node) {
    if (node.status === 'mastered') return '#52c41a';
    if (node.reviewList) return '#fa8c16';
    return '#5B8FF9';
}

function GraphPage() {
    const chartRef = useRef(null);
    const chartInstanceRef = useRef(null);
    const [status, setStatus] = useState('loading'); // loading | ready | empty | error
    const navigate = useNavigate();

    // 挂载时初始化 echarts 实例 + 点击事件 + resize 监听（仅执行一次）
    useEffect(() => {
        if (!chartRef.current) return;
        const chart = echarts.init(chartRef.current);
        chartInstanceRef.current = chart;

        chart.on('click', (params) => {
            if (params.dataType === 'node' && params.data?.id) {
                navigate(`/kp/${params.data.id}`, { state: { from: 'graph' } });
            }
        });

        const onResize = () => chart.resize();
        window.addEventListener('resize', onResize);

        return () => {
            window.removeEventListener('resize', onResize);
            chart.dispose();
            chartInstanceRef.current = null;
        };
    }, [navigate]);

    // 拉取图谱数据并 setOption
    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await apiClient.get('/graph/knowledge-map');
                const { nodes, links } = response.data;

                if (!nodes.length) {
                    setStatus('empty');
                    return;
                }

                const coloredNodes = nodes.map((n) => ({
                    ...n,
                    itemStyle: { color: nodeColor(n) },
                }));

                chartInstanceRef.current?.setOption({
                    tooltip: {
                        formatter: (p) => {
                            if (p.dataType !== 'node') return '';
                            const date = p.data.createdAt
                                ? new Date(p.data.createdAt).toLocaleString('zh-CN', {
                                    year: 'numeric',
                                    month: '2-digit',
                                    day: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                })
                                : '未知';
                            return `<b>${p.data.name}</b><br/><span style="color:#888;font-size:12px;">📅 创建于 ${date}</span>`;
                        },
                    },
                    series: [{
                        type: 'graph',
                        layout: 'force',
                        data: coloredNodes,
                        links,
                        roam: true,       // 缩放/平移漫游
                        draggable: true,  // 拖拽节点
                        label: { show: true, position: 'right', formatter: '{b}' },
                        force: { repulsion: 120, edgeLength: 80 },
                        emphasis: { focus: 'adjacency' }, // 悬停高亮相邻节点和边
                        lineStyle: { color: 'source', curveness: 0.2 },
                    }],
                }, true);

                setStatus('ready');
            } catch (err) {
                console.error('获取图谱数据失败', err);
                setStatus('error');
            }
        };
        fetchData();
    }, []);

    return (
        <div>
            <h1>知识图谱</h1>
            <p>展示知识点之间的引用关系。拖拽节点、缩放画布，点击节点查看详情。</p>
            <p style={{ fontSize: '13px', color: '#666' }}>
                图例：<span style={{ color: '#52c41a' }}>● 已掌握</span>{' '}
                <span style={{ color: '#fa8c16' }}>● 复习中</span>{' '}
                <span style={{ color: '#5B8FF9' }}>● 其他</span>
            </p>
            {status === 'loading' && <p>正在生成知识图谱...</p>}
            {status === 'empty' && <p>暂无知识点，请先创建知识点。</p>}
            {status === 'error' && <p style={{ color: 'red' }}>获取图谱数据失败，请稍后重试。</p>}
            <div ref={chartRef} style={{ height: '600px', width: '100%' }} />
        </div>
    );
}

export default GraphPage;