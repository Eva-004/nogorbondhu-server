
const { Server } = require("socket.io");

const initSocket = (server, db) => {
  const io = new Server(server, {
    cors: {
      origin: "http://localhost:3000",
      methods: ["GET", "POST"],
    },
  });

  const reportSupportCollection = db.collection("reportSupport");

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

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
