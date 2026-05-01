const { createHostStatusReporter } = require('../src/host-sync-status');

describe('host sync status reporter', () => {
  test('活动中的房间客户端数量变化时应发送 host 状态', () => {
    const sendSyncStatus = jest.fn();
    const syncServer = {
      port: 4321,
      clientCount: 2
    };

    const reportStatus = createHostStatusReporter(syncServer, sendSyncStatus, () => syncServer);

    reportStatus();

    expect(sendSyncStatus).toHaveBeenCalledWith({
      role: 'host',
      port: 4321,
      clients: 2
    });
  });

  test('房间关闭后旧的 client-left 事件不应再访问已失效的 syncServer 引用', () => {
    const sendSyncStatus = jest.fn();
    const syncServer = {
      port: 4321,
      clientCount: 0
    };

    const reportStatus = createHostStatusReporter(syncServer, sendSyncStatus, () => null);

    expect(() => reportStatus()).not.toThrow();
    expect(sendSyncStatus).not.toHaveBeenCalled();
  });
});
