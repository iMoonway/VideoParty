const VIDEO_FILE_FILTERS = [
  {
    name: '视频文件',
    extensions: ['mp4', 'mkv', 'avi', 'mov', 'flv', 'wmv', 'webm', 'm4v', 'ts']
  },
  {
    name: '所有文件',
    extensions: ['*']
  }
];

function buildVideoFileDialogOptions() {
  return {
    title: '选择影视文件',
    buttonLabel: '选择文件',
    properties: ['openFile'],
    filters: VIDEO_FILE_FILTERS
  };
}

function buildMPVDirectoryDialogOptions() {
  return {
    title: '选择 MPV 路径',
    buttonLabel: '选择',
    properties: ['openDirectory', 'openFile'],
    filters: [
      {
        name: 'MPV 可执行文件',
        extensions: ['exe', 'com']
      },
      {
        name: '所有文件',
        extensions: ['*']
      }
    ]
  };
}

function extractSelectedPath(dialogResult) {
  if (!dialogResult || dialogResult.canceled || !Array.isArray(dialogResult.filePaths)) {
    return null;
  }

  if (dialogResult.filePaths.length === 0) {
    return null;
  }

  return dialogResult.filePaths[0];
}

module.exports = {
  buildVideoFileDialogOptions,
  buildMPVDirectoryDialogOptions,
  extractSelectedPath
};
