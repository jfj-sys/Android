// models/ChatSession.js
const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    role: { type: String, enum: ['user', 'bot'], required: true },
    content: { type: String, required: true },
    sources: [{
        _id: { type: mongoose.Schema.Types.ObjectId },
        title: { type: String }
    }],
    createdAt: { type: Date, default: Date.now }
});

const chatSessionSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, default: '新对话' },
    messages: [messageSchema],
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

chatSessionSchema.pre('save', function() {
    this.updatedAt = Date.now();
});

chatSessionSchema.index({ user: 1, updatedAt: -1 });

module.exports = mongoose.model('ChatSession', chatSessionSchema);


