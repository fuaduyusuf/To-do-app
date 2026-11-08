const jwt = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
const logger = require('../../utils/logger');
const { addUserConnection } = require('./notification.service');

const rejectUpgrade = socket => {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
};

const attachWebSocketServer = server => {
    const websocketServer = new WebSocketServer({
        noServer: true,
        handleProtocols: protocols => protocols.has('jwt') ? 'jwt' : false
    });

    server.on('upgrade', (request, socket, head) => {
        const protocols = (request.headers['sec-websocket-protocol'] || '')
            .split(',')
            .map(protocol => protocol.trim());
        if (protocols[0] !== 'jwt' || !protocols[1] || !process.env.JWT_SECRET) {
            rejectUpgrade(socket);
            return;
        }

        let payload;
        try {
            payload = jwt.verify(protocols[1], process.env.JWT_SECRET);
        } catch (error) {
            logger.warn(`Rejected unauthenticated WebSocket connection: ${error.message}`);
            rejectUpgrade(socket);
            return;
        }
        if (!payload.userId) {
            rejectUpgrade(socket);
            return;
        }

        websocketServer.handleUpgrade(request, socket, head, websocket => {
            addUserConnection(payload.userId, websocket);
            websocketServer.emit('connection', websocket, request);
        });
    });

    server.on('close', () => websocketServer.close());
    return websocketServer;
};

module.exports = { attachWebSocketServer };
