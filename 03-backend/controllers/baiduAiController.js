// controllers/baiduAiController.js
const AipSpeechClient = require("baidu-aip-sdk").speech;

// 从环境变量中获取凭证
const APP_ID = process.env.BAIDU_APP_ID;
const API_KEY = process.env.BAIDU_API_KEY;
const SECRET_KEY = process.env.BAIDU_SECRET_KEY;
const axios = require('axios');
const { queryVectorStore } = require('../services/vectorStoreService');
const KnowledgePoint = require('../models/KnowledgePoints');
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

// 公共函数：调用千帆 v2 接口并提取 JSON（解析失败时自动重试一次）
async function askQianfan(prompt, retries = 1) {
    const url = 'https://qianfan.baidubce.com/v2/chat/completions';
    for (let attempt = 0; attempt <= retries; attempt++) {
        const response = await axios.post(url, {
            model: 'ernie-5.5-flash-preview',
            messages: [{ role: 'user', content: prompt }]
        }, {
            headers: {
                Authorization: `Bearer ${process.env.QIANFAN_SECRET_KEY}`,
                'Content-Type': 'application/json'
            }
        });
        const raw = response.data.choices[0].message.content;
        const data = extractJson(raw);
        if (data) return data;
        console.error(`LLM 返回内容解析失败（第 ${attempt + 1} 次），原始内容：\n`, raw);
    }
    return null;
}

// 公共函数：调用千帆 v2 chat 接口，返回纯文本回答（不解析 JSON）
async function chatQianfan(prompt) {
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
    return response.data.choices[0].message.content;
}

// 简单延时
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
        你是一个严格的出题专家。你只能基于下面提供的【用户知识点内容】出题，**严禁**使用知识点以外的任何信息。
        生成一道单项选择题，题干和所有选项必须**100% 来自**知识点内容，不能编造知识点中没有提到的概念。

        【用户知识点内容】:
        """
        ${content}
        """

        【指定难度】: ${difficulty} (可选值为: 基础, 中等, 困难)

        请严格按照以下JSON格式返回题目，不要包含任何额外的解释或文字，确保所有字段都存在。
        {
          "type": "single-choice",
          "difficulty": "${difficulty}",
          "question": "这里是紧扣知识点的题干",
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
        你是一个严格的出题专家。你只能基于下面提供的【用户知识点内容】出题，**严禁**使用知识点以外的任何信息。
        生成一道简答题，题干必须紧扣知识点，答案要点必须**全部来自**知识点内容，不能有知识点中没提到的内容。

        【用户知识点内容】:
        """
        ${content}
        """

        【指定难度】: ${difficulty} (可选值为: 基础, 中等, 困难)

        请严格按照以下JSON格式返回题目，不要包含任何额外的解释或文字，确保所有字段都存在。
        {
          "type": "short-answer",
          "difficulty": "${difficulty}",
          "question": "这里是紧扣知识点的题干",
          "answer_key_points": [
            "答案要点1",
            "答案要点2",
            "答案要点3"
          ]
        }
    `;
}

function buildMultipleChoicePrompt(content, difficulty) {
    return `
        你是一个严格的出题专家。你只能基于下面提供的【用户知识点内容】出题，**严禁**使用知识点以外的任何信息。
        生成一道多项选择题（至少有两个正确选项），题干和所有选项必须**100% 来自**知识点内容，正确选项的依据必须在知识点里明确写到。

        【用户知识点内容】:
        """
        ${content}
        """

        【指定难度】: ${difficulty} (可选值为: 基础, 中等, 困难)

        请严格按照以下JSON格式返回题目，不要包含任何额外的解释或文字，确保所有字段都存在。
        {
          "type": "multiple-choice",
          "difficulty": "${difficulty}",
          "question": "这里是紧扣知识点的题干",
          "options": {
            "A": "选项A的内容",
            "B": "选项B的内容",
            "C": "选项C的内容",
            "D": "选项D的内容",
            "E": "选项E的内容"
          },
          "answer": ["A", "C"],
          "explanation": "这里是对正确答案的简短解释"
        }
    `;
}

function buildFillBlankPrompt(content, difficulty) {
    return `
        你是一个严格的出题专家。你只能基于下面提供的【用户知识点内容】出题，**严禁**使用知识点以外的任何信息。
        生成一道填空题，填空的答案必须是知识点中**明确提到**的概念、术语或数值。
        题干中需要填入答案的位置请用 ____ (四个下划线) 代替，可以有多个空。

        【用户知识点内容】:
        """
        ${content}
        """

        【指定难度】: ${difficulty} (可选值为: 基础, 中等, 困难)

        请严格按照以下JSON格式返回题目，不要包含任何额外的解释或文字，确保所有字段都存在。
        {
          "type": "fill-blank",
          "difficulty": "${difficulty}",
          "question": "这里是紧扣知识点的题干，包含 ____ 填空处",
          "answer": ["空1的答案", "空2的答案"],
          "explanation": "这里是对正确答案的简短解释"
        }
    `;
}

const QUESTION_PROMPTS = {
    'single-choice': buildSingleChoicePrompt,
    'multiple-choice': buildMultipleChoicePrompt,
    'short-answer': buildShortAnswerPrompt,
    'fill-blank': buildFillBlankPrompt,
};

exports.generateQuestion = async (req, res) => {
    // 从请求体中获取知识点内容、难度和题型（默认单选）
    const { knowledgePointContent, difficulty, type = 'single-choice' } = req.body;

    if (!knowledgePointContent || !difficulty) {
        return res.status(400).json({ msg: 'Knowledge point content and difficulty are required.' });
    }

    console.log(`[DEBUG] generateQuestion: type=${type}, difficulty=${difficulty}, contentLen=${knowledgePointContent?.length}, contentPreview=${knowledgePointContent?.substring(0, 80)}`);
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

// 检索相关文档并构建 MCP 结构化 Prompt（流式与非流式共用）
// 返回 { sources, prompt }；向量库为空时 prompt 为 null
async function buildRagPrompt(question) {
    const relevantDocs = await queryVectorStore(question, 4);
    if (relevantDocs.length === 0) {
        return { sources: [], prompt: null };
    }

    // 引用来源：只返回命中知识点的标题（去重），不返回整段内容，前端展示为“原笔记”链接
    const ids = [...new Set(
        relevantDocs.map((doc) => doc.metadata?.knowledgePointId).filter(Boolean)
    )];
    let sources = [];
    try {
        const kps = await KnowledgePoint.find({ _id: { $in: ids } }).select('title');
        sources = kps.map((kp) => ({ _id: kp._id.toString(), title: kp.title }));
    } catch (e) {
        console.error('查询知识点标题失败:', e.message);
        sources = ids.map((id) => ({ _id: id, title: null }));
    }

    // 格式化文档片段，拼成上下文
    const context = relevantDocs
        .map((doc, i) => `--- 文档 ${i + 1} ---\n${doc.pageContent}`)
        .join('\n\n');

    // 遵循大模型上下文协议 (MCP) 的 Prompt 模板：
    // 通过类似 XML 的标签，明确告诉模型各部分内容的角色，减少歧义、避免幻觉。
    const prompt =
        `<role>你是一个知识库问答机器人。</role>\n` +
        `<instruction>请根据下面提供的<context>信息来回答用户的<question>。如果上下文中没有相关信息，就明确说你不知道，不要编造答案。请让回答简洁明了。</instruction>\n\n` +
        `<context>\n${context}\n</context>\n\n` +
        `<question>\n${question}\n</question>\n\n` +
        `<answer>你的回答是：</answer>`;

    return { sources, prompt };
}

// RAG 问答（非流式）：检索知识库 → 构建 Prompt → 生成回答
exports.answerWithRAG = async (req, res) => {
    const { question } = req.body;
    if (!question) {
        return res.status(400).json({ msg: 'Question is required.' });
    }

    try {
        const { sources, prompt } = await buildRagPrompt(question);
        if (!prompt) {
            return res.json({ answer: '知识库中暂时没有相关内容，我无法回答这个问题。', sources });
        }

        const answer = await chatQianfan(prompt);
        res.json({ answer, sources });
    } catch (error) {
        console.error('RAG Chain execution error:', error.response ? error.response.data : error.message);
        res.status(500).send('Error answering question with RAG.');
    }
};

// RAG 问答（流式）：通过 SSE 先返回引用来源，再逐 token 返回回答
exports.answerWithRAGStream = async (req, res) => {
    const { question } = req.body;
    if (!question) {
        return res.status(400).json({ msg: 'Question is required.' });
    }

    // 设置 SSE (Server-Sent Events) 响应头
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // 防止反向代理缓冲
    res.flushHeaders();

    const sendEvent = (event, data) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
        const { sources, prompt } = await buildRagPrompt(question);

        // 1. 先发送引用来源
        sendEvent('sources', sources);

        // 2. 向量库为空时，直接发一条固定回复并结束
        if (!prompt) {
            sendEvent('delta', '知识库中暂时没有相关内容，我无法回答这个问题。');
            sendEvent('done', {});
            return res.end();
        }

        // 3. 流式调用千帆 v2 chat 接口
        const url = 'https://qianfan.baidubce.com/v2/chat/completions';
        const upstream = await axios.post(url, {
            model: 'ernie-5.5-flash-preview',
            messages: [{ role: 'user', content: prompt }],
            stream: true,
        }, {
            headers: {
                Authorization: `Bearer ${process.env.QIANFAN_SECRET_KEY}`,
                'Content-Type': 'application/json',
            },
            responseType: 'stream',
        });

        // 4. 解析上游 SSE，只收集 content（跳过 reasoning_content 等字段）
        //    千帆这个模型的 content 粒度较粗（往往一大段一起返回），
        //    所以下面收集完整答案后，再逐字推送给前端，实现豆包那种打字机效果。
        let pendingText = '';
        let upstreamEnded = false;
        let upstreamError = null;

        let buffer = '';
        upstream.data.on('data', (chunk) => {
            buffer += chunk.toString('utf8');
            const lines = buffer.split('\n');
            buffer = lines.pop() || ''; // 保留最后一行不完整数据
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) continue;
                const payload = trimmed.slice(5).trim();
                if (payload === '[DONE]') continue;
                let json;
                try { json = JSON.parse(payload); } catch { continue; }
                const delta = json.choices?.[0]?.delta?.content;
                if (typeof delta === 'string' && delta.length > 0) {
                    pendingText += delta;
                }
            }
        });

        upstream.data.on('end', () => { upstreamEnded = true; });
        upstream.data.on('error', (err) => {
            upstreamError = err;
            console.error('千帆流式响应错误:', err.message);
        });

        // 5. 逐字推送（按 Unicode 码点拆分，避免拆坏 emoji 等字符）
        while (true) {
            if (pendingText.length > 0) {
                const chars = [...pendingText];
                sendEvent('delta', chars[0]);
                pendingText = chars.slice(1).join('');
                await sleep(20); // 每个字间隔约 20ms，接近豆包的语速
            } else if (upstreamEnded || upstreamError) {
                break;
            } else {
                await sleep(10); // 上游还没产生内容，短暂等待
            }
        }

        if (upstreamError) {
            sendEvent('error', '生成回答时出错，请稍后重试。');
        }
        sendEvent('done', {});
        res.end();
    } catch (error) {
        console.error('RAG Stream execution error:', error.response ? error.response.data : error.message);
        sendEvent('error', '生成回答时出错，请稍后重试。');
        res.end();
    }
};



