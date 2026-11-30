const mongoose = require('mongoose');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const handleDbError = (err, res) => {
    if (err.name === 'CastError' && err.path === '_id') {
        return res.status(400).json({ msg: '无效的 ID 格式' });
    }
    if (err.name === 'ValidationError') {
        return res.status(400).json({ msg: '数据验证失败', detail: err.message });
    }
    if (err.code === 11000) {
        return res.status(400).json({ msg: '数据冲突', detail: err.message });
    }
    console.error(err.message);
    return res.status(500).send('Server Error');
};

module.exports = { isValidObjectId, handleDbError };