package com.lumaroom.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.lumaroom.data.RoomAuditEntity
import com.lumaroom.domain.LegacyBulbType
import com.lumaroom.domain.LightingAuditCalculator
import com.lumaroom.meter.RoomPreset
import com.lumaroom.sensors.FlickerAnalysisResult
import com.lumaroom.sensors.FlickerSeverity
import com.lumaroom.sensors.FlickerShutterSpeed
import com.lumaroom.sensors.KelvinCameraAnalyzer
import com.lumaroom.sensors.KelvinReading
import com.lumaroom.sensors.LedFlickerAnalyzer
import com.lumaroom.sensors.ReadingConfidence
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.concurrent.Executors
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FivePointScanScreen(
    roomName: String,
    preset: RoomPreset,
    lengthM: Float,
    widthM: Float,
    liveLux: Int,
    onCancel: () -> Unit,
    onScanComplete: (List<Int>) -> Unit
) {
    val spotLabels = listOf("Corner 1", "Corner 2", "Center", "Corner 3", "Corner 4")
    val spotCoords = listOf(
        Pair(0.18f, 0.22f),
        Pair(0.82f, 0.22f),
        Pair(0.50f, 0.50f),
        Pair(0.18f, 0.78f),
        Pair(0.82f, 0.78f)
    )

    var activeStep by remember { mutableIntStateOf(0) }
    val captured = remember { mutableStateListOf<Int>() }
    var capturing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val currentLuxState by rememberUpdatedState(liveLux)

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Spot ${activeStep + 1} of 5 · $roomName") },
                navigationIcon = {
                    IconButton(onClick = onCancel) {
                        Icon(Icons.Outlined.Close, contentDescription = "Cancel scan")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            LinearProgressIndicator(
                progress = { (activeStep + 1) / 5f },
                modifier = Modifier.fillMaxWidth()
            )

            // Top-down visual room floorplan
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(210.dp)
                        .padding(20.dp)
                ) {
                    drawRoundRect(
                        color = Color(0xFF94A3B8),
                        cornerRadius = CornerRadius(12f, 12f),
                        style = Stroke(width = 3f)
                    )
                    spotCoords.forEachIndexed { idx, (fx, fy) ->
                        val center = Offset(size.width * fx, size.height * fy)
                        val done = idx < captured.size
                        val active = idx == activeStep
                        val fill = when {
                            done -> Color(0xFF059669)
                            active -> Color(0xFF11161D)
                            else -> Color(0xFFCBD5E1)
                        }
                        if (active) {
                            drawCircle(color = Color(0x33D97706), radius = 28f, center = center)
                        }
                        drawCircle(color = fill, radius = 16f, center = center)
                    }
                }
            }

            Text(
                text = "Stand at ${spotLabels[activeStep]}, hold your phone flat at desk or waist height, and tap Capture.",
                style = MaterialTheme.typography.bodyMedium
            )

            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = if (capturing) "Averaging 1.5s sample..." else "Live Sensor Reading",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = "%,d lx".format(liveLux),
                        style = MaterialTheme.typography.displaySmall.copy(
                            fontFamily = FontFamily.Monospace,
                            fontFeatureSettings = "tnum",
                            fontWeight = FontWeight.Bold
                        )
                    )
                }
            }

            Spacer(Modifier.weight(1f))

            Button(
                enabled = !capturing,
                onClick = {
                    scope.launch {
                        capturing = true
                        val samples = mutableListOf<Int>()
                        repeat(15) {
                            samples.add(currentLuxState)
                            delay(100L)
                        }
                        val avg = samples.average().roundToInt()
                        if (activeStep < captured.size) {
                            captured[activeStep] = avg
                        } else {
                            captured.add(avg)
                        }
                        capturing = false
                        if (activeStep < 4) {
                            activeStep += 1
                        } else {
                            onScanComplete(captured.toList())
                        }
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(54.dp)
            ) {
                Text(if (capturing) "Sampling..." else "Capture ${spotLabels[activeStep]}")
            }

            if (activeStep > 0 && !capturing) {
                TextButton(
                    onClick = {
                        activeStep -= 1
                        if (captured.isNotEmpty()) captured.removeAt(captured.lastIndex)
                    },
                    modifier = Modifier.align(Alignment.CenterHorizontally)
                ) {
                    Text("Retake Previous Spot")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuditReportScreen(
    audit: RoomAuditEntity,
    isProUnlocked: Boolean,
    initialTariffRate: Double = 0.16,
    initialDailyHours: Int = 4,
    initialCurrencySymbol: String = "$",
    onTariffChanged: (ratePerKwh: Double, hoursPerDay: Int, currencySymbol: String) -> Unit = { _, _, _ -> },
    onBack: () -> Unit,
    onSave: () -> Unit,
    onExportPdf: () -> Unit,
    onRequestPro: () -> Unit
) {
    val preset = RoomPreset.entries.firstOrNull { it.name == audit.presetName } ?: RoomPreset.HOME_OFFICE
    var selectedBulbId by remember { mutableStateOf("led-800") }
    var legacyType by remember { mutableStateOf(LegacyBulbType.INCANDESCENT) }
    var dailyHours by remember { mutableIntStateOf(initialDailyHours.coerceIn(1, 24)) }
    var ratePerKwh by remember { mutableDoubleStateOf(initialTariffRate.coerceIn(0.01, 2.0)) }
    var rateText by remember { mutableStateOf("%.2f".format(initialTariffRate)) }
    var currencySymbol by remember { mutableStateOf(initialCurrencySymbol) }

    val result = remember(audit, dailyHours, ratePerKwh) {
        LightingAuditCalculator.evaluateRoom(
            spotReadingsLux = audit.spotList(),
            areaSqMeters = audit.areaSqMeters,
            preset = preset,
            hoursPerDay = dailyHours,
            ratePerKwh = ratePerKwh
        )
    }

    val selectedBulb = result.bulbOptions.firstOrNull { it.id == selectedBulbId }
        ?: result.bulbOptions[1]
    val energy = remember(selectedBulb, legacyType, dailyHours, ratePerKwh) {
        LightingAuditCalculator.calculateEnergySavings(
            selectedBulb = selectedBulb,
            lumenGap = result.lumenGap,
            estimatedUsefulLumens = result.estimatedUsefulLumens,
            legacyType = legacyType,
            hoursPerDay = dailyHours,
            ratePerKwh = ratePerKwh
        )
    }

    val existingLedWatts = maxOf(400, result.estimatedUsefulLumens) / 90.0
    val addedLedWatts = if (result.lumenGap > 0) selectedBulb.totalWatts else 0.0
    val fullRoomLedWatts = existingLedWatts + addedLedWatts
    val fullRoomMonthlyKwh = (fullRoomLedWatts * dailyHours * 365.0) / 1000.0 / 12.0
    val fullRoomMonthlyCost = fullRoomMonthlyKwh * ratePerKwh

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(audit.name) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Outlined.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Verdict Card
            ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "${result.verdict.label} · ${result.averageLux} lx avg",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(result.plainEnglishVerdict, style = MaterialTheme.typography.bodyMedium)
                }
            }

            // Room Uniformity Ratio & Darkest-Corner Recommendation
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Room Uniformity Ratio (U₀)",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "${"%.2f".format(result.uniformityRatio)} (${result.uniformityPercent}%) · ${result.uniformityGrade.label}",
                            style = MaterialTheme.typography.labelLarge.copy(
                                fontFamily = FontFamily.Monospace,
                                fontFeatureSettings = "tnum"
                            )
                        )
                    }
                    Text(
                        text = result.darkestCorner.headline,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = result.darkestCorner.recommendation,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // Bulb Shopping Calculator + Electricity Tariff & Monthly Bill Estimator
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Bulb Shopping Calculator", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = if (result.lumenGap > 0) "Lumen Gap: +%,d lm at ${preset.recommendedKelvin}K (${preset.recommendedCri})".format(result.lumenGap)
                        else "Target brightness achieved · ${preset.recommendedKelvin}K (${preset.recommendedCri})",
                        style = MaterialTheme.typography.bodyMedium
                    )

                    // Electricity Tariff Input & Currency Selector
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = rateText,
                            onValueChange = { input ->
                                rateText = input
                                input.toDoubleOrNull()?.takeIf { it in 0.01..2.0 }?.let { valid ->
                                    ratePerKwh = valid
                                    onTariffChanged(ratePerKwh, dailyHours, currencySymbol)
                                }
                            },
                            label = { Text("Tariff ($currencySymbol/kWh)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1.4f)
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            listOf("$", "€", "£").forEach { sym ->
                                FilterChip(
                                    selected = currencySymbol == sym,
                                    onClick = {
                                        currencySymbol = sym
                                        onTariffChanged(ratePerKwh, dailyHours, currencySymbol)
                                    },
                                    label = { Text(sym) }
                                )
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            Triple("US $0.16", 0.16, "$"),
                            Triple("EU €0.32", 0.32, "€"),
                            Triple("UK £0.26", 0.26, "£")
                        ).forEach { (label, presetRate, presetSym) ->
                            FilterChip(
                                selected = currencySymbol == presetSym && kotlin.math.abs(ratePerKwh - presetRate) < 0.005,
                                onClick = {
                                    ratePerKwh = presetRate
                                    rateText = "%.2f".format(presetRate)
                                    currencySymbol = presetSym
                                    onTariffChanged(ratePerKwh, dailyHours, currencySymbol)
                                },
                                label = { Text(label) }
                            )
                        }
                    }

                    Text(
                        text = if (result.lumenGap > 0) {
                            "Est. Monthly Bill: $currencySymbol${"%.2f".format(selectedBulb.monthlyCostUsd)}/mo added (${"%.1f".format(selectedBulb.monthlyKwh)} kWh) · $currencySymbol${"%.2f".format(fullRoomMonthlyCost)}/mo full room"
                        } else {
                            "Est. Room Monthly Bill: $currencySymbol${"%.2f".format(fullRoomMonthlyCost)}/mo (${"%.1f".format(fullRoomMonthlyKwh)} kWh at $dailyHours hrs/day)"
                        },
                        style = MaterialTheme.typography.labelLarge.copy(
                            fontFamily = FontFamily.Monospace,
                            fontFeatureSettings = "tnum"
                        ),
                        color = MaterialTheme.colorScheme.primary
                    )

                    if (!isProUnlocked && result.lumenGap > 0) {
                        Button(onClick = onRequestPro, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Unlock Exact Bulb Plan")
                        }
                    } else if (result.lumenGap > 0) {
                        result.bulbOptions.take(4).forEach { opt ->
                            val selected = opt.id == selectedBulb.id
                            FilterChip(
                                selected = selected,
                                onClick = { selectedBulbId = opt.id },
                                label = {
                                    Text(
                                        "${opt.countNeeded} × ${opt.name} · $currencySymbol${"%.2f".format(opt.monthlyCostUsd)}/mo (${"%.1f".format(opt.totalWatts)}W)"
                                    )
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            }

            // LED Energy Cost & Monthly/Annual Electricity Savings Card (Pro-Gated)
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "LED Energy Cost & Monthly Savings",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    if (!isProUnlocked) {
                        Text(
                            text = "Up to ${energy.powerReductionPct}% less power draw. Unlock Pro to compare monthly bills, annual kWh savings, 5-year savings, and CO₂ impact.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Button(onClick = onRequestPro, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Unlock Energy Savings Calculator")
                        }
                    } else {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            LegacyBulbType.entries.forEach { type ->
                                FilterChip(
                                    selected = type == legacyType,
                                    onClick = { legacyType = type },
                                    label = { Text(type.label) }
                                )
                            }
                        }
                        Text(
                            "Daily usage: $dailyHours hrs/day · Tariff: $currencySymbol${"%.2f".format(ratePerKwh)}/kWh",
                            style = MaterialTheme.typography.labelMedium
                        )
                        Slider(
                            value = dailyHours.toFloat(),
                            onValueChange = {
                                dailyHours = it.roundToInt()
                                onTariffChanged(ratePerKwh, dailyHours, currencySymbol)
                            },
                            valueRange = 1f..16f
                        )
                        Text(
                            text = "Monthly LED Bill: $currencySymbol${"%.2f".format(energy.ledMonthlyCostUsd)}/mo · Savings: $currencySymbol${"%.2f".format(energy.monthlyCostSavedUsd)}/mo ($currencySymbol${"%.2f".format(energy.annualCostSavedUsd)}/yr)",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "5-Yr Savings: $currencySymbol${"%.0f".format(energy.fiveYearSavingsUsd)} · ${"%.0f".format(energy.annualKwhSaved)} kWh & ${"%.0f".format(energy.co2SavedKgYear)} kg CO₂ avoided/yr",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            // Bottom Actions
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = onExportPdf, modifier = Modifier.weight(1f).height(48.dp)) {
                    Text("Export PDF")
                }
                Button(onClick = onSave, modifier = Modifier.weight(1f).height(48.dp)) {
                    Text("Save Room")
                }
            }
        }
    }
}

private enum class OpticalToolMode(val label: String) {
    COLOR_TEMP("Color Temp (K)"),
    LED_FLICKER("LED Flicker")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ColorClashScreen(
    kelvinOffset: Int,
    isProUnlocked: Boolean,
    onRequestPro: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted -> hasCameraPermission = granted }

    var toolMode by remember { mutableStateOf(OpticalToolMode.COLOR_TEMP) }
    var reading by remember { mutableStateOf(KelvinReading(3000, ReadingConfidence.GOOD, "Warm White")) }
    var fixtureA by remember { mutableStateOf<Int?>(null) }
    var fixtureB by remember { mutableStateOf<Int?>(null) }

    var selectedShutter by remember { mutableStateOf(FlickerShutterSpeed.FAST_2000) }
    var manualShutterActive by remember { mutableStateOf(true) }
    var boundFlickerCamera by remember { mutableStateOf<Camera?>(null) }
    var flickerResult by remember {
        mutableStateOf(
            FlickerAnalysisResult(
                modulationPercent = 0f,
                luminanceVariance = 0f,
                luminanceStdDev = 0f,
                flickerIndex = 0f,
                temporalVariance = 0f,
                estimatedFrequencyHz = 0,
                severity = FlickerSeverity.FLICKER_FREE,
                confidence = ReadingConfidence.GOOD,
                shutterSpeed = FlickerShutterSpeed.FAST_2000,
                manualExposureActive = true,
                waveform = List(48) { 0f }
            )
        )
    }

    val executor = remember { Executors.newSingleThreadExecutor() }

    DisposableEffect(Unit) {
        onDispose { executor.shutdown() }
    }

    LaunchedEffect(selectedShutter, boundFlickerCamera) {
        val cam = boundFlickerCamera ?: return@LaunchedEffect
        manualShutterActive = LedFlickerAnalyzer.updateShutterAndIsoLive(cam, selectedShutter)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = if (toolMode == OpticalToolMode.COLOR_TEMP) "Color-Clash Detector" else "LED Flicker Detector",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )

        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            OpticalToolMode.entries.forEachIndexed { index, mode ->
                SegmentedButton(
                    selected = toolMode == mode,
                    onClick = { toolMode = mode },
                    shape = SegmentedButtonDefaults.itemShape(index, OpticalToolMode.entries.size),
                    label = { Text(mode.label) }
                )
            }
        }

        if (!hasCameraPermission) {
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("On-Device Optical Sensor", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(
                        "Camera is used strictly on-device to read Kelvin color temperature and fast-shutter LED flicker. Zero photos are saved or uploaded.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }) {
                        Text("Enable Camera")
                    }
                }
            }
        } else if (toolMode == OpticalToolMode.COLOR_TEMP) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(250.dp)
            ) {
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx)
                        val providerFuture = ProcessCameraProvider.getInstance(ctx)
                        providerFuture.addListener({
                            val provider = providerFuture.get()
                            val preview = Preview.Builder().build().also {
                                it.surfaceProvider = previewView.surfaceProvider
                            }
                            val analysis = KelvinCameraAnalyzer.buildKelvinAnalysisUseCase(
                                executor = executor,
                                calibrationOffsetProvider = { kelvinOffset },
                                onKelvinUpdated = { reading = it }
                            )
                            provider.unbindAll()
                            boundFlickerCamera = null
                            provider.bindToLifecycle(
                                lifecycleOwner,
                                CameraSelector.DEFAULT_BACK_CAMERA,
                                preview,
                                analysis
                            )
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            Text(
                text = "%,d K · ${reading.label}".format(reading.kelvin),
                style = MaterialTheme.typography.headlineMedium.copy(
                    fontFamily = FontFamily.Monospace,
                    fontFeatureSettings = "tnum",
                    fontWeight = FontWeight.Bold
                )
            )

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(onClick = { fixtureA = reading.kelvin }, modifier = Modifier.weight(1f)) {
                    Text(fixtureA?.let { "A: ${it}K" } ?: "Pin Fixture A")
                }
                OutlinedButton(
                    onClick = {
                        if (isProUnlocked) fixtureB = reading.kelvin else onRequestPro()
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Text(fixtureB?.let { "B: ${it}K" } ?: "Pin Fixture B")
                }
            }

            if (fixtureA != null && fixtureB != null) {
                val clash = LightingAuditCalculator.evaluateColorClash(fixtureA!!, fixtureB!!)
                ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(clash.headline, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(clash.advice, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        } else {
            // Fast-Shutter Camera2Interop LED Flicker Viewfinder
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(230.dp)
            ) {
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx)
                        val providerFuture = ProcessCameraProvider.getInstance(ctx)
                        providerFuture.addListener({
                            val provider = providerFuture.get()
                            val preview = LedFlickerAnalyzer.buildFlickerPreviewUseCase(
                                shutterSpeed = selectedShutter
                            ).also {
                                it.surfaceProvider = previewView.surfaceProvider
                            }
                            val analysis = LedFlickerAnalyzer.buildFlickerAnalysisUseCase(
                                executor = executor,
                                shutterSpeed = selectedShutter,
                                shutterSpeedProvider = { selectedShutter },
                                manualExposureActiveProvider = { manualShutterActive },
                                onResult = { flickerResult = it }
                            )
                            provider.unbindAll()
                            val camera = provider.bindToLifecycle(
                                lifecycleOwner,
                                CameraSelector.DEFAULT_BACK_CAMERA,
                                preview,
                                analysis
                            )
                            boundFlickerCamera = camera
                            manualShutterActive = LedFlickerAnalyzer.updateShutterAndIsoLive(
                                camera = camera,
                                shutterSpeed = selectedShutter
                            )
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            // Shutter speed selector (Camera2Interop fast exposure)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FlickerShutterSpeed.entries.forEach { speed ->
                    FilterChip(
                        selected = speed == selectedShutter,
                        onClick = { selectedShutter = speed },
                        label = { Text(speed.label) }
                    )
                }
            }

            // Live Oscilloscope Waveform Canvas
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = flickerResult.severity.label,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "${"%.1f".format(flickerResult.modulationPercent)}% mod",
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontFamily = FontFamily.Monospace,
                                fontFeatureSettings = "tnum"
                            )
                        )
                    }

                    Canvas(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(72.dp)
                    ) {
                        val midY = size.height / 2f
                        drawLine(
                            color = Color(0xFFE2E8F0),
                            start = Offset(0f, midY),
                            end = Offset(size.width, midY),
                            strokeWidth = 2f
                        )
                        val pts = flickerResult.waveform
                        if (pts.size > 1) {
                            val path = Path()
                            val stepX = size.width / (pts.size - 1)
                            pts.forEachIndexed { idx, sample ->
                                val x = idx * stepX
                                val y = midY - (sample * (size.height * 0.42f))
                                if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                            }
                            val strokeColor = when (flickerResult.severity) {
                                FlickerSeverity.FLICKER_FREE -> Color(0xFF059669)
                                FlickerSeverity.LOW_RISK -> Color(0xFFD97706)
                                FlickerSeverity.MODERATE_FLICKER -> Color(0xFFEA580C)
                                FlickerSeverity.SEVERE_FLICKER -> Color(0xFFDC2626)
                            }
                            drawPath(path = path, color = strokeColor, style = Stroke(width = 4f))
                        }
                    }

                    Text(
                        text = flickerResult.severity.guidance,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // Detailed IEEE 1789 Luminance Variance Metrics (Pro-gated)
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "IEEE 1789 Luminance Variance Diagnostics",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    if (!isProUnlocked) {
                        Text(
                            text = "Unlock Pro to inspect exact luminance variance (σ²), IEEE Flicker Index, and estimated PWM driver frequency.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Button(onClick = onRequestPro, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Outlined.Lock, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Unlock Flicker Diagnostics")
                        }
                    } else {
                        Text(
                            text = "Spatial Variance (σ²): ${"%.1f".format(flickerResult.luminanceVariance)} · Std Dev: ${"%.1f".format(flickerResult.luminanceStdDev)}",
                            style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace)
                        )
                        Text(
                            text = "Flicker Index: ${"%.3f".format(flickerResult.flickerIndex)} · Est. Freq: ${if (flickerResult.estimatedFrequencyHz > 0) "${flickerResult.estimatedFrequencyHz} Hz" else "DC / Flat"}",
                            style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace)
                        )
                        Text(
                            text = "Shutter: ${flickerResult.shutterSpeed.label} (${if (flickerResult.manualExposureActive) "Camera2 Manual Lock" else "AE Antibanding Off"})",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SavedRoomsScreen(
    rooms: List<RoomAuditEntity>,
    isProUnlocked: Boolean,
    onSelectRoom: (RoomAuditEntity) -> Unit,
    onStartAudit: () -> Unit,
    onRequestPro: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Saved Rooms", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)

        if (rooms.isEmpty()) {
            OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text("No rooms audited yet", style = MaterialTheme.typography.titleMedium)
                    Button(onClick = onStartAudit) {
                        Text("Audit Your First Room")
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(rooms, key = { it.id }) { room ->
                    OutlinedCard(
                        onClick = { onSelectRoom(room) },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(room.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                                Text(
                                    "${"%.1f".format(room.areaSqMeters)} m² · ${room.measuredKelvin}K",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(
                                "${room.averageLux} lx",
                                style = MaterialTheme.typography.titleMedium.copy(
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold
                                )
                            )
                        }
                    }
                }
            }

            if (!isProUnlocked) {
                TextButton(onClick = onRequestPro) {
                    Text("${rooms.size} of 1 free room used · Unlock Pro for unlimited rooms")
                }
            }
        }
    }
}

@Composable
fun ProPaywallDialog(
    formattedPrice: String,
    onUnlockClick: () -> Unit,
    onRestoreClick: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Light Every Room Right — Once.") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("One-time unlock ($formattedPrice). No subscription. 100% offline.")
                Text("• Exact LED bulb counts, wattages & energy savings")
                Text("• Unlimited saved room audits & before/after tracking")
                Text("• Two-fixture Color-Clash & fast-shutter LED Flicker diagnostics")
                Text("• Offline 1-page PDF report export & calibration")
            }
        },
        confirmButton = {
            Button(onClick = onUnlockClick) {
                Text("Unlock Pro ($formattedPrice)")
            }
        },
        dismissButton = {
            TextButton(onClick = onRestoreClick) {
                Text("Restore")
            }
        }
    )
}
