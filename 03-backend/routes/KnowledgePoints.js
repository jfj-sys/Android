// routes/knowledgePoints.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth'); // 引入认证中间件
const KnowledgePoint = require('../models/KnowledgePoints');
const sanitizeHtml = require('sanitize-html');
const { addKnowledgePointToStore } = require('../services/vectorStoreService');


// 入库前清洗内容：删除 script/style 及其内容、删除 img 等 HTML 标签，只保留纯文本/Markdown
function sanitizeContent(input) {
    if (typeof input !== 'string') return input;

    // 先保护围栏代码块（```...```），避免其中的箭头（如 mermaid 的 -->）或代码被转义/误删
    const codeBlocks = [];
    const withPlaceholders = input.replace(/```[\s\S]*?```/g, (block) => {
        const i = codeBlocks.length;
        codeBlocks.push(block);
        return `__CODE_BLOCK_${i}__`;
    });

    let cleaned = sanitizeHtml(withPlaceholders, {
        allowedTags: [],              // 不允许任何 HTML 标签
        allowedAttributes: {},        // 不允许任何属性
        disallowedTagsMode: 'discard', // 删除不允许的标签，保留其文本内容
        // script/style 默认在 nonTextTags 中，内容会被整体删除
    });

    // 还原代码块
    cleaned = cleaned.replace(/__CODE_BLOCK_(\d+)__/g, (match, i) => codeBlocks[parseInt(i, 10)]);

    return cleaned;
}

// @route   POST /api/knowledge-points
// @desc    创建一个新的知识点
// @access  Private (需要登录)
router.post('/', auth, async (req, res) => {
    try {
        const { title, content, folder } = req.body;
        const newKp = new KnowledgePoint({
            title: sanitizeContent(title),
            content: sanitizeContent(content),
            folder: folder || null,
            user: req.user.id
        });

        const kp = await newKp.save();
        addKnowledgePointToStore(kp);
        res.json(kp);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET /api/knowledge-points
// @desc    获取当前用户的所有知识点
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        const { folder } = req.query;
        const query = { user: req.user.id };
        if (folder === 'null') {
            query.folder = null;
        } else if (folder) {
            query.folder = folder;
        }
        const kps = await KnowledgePoint.find(query).sort({ createdAt: -1 });
        res.json(kps);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET /api/knowledge-points/:id
// @desc    获取单个知识点详情
// @access  Private
router.get('/:id', auth, async (req, res) => {
    try {
        const kp = await KnowledgePoint.findById(req.params.id);
        if (!kp) return res.status(404).json({ msg: 'Knowledge point not found' });

        // 确保是该用户自己的知识点
        if (kp.user.toString() !== req.user.id) {
            return res.status(401).json({ msg: 'Not authorized' });
        }

        res.json(kp);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});


// @route   PUT /api/knowledge-points/:id
// @desc    更新一个知识点
// @access  Private
router.put('/:id', auth, async (req, res) => {
    try {
        const oldKp = await KnowledgePoint.findById(req.params.id);
        if (!oldKp) return res.status(404).json({ msg: 'Knowledge point not found' });
        // 确保是该用户自己的知识点
        if (oldKp.user.toString() !== req.user.id) {
            return res.status(401).json({ msg: 'Not authorized' });
        }
        const { title, content, status, reviewList, folder } = req.body;

        const newTitle = sanitizeContent(title);
        const newContent = sanitizeContent(content);

        const updateData = { title: newTitle, content: newContent, status, reviewList };
        if (folder !== undefined) updateData.folder = folder || null;

        const updatedKp = await KnowledgePoint.findByIdAndUpdate(
            req.params.id,
            { $set: updateData },
            { returnDocument: 'after' }
        );

        // 内容真正变化时才重新索引（oldKp 是更新前的对象）
        if (updatedKp.content !== oldKp.content) {
            addKnowledgePointToStore(updatedKp);
        }

        res.json(updatedKp);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   DELETE /api/knowledge-points/:id
// @desc    删除一个知识点
// @access  Private
router.delete('/:id', auth, async (req, res) => {
    try {
        let kp = await KnowledgePoint.findById(req.params.id);
        if (!kp) return res.status(404).json({ msg: 'Knowledge point not found' });
        if (kp.user.toString() !== req.user.id) {
            return res.status(401).json({ msg: 'Not authorized' });
        }
        await KnowledgePoint.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Knowledge point removed' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;