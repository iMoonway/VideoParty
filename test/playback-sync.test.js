const {
  DEFAULT_SYNC_DRIFT_THRESHOLD_SECONDS,
  buildPlaybackSyncPlan
} = require('../src/playback-sync');

describe('PlaybackSync', () => {
  test('播放中应基于时间戳补偿传播延迟', () => {
    const plan = buildPlaybackSyncPlan({
      timePos: 120,
      paused: false,
      ts: 1000
    }, {
      localTimePos: 119.1,
      nowMs: 1500
    });

    expect(plan.paused).toBe(false);
    expect(plan.seekTimePos).toBeCloseTo(120.5, 5);
  });

  test('暂停状态不应叠加时间戳延迟补偿', () => {
    const plan = buildPlaybackSyncPlan({
      timePos: 120,
      paused: true,
      ts: 1000
    }, {
      localTimePos: 119,
      nowMs: 2500
    });

    expect(plan.paused).toBe(true);
    expect(plan.seekTimePos).toBe(120);
  });

  test('漂移小于默认阈值时不应执行 seek', () => {
    const plan = buildPlaybackSyncPlan({
      timePos: 120,
      paused: false,
      ts: 1000
    }, {
      localTimePos: 120.2,
      nowMs: 1400
    });

    expect(DEFAULT_SYNC_DRIFT_THRESHOLD_SECONDS).toBe(0.5);
    expect(plan.seekTimePos).toBeUndefined();
    expect(plan.paused).toBe(false);
  });

  test('漂移达到阈值时应执行 seek', () => {
    const plan = buildPlaybackSyncPlan({
      timePos: 120,
      paused: false,
      ts: 1000
    }, {
      localTimePos: 119.4,
      nowMs: 1500
    });

    expect(plan.seekTimePos).toBeCloseTo(120.5, 5);
  });

  test('本地进度未知时应直接使用补偿后的目标进度', () => {
    const plan = buildPlaybackSyncPlan({
      timePos: 42,
      paused: false,
      ts: 1000
    }, {
      localTimePos: null,
      nowMs: 2000
    });

    expect(plan.seekTimePos).toBe(43);
  });

  test('负延迟补偿应被钳制为零', () => {
    const plan = buildPlaybackSyncPlan({
      timePos: 10,
      paused: false,
      ts: 2000
    }, {
      localTimePos: 8,
      nowMs: 1500
    });

    expect(plan.seekTimePos).toBe(10);
  });
});
