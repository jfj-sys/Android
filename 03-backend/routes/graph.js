// routes/graph.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const KnowledgePoint = require('../models/KnowledgePoints');

// @route   GET /api/graph/knowledge-map
// @desc    获取知识图谱数据（节点 + 边）
// @access  Private
router.get('/knowledge-map', auth, async (req, res) => {
    try {
        const kps = await KnowledgePoint.find({ user: req.user.id });
        if (kps.length === 0) {
            return res.json({ nodes: [], links: [] });
        }

        // 节点：一个知识点 = 一个节点
        const nodes = kps.map((kp) => ({
            id: kp._id.toString(),
            name: kp.title,
            createdAt: kp.createdAt,              // 创建时间，用于 Tooltip 显示
            symbolSize: 20 + Math.min(kp.content.length / 50, 30),
            status: kp.status || 'not_started',   // 用于前端按状态着色
            reviewList: Boolean(kp.reviewList),    // 复习标记，用于前端着色
        }));

        // 边：若 A 的内容里提到了 B 的标题，则建立 A -> B 的引用边
        const idByTitle = new Map(kps.map((kp) => [kp.title, kp._id.toString()]));
        const links = [];
        for (const kp of kps) {
            for (const [title, targetId] of idByTitle) {
                if (kp.title === title) continue;       // 跳过自己
                if (title.length < 3) continue;          // 过短标题（如纯数字测试数据）易误匹配，跳过
                if (kp.content.includes(title)) {
                    links.push({ source: kp._id.toString(), target: targetId });
                }
            }
        }

        res.json({ nodes, links });
    } catch (error) {
        console.error('Error generating knowledge graph:', error);
        res.status(500).send('Server Error');
    }
});

module.exports = router;