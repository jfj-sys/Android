const mongoose = require('mongoose');

const FolderSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    icon: {
        type: String,
        default: '📁'
    }
}, { timestamps: true });

FolderSchema.index({ user: 1, name: 1 }, { unique: true, collation: { locale: 'zh', strength: 2 } });

module.exports = mongoose.model('Folder', FolderSchema);