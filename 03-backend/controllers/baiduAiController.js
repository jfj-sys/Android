// controllers/baiduAiController.js
const AipSpeechClient = require("baidu-aip-sdk").speech;

// 从环境变量中获取凭证
const APP_ID = process.env.BAIDU_APP_ID;
const API_KEY = process.env.BAIDU_API_KEY;
const SECRET_KEY = process.env.BAIDU_SECRET_KEY;
const axios = require('axios');
// 新建一个AipSpeechClient对象
const client = new AipSpeechClient(APP_ID, API_KEY, SECRET_KEY);

exports.transcribeAudio = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ msg: 'No audio file uploaded.' });
    }

    // req.file.buffer 包含了音频文件的二进制数据
    const audioBuffer = req.file.buffer;

    try {
        // 调用语音识别短语音版
        // 'wav' 是文件格式, 16000 是采样率, dev_pid: 1537 是普通话模型
        const result = await client.recognize(audioBuffer, 'wav', 16000, {
            dev_pid: 1537,
        });

        console.log('Baidu ASR Result:', result);

        // 检查返回结果
        if (result.err_no === 0) {
            // 成功
            res.json({ result: result.result[0] });
        } else {
            // 失败：把百度返回的具体错误信息透传给前端，方便定位
            res.status(500).json({
                msg: `百度识别失败: ${result.err_msg || '未知错误'} (err_no: ${result.err_no})`,
            });
        }

    } catch (error) {
        console.error('Error calling Baidu ASR API:', error);
        res.status(500).send('Server error during transcription.');
    }
};

// 从 LLM 返回内容中提取 JSON 对象（兼容 markdown 代码块包裹、前后多余文字）
function extractJson(text) {
    if (typeof text !== 'string') return null;
    let t = text.trim();

    // 去掉 markdown 代码块包裹：```json ... ``` 或 ``` ... ```
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');

    try {
        return JSON.parse(t);
    } catch (e) {
        // 直接解析失败时，提取第一个 { 到最后一个 } 之间的内容
        const start = t.indexOf('{');
        const end = t.lastIndexOf('}');
        if (start !== -1 && end > start) {
            try {
                return JSON.parse(t.slice(start, end + 1));
            } catch (e2) {
                return null;
            }
        }
        return null;
    }
}

// 公共函数：调用千帆 v2 接口并提取 JSON
async function askQianfan(prompt) {
    const url = 'https://qianfan.baidubce.com/v2/chat/completions';
    const response = await axios.post(url, {
        model: 'ernie-5.5-flash-preview',
        messages: [{ role: 'user', content: prompt }]
    }, {
        headers: {
            Authorization: `Bearer ${process.env.QIANFAN_SECRET_KEY}`,
            'Content-Type': 'application/json'
        }
    });
    return extractJson(response.data.choices[0].message.content);
}

// AI润色与评价的核心函数
exports.evaluateFeynmanAttempt = async (req, res) => {
    const { originalContent, transcribedText } = req.body;

    if (!originalContent || !transcribedText) {
        return res.status(400).json({ msg: 'Original content and transcribed text are required.' });
    }

    try {
        // --- 精心设计的Prompt ---
        const prompt = `
        你是一个严格而友善的计算机科学学习教练。你的任务是评估学生对一个知识点的复述，并给出反馈。

        【原始知识点】:
        \`\`\`
        ${originalContent}
        \`\`\`

        【学生的口头复述文本】:
        \`\`\`
        ${transcribedText}
        \`\`\`

        请你完成以下三项任务:
        1.  **文本润色**: 将学生的复述文本润色成一段通顺、专业、书面化的文字。修正明显的语法错误和口语化表达，但保持其核心观点不变。
        2.  **综合评价**: 基于原始知识点，对学生的复述进行评价。指出其优点和可以改进的地方。
        3.  **评分**: 综合考虑准确性、完整性、逻辑性和流畅性，给出一个0到100的整数分数。

        请严格按照以下JSON格式返回你的结果，不要包含任何额外的解释或文字。
        {
          "polishedText": "这里是润色后的文本",
          "evaluation": "这里是你的综合评价",
          "strengths": ["优点1", "优点2"],
          "weaknesses": ["可以改进的地方1", "可以改进的地方2"],
          "score": 85
        }
        `;

        // 调用公共函数请求 LLM 并解析 JSON
        const llmResult = await askQianfan(prompt);
        if (!llmResult) {
            console.error('LLM did not return valid JSON:', response.data.choices[0].message.content);
            return res.status(500).json({ msg: 'AI返回格式错误，请稍后重试' });
        }
        res.json(llmResult);

    } catch (error) {
        console.error('Error calling LLM API:', error.response ? error.response.data : error.message);
        res.status(500).send('Server error during AI evaluation.');
    }
};

// --- 出题 Prompt 模板（按题型区分） ---
function buildSingleChoicePrompt(content, difficulty) {
    return `
        你是一个专业的计算机科学出题专家。请根据以下提供的知识点内容和指定的难度，生成一个相关的单项选择题。

        【知识点内容】:
        """
        ${content}
        """

        【指定难度】: ${difficulty} (可选值为: 基础, 中等, 困难)

        请严格按照以下JSON格式返回题目，不要包含任何额外的解释或文字，确保所有字段都存在。
        {
          "type": "single-choice",
          "difficulty": "${difficulty}",
          "question": "这里是题干",
          "options": {
            "A": "选项A的内容",
            "B": "选项B的内容",
            "C": "选项C的内容",
            "D": "选项D的内容"
          },
          "answer": "C",
          "explanation": "这里是对正确答案的简短解释"
        }
    `;
}

function buildShortAnswerPrompt(content, difficulty) {
    return `
        你是一个专业的计算机科学出题专家。请根据以下提供的知识点内容和指定的难度，生成一个相关的简答题。

        【知识点内容】:
        """
        ${content}
        """

        【指定难度】: ${difficulty} (可选值为: 基础, 中等, 困难)

        请严格按照以下JSON格式返回题目，不要包含任何额外的解释或文字，确保所有字段都存在。
        {
          "type": "short-answer",
          "difficulty": "${difficulty}",
          "question": "这里是题干",
          "answer_key_points": [
            "答案要点1",
            "答案要点2",
            "答案要点3"
          ]
        }
    `;
}

const QUESTION_PROMPTS = {
    'single-choice': buildSingleChoicePrompt,
    'short-answer': buildShortAnswerPrompt,
};

exports.generateQuestion = async (req, res) => {
    // 从请求体中获取知识点内容、难度和题型（默认单选）
    const { knowledgePointContent, difficulty, type = 'single-choice' } = req.body;

    if (!knowledgePointContent || !difficulty) {
        return res.status(400).json({ msg: 'Knowledge point content and difficulty are required.' });
    }

    const buildPrompt = QUESTION_PROMPTS[type];
    if (!buildPrompt) {
        return res.status(400).json({ msg: `不支持的题型: ${type}` });
    }

    try {
        const prompt = buildPrompt(knowledgePointContent, difficulty);
        const questionData = await askQianfan(prompt);
        if (!questionData) {
            console.error('LLM did not return valid JSON for question generation');
            return res.status(500).json({ msg: 'AI返回格式错误，请稍后重试' });
        }
        res.json(questionData);
    } catch (error) {
        console.error('Error calling LLM API for question generation:', error.response ? error.response.data : error.message);
        res.status(500).send('Server error during question generation.');
    }
};

// AI评分：判断学生简答题答案是否正确
exports.gradeAnswer = async (req, res) => {
    const { question, answerKeyPoints, studentAnswer } = req.body;

    if (!question || !answerKeyPoints || !studentAnswer) {
        return res.status(400).json({ msg: 'question, answerKeyPoints and studentAnswer are required.' });
    }

    try {
        // 将答案要点数组格式化为编号列表，便于模型理解
        const pointsStr = Array.isArray(answerKeyPoints)
            ? answerKeyPoints.map((p, i) => `${i + 1}. ${p}`).join('\n')
            : String(answerKeyPoints);

        const prompt = `
        你是一个客观的计算机科学阅卷老师。请根据以下题目、答案要点和学生的回答，判断学生的回答是否正确，并给出解释。

        【题目】:
        ${question}

        【答案要点】:
        ${pointsStr}

        【学生的回答】:
        ${studentAnswer}

        请严格按照以下JSON格式返回你的评判结果，不要包含任何额外的解释或文字。
        {
          "isCorrect": true,
          "explanation": "这里是你的评判理由，比如：回答基本正确，覆盖了主要区别。或：回答混淆了State和Props的概念。"
        }
        `;

        const gradeResult = await askQianfan(prompt);
        if (!gradeResult) {
            console.error('LLM did not return valid JSON for answer grading');
            return res.status(500).json({ msg: 'AI返回格式错误，请稍后重试' });
        }
        res.json(gradeResult);
    } catch (error) {
        console.error('Error calling LLM API for answer grading:', error.response ? error.response.data : error.message);
        res.status(500).send('Server error during answer grading.');
    }
};

