package com.lumaroom.meter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

enum class TimeOfDay(
    val label: String,
    val windowLabel: String,
    val luxMultiplier: Float,
    val recommendedKelvin: Int
) {
    DAY("Day", "6:00–11:00", 1.0f, 4500),
    NOON("Noon", "11:00–16:00", 1.15f, 5000),
    EVENING("Evening", "16:00–21:00", 0.65f, 2800),
    NIGHT("Night", "21:00–6:00", 0.30f, 2200);

    companion object {
        fun fromHour(hour24: Int): TimeOfDay = when (hour24) {
            in 6..10 -> DAY
            in 11..15 -> NOON
            in 16..20 -> EVENING
            else -> NIGHT
        }
    }
}

enum class RoomPresetCategory(val label: String) {
    SPECIALIZED("Specialized"),
    EVERYDAY("Everyday")
}

const val LUX_PER_FOOTCANDLE = 10.7639f

fun luxToFootCandles(lux: Int): Float = (lux.coerceAtLeast(0) / LUX_PER_FOOTCANDLE)

enum class RoomPreset(
    val label: String,
    val category: RoomPresetCategory,
    val targetLuxMin: Int,
    val targetLuxMax: Int,
    val targetFcMin: Int,
    val targetFcMax: Int,
    val recommendedKelvin: Int,
    val recommendedCri: String,
    val specialtyTip: String
) {
    HOME_OFFICE(
        label = "Home Office",
        category = RoomPresetCategory.SPECIALIZED,
        targetLuxMin = 350,
        targetLuxMax = 550,
        targetFcMin = 33,
        targetFcMax = 51,
        recommendedKelvin = 4000,
        recommendedCri = "CRI 90+",
        specialtyTip = "Hold desk ambient light within 33–51 fc at 4000K so monitors do not strain eyes against dark walls."
    ),
    WORKSHOP(
        label = "Workshop",
        category = RoomPresetCategory.SPECIALIZED,
        targetLuxMin = 500,
        targetLuxMax = 1000,
        targetFcMin = 46,
        targetFcMax = 93,
        recommendedKelvin = 5000,
        recommendedCri = "CRI 85+",
        specialtyTip = "High-output 46–93 fc 5000K shop lights sharpen tool edges, scribe marks, and bench visibility."
    ),
    ART_STUDIO(
        label = "Art Studio",
        category = RoomPresetCategory.SPECIALIZED,
        targetLuxMin = 750,
        targetLuxMax = 1200,
        targetFcMin = 70,
        targetFcMax = 111,
        recommendedKelvin = 5000,
        recommendedCri = "CRI 95+ (R9 > 80)",
        specialtyTip = "Use gallery-grade CRI 95+ 5000K lamps delivering 70–111 fc so pigments and fabrics stay color-true."
    ),
    LIVING_ROOM(
        label = "Living Room",
        category = RoomPresetCategory.EVERYDAY,
        targetLuxMin = 150,
        targetLuxMax = 300,
        targetFcMin = 14,
        targetFcMax = 28,
        recommendedKelvin = 3000,
        recommendedCri = "CRI 85+",
        specialtyTip = "Layer warm 3000K floor lamps with dimmed overhead lighting (14–28 fc) to avoid screen glare."
    ),
    KITCHEN(
        label = "Kitchen",
        category = RoomPresetCategory.EVERYDAY,
        targetLuxMin = 300,
        targetLuxMax = 500,
        targetFcMin = 28,
        targetFcMax = 46,
        recommendedKelvin = 3500,
        recommendedCri = "CRI 90+",
        specialtyTip = "Aim for 28–46 fc across prep counters with CRI 90+ under-cabinet strips to cut cutting-board shadows."
    ),
    BEDROOM(
        label = "Bedroom",
        category = RoomPresetCategory.EVERYDAY,
        targetLuxMin = 100,
        targetLuxMax = 180,
        targetFcMin = 9,
        targetFcMax = 17,
        recommendedKelvin = 2700,
        recommendedCri = "CRI 85+",
        specialtyTip = "Keep overhead light gentle (9–17 fc) at 2700K with shaded bedside lamps for sleep hygiene."
    ),
    BATHROOM_VANITY(
        label = "Vanity",
        category = RoomPresetCategory.EVERYDAY,
        targetLuxMin = 300,
        targetLuxMax = 550,
        targetFcMin = 28,
        targetFcMax = 51,
        recommendedKelvin = 3000,
        recommendedCri = "CRI 90+ (High R9)",
        specialtyTip = "Mount eye-level vertical sconces flanking the mirror (28–51 fc, 3000K) for true skin tones."
    ),
    READING_STUDY(
        label = "Reading",
        category = RoomPresetCategory.SPECIALIZED,
        targetLuxMin = 350,
        targetLuxMax = 600,
        targetFcMin = 33,
        targetFcMax = 56,
        recommendedKelvin = 3500,
        recommendedCri = "CRI 90+",
        specialtyTip = "Direct 33–56 fc from behind your shoulder at 3500K for crisp page contrast without glare."
    ),
    HOME_GYM(
        label = "Home Gym",
        category = RoomPresetCategory.SPECIALIZED,
        targetLuxMin = 300,
        targetLuxMax = 500,
        targetFcMin = 28,
        targetFcMax = 46,
        recommendedKelvin = 4500,
        recommendedCri = "CRI 85+",
        specialtyTip = "Even 28–46 fc diffused 4500K panels boost alertness without harsh overhead glare during workouts."
    ),
    INDOOR_PLANTS(
        label = "Plants",
        category = RoomPresetCategory.SPECIALIZED,
        targetLuxMin = 500,
        targetLuxMax = 2000,
        targetFcMin = 46,
        targetFcMax = 186,
        recommendedKelvin = 5000,
        recommendedCri = "Full-Spectrum",
        specialtyTip = "Keep foliage within 46–186 fc of indirect daylight or 5000K grow LEDs, with dark rest (<4 fc) overnight."
    );

    fun effectiveLuxMin(timeOfDay: TimeOfDay): Int = when {
        this == INDOOR_PLANTS && timeOfDay == TimeOfDay.NIGHT -> 0
        this == ART_STUDIO -> {
            val mult = when (timeOfDay) {
                TimeOfDay.DAY -> 1.0f
                TimeOfDay.NOON -> 1.05f
                TimeOfDay.EVENING -> 0.85f
                TimeOfDay.NIGHT -> 0.55f
            }
            ((targetLuxMin * mult) / 5f).toInt().coerceAtLeast(3) * 5
        }
        this == WORKSHOP -> {
            val mult = when (timeOfDay) {
                TimeOfDay.DAY -> 1.0f
                TimeOfDay.NOON -> 1.05f
                TimeOfDay.EVENING -> 0.85f
                TimeOfDay.NIGHT -> 0.60f
            }
            ((targetLuxMin * mult) / 5f).toInt().coerceAtLeast(3) * 5
        }
        else -> ((targetLuxMin * timeOfDay.luxMultiplier) / 5f).toInt().coerceAtLeast(3) * 5
    }

    fun effectiveLuxMax(timeOfDay: TimeOfDay): Int = when {
        this == INDOOR_PLANTS && timeOfDay == TimeOfDay.NIGHT -> 40
        this == ART_STUDIO -> {
            val mult = when (timeOfDay) {
                TimeOfDay.DAY -> 1.0f
                TimeOfDay.NOON -> 1.05f
                TimeOfDay.EVENING -> 0.85f
                TimeOfDay.NIGHT -> 0.55f
            }
            maxOf(effectiveLuxMin(timeOfDay) + 100, ((targetLuxMax * mult) / 5f).toInt() * 5)
        }
        this == WORKSHOP -> {
            val mult = when (timeOfDay) {
                TimeOfDay.DAY -> 1.0f
                TimeOfDay.NOON -> 1.05f
                TimeOfDay.EVENING -> 0.85f
                TimeOfDay.NIGHT -> 0.60f
            }
            maxOf(effectiveLuxMin(timeOfDay) + 80, ((targetLuxMax * mult) / 5f).toInt() * 5)
        }
        else -> maxOf(effectiveLuxMin(timeOfDay) + 30, ((targetLuxMax * timeOfDay.luxMultiplier) / 5f).toInt() * 5)
    }

    fun effectiveFcMin(timeOfDay: TimeOfDay): Int =
        if (this == INDOOR_PLANTS && timeOfDay == TimeOfDay.NIGHT) 0
        else (effectiveLuxMin(timeOfDay) / LUX_PER_FOOTCANDLE).toInt().coerceAtLeast(1)

    fun effectiveFcMax(timeOfDay: TimeOfDay): Int =
        (effectiveLuxMax(timeOfDay) / LUX_PER_FOOTCANDLE).toInt().coerceAtLeast(effectiveFcMin(timeOfDay) + 1)

    fun effectiveKelvin(timeOfDay: TimeOfDay): Int = when (this) {
        ART_STUDIO -> if (timeOfDay == TimeOfDay.NIGHT) 4500 else 5000
        WORKSHOP -> when (timeOfDay) {
            TimeOfDay.NIGHT -> 4000
            TimeOfDay.EVENING -> 4500
            else -> 5000
        }
        else -> when (timeOfDay) {
            TimeOfDay.EVENING, TimeOfDay.NIGHT -> timeOfDay.recommendedKelvin
            else -> ((recommendedKelvin + timeOfDay.recommendedKelvin) / 200) * 100
        }
    }
}

enum class TaskIlluminancePreset(
    val label: String,
    val shortLabel: String,
    val targetLuxMin: Int,
    val targetLuxMax: Int,
    val targetFcMin: Int,
    val targetFcMax: Int,
    val recommendedKelvin: Int,
    val recommendedCri: String,
    val guidance: String
) {
    READING(
        label = "Reading",
        shortLabel = "Reading",
        targetLuxMin = 350,
        targetLuxMax = 550,
        targetFcMin = 33,
        targetFcMax = 51,
        recommendedKelvin = 3500,
        recommendedCri = "CRI 90+",
        guidance = "Aim a 3500K lamp over your shoulder at 33–51 fc for crisp page contrast without glossy paper glare."
    ),
    DRAFTING(
        label = "Drafting",
        shortLabel = "Drafting",
        targetLuxMin = 750,
        targetLuxMax = 1200,
        targetFcMin = 70,
        targetFcMax = 111,
        recommendedKelvin = 5000,
        recommendedCri = "CRI 95+",
        guidance = "Deliver 70–111 fc of 5000K CRI 95+ task light across plans, blueprints, and fine technical line work."
    ),
    SCREEN_WORK(
        label = "Screen Work",
        shortLabel = "Screen Work",
        targetLuxMin = 300,
        targetLuxMax = 450,
        targetFcMin = 28,
        targetFcMax = 42,
        recommendedKelvin = 4000,
        recommendedCri = "CRI 90+",
        guidance = "Keep desk ambient light around 28–42 fc at 4000K to balance monitor brightness and cut eye fatigue."
    ),
    VIDEO_CALL(
        label = "Video Call",
        shortLabel = "Video Call",
        targetLuxMin = 450,
        targetLuxMax = 700,
        targetFcMin = 42,
        targetFcMax = 65,
        recommendedKelvin = 4500,
        recommendedCri = "CRI 90+",
        guidance = "Diffuse 42–65 fc of flicker-free 4500K front key light behind your camera for natural skin tones."
    ),
    FINE_CRAFT(
        label = "Fine Craft",
        shortLabel = "Fine Craft",
        targetLuxMin = 800,
        targetLuxMax = 1300,
        targetFcMin = 74,
        targetFcMax = 121,
        recommendedKelvin = 5000,
        recommendedCri = "CRI 95+",
        guidance = "Use high-output 74–121 fc 5000K task lamps for sewing, painting, electronics, and intricate detail work."
    ),
    EVENING_WIND_DOWN(
        label = "Evening Wind-Down",
        shortLabel = "Wind-Down",
        targetLuxMin = 50,
        targetLuxMax = 120,
        targetFcMin = 5,
        targetFcMax = 11,
        recommendedKelvin = 2400,
        recommendedCri = "CRI 85+",
        guidance = "Keep light gentle (5–11 fc) and ultra-warm (2400K) in the final hour before sleep to protect melatonin."
    )
}

enum class LightingVerdict(val label: String) {
    TOO_DIM("Too Dim"),
    OPTIMAL("Optimal"),
    TOO_BRIGHT("Too Bright")
}

class LuxSensorRepository(context: Context) {
    private val sensorManager =
        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val lightSensor: Sensor? =
        sensorManager.getDefaultSensor(Sensor.TYPE_LIGHT)

    val hasLightSensor: Boolean
        get() = lightSensor != null

    /**
     * Streams EMA-smoothed lux values from Sensor.TYPE_LIGHT (no runtime permissions required).
     * Automatically unregisters when collection stops (e.g., screen goes to background).
     */
    fun observeLux(smoothingAlpha: Float = 0.25f): Flow<Float> = callbackFlow {
        val sensor = lightSensor
        if (sensor == null) {
            close()
            return@callbackFlow
        }

        var smoothedLux = -1f

        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                val raw = event.values.firstOrNull()?.coerceAtLeast(0f) ?: return
                smoothedLux = if (smoothedLux < 0f) {
                    raw
                } else {
                    smoothedLux + smoothingAlpha * (raw - smoothedLux)
                }
                trySend(smoothedLux)
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }

        sensorManager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        awaitClose { sensorManager.unregisterListener(listener) }
    }
}
