var express = require('express');
var router = express.Router();
let messageModel = require('../schemas/messages');
let { CheckLogin } = require('../utils/authHandler');
let { uploadImage } = require('../utils/uploadHandler');

// GET / - lấy message cuối cùng của mỗi cuộc trò chuyện
router.get('/', CheckLogin, async function (req, res, next) {
    try {
        const myId = req.user._id;

        // Lấy tất cả message liên quan đến user hiện tại
        const messages = await messageModel
            .find({ $or: [{ from: myId }, { to: myId }] })
            .populate('from', 'username email avatarUrl')
            .populate('to', 'username email avatarUrl')
            .sort({ createdAt: -1 });

        // Lấy message cuối cùng của mỗi người dùng khác
        const seen = new Set();
        const lastMessages = [];
        for (const msg of messages) {
            const otherId = msg.from._id.toString() === myId.toString()
                ? msg.to._id.toString()
                : msg.from._id.toString();
            if (!seen.has(otherId)) {
                seen.add(otherId);
                lastMessages.push(msg);
            }
        }

        res.send(lastMessages);
    } catch (err) {
        res.status(500).send({ message: err.message });
    }
});

// GET /:userID - lấy toàn bộ tin nhắn giữa user hiện tại và userID
router.get('/:userID', CheckLogin, async function (req, res, next) {
    try {
        const myId = req.user._id;
        const otherID = req.params.userID;

        const messages = await messageModel
            .find({
                $or: [
                    { from: myId, to: otherID },
                    { from: otherID, to: myId }
                ]
            })
            .populate('from', 'username email avatarUrl')
            .populate('to', 'username email avatarUrl')
            .sort({ createdAt: 1 });

        res.send(messages);
    } catch (err) {
        res.status(500).send({ message: err.message });
    }
});

// POST / - gửi tin nhắn (text hoặc file)
router.post('/', CheckLogin, function(req, res, next) {
    uploadImage.single('file')(req, res, function(err) {
        if (err) return next(err);
        next();
    });
}, async function (req, res, next) {
    try {
        const myId = req.user._id;
        const to = req.body.to || req.body.toUserID;
        const text = req.body.text || req.body.content;
        console.log('body:', req.body, '| file:', req.file?.filename);

        if (!to) return res.status(400).send({ message: 'Thiếu to (userID nhận)' });

        let messageContent;
        if (req.file) {
            // có file đính kèm
            messageContent = { type: 'file', text: req.file.path };
        } else if (text) {
            // tin nhắn text
            messageContent = { type: 'text', text };
        } else {
            return res.status(400).send({ message: 'Cần có text hoặc file' });
        }

        const newMsg = new messageModel({ from: myId, to, messageContent });
        await newMsg.save();
        await newMsg.populate('from', 'username email avatarUrl');
        await newMsg.populate('to', 'username email avatarUrl');

        res.send(newMsg);
    } catch (err) {
        res.status(500).send({ message: err.message });
    }
});

module.exports = router;
