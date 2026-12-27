package com.lumaroom.sensors

import android.graphics.ImageFormat
import android.hardware.camera2.CaptureRequest
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import java.util.concurrent.Executor
import kotlin.math.pow
import kotlin.math.roundToInt

enum class ReadingConfidence {
    GOOD,
    TOO_DARK,
    OVEREXPOSED
}

data class KelvinReading(
    val kelvin: Int,
    val confidence: ReadingConfidence,
    val label: String
)

/**
 * Stride-safe CameraX ImageAnalysis.Analyzer that samples the center 10% x 10% ROI
 * directly from YUV_420_888 ByteBuffers (zero Bitmap allocations) and computes CCT via McCamy's formula.
 */
class KelvinCameraAnalyzer(
    private val roiFraction: Float = 0.10f,
    private val sampleStep: Int = 2,
    private val throttleMs: Long = 250L,
    private val calibrationOffsetProvider: () -> Int = { 0 },
    private val onKelvinUpdated: (KelvinReading) -> Unit
) : ImageAnalysis.Analyzer {

    private var lastAnalyzedTimestamp = 0L
    private var smoothedKelvin = -1.0
    private val smoothingAlpha = 0.25

    override fun analyze(image: ImageProxy) {
        val now = System.currentTimeMillis()
        if (now - lastAnalyzedTimestamp < throttleMs) {
            image.close()
            return
        }

        try {
            if (image.format != ImageFormat.YUV_420_888 || image.planes.size < 3) {
                return
            }
            lastAnalyzedTimestamp = now

            val width = image.width
            val height = image.height
            val roiWidth = (width * roiFraction).toInt().coerceAtLeast(4)
            val roiHeight = (height * roiFraction).toInt().coerceAtLeast(4)
            val startX = (width - roiWidth) / 2
            val startY = (height - roiHeight) / 2
            val endX = (startX + roiWidth).coerceAtMost(width)
            val endY = (startY + roiHeight).coerceAtMost(height)

            val yPlane = image.planes[0]
            val uPlane = image.planes[1]
            val vPlane = image.planes[2]

            val yBuffer = yPlane.buffer
            val uBuffer = uPlane.buffer
            val vBuffer = vPlane.buffer

            var sumY = 0.0
            var sumR = 0.0
            var sumG = 0.0
            var sumB = 0.0
            var pixelCount = 0

            for (y in startY until endY step sampleStep) {
                val uvY = y / 2
                for (x in startX until endX step sampleStep) {
                    val uvX = x / 2
                    val yIndex = y * yPlane.rowStride + x * yPlane.pixelStride
                    val uIndex = uvY * uPlane.rowStride + uvX * uPlane.pixelStride
                    val vIndex = uvY * vPlane.rowStride + uvX * vPlane.pixelStride

                    if (yIndex >= yBuffer.limit() ||
                        uIndex >= uBuffer.limit() ||
                        vIndex >= vBuffer.limit()
                    ) continue

                    val yVal = (yBuffer.get(yIndex).toInt() and 0xFF).toDouble()
                    val uVal = (uBuffer.get(uIndex).toInt() and 0xFF) - 128.0
                    val vVal = (vBuffer.get(vIndex).toInt() and 0xFF) - 128.0

                    val r = (yVal + 1.402 * vVal).coerceIn(0.0, 255.0)
                    val g = (yVal - 0.344136 * uVal - 0.714136 * vVal).coerceIn(0.0, 255.0)
                    val b = (yVal + 1.772 * uVal).coerceIn(0.0, 255.0)

                    sumY += yVal
                    sumR += r
                    sumG += g
                    sumB += b
                    pixelCount++
                }
            }

            if (pixelCount == 0) return

            val avgY = sumY / pixelCount
            val confidence = when {
                avgY < 20.0 -> ReadingConfidence.TOO_DARK
                avgY > 245.0 -> ReadingConfidence.OVEREXPOSED
                else -> ReadingConfidence.GOOD
            }

            val rawKelvin = srgbToKelvin(
                r = sumR / pixelCount,
                g = sumG / pixelCount,
                b = sumB / pixelCount
            ) + calibrationOffsetProvider()

            val clampedKelvin = rawKelvin.coerceIn(1800.0, 10000.0)
            smoothedKelvin = if (smoothedKelvin < 0.0) {
                clampedKelvin
            } else {
                smoothedKelvin + smoothingAlpha * (clampedKelvin - smoothedKelvin)
            }

            val finalKelvin = smoothedKelvin.roundToInt()
            onKelvinUpdated(
                KelvinReading(
                    kelvin = finalKelvin,
                    confidence = confidence,
                    label = kelvinToLabel(finalKelvin)
                )
            )
        } finally {
            image.close()
        }
    }

    private fun srgbToKelvin(r: Double, g: Double, b: Double): Double {
        val rl = linearizeChannel(r / 255.0)
        val gl = linearizeChannel(g / 255.0)
        val bl = linearizeChannel(b / 255.0)

        val x = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl
        val y = 0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl
        val z = 0.0193339 * rl + 0.1191920 * gl + 0.9503041 * bl

        val sum = x + y + z
        if (sum <= 0.0001) return 4000.0

        val xc = x / sum
        val yc = y / sum
        val denominator = 0.1858 - yc
        if (denominator == 0.0) return 4000.0

        val n = (xc - 0.3320) / denominator
        return (449.0 * n.pow(3)) + (3525.0 * n.pow(2)) + (6823.3 * n) + 5520.33
    }

    private fun linearizeChannel(c: Double): Double =
        if (c <= 0.04045) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)

    companion object {
        fun kelvinToLabel(kelvin: Int): String = when {
            kelvin < 2500 -> "Candlelight"
            kelvin < 3100 -> "Warm White"
            kelvin < 3800 -> "Soft Neutral"
            kelvin < 4600 -> "Neutral White"
            kelvin < 5800 -> "Daylight"
            else -> "Cool Daylight"
        }

        @OptIn(ExperimentalCamera2Interop::class)
        fun buildKelvinAnalysisUseCase(
            executor: Executor,
            calibrationOffsetProvider: () -> Int = { 0 },
            onKelvinUpdated: (KelvinReading) -> Unit
        ): ImageAnalysis {
            val builder = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)

            // Lock Auto White Balance to Daylight so warm/cool room tints remain intact
            Camera2Interop.Extender(builder).setCaptureRequestOption(
                CaptureRequest.CONTROL_AWB_MODE,
                CaptureRequest.CONTROL_AWB_MODE_DAYLIGHT
            )

            return builder.build().apply {
                setAnalyzer(
                    executor,
                    KelvinCameraAnalyzer(
                        calibrationOffsetProvider = calibrationOffsetProvider,
                        onKelvinUpdated = onKelvinUpdated
                    )
                )
            }
        }
    }
}
