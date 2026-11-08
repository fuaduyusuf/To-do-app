const { EventEmitter } = require('events');
const WebSocket = require('ws');
const { addUserConnection, notifyTaskOwner } = require('../../modules/notifications/notification.service');

const createSocket = () => {
    const socket = new EventEmitter();
    socket.readyState = WebSocket.OPEN;
    socket.send = jest.fn((message, callback) => callback());
    return socket;
};

describe('Notification service', () => {
    it('sends notifications only to connections belonging to the task owner', () => {
        const ownerSocket = createSocket();
        const otherUserSocket = createSocket();
        addUserConnection('owner123', ownerSocket);
        addUserConnection('other123', otherUserSocket);

        const notification = { type: 'task_completed', task: { id: 'todo123' } };
        notifyTaskOwner('owner123', notification);

        expect(ownerSocket.send).toHaveBeenCalledWith(
            JSON.stringify(notification),
            expect.any(Function)
        );
        expect(otherUserSocket.send).not.toHaveBeenCalled();

        ownerSocket.emit('close');
        otherUserSocket.emit('close');
    });

    it('does not queue notifications for disconnected users', () => {
        const socket = createSocket();
        addUserConnection('owner456', socket);
        socket.emit('close');

        notifyTaskOwner('owner456', { type: 'task_completed', task: { id: 'todo456' } });

        expect(socket.send).not.toHaveBeenCalled();
    });
});
