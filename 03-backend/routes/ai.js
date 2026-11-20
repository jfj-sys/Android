// routes/ai.js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { generateQuestion, gradeAnswer } = require('../controllers/baiduAiController');

// @route   POST /api/ai/generate-question
// @desc    根据知识点生成题目（单选/简答）
// @access  Private
router.post('/generate-question', auth, generateQuestion);

// @route   POST /api/ai/grade-answer
// @desc    对简答题答案进行AI评分
// @access  Private
router.post('/grade-answer', auth, gradeAnswer);

module.exports = router;
