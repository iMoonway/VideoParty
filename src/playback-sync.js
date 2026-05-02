const DEFAULT_SYNC_DRIFT_THRESHOLD_SECONDS = 0.5;

function normalizeFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeThreshold(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : DEFAULT_SYNC_DRIFT_THRESHOLD_SECONDS;
}

function buildPlaybackSyncPlan(syncState, options = {}) {
  const plan = {};

  if (!syncState || typeof syncState !== 'object') {
    return plan;
  }

  if (typeof syncState.paused === 'boolean') {
    plan.paused = syncState.paused;
  }

  const baseTimePos = normalizeFiniteNumber(syncState.timePos);
  if (baseTimePos === null) {
    return plan;
  }

  let targetTimePos = baseTimePos;
  const messageTimestamp = normalizeFiniteNumber(syncState.ts);
  if (syncState.paused !== true && messageTimestamp !== null) {
    const nowMs = normalizeFiniteNumber(options.nowMs) ?? Date.now();
    targetTimePos += Math.max(0, (nowMs - messageTimestamp) / 1000);
  }

  const localTimePos = normalizeFiniteNumber(options.localTimePos);
  const thresholdSeconds = normalizeThreshold(options.thresholdSeconds);

  if (localTimePos === null || Math.abs(targetTimePos - localTimePos) >= thresholdSeconds) {
    plan.seekTimePos = targetTimePos;
  }

  return plan;
}

module.exports = {
  DEFAULT_SYNC_DRIFT_THRESHOLD_SECONDS,
  buildPlaybackSyncPlan
};
