// routes/ai.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const ChatSession = require('../models/ChatSession');
const { generateQuestion, gradeAnswer, answerWithRAG, answerWithRAGStream } = require('../controllers/baiduAiController');

// @route   POST /api/ai/generate-question
// @desc    根据知识点生成题目（单选/简答）
// @access  Private
router.post('/generate-question', auth, generateQuestion);

// @route   POST /api/ai/grade-answer
// @desc    对简答题答案进行AI评分
// @access  Private
router.post('/grade-answer', auth, gradeAnswer);

// @route   POST /api/ai/rag-qa
// @desc    基于私有知识库的 RAG 问答（非流式）
// @access  Private
router.post('/rag-qa', auth, answerWithRAG);

// @route   POST /api/ai/rag-qa-stream
// @desc    基于私有知识库的 RAG 问答（流式 SSE）
// @access  Private
router.post('/rag-qa-stream', auth, answerWithRAGStream);

// ============ 会话管理 ============

// @route   GET /api/ai/sessions
// @desc    获取当前用户的所有会话列表
// @access  Private
router.get('/sessions', auth, async (req, res) => {
    try {
        const sessions = await ChatSession.find({ user: req.user.id })
            .sort({ updatedAt: -1 })
            .select('_id title createdAt updatedAt');
        res.json(sessions);
    } catch (err) {
        res.status(500).json({ msg: '获取会话列表失败' });
    }
});

// @route   POST /api/ai/sessions
// @desc    创建新会话
// @access  Private
router.post('/sessions', auth, async (req, res) => {
    try {
        const session = new ChatSession({
            user: req.user.id,
            title: req.body.title || '新对话',
            messages: req.body.messages || []
        });
        await session.save();
        res.status(201).json(session);
    } catch (err) {
                console.error('CREATE SESSION ERROR:', err);
        res.status(500).json({ msg: '创建会话失败', detail: err.message });
    }
});

// @route   GET /api/ai/sessions/:id
// @desc    获取单个会话详情（含所有消息）
// @access  Private
router.get('/sessions/:id', auth, async (req, res) => {
    try {
        const session = await ChatSession.findOne({ _id: req.params.id, user: req.user.id });
        if (!session) return res.status(404).json({ msg: '会话不存在' });
        res.json(session);
    } catch (err) {
        res.status(500).json({ msg: '获取会话详情失败' });
    }
});

// @route   PUT /api/ai/sessions/:id
// @desc    更新会话（标题 / 追加消息）
// @access  Private
router.put('/sessions/:id', auth, async (req, res) => {
    try {
        const session = await ChatSession.findOne({ _id: req.params.id, user: req.user.id });
        if (!session) return res.status(404).json({ msg: '会话不存在' });

        if (req.body.title !== undefined) session.title = req.body.title;
        if (req.body.messages && Array.isArray(req.body.messages)) session.messages = req.body.messages;

        session.updatedAt = Date.now();
        await session.save();
        res.json(session);
    } catch (err) {
        res.status(500).json({ msg: '更新会话失败' });
    }
});

// @route   DELETE /api/ai/sessions/:id
// @desc    删除会话
// @access  Private
router.delete('/sessions/:id', auth, async (req, res) => {
    try {
        const session = await ChatSession.findOne({ _id: req.params.id, user: req.user.id });
        if (!session) return res.status(404).json({ msg: '会话不存在' });
        await session.deleteOne();
        res.json({ msg: '已删除' });
    } catch (err) {
        res.status(500).json({ msg: '删除会话失败' });
    }
});

// @route   POST /api/ai/sessions/:id/messages
// @desc    追加一条或多条消息到会话
// @access  Private
router.post('/sessions/:id/messages', auth, async (req, res) => {
    try {
        const session = await ChatSession.findOne({ _id: req.params.id, user: req.user.id });
        if (!session) return res.status(404).json({ msg: '会话不存在' });

        const newMsgs = Array.isArray(req.body.messages) ? req.body.messages : [req.body];
        for (const m of newMsgs) {
            session.messages.push({
                role: m.role,
                content: m.content,
                sources: m.sources || [],
                createdAt: m.createdAt || new Date()
            });
        }

        if (!session.title || session.title === '新对话') {
            const firstUserMsg = newMsgs.find(m => m.role === 'user');
            if (firstUserMsg) {
                session.title = firstUserMsg.content.slice(0, 30) + (firstUserMsg.content.length > 30 ? '...' : '');
            }
        }

        session.updatedAt = Date.now();
        await session.save();
        res.json(session);
    } catch (err) {
        res.status(500).json({ msg: '保存消息失败' });
    }
});

module.exports = router;

