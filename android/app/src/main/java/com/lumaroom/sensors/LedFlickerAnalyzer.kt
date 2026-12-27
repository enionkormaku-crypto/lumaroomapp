package com.lumaroom.sensors

import android.graphics.ImageFormat
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureRequest
import android.util.Range
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.CameraInfo
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import java.util.concurrent.Executor
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

enum class FlickerSeverity(val label: String, val guidance: String) {
    FLICKER_FREE(
        label = "Flicker-Free",
        guidance = "Constant-current LED driver detected (<5% modulation). Safe for long reading or desk work."
    ),
    LOW_RISK(
        label = "Low Risk",
        guidance = "Mild AC ripple (5–15%). Usually unnoticed, though sensitive eyes may prefer a DC-filtered bulb."
    ),
    MODERATE_FLICKER(
        label = "Moderate Flicker",
        guidance = "Invisible high-frequency modulation (15–35%) linked to eye fatigue and headaches under IEEE 1789."
    ),
    SEVERE_FLICKER(
        label = "Severe PWM Flicker",
        guidance = "Deep pulsing (>35% modulation) from a cheap rectifier or aggressive PWM dimmer. Swap for a flicker-free LED."
    )
}

enum class FlickerShutterSpeed(val label: String, val exposureTimeNs: Long) {
    FAST_1000("1/1000s", 1_000_000L),
    FAST_2000("1/2000s", 500_000L),
    ULTRA_4000("1/4000s", 250_000L)
}

data class FlickerAnalysisResult(
    val modulationPercent: Float,
    val luminanceVariance: Float,
    val luminanceStdDev: Float,
    val flickerIndex: Float,
    val temporalVariance: Float,
    val estimatedFrequencyHz: Int,
    val severity: FlickerSeverity,
    val confidence: ReadingConfidence,
    val shutterSpeed: FlickerShutterSpeed,
    val manualExposureActive: Boolean,
    val waveform: List<Float>
)

data class ManualSensorCapabilities(
    val supportsManualSensor: Boolean,
    val exposureRangeNs: Range<Long>?,
    val isoRange: Range<Int>?
)

/**
 * Stride-safe CameraX + Camera2Interop ImageAnalysis.Analyzer that detects invisible LED bulb flicker
 * (100Hz/120Hz AC ripple and 200Hz-2kHz PWM dimming) by:
 *
 * 1. Disabling AE and 50/60Hz auto-antibanding via Camera2Interop so the camera does not mask flicker.
 * 2. Locking a fast manual shutter speed (1/1000s - 1/4000s) and fixed ISO so the CMOS rolling shutter
 *    resolves rapid light oscillation into horizontal luminance bands across the Y plane.
 * 3. Extracting a detrended vertical 1D row-luminance profile across the center 40% column band and
 *    computing spatial luminance variance, robust modulation depth %, IEEE 1789 Flicker Index,
 *    and frame-to-frame temporal luminance variance.
 */
class LedFlickerAnalyzer(
    private val shutterSpeedProvider: () -> FlickerShutterSpeed = { FlickerShutterSpeed.FAST_2000 },
    private val manualExposureActiveProvider: () -> Boolean = { true },
    private val centerBandFraction: Float = 0.40f,
    private val rowStep: Int = 2,
    private val colStep: Int = 4,
    private val throttleMs: Long = 120L,
    private val rollingShutterReadoutMs: Double = 14.0,
    private val onResult: (FlickerAnalysisResult) -> Unit
) : ImageAnalysis.Analyzer {

    private var lastAnalyzedTimestamp = 0L
    private var smoothedModulation = -1.0
    private var smoothedVariance = -1.0
    private var smoothedFlickerIndex = -1.0
    private val temporalFrameMeans = ArrayDeque<Double>(TEMPORAL_WINDOW_SIZE)

    override fun analyze(image: ImageProxy) {
        val now = System.currentTimeMillis()
        if (now - lastAnalyzedTimestamp < throttleMs) {
            image.close()
            return
        }

        try {
            if (image.format != ImageFormat.YUV_420_888 || image.planes.isEmpty()) {
                return
            }
            lastAnalyzedTimestamp = now

            val width = image.width
            val height = image.height
            if (width < 32 || height < 32) return

            val yPlane = image.planes[0]
            val yBuffer = yPlane.buffer
            val rowStride = yPlane.rowStride
            val pixelStride = yPlane.pixelStride
            val bufferLimit = yBuffer.limit()

            val bandWidth = (width * centerBandFraction).toInt().coerceAtLeast(16)
            val startX = (width - bandWidth) / 2
            val endX = (startX + bandWidth).coerceAtMost(width)

            // Sample vertical row luminance profile (each row corresponds to a distinct rolling-shutter timestamp)
            val rowCount = (height + rowStep - 1) / rowStep
            val rowMeans = DoubleArray(rowCount)
            var validRows = 0
            var frameSum = 0.0

            var y = 0
            while (y < height && validRows < rowCount) {
                var rowSum = 0.0
                var rowPixels = 0
                val rowBase = y * rowStride

                var x = startX
                while (x < endX) {
                    val idx = rowBase + x * pixelStride
                    if (idx < bufferLimit) {
                        rowSum += (yBuffer.get(idx).toInt() and 0xFF).toDouble()
                        rowPixels++
                    }
                    x += colStep
                }

                if (rowPixels > 0) {
                    val mean = rowSum / rowPixels
                    rowMeans[validRows] = mean
                    frameSum += mean
                    validRows++
                }
                y += rowStep
            }

            if (validRows < 16) return

            val globalMean = frameSum / validRows
            val confidence = when {
                globalMean < 18.0 -> ReadingConfidence.TOO_DARK
                globalMean > 246.0 -> ReadingConfidence.OVEREXPOSED
                else -> ReadingConfidence.GOOD
            }

            // Update sliding temporal frame-mean buffer to catch beat / low-frequency pulsing
            if (temporalFrameMeans.size >= TEMPORAL_WINDOW_SIZE) {
                temporalFrameMeans.removeFirst()
            }
            temporalFrameMeans.addLast(globalMean)
            val temporalVariance = computeVariance(temporalFrameMeans)

            // Detrend slow spatial lighting gradients (e.g., distance falloff across a wall)
            // using a wide moving average window (~25% of sampled rows)
            val baselineHalfWindow = (validRows / 8).coerceIn(6, 48)
            val prefix = DoubleArray(validRows + 1)
            for (i in 0 until validRows) {
                prefix[i + 1] = prefix[i] + rowMeans[i]
            }

            val detrended = DoubleArray(validRows)
            val reconstructed = DoubleArray(validRows)
            var varianceSum = 0.0

            for (i in 0 until validRows) {
                val winStart = max(0, i - baselineHalfWindow)
                val winEnd = min(validRows - 1, i + baselineHalfWindow)
                val count = (winEnd - winStart + 1).toDouble()
                val localBaseline = (prefix[winEnd + 1] - prefix[winStart]) / count
                val delta = rowMeans[i] - localBaseline
                detrended[i] = delta
                reconstructed[i] = (globalMean + delta).coerceIn(0.0, 255.0)
                varianceSum += delta * delta
            }

            val spatialVariance = varianceSum / validRows
            val spatialStdDev = sqrt(spatialVariance)

            // Robust 5th/95th percentile min/max for Percent Flicker (rejects single-row sensor noise)
            val sorted = reconstructed.copyOf().apply { sort() }
            val p05 = sorted[(validRows * 0.05).toInt().coerceIn(0, validRows - 1)]
            val p95 = sorted[(validRows * 0.95).toInt().coerceIn(0, validRows - 1)]
            val rawSpatialModulation = if (p95 + p05 > 1.0) {
                ((p95 - p05) / (p95 + p05)) * 100.0
            } else {
                0.0
            }

            // Combine spatial banding modulation with temporal modulation floor
            val temporalStd = sqrt(temporalVariance)
            val temporalModulation = if (globalMean > 1.0) {
                ((temporalStd * 1.4142) / globalMean) * 100.0
            } else {
                0.0
            }
            val rawModulation = max(rawSpatialModulation, temporalModulation).coerceIn(0.0, 100.0)

            // IEEE 1789 Flicker Index: Area above mean / Total area under curve (0.0 .. 1.0)
            var areaAboveMean = 0.0
            var totalArea = 0.0
            for (i in 0 until validRows) {
                val sample = reconstructed[i]
                totalArea += sample
                if (sample > globalMean) {
                    areaAboveMean += (sample - globalMean)
                }
            }
            val rawFlickerIndex = if (totalArea > 1.0) {
                (areaAboveMean / totalArea).coerceIn(0.0, 1.0)
            } else {
                0.0
            }

            // Estimate dominant flicker frequency from upward zero-crossings of smoothed detrended signal
            val estimatedHz = estimateDominantFrequencyHz(
                detrended = detrended,
                noiseFloor = max(1.5, spatialStdDev * 0.35),
                readoutMs = rollingShutterReadoutMs
            )

            // Exponential moving average for rock-steady instrument readout
            val alpha = 0.30
            smoothedModulation = if (smoothedModulation < 0.0) {
                rawModulation
            } else {
                smoothedModulation + alpha * (rawModulation - smoothedModulation)
            }
            smoothedVariance = if (smoothedVariance < 0.0) {
                spatialVariance
            } else {
                smoothedVariance + alpha * (spatialVariance - smoothedVariance)
            }
            smoothedFlickerIndex = if (smoothedFlickerIndex < 0.0) {
                rawFlickerIndex
            } else {
                smoothedFlickerIndex + alpha * (rawFlickerIndex - smoothedFlickerIndex)
            }

            val finalModulation = smoothedModulation.toFloat()
            val severity = classifySeverity(finalModulation, confidence)

            // Downsample detrended waveform into 48 normalized points (-1f..+1f) for Compose Canvas display
            val waveform = downsampleWaveform(detrended, targetPoints = WAVEFORM_POINTS, normScale = max(18.0, globalMean * 0.35))

            onResult(
                FlickerAnalysisResult(
                    modulationPercent = finalModulation,
                    luminanceVariance = smoothedVariance.toFloat(),
                    luminanceStdDev = sqrt(smoothedVariance).toFloat(),
                    flickerIndex = smoothedFlickerIndex.toFloat(),
                    temporalVariance = temporalVariance.toFloat(),
                    estimatedFrequencyHz = estimatedHz,
                    severity = severity,
                    confidence = confidence,
                    shutterSpeed = shutterSpeedProvider(),
                    manualExposureActive = manualExposureActiveProvider(),
                    waveform = waveform
                )
            )
        } finally {
            image.close()
        }
    }

    private fun computeVariance(values: Collection<Double>): Double {
        if (values.size < 2) return 0.0
        val mean = values.sum() / values.size
        var sumSq = 0.0
        for (v in values) {
            val d = v - mean
            sumSq += d * d
        }
        return sumSq / values.size
    }

    private fun estimateDominantFrequencyHz(
        detrended: DoubleArray,
        noiseFloor: Double,
        readoutMs: Double
    ): Int {
        if (detrended.size < 16 || readoutMs <= 0.0) return 0
        // 3-tap box smoothing to reject pixel jitter before counting cycles
        var upwardCrossings = 0
        var prev = detrended[0]
        var armed = prev < -noiseFloor

        for (i in 1 until detrended.size - 1) {
            val smoothed = (detrended[i - 1] + detrended[i] + detrended[i + 1]) / 3.0
            if (smoothed < -noiseFloor) {
                armed = true
            } else if (armed && smoothed > noiseFloor) {
                upwardCrossings++
                armed = false
            }
            prev = smoothed
        }
        if (upwardCrossings == 0) return 0
        val hz = (upwardCrossings / (readoutMs / 1000.0)).roundToInt()
        return hz.coerceIn(50, 2400)
    }

    private fun downsampleWaveform(
        detrended: DoubleArray,
        targetPoints: Int,
        normScale: Double
    ): List<Float> {
        val result = ArrayList<Float>(targetPoints)
        val step = detrended.size.toDouble() / targetPoints
        for (i in 0 until targetPoints) {
            val start = (i * step).toInt().coerceIn(0, detrended.lastIndex)
            val end = (((i + 1) * step).toInt()).coerceIn(start + 1, detrended.size)
            var sum = 0.0
            for (j in start until end) sum += detrended[j]
            val avg = sum / (end - start)
            result.add((avg / normScale).toFloat().coerceIn(-1f, 1f))
        }
        return result
    }

    private fun classifySeverity(modulationPct: Float, confidence: ReadingConfidence): FlickerSeverity {
        if (confidence == ReadingConfidence.TOO_DARK) return FlickerSeverity.FLICKER_FREE
        return when {
            modulationPct < 5f -> FlickerSeverity.FLICKER_FREE
            modulationPct < 15f -> FlickerSeverity.LOW_RISK
            modulationPct < 35f -> FlickerSeverity.MODERATE_FLICKER
            else -> FlickerSeverity.SEVERE_FLICKER
        }
    }

    companion object {
        private const val TEMPORAL_WINDOW_SIZE = 20
        private const val WAVEFORM_POINTS = 48
        private const val DEFAULT_ISO = 640

        /**
         * Inspects Camera2 hardware capabilities so fast shutter speeds and ISO values
         * are safely clamped on every Android handset (including LEGACY/LIMITED devices).
         */
        @OptIn(ExperimentalCamera2Interop::class)
        fun inspectManualCapabilities(cameraInfo: CameraInfo): ManualSensorCapabilities {
            val c2Info = Camera2CameraInfo.from(cameraInfo)
            val capabilities = c2Info.getCameraCharacteristic(
                CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES
            ) ?: IntArray(0)
            val supportsManual = capabilities.contains(
                CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR
            )
            val exposureRange = c2Info.getCameraCharacteristic(
                CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE
            )
            val isoRange = c2Info.getCameraCharacteristic(
                CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE
            )
            return ManualSensorCapabilities(
                supportsManualSensor = supportsManual && exposureRange != null && isoRange != null,
                exposureRangeNs = exposureRange,
                isoRange = isoRange
            )
        }

        /**
         * Builds a CameraX ImageAnalysis use case pre-configured with Camera2Interop
         * to disable 50/60Hz antibanding and enforce a fast shutter speed for flicker detection.
         */
        @OptIn(ExperimentalCamera2Interop::class)
        fun buildFlickerAnalysisUseCase(
            executor: Executor,
            shutterSpeed: FlickerShutterSpeed = FlickerShutterSpeed.FAST_2000,
            iso: Int = DEFAULT_ISO,
            enableManualShutter: Boolean = true,
            shutterSpeedProvider: () -> FlickerShutterSpeed = { shutterSpeed },
            manualExposureActiveProvider: () -> Boolean = { enableManualShutter },
            onResult: (FlickerAnalysisResult) -> Unit
        ): ImageAnalysis {
            val builder = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)

            applyFlickerCamera2Options(
                extender = Camera2Interop.Extender(builder),
                shutterSpeed = shutterSpeed,
                iso = iso,
                enableManualShutter = enableManualShutter
            )

            return builder.build().apply {
                setAnalyzer(
                    executor,
                    LedFlickerAnalyzer(
                        shutterSpeedProvider = shutterSpeedProvider,
                        manualExposureActiveProvider = manualExposureActiveProvider,
                        onResult = onResult
                    )
                )
            }
        }

        /**
         * Applies identical Camera2Interop options onto the Preview use case so the user sees
         * live rolling-shutter flicker bands in the viewfinder alongside the luminance analysis.
         */
        @OptIn(ExperimentalCamera2Interop::class)
        fun buildFlickerPreviewUseCase(
            shutterSpeed: FlickerShutterSpeed = FlickerShutterSpeed.FAST_2000,
            iso: Int = DEFAULT_ISO,
            enableManualShutter: Boolean = true
        ): Preview {
            val builder = Preview.Builder()
            applyFlickerCamera2Options(
                extender = Camera2Interop.Extender(builder),
                shutterSpeed = shutterSpeed,
                iso = iso,
                enableManualShutter = enableManualShutter
            )
            return builder.build()
        }

        /**
         * Dynamically updates shutter speed and ISO on an already-bound CameraX Camera instance
         * using Camera2CameraControl (clamped to the device's physical sensor bounds).
         */
        @OptIn(ExperimentalCamera2Interop::class)
        fun updateShutterAndIsoLive(
            camera: Camera,
            shutterSpeed: FlickerShutterSpeed,
            targetIso: Int = DEFAULT_ISO
        ): Boolean {
            val caps = inspectManualCapabilities(camera.cameraInfo)
            val control = Camera2CameraControl.from(camera.cameraControl)

            val optionsBuilder = CaptureRequestOptions.Builder()
                .setCaptureRequestOption(
                    CaptureRequest.CONTROL_AE_ANTIBANDING_MODE,
                    CaptureRequest.CONTROL_AE_ANTIBANDING_MODE_OFF
                )
                .setCaptureRequestOption(
                    CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE,
                    CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF
                )

            if (caps.supportsManualSensor && caps.exposureRangeNs != null && caps.isoRange != null) {
                val clampedExposure = shutterSpeed.exposureTimeNs.coerceIn(
                    caps.exposureRangeNs.lower,
                    caps.exposureRangeNs.upper
                )
                val clampedIso = targetIso.coerceIn(
                    caps.isoRange.lower,
                    caps.isoRange.upper
                )
                optionsBuilder
                    .setCaptureRequestOption(
                        CaptureRequest.CONTROL_AE_MODE,
                        CaptureRequest.CONTROL_AE_MODE_OFF
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.SENSOR_EXPOSURE_TIME,
                        clampedExposure
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.SENSOR_SENSITIVITY,
                        clampedIso
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.SENSOR_FRAME_DURATION,
                        16_666_666L
                    )
                control.setCaptureRequestOptions(optionsBuilder.build())
                return true
            } else {
                // Fallback for devices without MANUAL_SENSOR capability: disable antibanding & lock AE
                optionsBuilder
                    .setCaptureRequestOption(
                        CaptureRequest.CONTROL_AE_MODE,
                        CaptureRequest.CONTROL_AE_MODE_ON
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.CONTROL_AE_LOCK,
                        true
                    )
                control.setCaptureRequestOptions(optionsBuilder.build())
                return false
            }
        }

        @OptIn(ExperimentalCamera2Interop::class)
        private fun <T> applyFlickerCamera2Options(
            extender: Camera2Interop.Extender<T>,
            shutterSpeed: FlickerShutterSpeed,
            iso: Int,
            enableManualShutter: Boolean
        ) {
            extender
                .setCaptureRequestOption(
                    CaptureRequest.CONTROL_AE_ANTIBANDING_MODE,
                    CaptureRequest.CONTROL_AE_ANTIBANDING_MODE_OFF
                )
                .setCaptureRequestOption(
                    CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE,
                    CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF
                )

            if (enableManualShutter) {
                extender
                    .setCaptureRequestOption(
                        CaptureRequest.CONTROL_AE_MODE,
                        CaptureRequest.CONTROL_AE_MODE_OFF
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.SENSOR_EXPOSURE_TIME,
                        shutterSpeed.exposureTimeNs
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.SENSOR_SENSITIVITY,
                        iso
                    )
                    .setCaptureRequestOption(
                        CaptureRequest.SENSOR_FRAME_DURATION,
                        16_666_666L
                    )
            }
        }
    }
}
