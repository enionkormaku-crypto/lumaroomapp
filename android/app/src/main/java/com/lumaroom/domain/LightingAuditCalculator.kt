package com.lumaroom.domain

import com.lumaroom.meter.LightingVerdict
import com.lumaroom.meter.RoomPreset
import com.lumaroom.sensors.KelvinCameraAnalyzer
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

data class BulbOption(
    val id: String,
    val name: String,
    val lumensEach: Int,
    val wattsEach: Double,
    val unitLabel: String,
    val countNeeded: Int,
    val totalLumens: Int,
    val totalWatts: Double,
    val monthlyKwh: Double,
    val monthlyCostUsd: Double,
    val annualKwh: Double,
    val annualCostUsd: Double
)

enum class LegacyBulbType(val label: String, val lumensPerWatt: Double) {
    INCANDESCENT("Incandescent", 13.5),
    HALOGEN("Halogen", 18.5),
    CFL("CFL", 57.0)
}

data class EnergySavingsSummary(
    val comparedLumens: Int,
    val ledWatts: Double,
    val legacyWatts: Double,
    val ledMonthlyKwh: Double,
    val ledAnnualKwh: Double,
    val legacyAnnualKwh: Double,
    val ledMonthlyCostUsd: Double,
    val legacyMonthlyCostUsd: Double,
    val monthlyCostSavedUsd: Double,
    val ledAnnualCostUsd: Double,
    val legacyAnnualCostUsd: Double,
    val annualKwhSaved: Double,
    val annualCostSavedUsd: Double,
    val fiveYearSavingsUsd: Double,
    val co2SavedKgYear: Double,
    val powerReductionPct: Int
)

enum class UniformityGrade(val label: String) {
    EVEN("Even Distribution"),
    MODERATE("Moderate Contrast"),
    UNEVEN("Uneven Corners")
}

data class DarkestCornerRecommendation(
    val cornerIndex: Int,
    val cornerName: String,
    val cornerLux: Int,
    val dropBelowAveragePct: Int,
    val dropBelowCenterPct: Int,
    val recommendedLampLumens: Int,
    val headline: String,
    val recommendation: String
)

data class RoomAuditResult(
    val averageLux: Int,
    val minLux: Int,
    val maxLux: Int,
    val uniformityRatio: Float,
    val uniformityPercent: Int,
    val uniformityGrade: UniformityGrade,
    val verdict: LightingVerdict,
    val percentDelta: Int,
    val estimatedUsefulLumens: Int,
    val lumenGap: Int,
    val darkestCorner: DarkestCornerRecommendation,
    val darkSpotInsight: String,
    val plainEnglishVerdict: String,
    val bulbOptions: List<BulbOption>
)

data class ColorClashVerdict(
    val deltaK: Int,
    val isClash: Boolean,
    val isNoticeableShift: Boolean,
    val headline: String,
    val advice: String
)

object LightingAuditCalculator {

    private data class BulbTemplate(
        val id: String,
        val name: String,
        val lumensEach: Int,
        val wattsEach: Double,
        val unitLabel: String
    )

    private val catalog = listOf(
        BulbTemplate("led-600", "600 lm LED Bulb (40W eq.)", 600, 6.5, "bulbs"),
        BulbTemplate("led-800", "800 lm LED Bulb (60W eq.)", 800, 9.0, "bulbs"),
        BulbTemplate("led-1100", "1,100 lm LED Bulb (75W eq.)", 1100, 12.0, "bulbs"),
        BulbTemplate("led-1600", "1,600 lm LED Bulb (100W eq.)", 1600, 16.0, "bulbs"),
        BulbTemplate("panel-2400", "2,400 lm Ceiling LED Panel", 2400, 24.0, "panels"),
        BulbTemplate("strip-1000", "LED Strip (1,000 lm / m)", 1000, 10.0, "meters")
    )

    private val spotLabels = listOf(
        "Corner 1 (Front-Left)",
        "Corner 2 (Front-Right)",
        "Room Center",
        "Corner 3 (Back-Left)",
        "Corner 4 (Back-Right)"
    )

    fun evaluateRoom(
        spotReadingsLux: List<Int>,
        areaSqMeters: Float,
        preset: RoomPreset,
        hoursPerDay: Int = 4,
        ratePerKwh: Double = 0.16
    ): RoomAuditResult {
        val safeSpots = if (spotReadingsLux.isNotEmpty()) spotReadingsLux else listOf(185)
        val safeArea = areaSqMeters.coerceAtLeast(1f)
        val avgLux = safeSpots.average().roundToInt()
        val minLux = safeSpots.min()
        val maxLux = safeSpots.max()

        // IES / EN 12464-1 Room Uniformity Ratio U0 = Emin / Eavg
        val uniformityRatio = if (avgLux > 0) (minLux.toFloat() / avgLux.toFloat()).coerceIn(0f, 1f) else 0f
        val uniformityPct = (uniformityRatio * 100f).roundToInt()
        val uniformityGrade = when {
            uniformityRatio >= 0.70f -> UniformityGrade.EVEN
            uniformityRatio >= 0.50f -> UniformityGrade.MODERATE
            else -> UniformityGrade.UNEVEN
        }

        val targetMid = (preset.targetLuxMin + preset.targetLuxMax) / 2f
        val estimatedUsefulLumens = (avgLux * safeArea).roundToInt()
        val lumenGap = ((targetMid - avgLux) * safeArea).roundToInt().coerceAtLeast(0)

        val verdict = when {
            avgLux < preset.targetLuxMin -> LightingVerdict.TOO_DIM
            avgLux > preset.targetLuxMax -> LightingVerdict.TOO_BRIGHT
            else -> LightingVerdict.OPTIMAL
        }

        val percentDelta = when (verdict) {
            LightingVerdict.TOO_DIM ->
                -(((preset.targetLuxMin - avgLux).toFloat() / preset.targetLuxMin) * 100f).roundToInt()
            LightingVerdict.TOO_BRIGHT ->
                (((avgLux - preset.targetLuxMax).toFloat() / preset.targetLuxMax) * 100f).roundToInt()
            LightingVerdict.OPTIMAL -> 0
        }

        // Identify the darkest corner specifically (indices 0, 1, 3, 4 when 5-point scan is present)
        val cornerIndices = if (safeSpots.size >= 5) listOf(0, 1, 3, 4) else safeSpots.indices.toList()
        val darkestCornerIdx = cornerIndices.minByOrNull { safeSpots[it] } ?: 0
        val darkestCornerLux = safeSpots[darkestCornerIdx]
        val darkestCornerName = spotLabels.getOrElse(darkestCornerIdx) { "Corner ${darkestCornerIdx + 1}" }
        val centerLux = safeSpots.getOrElse(2) { maxLux }

        val dropBelowAvgPct = if (avgLux > 0) {
            (((avgLux - darkestCornerLux).toFloat() / avgLux) * 100f).roundToInt().coerceAtLeast(0)
        } else 0
        val dropBelowCenterPct = if (centerLux > 0) {
            (((centerLux - darkestCornerLux).toFloat() / centerLux) * 100f).roundToInt().coerceAtLeast(0)
        } else 0

        // Estimate supplemental lumens for that quadrant (~25% of floor area) to bring corner to target
        val targetCornerFloor = max(preset.targetLuxMin, (avgLux * 0.75f).roundToInt())
        val rawCornerLumenNeed = ((targetCornerFloor - darkestCornerLux).coerceAtLeast(0) * (safeArea * 0.28f)).roundToInt()
        val recommendedLampLumens = when {
            rawCornerLumenNeed <= 0 && uniformityRatio >= 0.70f -> 0
            rawCornerLumenNeed <= 500 -> 450
            rawCornerLumenNeed <= 750 -> 600
            rawCornerLumenNeed <= 1000 -> 800
            else -> 1100
        }

        val darkestCorner = if (uniformityRatio >= 0.70f && darkestCornerLux >= preset.targetLuxMin) {
            DarkestCornerRecommendation(
                cornerIndex = darkestCornerIdx,
                cornerName = darkestCornerName,
                cornerLux = darkestCornerLux,
                dropBelowAveragePct = dropBelowAvgPct,
                dropBelowCenterPct = dropBelowCenterPct,
                recommendedLampLumens = 0,
                headline = "Balanced Corners (${"%.2f".format(uniformityRatio)} U₀)",
                recommendation = "$darkestCornerName ($darkestCornerLux lx) is your dimmest corner, staying within $dropBelowAvgPct% of the room average ($avgLux lx). No supplemental corner fixture needed."
            )
        } else {
            val lampType = when (preset) {
                RoomPreset.HOME_OFFICE -> "task or floor uplight"
                RoomPreset.WORKSHOP -> "linkable 4ft LED shop light or linear workbench fixture"
                RoomPreset.ART_STUDIO -> "high-CRI 95+ track spotlight or articulating studio lamp"
                RoomPreset.KITCHEN -> "under-cabinet LED strip or directional pendant"
                RoomPreset.BEDROOM -> "warm shaded bedside or corner floor lamp"
                RoomPreset.BATHROOM_VANITY -> "damp-rated vertical vanity sconce or backlit mirror"
                RoomPreset.READING_STUDY -> "adjustable swing-arm reading floor lamp"
                RoomPreset.HOME_GYM -> "diffused flush-mount LED ceiling panel"
                RoomPreset.INDOOR_PLANTS -> "full-spectrum clip-on grow lamp"
                RoomPreset.LIVING_ROOM -> "floor uplight or table lamp"
            }
            DarkestCornerRecommendation(
                cornerIndex = darkestCornerIdx,
                cornerName = darkestCornerName,
                cornerLux = darkestCornerLux,
                dropBelowAveragePct = dropBelowAvgPct,
                dropBelowCenterPct = dropBelowCenterPct,
                recommendedLampLumens = recommendedLampLumens,
                headline = "Brighten $darkestCornerName ($darkestCornerLux lx)",
                recommendation = "$darkestCornerName is $dropBelowAvgPct% dimmer than the room average ($avgLux lx) and $dropBelowCenterPct% below Center ($centerLux lx). Add a ~$recommendedLampLumens lm $lampType at ${preset.recommendedKelvin}K to raise uniformity above 0.70."
            )
        }

        val darkSpotInsight = darkestCorner.recommendation

        val bulbs800 = max(1, ceil(lumenGap / 800.0).toInt())
        val plainVerdict = when (verdict) {
            LightingVerdict.TOO_DIM ->
                "Your ${preset.label.lowercase()} is ${abs(percentDelta)}% below target. Add roughly %,d lumens ($bulbs800 × 800 lm LEDs at ${preset.recommendedKelvin}K)."
                    .format(lumenGap)
            LightingVerdict.TOO_BRIGHT ->
                "Your ${preset.label.lowercase()} is $percentDelta% brighter than the recommended range. Consider dimming or warm diffusers."
            LightingVerdict.OPTIMAL ->
                "Your ${preset.label.lowercase()} meets the ${preset.targetLuxMin}–${preset.targetLuxMax} lx standard with %,d useful lumens."
                    .format(estimatedUsefulLumens)
        }

        val bulbOptions = catalog.map { tpl ->
            val count = if (lumenGap > 0) max(1, ceil(lumenGap.toDouble() / tpl.lumensEach).toInt()) else 0
            val totalLumens = count * tpl.lumensEach
            val totalWatts = count * tpl.wattsEach
            val annualKwh = (totalWatts * hoursPerDay * 365.0) / 1000.0
            val monthlyKwh = annualKwh / 12.0
            BulbOption(
                id = tpl.id,
                name = tpl.name,
                lumensEach = tpl.lumensEach,
                wattsEach = tpl.wattsEach,
                unitLabel = tpl.unitLabel,
                countNeeded = count,
                totalLumens = totalLumens,
                totalWatts = totalWatts,
                monthlyKwh = monthlyKwh,
                monthlyCostUsd = monthlyKwh * ratePerKwh,
                annualKwh = annualKwh,
                annualCostUsd = annualKwh * ratePerKwh
            )
        }

        return RoomAuditResult(
            averageLux = avgLux,
            minLux = minLux,
            maxLux = maxLux,
            uniformityRatio = uniformityRatio,
            uniformityPercent = uniformityPct,
            uniformityGrade = uniformityGrade,
            verdict = verdict,
            percentDelta = percentDelta,
            estimatedUsefulLumens = estimatedUsefulLumens,
            lumenGap = lumenGap,
            darkestCorner = darkestCorner,
            darkSpotInsight = darkSpotInsight,
            plainEnglishVerdict = plainVerdict,
            bulbOptions = bulbOptions
        )
    }

    fun calculateEnergySavings(
        selectedBulb: BulbOption,
        lumenGap: Int,
        estimatedUsefulLumens: Int,
        legacyType: LegacyBulbType,
        hoursPerDay: Int,
        ratePerKwh: Double
    ): EnergySavingsSummary {
        val isGapMode = lumenGap > 0 && selectedBulb.countNeeded > 0
        val comparedLumens = if (isGapMode) selectedBulb.totalLumens else max(800, estimatedUsefulLumens)
        val ledWatts = if (isGapMode) selectedBulb.totalWatts else comparedLumens / 90.0
        val legacyWatts = max(ledWatts, comparedLumens / legacyType.lumensPerWatt)

        val ledKwh = (ledWatts * hoursPerDay * 365.0) / 1000.0
        val legacyKwh = (legacyWatts * hoursPerDay * 365.0) / 1000.0
        val ledMonthlyKwh = ledKwh / 12.0
        val savedKwh = (legacyKwh - ledKwh).coerceAtLeast(0.0)
        val savedCost = savedKwh * ratePerKwh
        val reductionPct = if (legacyWatts > 0) (((legacyWatts - ledWatts) / legacyWatts) * 100.0).roundToInt() else 0

        return EnergySavingsSummary(
            comparedLumens = comparedLumens,
            ledWatts = ledWatts,
            legacyWatts = legacyWatts,
            ledMonthlyKwh = ledMonthlyKwh,
            ledAnnualKwh = ledKwh,
            legacyAnnualKwh = legacyKwh,
            ledMonthlyCostUsd = ledMonthlyKwh * ratePerKwh,
            legacyMonthlyCostUsd = (legacyKwh / 12.0) * ratePerKwh,
            monthlyCostSavedUsd = savedCost / 12.0,
            ledAnnualCostUsd = ledKwh * ratePerKwh,
            legacyAnnualCostUsd = legacyKwh * ratePerKwh,
            annualKwhSaved = savedKwh,
            annualCostSavedUsd = savedCost,
            fiveYearSavingsUsd = savedCost * 5.0,
            co2SavedKgYear = savedKwh * 0.39,
            powerReductionPct = reductionPct
        )
    }

    fun evaluateColorClash(kelvinA: Int, kelvinB: Int): ColorClashVerdict {
        val delta = abs(kelvinA - kelvinB)
        val avg = ((kelvinA + kelvinB) / 200) * 100
        val target = when {
            avg < 3200 -> 2700
            avg < 3800 -> 3000
            avg < 4500 -> 4000
            else -> 5000
        }

        return when {
            delta <= 400 -> ColorClashVerdict(
                deltaK = delta,
                isClash = false,
                isNoticeableShift = false,
                headline = "Harmonious Match ($delta K apart)",
                advice = "Both fixtures share a cohesive tone (${KelvinCameraAnalyzer.kelvinToLabel(kelvinA)} & ${KelvinCameraAnalyzer.kelvinToLabel(kelvinB)})."
            )
            delta <= 900 -> ColorClashVerdict(
                deltaK = delta,
                isClash = false,
                isNoticeableShift = true,
                headline = "Noticeable Shift ($delta K apart)",
                advice = "Mild warm/cool contrast visible on white walls. Standardize both near ${target}K."
            )
            else -> ColorClashVerdict(
                deltaK = delta,
                isClash = true,
                isNoticeableShift = false,
                headline = "Color Clash: ${kelvinA}K vs ${kelvinB}K",
                advice = "Mixing warm and cool light ($delta K gap) causes visual fatigue. Swap one bulb to ${target}K."
            )
        }
    }
}
