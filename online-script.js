let socket, board, status, capturedWhite, capturedBlack, lobby, gameArea, gameInfo;

document.addEventListener('DOMContentLoaded', function() {
    board = document.getElementById('board');
    status = document.getElementById('status');
    capturedWhite = document.getElementById('captured-white');
    capturedBlack = document.getElementById('captured-black');
    lobby = document.getElementById('lobby');
    gameArea = document.getElementById('gameArea');
    gameInfo = document.getElementById('gameInfo');
    
    socket = io();
    
    socket.on('connect', () => {
        console.log('Connected to server');
    });
    
    socket.on('connect_error', (err) => {
        console.error('Connection error:', err);
        alert('Failed to connect to server. Please refresh the page.');
    });
    
    socket.on('gameCreated', ({ gameId: id, color }) => {
        gameId = id;
        playerColor = color;
        gameInfo.innerHTML = `<p>Game ID: <strong>${gameId}</strong></p><p>Share this ID with your friend!</p><p>You are: <strong>${color}</strong></p><p>Waiting for opponent...</p>`;
    });
    
    socket.on('gameJoined', ({ gameId: id, color }) => {
        gameId = id;
        playerColor = color;
        isMyTurn = color === 'white';
        lobby.style.display = 'none';
        gameArea.style.display = 'flex';
        createBoard();
    });
    
    socket.on('playerReady', () => {
        isMyTurn = playerColor === 'white';
        updateStatus();
    });
    
    socket.on('moveMade', ({ fromRow, fromCol, toRow, toCol }) => {
        makeMove(fromRow, fromCol, toRow, toCol);
        gameState.selectedSquare = null;
        switchPlayer();
        updateBoard();
    });
    
    socket.on('gameReset', () => {
        gameState = {
            board: JSON.parse(JSON.stringify(initialBoard)),
            currentPlayer: 'white',
            selectedSquare: null,
            captured: { white: [], black: [] },
            gameOver: false
        };
        isMyTurn = gameState.currentPlayer === playerColor;
        createBoard();
    });
    
    socket.on('playerLeft', () => {
        gameInfo.innerHTML = '<p>Opponent left the game.</p>';
        gameArea.style.display = 'none';
        lobby.style.display = 'block';
    });
    
    socket.on('error', ({ message }) => {
        alert(message);
    });
    
    createBoard();
});

let gameId = null;
let playerColor = null;
let isMyTurn = false;

const initialBoard = [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
];

let gameState = {
    board: JSON.parse(JSON.stringify(initialBoard)),
    currentPlayer: 'white',
    selectedSquare: null,
    captured: { white: [], black: [] },
    gameOver: false
};

function createBoard() {
    board.innerHTML = '';
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const square = document.createElement('div');
            square.classList.add('square');
            square.classList.add((row + col) % 2 === 0 ? 'light' : 'dark');
            square.dataset.row = row;
            square.dataset.col = col;
            square.addEventListener('click', () => handleSquareClick(row, col));
            board.appendChild(square);
        }
    }
    updateBoard();
}

function getPieceUnicode(piece) {
    const pieces = {
        'K': '♔', 'Q': '♕', 'R': '♖', 'B': '♗', 'N': '♘', 'P': '♙',
        'k': '♚', 'q': '♛', 'r': '♜', 'b': '♝', 'n': '♞', 'p': '♟'
    };
    return pieces[piece] || '';
}

function updateBoard() {
    const squares = document.querySelectorAll('.square');
    squares.forEach(square => {
        const row = parseInt(square.dataset.row);
        const col = parseInt(square.dataset.col);
        const piece = gameState.board[row][col];
        square.textContent = piece ? getPieceUnicode(piece) : '';
        square.classList.remove('selected', 'valid-move', 'valid-move-capture', 'check');
        
        if (gameState.selectedSquare && 
            gameState.selectedSquare.row === row && 
            gameState.selectedSquare.col === col) {
            square.classList.add('selected');
        }
    });
    
    updateStatus();
}

function updateStatus() {
    if (gameState.gameOver) {
        status.textContent = 'Game Over';
        status.classList.remove('check');
        return;
    }
    const kingPos = findKing(gameState.currentPlayer);
    const inCheck = isInCheck(gameState.currentPlayer, kingPos);
    
    const turnText = gameState.currentPlayer === playerColor ? 'Your turn' : `${gameState.currentPlayer.charAt(0).toUpperCase() + gameState.currentPlayer.slice(1)}'s turn`;
    status.textContent = turnText;
    
    if (inCheck) {
        status.textContent += ' - Check!';
        status.classList.add('check');
    } else {
        status.classList.remove('check');
    }
    
    if (kingPos) {
        const kingSquare = document.querySelector(`[data-row="${kingPos.row}"][data-col="${kingPos.col}"]`);
        if (kingSquare) kingSquare.classList.toggle('check', inCheck);
    }
}

function findKing(color) {
    const king = color === 'white' ? 'K' : 'k';
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            if (gameState.board[row][col] === king) {
                return { row, col };
            }
        }
    }
    return null;
}

function handleSquareClick(row, col) {
    if (gameState.gameOver || !isMyTurn) return;
    
    const piece = gameState.board[row][col];
    
    if (gameState.selectedSquare) {
        if (isValidMove(gameState.selectedSquare.row, gameState.selectedSquare.col, row, col)) {
            const fromRow = gameState.selectedSquare.row;
            const fromCol = gameState.selectedSquare.col;
            makeMove(fromRow, fromCol, row, col);
            gameState.selectedSquare = null;
            switchPlayer();
            socket.emit('makeMove', { gameId, fromRow, fromCol, toRow: row, toCol: col });
            isMyTurn = false;
        } else if (piece && isCorrectColor(piece, gameState.currentPlayer)) {
            gameState.selectedSquare = { row, col };
        } else {
            gameState.selectedSquare = null;
        }
    } else if (piece && isCorrectColor(piece, gameState.currentPlayer)) {
        gameState.selectedSquare = { row, col };
    }
    
    updateBoard();
    highlightValidMoves();
}

function isCorrectColor(piece, player) {
    return (player === 'white' && piece === piece.toUpperCase()) ||
           (player === 'black' && piece === piece.toLowerCase());
}

function getPieceColor(piece) {
    return piece === piece.toUpperCase() ? 'white' : 'black';
}

function isValidMove(fromRow, fromCol, toRow, toCol) {
    const piece = gameState.board[fromRow][fromCol];
    const targetPiece = gameState.board[toRow][toCol];
    
    if (!piece) return false;
    
    if (targetPiece) {
        if (isCorrectColor(targetPiece, gameState.currentPlayer)) return false;
        if (targetPiece.toLowerCase() === 'k') return false;
    }
    
    const pieceColor = getPieceColor(piece);
    const pieceType = piece.toLowerCase();
    const direction = pieceColor === 'white' ? -1 : 1;
    
    let moveValid = false;
    
    switch (pieceType) {
        case 'p':
            moveValid = isValidPawnMove(fromRow, fromCol, toRow, toCol, direction, targetPiece);
            break;
        case 'r':
            moveValid = fromRow === toRow || fromCol === toCol;
            if (moveValid) moveValid = isPathClear(fromRow, fromCol, toRow, toCol);
            break;
        case 'n':
            const knightMoves = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
            moveValid = knightMoves.some(([dr, dc]) => fromRow + dr === toRow && fromCol + dc === toCol);
            break;
        case 'b':
            moveValid = Math.abs(toRow - fromRow) === Math.abs(toCol - fromCol);
            if (moveValid) moveValid = isPathClear(fromRow, fromCol, toRow, toCol);
            break;
        case 'q':
            moveValid = (fromRow === toRow || fromCol === toCol || Math.abs(toRow - fromRow) === Math.abs(toCol - fromCol));
            if (moveValid) moveValid = isPathClear(fromRow, fromCol, toRow, toCol);
            break;
        case 'k':
            moveValid = Math.abs(toRow - fromRow) <= 1 && Math.abs(toCol - fromCol) <= 1;
            break;
    }
    
    if (!moveValid) return false;
    
    return !wouldBeInCheck(fromRow, fromCol, toRow, toCol);
}

function isValidPawnMove(fromRow, fromCol, toRow, toCol, direction, targetPiece) {
    const diffRow = toRow - fromRow;
    const diffCol = Math.abs(toCol - fromCol);
    
    if (targetPiece) {
        return diffRow === direction && diffCol === 1;
    } else {
        if (diffCol === 0 && diffRow === direction) return true;
        const startRow = getPieceColor(gameState.board[fromRow][fromCol]) === 'white' ? 6 : 1;
        if (diffCol === 0 && diffRow === 2 * direction && fromRow === startRow && !gameState.board[fromRow + direction][fromCol]) return true;
        return false;
    }
}

function isPathClear(fromRow, fromCol, toRow, toCol) {
    const rowStep = toRow > fromRow ? 1 : toRow < fromRow ? -1 : 0;
    const colStep = toCol > fromCol ? 1 : toCol < fromCol ? -1 : 0;
    
    let r = fromRow + rowStep;
    let c = fromCol + colStep;
    
    while (r !== toRow || c !== toCol) {
        if (gameState.board[r][c]) return false;
        r += rowStep;
        c += colStep;
    }
    return true;
}

function wouldBeInCheck(fromRow, fromCol, toRow, toCol) {
    const originalFrom = gameState.board[fromRow][fromCol];
    const originalTo = gameState.board[toRow][toCol];
    
    gameState.board[toRow][toCol] = originalFrom;
    gameState.board[fromRow][fromCol] = null;
    
    const playerColor = getPieceColor(originalFrom);
    const wouldBeInCheck = isInCheck(playerColor, findKing(playerColor));
    
    gameState.board[fromRow][fromCol] = originalFrom;
    gameState.board[toRow][toCol] = originalTo;
    
    return wouldBeInCheck;
}

function makeMove(fromRow, fromCol, toRow, toCol) {
    const capturedPiece = gameState.board[toRow][toCol];
    if (capturedPiece && capturedPiece.toLowerCase() !== 'k') {
        const capturingPlayer = getPieceColor(capturedPiece);
        gameState.captured[capturingPlayer].push(capturedPiece);
        updateCaptured();
    }
    
    let piece = gameState.board[fromRow][fromCol];
    
    if (piece.toLowerCase() === 'p' && (toRow === 0 || toRow === 7)) {
        piece = piece === piece.toUpperCase() ? 'Q' : 'q';
    }
    
    gameState.board[toRow][toCol] = piece;
    gameState.board[fromRow][fromCol] = null;
}

function updateCaptured() {
    capturedWhite.innerHTML = gameState.captured.white.map(p => `<span class="piece white-piece">${getPieceUnicode(p)}</span>`).join('');
    capturedBlack.innerHTML = gameState.captured.black.map(p => `<span class="piece black-piece">${getPieceUnicode(p)}</span>`).join('');
}

function switchPlayer() {
    gameState.currentPlayer = gameState.currentPlayer === 'white' ? 'black' : 'white';
    isMyTurn = gameState.currentPlayer === playerColor;
    
    const kingPos = findKing(gameState.currentPlayer);
    if (!kingPos) {
        gameState.gameOver = true;
        status.textContent = `${gameState.currentPlayer === 'white' ? 'Black' : 'White'} wins! Checkmate!`;
        return;
    }
    
    if (isInCheck(gameState.currentPlayer, kingPos)) {
        if (isCheckmate()) {
            gameState.gameOver = true;
            status.textContent = `${gameState.currentPlayer === 'white' ? 'Black' : 'White'} wins! Checkmate!`;
        }
    }
}

function isInCheck(color, kingPos) {
    if (!kingPos) return false;
    
    const opponent = color === 'white' ? 'black' : 'white';
    
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const piece = gameState.board[row][col];
            if (piece && isCorrectColor(piece, opponent)) {
                if (canPieceAttack(row, col, kingPos.row, kingPos.col)) {
                    return true;
                }
            }
        }
    }
    return false;
}

function canPieceAttack(fromRow, fromCol, toRow, toCol) {
    const piece = gameState.board[fromRow][fromCol];
    if (!piece) return false;
    
    const pieceType = piece.toLowerCase();
    const pieceColor = getPieceColor(piece);
    const targetPiece = gameState.board[toRow][toCol];
    
    if (targetPiece && getPieceColor(targetPiece) === pieceColor && targetPiece.toLowerCase() !== 'k') {
        return false;
    }
    
    const direction = pieceColor === 'white' ? -1 : 1;
    
    switch (pieceType) {
        case 'p':
            const diffRow = toRow - fromRow;
            const diffCol = Math.abs(toCol - fromCol);
            return (pieceColor === 'white' ? diffRow === -1 : diffRow === 1) && diffCol === 1;
        case 'r':
            if (fromRow !== toRow && fromCol !== toCol) return false;
            return isPathClear(fromRow, fromCol, toRow, toCol);
        case 'n':
            const knightMoves = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
            return knightMoves.some(([dr, dc]) => fromRow + dr === toRow && fromCol + dc === toCol);
        case 'b':
            if (Math.abs(toRow - fromRow) !== Math.abs(toCol - fromCol)) return false;
            return isPathClear(fromRow, fromCol, toRow, toCol);
        case 'q':
            if (fromRow !== toRow && fromCol !== toCol && Math.abs(toRow - fromRow) !== Math.abs(toCol - fromCol)) return false;
            return isPathClear(fromRow, fromCol, toRow, toCol);
        case 'k':
            return Math.abs(toRow - fromRow) <= 1 && Math.abs(toCol - fromCol) <= 1;
        default:
            return false;
    }
}

function isCheckmate() {
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const piece = gameState.board[row][col];
            if (piece && isCorrectColor(piece, gameState.currentPlayer)) {
                for (let toRow = 0; toRow < 8; toRow++) {
                    for (let toCol = 0; toCol < 8; toCol++) {
                        if (isValidMove(row, col, toRow, toCol)) {
                            return false;
                        }
                    }
                }
            }
        }
    }
    return true;
}

function highlightValidMoves() {
    if (!gameState.selectedSquare) return;
    
    const fromRow = gameState.selectedSquare.row;
    const fromCol = gameState.selectedSquare.col;
    
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            if (isValidMove(fromRow, fromCol, row, col)) {
                const square = document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
                if (square) {
                    square.classList.add('valid-move');
                    if (gameState.board[row][col]) {
                        square.classList.add('valid-move-capture');
                    }
                }
            }
        }
    }
}

function resetGame() {
    gameState = {
        board: JSON.parse(JSON.stringify(initialBoard)),
        currentPlayer: 'white',
        selectedSquare: null,
        captured: { white: [], black: [] },
        gameOver: false
    };
    createBoard();
}

function changeBackground(value) {
    document.body.className = '';
    if (value !== 'default') {
        document.body.classList.add(`bg-${value}`);
    }
}

function createGame() {
    socket.emit('createGame');
}

function joinGame() {
    const gameIdInput = document.getElementById('gameIdInput').value.trim().toUpperCase();
    if (gameIdInput) {
        socket.emit('joinGame', { gameId: gameIdInput });
    }
}

function leaveGame() {
    gameArea.style.display = 'none';
    lobby.style.display = 'block';
    gameInfo.innerHTML = '';
    gameId = null;
    playerColor = null;
}