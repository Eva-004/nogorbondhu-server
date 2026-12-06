
const express = require("express");
const crypto = require("crypto");

const router = express.Router();

const verifyToken = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(" ")[1];

        if (!token) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        const [payload, signature, ...extra] = token.split(".");

        if (!payload || !signature || extra.length) {
            return res.status(401).json({ message: "Invalid token" });
        }

        const expectedSignature = crypto
            .createHmac("sha256", process.env.INTERNAL_API_SECRET)
            .update(payload)
            .digest("base64url");

        const received = Buffer.from(signature, "base64url");
        const expected = Buffer.from(expectedSignature, "base64url");

        if (
            received.length !== expected.length ||
            !crypto.timingSafeEqual(received, expected)
        ) {
            return res.status(401).json({ message: "Invalid signature" });
        }

        const user = JSON.parse(
            Buffer.from(payload, "base64url").toString()
        );

        if (!user.userId || !user.name || user.exp <= Math.floor(Date.now() / 1000)) {
            return res.status(401).json({ message: "Invalid or expired token" });
        }

        req.user = {
            userId: user.userId,
            name: user.name,
        };

        next();
    } catch (error) {
        return res.status(401).json({ message: "Authentication failed" });
    }
};

module.exports = (db) => {
    const commentsCollection = db.collection("comments");

    router.get("/:reportId", async (req, res) => {
        try {
            const { reportId } = req.params;

            const comments = await commentsCollection
                .find({ reportId })
                .sort({ createdAt: -1 })
                .toArray();

            res.send(comments);
        } catch (error) {
            res.status(500).json({ message: "Failed to load comments" });
        }
    });

    router.post("/", verifyToken, async (req, res) => {
        try {
            const { reportId, comment } = req.body;

            if (!reportId || !comment?.trim()) {
                return res.status(400).json({
                    message: "Report ID and comment are required",
                });
            }

            if (comment.trim().length > 1000) {
                return res.status(400).json({
                    message: "Comment cannot exceed 1000 characters",
                });
            }

            const newComment = {
                reportId,
                userId: req.user.userId,
                userName: req.user.name,
                comment: comment.trim(),
                createdAt: new Date(),
            };

            const result = await commentsCollection.insertOne(newComment);

            res.status(201).json({
                message: "Comment added successfully",
                comment: {
                    ...newComment,
                    _id: result.insertedId,
                },
            });
        } catch (error) {
            res.status(500).json({ message: "Failed to add comment" });
        }
    });

    return router;
};
