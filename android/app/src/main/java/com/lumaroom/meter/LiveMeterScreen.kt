package com.lumaroom.meter

import android.media.AudioManager
import android.media.ToneGenerator
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin

private val AmberDim = Color(0xFFD97706)
private val EmeraldOptimal = Color(0xFF059669)
private val RoseBright = Color(0xFFDC2626)
private val TargetZoneBand = Color(0xFFA7F3D0)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LiveMeterScreen(
    viewModel: LiveMeterViewModel,
    isProUnlocked: Boolean = false,
    onOpenCalibration: () -> Unit,
    onOpenColorTemp: () -> Unit,
    onStartRoomAudit: (RoomPreset) -> Unit,
    onOpenPaywall: () -> Unit
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val effectiveProUnlocked = isProUnlocked || state.isProUnlocked
    val toneGenerator = remember {
        runCatching { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70) }.getOrNull()
    }
    DisposableEffect(Unit) {
        onDispose { toneGenerator?.release() }
    }

    // Play distinct Android ToneGenerator audio chimes on significant lux deviation
    LaunchedEffect(
        state.isAudioAlertActive,
        state.verdict,
        state.selectedPreset,
        state.selectedTaskPreset,
        state.alertSettings.cooldownSeconds
    ) {
        if (!state.isAudioAlertActive) return@LaunchedEffect
        val toneType = if (state.verdict == LightingVerdict.TOO_DIM) {
            ToneGenerator.TONE_PROP_BEEP
        } else {
            ToneGenerator.TONE_PROP_BEEP2
        }
        toneGenerator?.startTone(toneType, 180)
        val cooldownSec = state.alertSettings.cooldownSeconds
        if (cooldownSec > 0) {
            while (true) {
                delay(cooldownSec * 1000L)
                toneGenerator?.startTone(toneType, 180)
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "LumaRoom",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold
                    )
                },
                actions = {
                    if (!effectiveProUnlocked) {
                        TextButton(onClick = onOpenPaywall) {
                            Text("PRO", fontWeight = FontWeight.SemiBold)
                        }
                    }
                    IconButton(onClick = onOpenCalibration) {
                        Icon(
                            imageVector = Icons.Outlined.Tune,
                            contentDescription = "Sensor calibration"
                        )
                    }
                }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            if (!state.hasLightSensor) {
                SensorUnavailableCard(onOpenColorTemp = onOpenColorTemp)
            }

            if (state.isVisualAlertActive) {
                val isLow = state.verdict == LightingVerdict.TOO_DIM
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = if (isLow) Color(0xFFFFFBEB) else Color(0xFFFEF2F2)
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (isLow) {
                                    "Significant Drop · ${abs(state.percentDelta)}% Below Target"
                                } else {
                                    "Significant Excess · +${abs(state.percentDelta)}% Above Target"
                                },
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isLow) Color(0xFF92400E) else Color(0xFF991B1B)
                            )
                            TextButton(onClick = viewModel::silenceCurrentAlert) {
                                Text("Silence")
                            }
                        }
                        Text(
                            text = if (isLow) {
                                "${state.luxOffTarget} lx below ${state.effectiveMinLux} lx minimum for ${state.effectiveTargetLabel}"
                            } else {
                                "${state.luxOffTarget} lx above ${state.effectiveMaxLux} lx ceiling for ${state.effectiveTargetLabel}"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            // 1. Hero Circular Lux Gauge
            CircularLuxGauge(
                lux = state.currentLux,
                preset = state.selectedPreset,
                timeOfDay = state.selectedTimeOfDay,
                taskPreset = state.selectedTaskPreset,
                verdict = state.verdict,
                percentDelta = state.percentDelta,
                isSteady = state.isSteady,
                visualAlertActive = state.isVisualAlertActive,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(270.dp)
            )

            // 1b. One-Tap Specialized Task Illuminance Presets (Reading, Drafting, Screen Work, etc.)
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Quick Task Presets",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold
                    )
                    if (state.selectedTaskPreset != null) {
                        TextButton(
                            onClick = { viewModel.selectTaskPreset(null) },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                        ) {
                            Text("Use ${state.selectedPreset.label}")
                        }
                    } else {
                        Text(
                            text = "IES desk & task targets",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(horizontal = 2.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    item {
                        FilterChip(
                            selected = state.selectedTaskPreset == null,
                            onClick = { viewModel.selectTaskPreset(null) },
                            label = {
                                Text("${state.selectedPreset.label} · ${state.selectedPreset.effectiveLuxMin(state.selectedTimeOfDay)}–${state.selectedPreset.effectiveLuxMax(state.selectedTimeOfDay)} lx")
                            }
                        )
                    }
                    items(TaskIlluminancePreset.entries) { task ->
                        FilterChip(
                            selected = task == state.selectedTaskPreset,
                            onClick = { viewModel.selectTaskPreset(task) },
                            label = {
                                Text("${task.shortLabel} · ${task.targetLuxMin}–${task.targetLuxMax} lx")
                            }
                        )
                    }
                }
            }

            // 2. Quick Room-Type Context Chips (Specialized + Everyday)
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(horizontal = 2.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                items(RoomPreset.entries) { preset ->
                    FilterChip(
                        selected = state.selectedTaskPreset == null && preset == state.selectedPreset,
                        onClick = { viewModel.selectPreset(preset) },
                        label = { Text(preset.label) }
                    )
                }
            }

            // 2a. Active Photometric Specification (Foot-Candles · Kelvin · CRI)
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${state.effectiveTargetLabel} · ${state.effectiveTargetCategory}",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "${state.effectiveFcMin}–${state.effectiveFcMax} fc · ${state.effectiveKelvin}K · ${state.effectiveCri}",
                            style = MaterialTheme.typography.labelMedium,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                    Text(
                        text = state.effectiveGuidance,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // 2b. Compact Collapsible Controls Dock (Schedule · Alerts · Quick Audio Toggle)
            var activeDockSection by remember { mutableStateOf<String?>(null) }

            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        FilterChip(
                            selected = activeDockSection == "schedule",
                            onClick = {
                                activeDockSection = if (activeDockSection == "schedule") null else "schedule"
                            },
                            label = { Text(state.selectedTimeOfDay.label) },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = activeDockSection == "alerts",
                            onClick = {
                                activeDockSection = if (activeDockSection == "alerts") null else "alerts"
                            },
                            label = { Text("Alerts ±${state.alertSettings.thresholdPct}%") },
                            modifier = Modifier.weight(1.2f)
                        )
                        FilterChip(
                            selected = state.alertSettings.audioEnabled,
                            onClick = viewModel::toggleAudioAlert,
                            label = { Text(if (state.alertSettings.audioEnabled) "Chime On" else "Muted") },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    if (activeDockSection == "schedule") {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            TimeOfDay.entries.forEach { slot ->
                                FilterChip(
                                    selected = slot == state.selectedTimeOfDay,
                                    onClick = { viewModel.selectTimeOfDay(slot) },
                                    label = { Text(slot.label) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }

                    if (activeDockSection == "alerts") {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            FilterChip(
                                selected = state.alertSettings.visualEnabled,
                                onClick = viewModel::toggleVisualAlert,
                                label = { Text("Visual Alert") },
                                modifier = Modifier.weight(1f)
                            )
                            FilterChip(
                                selected = state.alertSettings.audioEnabled,
                                onClick = viewModel::toggleAudioAlert,
                                label = { Text("Audio Chime") },
                                modifier = Modifier.weight(1f)
                            )
                        }

                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            listOf(15, 25, 40, 60).forEach { pct ->
                                FilterChip(
                                    selected = state.alertSettings.thresholdPct == pct,
                                    onClick = { viewModel.setAlertThresholdPct(pct) },
                                    label = { Text("±$pct%") },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
            }

            // 3. Secondary Readout Card: Min / Avg / Max + Color Temp Shortcut
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        MetricColumn("Min", state.minLux)
                        MetricColumn("Avg", state.avgLux)
                        MetricColumn("Peak", state.maxLux)
                        IconButton(onClick = viewModel::resetStats) {
                            Icon(
                                imageVector = Icons.Outlined.Refresh,
                                contentDescription = "Reset min, avg, and peak"
                            )
                        }
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))

                    TextButton(
                        onClick = onOpenColorTemp,
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(vertical = 8.dp, horizontal = 4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Thermostat,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Tap to check Color Temp (K)",
                            modifier = Modifier.weight(1f)
                        )
                        Icon(
                            imageVector = Icons.Outlined.ChevronRight,
                            contentDescription = null
                        )
                    }
                }
            }

            // 3b. Dedicated Pro Feature Teaser Card (Hidden once Pro is unlocked)
            if (!effectiveProUnlocked) {
                OutlinedCard(
                    onClick = onOpenPaywall,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "LumaRoom Pro · One-Time Unlock",
                                style = MaterialTheme.typography.labelMedium,
                                color = AmberDim,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "$5.99",
                                style = MaterialTheme.typography.titleSmall,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        Text(
                            text = "Upgrade Your Whole-Home Lighting Toolkit",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold
                        )

                        ProTeaserRow(
                            icon = Icons.Outlined.Description,
                            title = "1-Page PDF Reports",
                            subtitle = "Shareable floorplan lux maps and LED bulb specs"
                        )
                        ProTeaserRow(
                            icon = Icons.Outlined.Home,
                            title = "Unlimited Saved Rooms",
                            subtitle = "Track before-and-after upgrades across your home"
                        )
                        ProTeaserRow(
                            icon = Icons.Outlined.Tune,
                            title = "Hardware Sensor Calibration",
                            subtitle = "Fine-tune lux gain and Kelvin offset against a reference meter"
                        )

                        Button(
                            onClick = onOpenPaywall,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp)
                        ) {
                            Text("Unlock Pro · No Subscription")
                        }
                    }
                }
            }

            Spacer(Modifier.weight(1f, fill = false))

            // 4. Primary CTA
            Button(
                onClick = { onStartRoomAudit(state.selectedPreset) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(54.dp),
                shape = MaterialTheme.shapes.large
            ) {
                Icon(
                    imageVector = Icons.Outlined.CenterFocusWeak,
                    contentDescription = null,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(Modifier.width(10.dp))
                Text(
                    text = "Start 5-Point Room Audit",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }
    }
}

@Composable
fun CircularLuxGauge(
    lux: Int,
    preset: RoomPreset,
    timeOfDay: TimeOfDay,
    taskPreset: TaskIlluminancePreset? = null,
    verdict: LightingVerdict,
    percentDelta: Int,
    isSteady: Boolean,
    visualAlertActive: Boolean = false,
    modifier: Modifier = Modifier
) {
    val maxScaleLux = 1500f
    val startAngle = 145f
    val sweepAngle = 250f
    val effectiveMin = taskPreset?.targetLuxMin ?: preset.effectiveLuxMin(timeOfDay)
    val effectiveMax = taskPreset?.targetLuxMax ?: preset.effectiveLuxMax(timeOfDay)
    val effectiveFcMin = taskPreset?.targetFcMin ?: preset.effectiveFcMin(timeOfDay)
    val effectiveFcMax = taskPreset?.targetFcMax ?: preset.effectiveFcMax(timeOfDay)
    val effectiveKelvin = taskPreset?.recommendedKelvin ?: preset.effectiveKelvin(timeOfDay)
    val targetLabel = taskPreset?.label ?: preset.label

    fun normalizeLux(value: Int): Float =
        (value.coerceIn(0, maxScaleLux.toInt()) / maxScaleLux).pow(0.56f)

    val animatedProgress by animateFloatAsState(
        targetValue = normalizeLux(lux),
        animationSpec = spring(
            dampingRatio = 0.80f,
            stiffness = Spring.StiffnessMediumLow
        ),
        label = "luxProgress"
    )

    val animatedTargetMinNorm by animateFloatAsState(
        targetValue = normalizeLux(effectiveMin),
        animationSpec = spring(
            dampingRatio = 0.74f,
            stiffness = Spring.StiffnessMediumLow
        ),
        label = "targetMinNorm"
    )

    val animatedTargetMaxNorm by animateFloatAsState(
        targetValue = normalizeLux(effectiveMax),
        animationSpec = spring(
            dampingRatio = 0.74f,
            stiffness = Spring.StiffnessMediumLow
        ),
        label = "targetMaxNorm"
    )

    val statusColor by animateColorAsState(
        targetValue = when (verdict) {
            LightingVerdict.TOO_DIM -> AmberDim
            LightingVerdict.OPTIMAL -> EmeraldOptimal
            LightingVerdict.TOO_BRIGHT -> RoseBright
        },
        label = "statusColor"
    )

    val trackColor = MaterialTheme.colorScheme.surfaceVariant
    val surfaceColor = MaterialTheme.colorScheme.surface

    val clampedTargetMin = animatedTargetMinNorm.coerceIn(0f, 1f)
    val clampedTargetMax = animatedTargetMaxNorm.coerceIn(clampedTargetMin, 1f)

    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.size(256.dp)) {
            val strokePx = 16.dp.toPx()
            val inset = strokePx / 2f + 8.dp.toPx()
            val arcSize = Size(size.width - inset * 2, size.height - inset * 2)
            val topLeft = Offset(inset, inset)
            val radius = arcSize.width / 2f
            val center = Offset(size.width / 2f, size.height / 2f)

            // Active dashed alert arc when lux significantly deviates from target
            if (visualAlertActive && verdict != LightingVerdict.OPTIMAL) {
                val alertInset = inset + 14.dp.toPx()
                drawArc(
                    color = statusColor,
                    startAngle = startAngle,
                    sweepAngle = sweepAngle,
                    useCenter = false,
                    topLeft = Offset(alertInset, alertInset),
                    size = Size(size.width - alertInset * 2, size.height - alertInset * 2),
                    style = Stroke(
                        width = 2.5.dp.toPx(),
                        cap = StrokeCap.Round,
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 10f))
                    )
                )
            }

            // Base track arc
            drawArc(
                color = trackColor,
                startAngle = startAngle,
                sweepAngle = sweepAngle,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = strokePx, cap = StrokeCap.Round)
            )

            // Spring-animated optimal target zone band for the active preset & solar slot
            val targetStartDeg = startAngle + clampedTargetMin * sweepAngle
            val targetSweepDeg = ((clampedTargetMax - clampedTargetMin) * sweepAngle).coerceAtLeast(4f)
            drawArc(
                color = TargetZoneBand.copy(alpha = 0.88f),
                startAngle = targetStartDeg,
                sweepAngle = targetSweepDeg,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = strokePx, cap = StrokeCap.Butt)
            )

            // Crisp spring-animated target min / max boundary markers
            val tickHalf = 9.dp.toPx()
            listOf(targetStartDeg, targetStartDeg + targetSweepDeg).forEach { deg ->
                val rad = deg * PI / 180.0
                val innerPt = Offset(
                    x = center.x + ((radius - tickHalf) * cos(rad)).toFloat(),
                    y = center.y + ((radius - tickHalf) * sin(rad)).toFloat()
                )
                val outerPt = Offset(
                    x = center.x + ((radius + tickHalf) * cos(rad)).toFloat(),
                    y = center.y + ((radius + tickHalf) * sin(rad)).toFloat()
                )
                drawLine(
                    color = EmeraldOptimal.copy(alpha = 0.85f),
                    start = innerPt,
                    end = outerPt,
                    strokeWidth = 2.dp.toPx(),
                    cap = StrokeCap.Round
                )
            }

            // Live lux progress arc
            val valueSweep = (animatedProgress.coerceIn(0f, 1f) * sweepAngle).coerceAtLeast(1f)
            drawArc(
                color = statusColor,
                startAngle = startAngle,
                sweepAngle = valueSweep,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = strokePx, cap = StrokeCap.Round)
            )

            // Indicator dot at current angle
            val angleRad = ((startAngle + valueSweep) * PI / 180.0)
            val dotPos = Offset(
                x = center.x + (radius * cos(angleRad)).toFloat(),
                y = center.y + (radius * sin(angleRad)).toFloat()
            )
            drawCircle(color = statusColor, radius = 9.dp.toPx(), center = dotPos)
            drawCircle(color = surfaceColor, radius = 5.dp.toPx(), center = dotPos)
        }

        // Centered numeric readout & verdict
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(top = 18.dp)
        ) {
            val deltaSuffix = if (percentDelta != 0) {
                val sign = if (percentDelta > 0) "+" else ""
                " ($sign$percentDelta%)"
            } else {
                ""
            }
            Text(
                text = "${verdict.label}$deltaSuffix",
                style = MaterialTheme.typography.labelLarge,
                color = statusColor,
                fontWeight = FontWeight.SemiBold
            )

            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = "%,d".format(lux),
                    style = MaterialTheme.typography.displayMedium.copy(
                        fontFamily = FontFamily.Monospace,
                        fontFeatureSettings = "tnum",
                        fontWeight = FontWeight.SemiBold
                    )
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    text = "lx",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 8.dp)
                )
            }

            val liveFc = luxToFootCandles(lux)
            val liveFcText = if (lux >= 200) "${liveFc.toInt()} fc" else "${"%.1f".format(liveFc)} fc"
            Text(
                text = liveFcText,
                style = MaterialTheme.typography.labelMedium,
                fontFamily = FontFamily.Monospace,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(Modifier.height(2.dp))

            Text(
                text = "$targetLabel · $effectiveFcMin–$effectiveFcMax fc",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Text(
                text = "$effectiveMin–$effectiveMax lx · ${effectiveKelvin}K",
                style = MaterialTheme.typography.labelSmall,
                fontFamily = FontFamily.Monospace,
                color = MaterialTheme.colorScheme.outline
            )

            Spacer(Modifier.height(3.dp))

            Text(
                text = if (isSteady) "Reading steady" else "Adjusting...",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.outline
            )
        }
    }
}

@Composable
private fun ProTeaserRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.Top
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = AmberDim,
            modifier = Modifier
                .padding(top = 2.dp)
                .size(18.dp)
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun MetricColumn(label: String, value: Int) {
    Column {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            text = "%,d lx".format(value),
            style = MaterialTheme.typography.titleMedium.copy(
                fontFamily = FontFamily.Monospace,
                fontFeatureSettings = "tnum",
                fontWeight = FontWeight.SemiBold
            )
        )
    }
}

@Composable
private fun SensorUnavailableCard(onOpenColorTemp: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.errorContainer
        ),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(
                text = "Ambient light sensor not detected",
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onErrorContainer,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "This device does not expose TYPE_LIGHT. You can still measure color temperature using the camera.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onErrorContainer
            )
            Spacer(Modifier.height(8.dp))
            TextButton(onClick = onOpenColorTemp) {
                Text("Open Camera Color Meter")
            }
        }
    }
}
