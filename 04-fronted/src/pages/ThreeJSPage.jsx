import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { forceSimulation, forceManyBody, forceCenter, forceLink } from 'd3-force-3d';
import apiClient from '../api/axios';

function nodeColor(status, reviewList) {
    if (status === 'mastered') return 0x52c41a;
    if (reviewList) return 0xfa8c16;
    return 0x5b8ff9;
}

function ThreeJSPage() {
    const mountRef = useRef(null);
    const [graphData, setGraphData] = useState({ nodes: [], links: [] });
    const [status, setStatus] = useState('loading');
    const [tooltip, setTooltip] = useState({ visible: false, x: 0, y: 0, title: '', createdAt: '', kpId: '' });
    const [selectedNode, setSelectedNode] = useState(null);
    const mouseClientRef = useRef({ x: 0, y: 0 });
    const navigate = useNavigate();

    useEffect(() => {
        apiClient.get('/graph/knowledge-map')
            .then(response => {
                setGraphData(response.data);
                setStatus(response.data.nodes.length ? 'ready' : 'empty');
            })
            .catch(error => {
                console.error(error);
                setStatus('error');
            });
    }, []);

    useEffect(() => {
        if (graphData.nodes.length === 0) return;

        const currentMount = mountRef.current;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0d1b2a);

        const camera = new THREE.PerspectiveCamera(
            75,
            currentMount.clientWidth / currentMount.clientHeight,
            0.1,
            1000
        );
        camera.position.set(0, 0, 12);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(currentMount.clientWidth, currentMount.clientHeight, true);
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.cursor = 'grab';
        currentMount.appendChild(renderer.domElement);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enablePan = true;
        controls.enableZoom = true;
        controls.enableRotate = true;

        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);
        const pointLight = new THREE.PointLight(0xffffff, 1.2);
        pointLight.position.set(8, 8, 8);
        scene.add(pointLight);
        const pointLight2 = new THREE.PointLight(0x5b8ff9, 0.8);
        pointLight2.position.set(-8, -4, 6);
        scene.add(pointLight2);

        const starFieldGeometry = new THREE.BufferGeometry();
        const starCount = 500;
        const starPositions = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
            starPositions[i * 3] = (Math.random() - 0.5) * 80;
            starPositions[i * 3 + 1] = (Math.random() - 0.5) * 80;
            starPositions[i * 3 + 2] = (Math.random() - 0.5) * 80;
        }
        starFieldGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
        const starField = new THREE.Points(
            starFieldGeometry,
            new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.7 })
        );
        scene.add(starField);

        const sphereGeometry = new THREE.SphereGeometry(0.35, 32, 32);
        const haloGeometry = new THREE.SphereGeometry(0.55, 32, 32);

        const forceNodes = graphData.nodes.map(node => ({
            id: node.id,
            name: node.name,
            status: node.status,
            reviewList: node.reviewList,
            createdAt: node.createdAt,
            x: (Math.random() - 0.5) * 10,
            y: (Math.random() - 0.5) * 10,
            z: (Math.random() - 0.5) * 10,
        }));

        const forceLinks = graphData.links.map(link => ({
            source: link.source,
            target: link.target,
        }));

        const simulation = forceSimulation(forceNodes, 3)
            .force('charge', forceManyBody().strength(-15))
            .force('center', forceCenter(0, 0, 0))
            .force('link', forceLink(forceLinks).id(d => d.id).distance(3).strength(0.6))
            .alpha(1)
            .alphaDecay(0.02);

        const nodeObjects = new Map();
        const originalColors = new Map();

        forceNodes.forEach(node => {
            const color = nodeColor(node.status, node.reviewList);
            const material = new THREE.MeshStandardMaterial({
                color,
                metalness: 0.3,
                roughness: 0.4,
            });
            const sphere = new THREE.Mesh(sphereGeometry, material);

            const haloMaterial = new THREE.MeshBasicMaterial({
                color,
                transparent: true,
                opacity: 0.15,
                side: THREE.BackSide,
            });
            const halo = new THREE.Mesh(haloGeometry, haloMaterial);
            sphere.add(halo);

            sphere.position.set(node.x, node.y, node.z);

            sphere.userData = {
                id: node.id,
                label: node.name,
                createdAt: node.createdAt,
                status: node.status,
                reviewList: node.reviewList,
                isNode: true,
            };
            originalColors.set(sphere, color);
            scene.add(sphere);
            nodeObjects.set(node.id, sphere);
        });

        const lineMaterial = new THREE.LineBasicMaterial({
            color: 0x888888,
            transparent: true,
            opacity: 0.35,
        });
        const lineHighlightMaterial = new THREE.LineBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.9,
        });

        const edges = [];
        const edgeLineData = [];
        forceLinks.forEach(link => {
            const sourceNode = nodeObjects.get(typeof link.source === 'object' ? link.source.id : link.source);
            const targetNode = nodeObjects.get(typeof link.target === 'object' ? link.target.id : link.target);
            if (sourceNode && targetNode) {
                const positions = new Float32Array(2 * 3);
                positions[0] = sourceNode.position.x;
                positions[1] = sourceNode.position.y;
                positions[2] = sourceNode.position.z;
                positions[3] = targetNode.position.x;
                positions[4] = targetNode.position.y;
                positions[5] = targetNode.position.z;

                const lineGeometry = new THREE.BufferGeometry();
                lineGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
                const line = new THREE.Line(lineGeometry, lineMaterial);
                line.userData = {
                    sourceId: typeof link.source === 'object' ? link.source.id : link.source,
                    targetId: typeof link.target === 'object' ? link.target.id : link.target,
                    isEdge: true,
                };
                scene.add(line);
                edges.push(line);
                edgeLineData.push({ source: link.source, target: link.target, line });
            }
        });

        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        let hoveredNode = null;
        const adjacentEdges = [];
        const adjacentNodes = [];

        const onMouseMove = (event) => {
            if (event.target !== renderer.domElement) return;
            const rect = currentMount.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            mouseClientRef.current = { x: event.clientX, y: event.clientY };
        };
        currentMount.addEventListener('mousemove', onMouseMove);

        let mouseDownPos = null;
        const onMouseDown = (event) => {
            if (event.target !== renderer.domElement) return;
            mouseDownPos = { x: event.clientX, y: event.clientY };
        };
        const onClick = (event) => {
            if (event.target !== renderer.domElement) return;
            if (!mouseDownPos) return;
            const dx = event.clientX - mouseDownPos.x;
            const dy = event.clientY - mouseDownPos.y;
            if (Math.sqrt(dx * dx + dy * dy) > 5) return;
            mouseDownPos = null;

            const rect = currentMount.getBoundingClientRect();
            const clickMouse = new THREE.Vector2(
                ((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1
            );
            raycaster.setFromCamera(clickMouse, camera);
            const hits = raycaster.intersectObjects(scene.children, false);
            for (const hit of hits) {
                if (hit.object.userData.isNode) {
                    const ud = hit.object.userData;
                    const dateStr = ud.createdAt
                        ? new Date(ud.createdAt).toLocaleString('zh-CN', {
                            year: 'numeric', month: '2-digit', day: '2-digit',
                            hour: '2-digit', minute: '2-digit',
                        })
                        : '未知';
                    setSelectedNode({
                        id: ud.id,
                        title: ud.label,
                        createdAt: dateStr,
                        status: ud.status,
                    });
                    return;
                }
            }
            setSelectedNode(null);
        };
        currentMount.addEventListener('mousedown', onMouseDown);
        currentMount.addEventListener('click', onClick);

        const animate = () => {
            requestAnimationFrame(animate);

            try {
                simulation.tick();

                forceNodes.forEach(node => {
                    const sphere = nodeObjects.get(node.id);
                    if (sphere) {
                        sphere.position.set(node.x, node.y, node.z);
                    }
                });

                edgeLineData.forEach(({ source, target, line }) => {
                    const src = typeof source === 'object' ? source : forceNodes.find(n => n.id === source);
                    const tgt = typeof target === 'object' ? target : forceNodes.find(n => n.id === target);
                    if (src && tgt) {
                        const pos = line.geometry.attributes.position.array;
                        pos[0] = src.x; pos[1] = src.y; pos[2] = src.z;
                        pos[3] = tgt.x; pos[4] = tgt.y; pos[5] = tgt.z;
                        line.geometry.attributes.position.needsUpdate = true;
                    }
                });

                raycaster.setFromCamera(mouse, camera);
                const intersects = raycaster.intersectObjects(scene.children, false);

                let newHovered = null;
                for (const hit of intersects) {
                    if (hit.object.userData.isNode) {
                        newHovered = hit.object;
                        break;
                    }
                }

                if (newHovered !== hoveredNode) {
                    if (hoveredNode) {
                        const origColor = originalColors.get(hoveredNode);
                        hoveredNode.material.emissive.setHex(0x000000);
                        hoveredNode.material.color.setHex(origColor);
                    }
                    adjacentEdges.forEach(line => {
                        line.material = lineMaterial;
                    });
                    adjacentNodes.forEach(n => {
                        const origColor = originalColors.get(n);
                        n.material.emissive.setHex(0x000000);
                        n.scale.set(1, 1, 1);
                    });
                    adjacentEdges.length = 0;
                    adjacentNodes.length = 0;

                    hoveredNode = newHovered;

                    if (hoveredNode) {
                        hoveredNode.material.emissive.setHex(0xffffff);
                        hoveredNode.material.emissiveIntensity = 0.4;

                        edges.forEach(line => {
                            if (
                                line.userData.sourceId === hoveredNode.userData.id ||
                                line.userData.targetId === hoveredNode.userData.id
                            ) {
                                line.material = lineHighlightMaterial;
                                adjacentEdges.push(line);

                                const neighborId =
                                    line.userData.sourceId === hoveredNode.userData.id
                                        ? line.userData.targetId
                                        : line.userData.sourceId;
                                const neighbor = nodeObjects.get(neighborId);
                                if (neighbor && neighbor !== hoveredNode) {
                                    neighbor.material.emissive.setHex(0xffffff);
                                    neighbor.material.emissiveIntensity = 0.3;
                                    neighbor.scale.set(1.2, 1.2, 1.2);
                                    adjacentNodes.push(neighbor);
                                }
                            }
                        });

                        const ud = hoveredNode.userData;
                        const dateStr = ud.createdAt
                            ? new Date(ud.createdAt).toLocaleString('zh-CN', {
                                year: 'numeric', month: '2-digit', day: '2-digit',
                                hour: '2-digit', minute: '2-digit',
                            })
                            : '未知';
                        const mountRect = currentMount.getBoundingClientRect();
                        const clientPos = mouseClientRef.current;
                        setTooltip({
                            visible: true,
                            x: clientPos.x - mountRect.left + 16,
                            y: clientPos.y - mountRect.top + 16,
                            title: ud.label,
                            createdAt: dateStr,
                            kpId: ud.id,
                        });
                    } else {
                        setTooltip(prev => ({ ...prev, visible: false }));
                    }
                }

                if (simulation.alpha() > 0.001) {
                    starField.rotation.y += 0.0005;
                }
            } catch (err) {
                console.error('[ThreeJS animate error]', err);
            }

            controls.update();
            renderer.render(scene, camera);
        };

        animate();

        const handleResize = () => {
            camera.aspect = currentMount.clientWidth / currentMount.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
        };
        window.addEventListener('resize', handleResize);

        return () => {
            simulation.stop();
            window.removeEventListener('resize', handleResize);
            currentMount.removeEventListener('mousemove', onMouseMove);
            currentMount.removeEventListener('mousedown', onMouseDown);
            currentMount.removeEventListener('click', onClick);
            controls.dispose();
            renderer.dispose();
            sphereGeometry.dispose();
            haloGeometry.dispose();
            starFieldGeometry.dispose();
            nodeObjects.forEach(sphere => {
                sphere.geometry.dispose();
                sphere.material.dispose();
            });
            edges.forEach(line => {
                line.geometry.dispose();
                line.material.dispose();
            });
            if (currentMount.contains(renderer.domElement)) {
                currentMount.removeChild(renderer.domElement);
            }
            scene.clear();
        };
    }, [graphData, navigate]);

    const statusLabel = { mastered: '已掌握', reviewing: '复习中', learning: '学习中' };

    return (
        <div>
            <h1>🌌 3D 知识宇宙（力导向布局）</h1>
            <p>知识点化作星球，在斥力与引力之间自动凝聚成星系。</p>
            <p style={{ fontSize: '13px', color: '#666' }}>
                图例：<span style={{ color: '#52c41a' }}>● 已掌握</span>{' '}
                <span style={{ color: '#fa8c16' }}>● 复习中</span>{' '}
                <span style={{ color: '#5b8ff9' }}>● 其他</span>
            </p>
            <p style={{ fontSize: '12px', color: '#888' }}>
                🖱️ 左键拖拽：旋转视角 · 滚轮：缩放 · 右键拖拽：平移 · 悬停星球：显示信息 · 点击星球：查看详情
            </p>
            {status === 'loading' && <p>正在构建 3D 知识宇宙...</p>}
            {status === 'empty' && <p>暂无知识点，请先创建知识点。</p>}
            {status === 'error' && <p style={{ color: 'red' }}>获取图谱数据失败，请稍后重试。</p>}
            <div
                ref={mountRef}
                style={{
                    position: 'relative',
                    width: '100%',
                    height: '70vh',
                    border: '1px solid #ddd',
                    borderRadius: '8px',
                }}
            >
                {tooltip.visible && (
                    <div
                        style={{
                            position: 'absolute',
                            left: tooltip.x,
                            top: tooltip.y,
                            pointerEvents: 'none',
                            background: 'rgba(13, 27, 42, 0.92)',
                            border: '1px solid rgba(91, 143, 249, 0.5)',
                            borderRadius: '8px',
                            padding: '10px 14px',
                            color: '#fff',
                            fontSize: '13px',
                            whiteSpace: 'nowrap',
                            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                            zIndex: 100,
                        }}
                    >
                        <div style={{ fontWeight: 600, marginBottom: '4px', color: '#7eb8ff' }}>
                            🪐 {tooltip.title}
                        </div>
                        <div style={{ color: '#aaa', fontSize: '12px' }}>
                            📅 创建于 {tooltip.createdAt}
                        </div>
                        <div style={{ color: '#00ffff', fontSize: '11px', marginTop: '6px' }}>
                            点击查看详情 →
                        </div>
                    </div>
                )}

                {selectedNode && (
                    <div
                        style={{
                            position: 'absolute',
                            top: 20,
                            right: 20,
                            width: 260,
                            background: 'rgba(13, 27, 42, 0.95)',
                            border: '1px solid rgba(91, 143, 249, 0.5)',
                            borderRadius: '10px',
                            padding: '16px 18px',
                            color: '#fff',
                            boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
                            zIndex: 200,
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ margin: 0, color: '#7eb8ff', fontSize: 16 }}>🪐 星球详情</h3>
                            <button
                                onClick={() => setSelectedNode(null)}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#aaa',
                                    cursor: 'pointer',
                                    fontSize: 18,
                                    lineHeight: 1,
                                }}
                            >
                                ✕
                            </button>
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{selectedNode.title}</div>
                        <div style={{ fontSize: 12, color: '#aaa', marginBottom: 4 }}>📅 创建于 {selectedNode.createdAt}</div>
                        <div style={{ fontSize: 12, color: '#aaa', marginBottom: 14 }}>
                            🏷️ 状态：{statusLabel[selectedNode.status] || selectedNode.status || '未知'}
                        </div>
                        <button
                            onClick={() => navigate(`/kp/${selectedNode.id}`, { state: { from: '3d' } })}
                            style={{
                                width: '100%',
                                padding: '8px 0',
                                background: 'linear-gradient(90deg, #5b8ff9, #4a7de0)',
                                border: 'none',
                                borderRadius: '6px',
                                color: '#fff',
                                fontWeight: 600,
                                cursor: 'pointer',
                                fontSize: 13,
                            }}
                        >
                            📖 进入笔记详情 →
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default ThreeJSPage;