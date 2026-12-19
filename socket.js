
const { Server } = require("socket.io");
const crypto = require("crypto");

const initSocket = (server, db) => {
    const reportSupportCollection = db.collection("reportSupport");
    const commentsCollection = db.collection("comments");

    const io = new Server(server, {
        cors: {
            origin: "https://nogorbondhu.vercel.app",
            // origin: "http://localhost:3000",
            methods: ["GET", "POST"],
        },
    });

    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Authentication required"));
            }

            const [payload, signature, ...extra] = token.split(".");

            if (!payload || !signature || extra.length) {
                return next(new Error("Invalid token"));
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
                return next(new Error("Invalid signature"));
            }

            const user = JSON.parse(
                Buffer.from(payload, "base64url").toString()
            );

            if (
                !user.userId ||
                !user.name ||
                user.exp <= Math.floor(Date.now() / 1000)
            ) {
                return next(new Error("Token expired or invalid"));
            }

            socket.data.user = {
                userId: user.userId,
                name: user.name,
            };

            next();
        } catch (error) {
            next(new Error("Authentication failed"));
        }
    });

    io.on("connection", (socket) => {
        console.log("Authenticated user connected:", socket.data.user.userId);

        socket.on("join-report", (reportId) => {
            socket.join(`report:${reportId}`);
            console.log(`User joined report: ${reportId}`);
        });

        socket.on("send-comment", async ({ reportId, comment }) => {
            try {
                const { userId, name } = socket.data.user;

                if (!reportId || !comment?.trim()) return;
                if (comment.trim().length > 1000) return;

                const newComment = {
                    reportId,
                    userId,
                    userName: name,
                    comment: comment.trim(),
                    createdAt: new Date(),
                };

                const result = await commentsCollection.insertOne(newComment);

                const savedComment = {
                    ...newComment,
                    _id: result.insertedId,
                };

                io.to(`report:${reportId}`).emit("new-comment", savedComment);

            } catch (error) {
                console.error("Comment error:", error);
            }
        });

        socket.on("get-reaction", async (reportId) => {
            try {
                const { userId } = socket.data.user;

                const supportCount = await reportSupportCollection.countDocuments({
                    reportId,
                    type: "support",
                });

                const fakeCount = await reportSupportCollection.countDocuments({
                    reportId,
                    type: "fake",
                });

                const userReaction = await reportSupportCollection.findOne({
                    reportId,
                    userId,
                });

                socket.emit("reaction-state", {
                    supportCount,
                    fakeCount,
                    userReaction: userReaction?.type || null,
                });
            } catch (error) {
                console.error("Get reaction error:", error);
            }
        });

        socket.on("send-reaction", async ({ reportId, type }) => {
            try {
                const { userId } = socket.data.user;

                if (!reportId || !["support", "fake"].includes(type)) {
                    return;
                }

                const existing = await reportSupportCollection.findOne({
                    reportId,
                    userId,
                });

                if (existing?.type === type) {
                    await reportSupportCollection.deleteOne({
                        _id: existing._id,
                    });
                } else if (existing) {
                    await reportSupportCollection.updateOne(
                        { _id: existing._id },
                        {
                            $set: {
                                type,
                                createdAt: new Date(),
                            },
                        }
                    );
                } else {
                    await reportSupportCollection.insertOne({
                        reportId,
                        userId,
                        type,
                        createdAt: new Date(),
                    });
                }

                const supportCount = await reportSupportCollection.countDocuments({
                    reportId,
                    type: "support",
                });

                const fakeCount = await reportSupportCollection.countDocuments({
                    reportId,
                    type: "fake",
                });

                const userReaction = await reportSupportCollection.findOne({
                    reportId,
                    userId,
                });

                io.to(`report:${reportId}`).emit("reaction-updated", {
                    reportId,
                    supportCount,
                    fakeCount,
                });

                socket.emit("my-reaction-updated", {
                    userReaction: userReaction?.type || null,
                });
            } catch (error) {
                console.error("Reaction error:", error);
            }
        });

        socket.on("disconnect", () => {
            console.log("User disconnected:", socket.id);
        });
    });

    return io;
};

module.exports = initSocket;
