function createHostStatusReporter(syncServer, sendSyncStatus, getActiveSyncServer = () => syncServer) {
  return () => {
    if (!syncServer || typeof sendSyncStatus !== 'function') {
      return;
    }

    if (getActiveSyncServer() !== syncServer) {
      return;
    }

    sendSyncStatus({
      role: 'host',
      port: syncServer.port,
      clients: syncServer.clientCount
    });
  };
}

module.exports = {
  createHostStatusReporter
};
