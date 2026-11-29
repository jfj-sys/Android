// services/vectorStoreService.js
// 注意：langchain v1.x 中 RecursiveCharacterTextSplitter 已迁移到 @langchain/textsplitters，
// 旧写法 require("langchain/text_splitter") 会直接报 ERR_PACKAGE_PATH_NOT_EXPORTED。
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");
// 用纯 JS 的 MemoryVectorStore 替代课程里的 HNSWLib：
// hnswlib-node 是原生 C++ 模块，Windows 上没装编译工具时 npm install 会失败。
const { MemoryVectorStore } = require("@langchain/classic/vectorstores/memory");
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const VECTOR_STORE_PATH = path.join(__dirname, '../vector_store');
const STORE_FILE = path.join(VECTOR_STORE_PATH, 'memory_store.json');

// 自定义 Embeddings 类：直接调千帆 v2 的 /v2/embeddings 端点（OpenAI 兼容），
// 用现有 v2 API Key（bce-v3/ALTAK-...）做 Bearer，和 chat 接口（/v2/chat/completions）是同一套凭证。
// 不再用 LangChain 的 BaiduQianfanEmbeddings —— 它走旧版 v1 的 AK/SK OAuth 鉴权，新版千帆已不推荐。
class QianfanV2Embeddings {
    constructor({ apiKey, model = 'embedding-v1', batchSize = 16 } = {}) {
        this.apiKey = apiKey;
        this.model = model;
        this.batchSize = batchSize;
    }

    // LangChain Embeddings 接口要求实现的两个方法
    async embedDocuments(texts) {
        const batches = [];
        for (let i = 0; i < texts.length; i += this.batchSize) {
            batches.push(texts.slice(i, i + this.batchSize));
        }
        const out = [];
        for (const batch of batches) {
            out.push(...(await this._embed(batch)));
        }
        return out;
    }

    async embedQuery(text) {
        return (await this._embed([text]))[0];
    }

    async _embed(texts) {
        const resp = await axios.post(
            'https://qianfan.baidubce.com/v2/embeddings',
            { model: this.model, input: texts },
            {
                headers: {
                    Authorization: `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json',
                },
            }
        );
        // OpenAI 兼容响应：data = [{ object, embedding, index }]，按 index 排序保证顺序
        const data = resp.data.data || [];
        data.sort((a, b) => a.index - b.index);
        return data.map((d) => d.embedding);
    }
}

// .env 里的 QIANFAN_SECRET_KEY 实际存的是 v2 应用 API Key（bce-v3/ALTAK-...），chat 接口也在用它。
const embeddings = new QianfanV2Embeddings({
    apiKey: process.env.QIANFAN_SECRET_KEY,
    model: 'embedding-v1',
});

// 文本分割器
const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,  // 每个文本块的最大长度
    chunkOverlap: 50, // 块之间的重叠长度，保证语义连续性
});

// 从本地 JSON 文件加载已保存的向量数据；不存在或损坏则返回空数组
function loadMemoryVectors() {
    if (fs.existsSync(STORE_FILE)) {
        try {
            const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
            return Array.isArray(data?.memoryVectors) ? data.memoryVectors : [];
        } catch (e) {
            console.error('[vectorStoreService] 读取本地向量文件失败，将重新创建：', e.message);
        }
    }
    return [];
}

/**
 * 将单个知识点的内容添加到向量数据库中
 * @param {object} knowledgePoint - 包含 _id 和 content 的知识点对象
 */
exports.addKnowledgePointToStore = async (knowledgePoint) => {
    if (!process.env.QIANFAN_SECRET_KEY) {
        console.warn('[vectorStoreService] 未检测到 QIANFAN_SECRET_KEY（v2 API Key），跳过向量索引。');
        return;
    }
    try {
        console.log(`正在为知识点 ${knowledgePoint._id} 创建向量...`);

        // 1. 分割文本
        const docs = await textSplitter.createDocuments(
            [knowledgePoint.content], // 接收一个字符串数组
            [{ knowledgePointId: knowledgePoint._id.toString() }] // 为每个文档块添加元数据
        );

        console.log(`知识点被分割成 ${docs.length} 个文本块。`);

        // 2. 检查向量数据库是否存在，如果存在则加载并添加，否则新建
        let vectorStore;
        const existingVectors = loadMemoryVectors();
        if (existingVectors.length > 0) {
            vectorStore = new MemoryVectorStore(embeddings);
            vectorStore.memoryVectors = existingVectors;
            await vectorStore.addDocuments(docs);
            console.log('向已存在的向量库中添加了新文档。');
        } else {
            console.log('未找到向量库，正在创建新的...');
            vectorStore = await MemoryVectorStore.fromDocuments(docs, embeddings);
        }

        // 3. 保存向量数据库到本地 JSON 文件
        fs.mkdirSync(VECTOR_STORE_PATH, { recursive: true });
        fs.writeFileSync(STORE_FILE, JSON.stringify({ memoryVectors: vectorStore.memoryVectors }));
        console.log(`知识点 ${knowledgePoint._id} 的向量已成功保存到 ${STORE_FILE}。`);

    } catch (error) {
        console.error('添加到向量库失败:', error);
    }
};

/**
 * 从向量数据库中检索与问题最相关的文档片段
 * @param {string} query - 用户的问题
 * @param {number} k - 返回的相关文档数量，默认 4
 * @returns {Promise<Document[]>} - 相关文档片段数组（含 pageContent 与 metadata）
 */
exports.queryVectorStore = async (query, k = 4) => {
    // 1. 加载已保存的向量数据
    const existingVectors = loadMemoryVectors();
    if (existingVectors.length === 0) {
        console.warn('[vectorStoreService] 向量库为空，无法检索。请先创建知识点。');
        return [];
    }

    // 2. 用已保存的向量重建 MemoryVectorStore 实例
    // （similaritySearch 内部会先调用 embedQuery 把问题转成向量，再与每个文档向量算相似度）
    const vectorStore = new MemoryVectorStore(embeddings);
    vectorStore.memoryVectors = existingVectors;

    // 3. 检索最相关的 k 个文档片段
    const docs = await vectorStore.similaritySearch(query, k);
    console.log(`为问题 "${query}" 检索到 ${docs.length} 个相关文档。`);
    return docs;
};
