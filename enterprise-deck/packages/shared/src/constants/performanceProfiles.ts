export interface MainCpuProfileFlightRecorderPolicy {
  readonly enabled: boolean;
  readonly samplingIntervalUs: number;
  readonly segmentDurationMs: number;
  readonly tailDurationMs: number;
  readonly recentSegmentRetentionMs: number;
  readonly rearmCooldownMs: number;
}

export const MAIN_CPU_PROFILE_FLIGHT_RECORDER_POLICY = {
  enabled: true,
  samplingIntervalUs: 5_000,
  segmentDurationMs: 10_000,
  tailDurationMs: 750,
  recentSegmentRetentionMs: 2_000,
  rearmCooldownMs: 60_000,
} as const satisfies MainCpuProfileFlightRecorderPolicy;

export interface PerformanceProfilePolicy {
  /** Older v1 documents use built-in defaults; the service limits recording to internal users. */
  readonly mainFlightRecorder?: MainCpuProfileFlightRecorderPolicy;
  readonly detection: {
    /** Reporting latency after the main event loop recovers; this does not enable retrospective capture. */
    readonly mainHistogramReportIntervalMs: number;
    readonly mainHistogramResolutionMs: number;
    readonly rendererHeartbeatIntervalMs: number;
    readonly rendererReportThresholdMs: number;
    readonly rendererMinReportIntervalMs: number;
    /** Event-loop delay that is abnormal enough to emit a rate-limited warning. */
    readonly delayWarningThresholdMs: number;
    readonly delayWarningLogIntervalMs: number;
    readonly maxAcceptedDelayMs: number;
    /** Ignore event-loop samples briefly after suspend/resume boundaries. */
    readonly powerStateGraceMs: number;
  };
  readonly admission: {
    readonly mainCaptureTriggerThresholdMs: number;
    /** Renderer profiling starts only after enough qualifying signals. */
    readonly rendererSignalThresholdMs: number;
    readonly rendererConfirmationWindowMs: number;
    readonly rendererRequiredSignals: number;
    /** Rolling window used to limit useful captures per main or renderer target. */
    readonly captureWindowMs: number;
    /** Useful captures allowed within one rolling window before cooldown applies. */
    readonly maxCapturesPerWindow: number;
  };
  readonly capture: {
    /** Hard safety ceiling for a recording that starts only after a delay report arrives. */
    readonly maxDurationMs: number;
    readonly samplingIntervalUs: number;
  };
  readonly recordingWindow: {
    /** Initial forward-looking recording budget when no further pressure is observed. */
    readonly baseDurationMs: number;
    /** Time retained after each new pressure signal before the recording may stop. */
    readonly pressureTailDurationMs: number;
    readonly pressureCheckIntervalMs: number;
    readonly utilizationWindowMs: number;
    readonly mainDelayThresholdMs: number;
    readonly mainUtilizationThreshold: number;
  };
  readonly qualityGate: {
    readonly maxIdleRatio: number;
    readonly minAttributableDurationMs: number;
    readonly minAttributableBurstDurationMs: number;
    /** Prevent one delayed sample from making an otherwise empty profile look useful. */
    readonly maxSampleWeightMs: number;
  };
  readonly storage: {
    readonly maxCompressedBytes: number;
  };
}

export const PERFORMANCE_PROFILE_POLICY = {
  mainFlightRecorder: MAIN_CPU_PROFILE_FLIGHT_RECORDER_POLICY,
  detection: {
    mainHistogramReportIntervalMs: 500,
    mainHistogramResolutionMs: 20,
    rendererHeartbeatIntervalMs: 50,
    rendererReportThresholdMs: 100,
    rendererMinReportIntervalMs: 1_000,
    delayWarningThresholdMs: 100,
    delayWarningLogIntervalMs: 60_000,
    maxAcceptedDelayMs: 10_000,
    powerStateGraceMs: 5_000,
  },
  admission: {
    mainCaptureTriggerThresholdMs: 300,
    rendererSignalThresholdMs: 300,
    rendererConfirmationWindowMs: 10_000,
    rendererRequiredSignals: 2,
    captureWindowMs: 30 * 60_000,
    maxCapturesPerWindow: 2,
  },
  capture: {
    maxDurationMs: 10_000,
    samplingIntervalUs: 1_000,
  },
  recordingWindow: {
    baseDurationMs: 2_000,
    pressureTailDurationMs: 1_500,
    pressureCheckIntervalMs: 100,
    utilizationWindowMs: 1_000,
    mainDelayThresholdMs: 100,
    mainUtilizationThreshold: 0.8,
  },
  qualityGate: {
    maxIdleRatio: 0.8,
    minAttributableDurationMs: 100,
    minAttributableBurstDurationMs: 100,
    maxSampleWeightMs: 10,
  },
  storage: {
    maxCompressedBytes: 10 * 1024 * 1024,
  },
} as const satisfies PerformanceProfilePolicy;
