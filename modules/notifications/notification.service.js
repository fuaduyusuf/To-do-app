const WebSocket = require('ws');
const logger = require('../../utils/logger');

const userConnections = new Map();

const addUserConnection = (userId, socket) => {
    const connections = userConnections.get(userId) || new Set();
    connections.add(socket);
    userConnections.set(userId, connections);

    socket.on('close', () => removeUserConnection(userId, socket));
};

const removeUserConnection = (userId, socket) => {
    const connections = userConnections.get(userId);
    if (!connections) return;

    connections.delete(socket);
    if (connections.size === 0) userConnections.delete(userId);
};

const notifyTaskOwner = (userId, notification) => {
    const connections = userConnections.get(userId.toString());
    if (!connections) return;

    const message = JSON.stringify(notification);
    for (const socket of connections) {
        if (socket.readyState !== WebSocket.OPEN) continue;
        socket.send(message, error => {
            if (error) {
                logger.error(`Failed to send task notification to user ${userId}: ${error.message}`);
            }
        });
    }
};

module.exports = { addUserConnection, notifyTaskOwner };
