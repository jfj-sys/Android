const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const mongoose = require('mongoose');
const Folder = require('../models/Folder');
const KnowledgePoint = require('../models/KnowledgePoints');
const sanitizeHtml = require('sanitize-html');

function sanitizeInput(input) {
    if (typeof input !== 'string') return input;
    return sanitizeHtml(input, { allowedTags: [], allowedAttributes: {} });
}

router.post('/', auth, async (req, res) => {
    try {
        const { name, description, icon } = req.body;
        const newFolder = new Folder({
            user: req.user.id,
            name: sanitizeInput(name),
            description: sanitizeInput(description) || '',
            icon: sanitizeInput(icon) || '📁'
        });
        const folder = await newFolder.save();
        res.json(folder);
    } catch (err) {
        if (err.code === 11000) {
            return res.status(400).json({ msg: '同名文件夹已存在' });
        }
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.get('/', auth, async (req, res) => {
    try {
        const folders = await Folder.find({ user: req.user.id }).sort({ createdAt: -1 });

        const counts = await KnowledgePoint.aggregate([
            { $match: { user: new mongoose.Types.ObjectId(req.user.id) } },
            { $group: { _id: '$folder', count: { $sum: 1 } } }
        ]);
        const countMap = {};
        counts.forEach(c => { countMap[c._id ? c._id.toString() : 'null'] = c.count; });

        const result = folders.map(f => ({
            ...f.toObject(),
            pointCount: countMap[f._id.toString()] || 0
        }));

        const uncategorizedCount = countMap['null'] || 0;

        res.json({ folders: result, uncategorizedCount });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.get('/:id', auth, async (req, res) => {
    try {
        const folder = await Folder.findById(req.params.id);
        if (!folder) return res.status(404).json({ msg: 'Folder not found' });
        if (folder.user.toString() !== req.user.id) return res.status(401).json({ msg: 'Not authorized' });
        res.json(folder);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.put('/:id', auth, async (req, res) => {
    try {
        const folder = await Folder.findById(req.params.id);
        if (!folder) return res.status(404).json({ msg: 'Folder not found' });
        if (folder.user.toString() !== req.user.id) return res.status(401).json({ msg: 'Not authorized' });

        const { name, description, icon } = req.body;
        const updated = await Folder.findByIdAndUpdate(
            req.params.id,
            {
                $set: {
                    name: sanitizeInput(name) ?? folder.name,
                    description: sanitizeInput(description) ?? folder.description,
                    icon: sanitizeInput(icon) ?? folder.icon
                }
            },
            { returnDocument: 'after' }
        );
        res.json(updated);
    } catch (err) {
        if (err.code === 11000) {
            return res.status(400).json({ msg: '同名文件夹已存在' });
        }
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.delete('/:id', auth, async (req, res) => {
    try {
        const folder = await Folder.findById(req.params.id);
        if (!folder) return res.status(404).json({ msg: 'Folder not found' });
        if (folder.user.toString() !== req.user.id) return res.status(401).json({ msg: 'Not authorized' });

        await KnowledgePoint.updateMany(
            { folder: req.params.id, user: req.user.id },
            { $set: { folder: null } }
        );

        await Folder.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Folder removed' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;