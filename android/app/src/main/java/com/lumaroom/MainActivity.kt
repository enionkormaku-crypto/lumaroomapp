package com.lumaroom

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ColorLens
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Speed
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.lumaroom.billing.PlayBillingRepository
import com.lumaroom.data.LocalPrefsStore
import com.lumaroom.data.LumaRoomDatabase
import com.lumaroom.data.RoomAuditEntity
import com.lumaroom.export.AuditPdfExporter
import com.lumaroom.meter.LiveMeterScreen
import com.lumaroom.meter.LiveMeterViewModel
import com.lumaroom.meter.LuxSensorRepository
import com.lumaroom.meter.RoomPreset
import com.lumaroom.ui.AuditReportScreen
import com.lumaroom.ui.ColorClashScreen
import com.lumaroom.ui.FivePointScanScreen
import com.lumaroom.ui.OnboardingScreen
import com.lumaroom.ui.ProPaywallDialog
import com.lumaroom.ui.SavedRoomsScreen
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private enum class MainTab(val label: String) {
    METER("Meter"),
    ROOMS("Rooms"),
    COLOR("Color")
}

class MainActivity : ComponentActivity() {
    private lateinit var prefs: LocalPrefsStore
    private lateinit var billingRepository: PlayBillingRepository

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        prefs = LocalPrefsStore(this)
        billingRepository = PlayBillingRepository(this, prefs).also { it.connect() }

        val database = LumaRoomDatabase.getInstance(this)
        val sensorRepository = LuxSensorRepository(this)

        setContent {
            MaterialTheme {
                val meterViewModel: LiveMeterViewModel = viewModel(
                    factory = LiveMeterViewModel.Factory(sensorRepository)
                )
                LaunchedEffect(Unit) {
                    meterViewModel.updateCalibration(prefs.luxCalibrationMultiplier)
                }

                val meterState by meterViewModel.uiState.collectAsStateWithLifecycle()
                val isProUnlocked by billingRepository.isProUnlocked.collectAsStateWithLifecycle()
                val formattedPrice by billingRepository.formattedPrice.collectAsStateWithLifecycle()
                val savedRooms by database.roomAuditDao().observeAll()
                    .collectAsStateWithLifecycle(initialValue = emptyList())

                var showOnboarding by remember { mutableStateOf(!prefs.hasCompletedOnboarding) }
                var selectedTab by remember { mutableStateOf(MainTab.METER) }
                var scanningPreset by remember { mutableStateOf<RoomPreset?>(null) }
                var activeReport by remember { mutableStateOf<RoomAuditEntity?>(null) }
                var showPaywall by remember { mutableStateOf(false) }
                val scope = rememberCoroutineScope()

                when {
                    showOnboarding -> {
                        OnboardingScreen(
                            initialPreset = meterState.selectedPreset,
                            initialImperialUnits = prefs.useImperialUnits,
                            liveLux = meterState.currentLux,
                            onFinishToMeter = { chosenPreset, imperial ->
                                prefs.useImperialUnits = imperial
                                prefs.hasCompletedOnboarding = true
                                meterViewModel.selectPreset(chosenPreset)
                                showOnboarding = false
                            },
                            onFinishToAudit = { chosenPreset, imperial ->
                                prefs.useImperialUnits = imperial
                                prefs.hasCompletedOnboarding = true
                                meterViewModel.selectPreset(chosenPreset)
                                showOnboarding = false
                                scanningPreset = chosenPreset
                            }
                        )
                    }

                    scanningPreset != null -> {
                        val preset = scanningPreset!!
                        FivePointScanScreen(
                            roomName = preset.label,
                            preset = preset,
                            lengthM = 4.0f,
                            widthM = 3.2f,
                            liveLux = meterState.currentLux,
                            onCancel = { scanningPreset = null },
                            onScanComplete = { spots ->
                                val avg = spots.average().roundToInt()
                                activeReport = RoomAuditEntity(
                                    name = preset.label,
                                    presetName = preset.name,
                                    lengthMeters = 4.0f,
                                    widthMeters = 3.2f,
                                    areaSqMeters = 12.8f,
                                    measuredKelvin = preset.recommendedKelvin,
                                    spot1Lux = spots[0],
                                    spot2Lux = spots[1],
                                    spot3Lux = spots[2],
                                    spot4Lux = spots[3],
                                    spot5Lux = spots[4],
                                    averageLux = avg
                                )
                                scanningPreset = null
                            }
                        )
                    }

                    activeReport != null -> {
                        val report = activeReport!!
                        AuditReportScreen(
                            audit = report,
                            isProUnlocked = isProUnlocked,
                            initialTariffRate = prefs.tariffRatePerKwh.toDouble(),
                            initialDailyHours = prefs.tariffHoursPerDay,
                            initialCurrencySymbol = prefs.tariffCurrencySymbol,
                            onTariffChanged = { rate, hours, symbol ->
                                prefs.tariffRatePerKwh = rate.toFloat()
                                prefs.tariffHoursPerDay = hours
                                prefs.tariffCurrencySymbol = symbol
                            },
                            onBack = { activeReport = null },
                            onSave = {
                                scope.launch {
                                    val count = database.roomAuditDao().count()
                                    if (!isProUnlocked && count >= 1 && report.id == 0L) {
                                        showPaywall = true
                                    } else {
                                        database.roomAuditDao().upsert(report)
                                        activeReport = null
                                        selectedTab = MainTab.ROOMS
                                    }
                                }
                            },
                            onExportPdf = {
                                if (!isProUnlocked) {
                                    showPaywall = true
                                } else {
                                    AuditPdfExporter.exportAndShare(
                                        context = this@MainActivity,
                                        audit = report,
                                        hoursPerDay = prefs.tariffHoursPerDay,
                                        ratePerKwh = prefs.tariffRatePerKwh.toDouble(),
                                        currencySymbol = prefs.tariffCurrencySymbol
                                    )
                                }
                            },
                            onRequestPro = { showPaywall = true }
                        )
                    }

                    else -> {
                        Scaffold(
                            bottomBar = {
                                NavigationBar {
                                    NavigationBarItem(
                                        selected = selectedTab == MainTab.METER,
                                        onClick = { selectedTab = MainTab.METER },
                                        icon = { Icon(Icons.Outlined.Speed, contentDescription = null) },
                                        label = { Text(MainTab.METER.label) }
                                    )
                                    NavigationBarItem(
                                        selected = selectedTab == MainTab.ROOMS,
                                        onClick = { selectedTab = MainTab.ROOMS },
                                        icon = { Icon(Icons.Outlined.Home, contentDescription = null) },
                                        label = { Text(MainTab.ROOMS.label) }
                                    )
                                    NavigationBarItem(
                                        selected = selectedTab == MainTab.COLOR,
                                        onClick = { selectedTab = MainTab.COLOR },
                                        icon = { Icon(Icons.Outlined.ColorLens, contentDescription = null) },
                                        label = { Text(MainTab.COLOR.label) }
                                    )
                                }
                            }
                        ) { innerPadding ->
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(innerPadding)
                            ) {
                                when (selectedTab) {
                                    MainTab.METER -> LiveMeterScreen(
                                        viewModel = meterViewModel,
                                        isProUnlocked = isProUnlocked,
                                        onOpenCalibration = {
                                            if (!isProUnlocked) showPaywall = true
                                        },
                                        onOpenColorTemp = { selectedTab = MainTab.COLOR },
                                        onStartRoomAudit = { preset -> scanningPreset = preset },
                                        onOpenPaywall = { showPaywall = true }
                                    )
                                    MainTab.ROOMS -> SavedRoomsScreen(
                                        rooms = savedRooms,
                                        isProUnlocked = isProUnlocked,
                                        onSelectRoom = { activeReport = it },
                                        onStartAudit = { scanningPreset = meterState.selectedPreset },
                                        onRequestPro = { showPaywall = true }
                                    )
                                    MainTab.COLOR -> ColorClashScreen(
                                        kelvinOffset = prefs.kelvinCalibrationOffset,
                                        isProUnlocked = isProUnlocked,
                                        onRequestPro = { showPaywall = true }
                                    )
                                }
                            }
                        }
                    }
                }

                if (showPaywall) {
                    ProPaywallDialog(
                        formattedPrice = formattedPrice,
                        onUnlockClick = {
                            billingRepository.launchProPurchaseFlow(this@MainActivity)
                            showPaywall = false
                        },
                        onRestoreClick = {
                            billingRepository.restorePurchases()
                            showPaywall = false
                        },
                        onDismiss = { showPaywall = false }
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        billingRepository.disconnect()
    }
}
