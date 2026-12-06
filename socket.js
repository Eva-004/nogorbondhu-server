
const { Server } = require("socket.io");

const initSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: "http://localhost:3000",
            methods: ["GET", "POST"],
        },
    });

    io.on("connection", (socket) => {
        console.log("User connected:", socket.id);

        socket.on("hello", (message) => {
            console.log("Message from client:", message);
            socket.emit("helloReply", "Hello Client! Message received.");
        });
        socket.on("join-report", (reportId) => {
            socket.join(`report:${reportId}`);
            console.log(`User joined report: ${reportId}`);
        });

        socket.on("disconnect", () => {
            console.log("User disconnected:", socket.id);
        });
    });

    return io;
};

module.exports = initSocket;
