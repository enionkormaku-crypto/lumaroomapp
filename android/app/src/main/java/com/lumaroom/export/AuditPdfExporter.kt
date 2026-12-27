package com.lumaroom.export

import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import com.lumaroom.data.RoomAuditEntity
import com.lumaroom.domain.LightingAuditCalculator
import com.lumaroom.domain.UniformityGrade
import com.lumaroom.meter.LightingVerdict
import com.lumaroom.meter.RoomPreset
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Generates a crisp 1-page offline PDF lighting audit using Android's built-in PdfDocument API
 * (zero third-party library bloat) including Room Uniformity Ratio (U0), highlighted darkest
 * corner on the 5-point vector floorplan, and actionable corner lighting recommendation.
 */
object AuditPdfExporter {

    fun exportAndShare(
        context: Context,
        audit: RoomAuditEntity,
        hoursPerDay: Int = 4,
        ratePerKwh: Double = 0.16,
        currencySymbol: String = "$"
    ) {
        val preset = RoomPreset.entries.firstOrNull { it.name == audit.presetName }
            ?: RoomPreset.HOME_OFFICE
        val result = LightingAuditCalculator.evaluateRoom(
            spotReadingsLux = audit.spotList(),
            areaSqMeters = audit.areaSqMeters,
            preset = preset,
            hoursPerDay = hoursPerDay,
            ratePerKwh = ratePerKwh
        )

        val document = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(595, 842, 1).create() // A4 at 72 dpi
        val page = document.startPage(pageInfo)
        val canvas = page.canvas

        val headerBg = Paint().apply { color = Color.rgb(17, 22, 29) }
        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 20f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val subtitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(203, 213, 225)
            textSize = 10.5f
        }
        val headingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(17, 22, 29)
            textSize = 14f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(100, 116, 139)
            textSize = 8.5f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val bodyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(51, 65, 85)
            textSize = 10f
        }
        val monoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(17, 22, 29)
            textSize = 10.5f
            typeface = Typeface.MONOSPACE
        }
        val monoBoldPaint = Paint(monoPaint).apply {
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }

        // Top Banner
        canvas.drawRect(0f, 0f, 595f, 80f, headerBg)
        canvas.drawText("LumaRoom", 40f, 36f, titlePaint)
        canvas.drawText("Room Lighting Audit & LED Bulb Specification", 40f, 56f, subtitlePaint)
        val dateStr = SimpleDateFormat("MMM d, yyyy", Locale.US).format(Date(audit.updatedAtEpochMs))
        val metaText = "$dateStr · ${preset.label} · ${"%.1f".format(audit.areaSqMeters)} m²"
        canvas.drawText(metaText, 555f - subtitlePaint.measureText(metaText), 56f, subtitlePaint)

        // Room Title & Verdict
        var y = 114f
        canvas.drawText(audit.name, 40f, y, headingPaint)
        y += 20f

        val verdictColor = when (result.verdict) {
            LightingVerdict.OPTIMAL -> Color.rgb(5, 150, 105)
            LightingVerdict.TOO_DIM -> Color.rgb(180, 83, 9)
            LightingVerdict.TOO_BRIGHT -> Color.rgb(185, 28, 28)
        }
        val verdictPaint = Paint(headingPaint).apply {
            color = verdictColor
            textSize = 12.5f
        }
        canvas.drawText(
            "Verdict: ${result.verdict.label} · Average ${result.averageLux} lx (Target ${preset.targetLuxMin}–${preset.targetLuxMax} lx)",
            40f,
            y,
            verdictPaint
        )
        y += 16f
        y = drawWrappedText(canvas, result.plainEnglishVerdict, 40f, y, 515f, 14f, bodyPaint)

        // 4 KPI Summary Strip (including Room Uniformity Ratio U0)
        y += 12f
        val cardW = 122f
        val cardGap = 9f
        val cardFill = Paint().apply { color = Color.rgb(248, 250, 252) }
        val cardStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(226, 232, 240)
            style = Paint.Style.STROKE
            strokeWidth = 1f
        }

        val avgFc = (result.averageLux / 10.7639f).toInt()
        val kpis = listOf(
            Triple(
                "AVG ILLUMINANCE",
                "${result.averageLux} lx ($avgFc fc)",
                "Target ${preset.targetFcMin}-${preset.targetFcMax} fc"
            ),
            Triple(
                "USEFUL LUMENS",
                "%,d lm".format(result.estimatedUsefulLumens),
                if (result.lumenGap > 0) "Gap +%,d lm".format(result.lumenGap) else "Target achieved"
            ),
            Triple(
                "COLOR TEMP",
                "${audit.measuredKelvin} K",
                "Rec. ${preset.recommendedKelvin}K · ${preset.recommendedCri}"
            ),
            Triple(
                "UNIFORMITY (U0)",
                "${"%.2f".format(result.uniformityRatio)} (${result.uniformityPercent}%)",
                result.uniformityGrade.label
            )
        )

        kpis.forEachIndexed { idx, (label, value, sub) ->
            val left = 40f + idx * (cardW + cardGap)
            val rect = RectF(left, y, left + cardW, y + 58f)
            canvas.drawRoundRect(rect, 6f, 6f, cardFill)
            canvas.drawRoundRect(rect, 6f, 6f, cardStroke)
            canvas.drawText(label, left + 10f, y + 16f, labelPaint)
            canvas.drawText(value, left + 10f, y + 35f, monoBoldPaint)
            val subPaint = Paint(bodyPaint).apply {
                textSize = 8.5f
                color = if (idx == 3) {
                    when (result.uniformityGrade) {
                        UniformityGrade.EVEN -> Color.rgb(5, 150, 105)
                        UniformityGrade.MODERATE -> Color.rgb(180, 83, 9)
                        UniformityGrade.UNEVEN -> Color.rgb(185, 28, 28)
                    }
                } else {
                    Color.rgb(100, 116, 139)
                }
            }
            canvas.drawText(sub, left + 10f, y + 49f, subPaint)
        }

        // 5-Point Vector Floorplan + Darkest-Corner Callout
        y += 84f
        canvas.drawText("5-Point Spatial Lux Map & Uniformity", 40f, y, headingPaint)
        y += 14f

        val mapRect = RectF(40f, y, 284f, y + 158f)
        val mapStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(148, 163, 184)
            style = Paint.Style.STROKE
            strokeWidth = 1.5f
        }
        canvas.drawRoundRect(mapRect, 8f, 8f, cardFill)
        canvas.drawRoundRect(mapRect, 8f, 8f, mapStroke)

        val coords = listOf(
            Pair(0.18f, 0.22f),
            Pair(0.82f, 0.22f),
            Pair(0.50f, 0.50f),
            Pair(0.18f, 0.78f),
            Pair(0.82f, 0.78f)
        )
        val spotLux = audit.spotList()
        val pinNumberPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 9.5f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val darkestRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(217, 119, 6)
            style = Paint.Style.STROKE
            strokeWidth = 2f
            pathEffect = DashPathEffect(floatArrayOf(4f, 3f), 0f)
        }

        coords.forEachIndexed { idx, (fx, fy) ->
            val lux = spotLux.getOrElse(idx) { result.averageLux }
            val cx = mapRect.left + fx * mapRect.width()
            val cy = mapRect.top + fy * mapRect.height()
            val isDarkestCorner = idx == result.darkestCorner.cornerIndex

            if (isDarkestCorner) {
                canvas.drawCircle(cx, cy, 17f, darkestRingPaint)
            }
            val pinPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = when {
                    lux < preset.targetLuxMin -> Color.rgb(217, 119, 6)
                    lux > preset.targetLuxMax -> Color.rgb(220, 38, 38)
                    else -> Color.rgb(5, 150, 105)
                }
            }
            canvas.drawCircle(cx, cy, 11.5f, pinPaint)
            canvas.drawText("${idx + 1}", cx, cy + 3.5f, pinNumberPaint)

            val luxLabel = "${lux} lx"
            canvas.drawText(luxLabel, cx - monoPaint.measureText(luxLabel) / 2f, cy + 25f, monoPaint)
        }

        // Right-side Uniformity & Darkest-Corner Recommendation Card
        val rightX = 302f
        val rightW = 253f
        val calloutFill = Paint().apply {
            color = when (result.uniformityGrade) {
                UniformityGrade.EVEN -> Color.rgb(236, 253, 245)
                UniformityGrade.MODERATE -> Color.rgb(255, 251, 235)
                UniformityGrade.UNEVEN -> Color.rgb(254, 242, 242)
            }
        }
        val calloutBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = when (result.uniformityGrade) {
                UniformityGrade.EVEN -> Color.rgb(167, 243, 208)
                UniformityGrade.MODERATE -> Color.rgb(253, 230, 138)
                UniformityGrade.UNEVEN -> Color.rgb(254, 202, 202)
            }
            style = Paint.Style.STROKE
            strokeWidth = 1f
        }
        val calloutRect = RectF(rightX, y, rightX + rightW, y + 158f)
        canvas.drawRoundRect(calloutRect, 8f, 8f, calloutFill)
        canvas.drawRoundRect(calloutRect, 8f, 8f, calloutBorder)

        val calloutHeading = Paint(headingPaint).apply { textSize = 11.5f }
        var cy = y + 20f
        canvas.drawText("DARKEST-CORNER RECOMMENDATION", rightX + 12f, cy, labelPaint)
        cy += 16f
        canvas.drawText(result.darkestCorner.headline, rightX + 12f, cy, calloutHeading)
        cy += 16f
        cy = drawWrappedText(
            canvas,
            result.darkestCorner.recommendation,
            rightX + 12f,
            cy,
            rightW - 24f,
            13.5f,
            bodyPaint
        )
        cy += 10f
        canvas.drawText(
            "Range: ${result.minLux}–${result.maxLux} lx · U0 = ${"%.2f".format(result.uniformityRatio)}",
            rightX + 12f,
            (y + 144f).coerceAtLeast(cy),
            monoPaint
        )

        // Bulb Shopping List Table
        y += 188f
        canvas.drawText("LED Bulb Shopping Options (${preset.recommendedKelvin}K Recommended)", 40f, y, headingPaint)
        y += 22f
        canvas.drawText("Option", 40f, y, monoBoldPaint)
        canvas.drawText("Qty", 265f, y, monoBoldPaint)
        canvas.drawText("Output", 330f, y, monoBoldPaint)
        canvas.drawText("Power", 405f, y, monoBoldPaint)
        canvas.drawText("Est. / Mo", 475f, y, monoBoldPaint)
        y += 9f
        canvas.drawLine(40f, y, 555f, y, mapStroke)

        result.bulbOptions.forEach { opt ->
            y += 22f
            canvas.drawText(opt.name, 40f, y, bodyPaint)
            canvas.drawText("${opt.countNeeded} ${opt.unitLabel}", 265f, y, monoPaint)
            canvas.drawText("%,d lm".format(opt.totalLumens), 330f, y, monoPaint)
            canvas.drawText("${"%.1f".format(opt.totalWatts)} W", 405f, y, monoPaint)
            canvas.drawText("$currencySymbol${"%.2f".format(opt.monthlyCostUsd)}/mo", 475f, y, monoPaint)
        }

        // Footer
        val footerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(148, 163, 184)
            textSize = 9.5f
        }
        canvas.drawText(
            "Audited offline with LumaRoom · Tariff: $hoursPerDay hrs/day @ $currencySymbol${"%.2f".format(ratePerKwh)}/kWh",
            40f,
            812f,
            footerPaint
        )

        document.finishPage(page)

        val reportsDir = File(context.cacheDir, "reports").apply { mkdirs() }
        val safeName = audit.name.lowercase(Locale.US).replace(Regex("[^a-z0-9]+"), "-").ifBlank { "room" }
        val pdfFile = File(reportsDir, "lumaroom-audit-$safeName.pdf")
        FileOutputStream(pdfFile).use { out -> document.writeTo(out) }
        document.close()

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", pdfFile)
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "LumaRoom Lighting Audit — ${audit.name}")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Share Lighting Audit PDF"))
    }

    private fun drawWrappedText(
        canvas: Canvas,
        text: String,
        x: Float,
        startY: Float,
        maxWidth: Float,
        lineHeight: Float,
        paint: Paint
    ): Float {
        val words = text.split(" ")
        var line = StringBuilder()
        var y = startY
        for (word in words) {
            val candidate = if (line.isEmpty()) word else "$line $word"
            if (paint.measureText(candidate) <= maxWidth) {
                line = StringBuilder(candidate)
            } else {
                canvas.drawText(line.toString(), x, y, paint)
                y += lineHeight
                line = StringBuilder(word)
            }
        }
        if (line.isNotEmpty()) {
            canvas.drawText(line.toString(), x, y, paint)
            y += lineHeight
        }
        return y
    }
}
