const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(express.static('.'));

const games = {};

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('createGame', () => {
        const gameId = Math.random().toString(36).substring(2, 8).toUpperCase();
        games[gameId] = {
            white: socket.id,
            black: null,
            board: null,
            currentPlayer: 'white'
        };
        socket.join(gameId);
        socket.emit('gameCreated', { gameId, color: 'white' });
    });

    socket.on('joinGame', ({ gameId }) => {
        const game = games[gameId];
        if (game && !game.black) {
            game.black = socket.id;
            socket.join(gameId);
            socket.emit('gameJoined', { gameId, color: 'black' });
            io.to(gameId).emit('playerReady');
        } else {
            socket.emit('error', { message: 'Game not found or full' });
        }
    });

    socket.on('makeMove', ({ gameId, fromRow, fromCol, toRow, toCol }) => {
        const game = games[gameId];
        if (game) {
            io.to(gameId).emit('moveMade', { fromRow, fromCol, toRow, toCol });
        }
    });

    socket.on('resetGame', ({ gameId }) => {
        io.to(gameId).emit('gameReset');
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        for (const gameId in games) {
            if (games[gameId].white === socket.id || games[gameId].black === socket.id) {
                io.to(gameId).emit('playerLeft');
                delete games[gameId];
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});