package com.lumaroom.meter

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class LuxAlertSettings(
    val visualEnabled: Boolean = true,
    val audioEnabled: Boolean = false,
    val thresholdPct: Int = 25,
    val cooldownSeconds: Int = 8
)

data class LiveMeterUiState(
    val currentLux: Int = 0,
    val minLux: Int = 0,
    val avgLux: Int = 0,
    val maxLux: Int = 0,
    val selectedPreset: RoomPreset = RoomPreset.HOME_OFFICE,
    val selectedTimeOfDay: TimeOfDay = TimeOfDay.fromHour(Calendar.getInstance().get(Calendar.HOUR_OF_DAY)),
    val selectedTaskPreset: TaskIlluminancePreset? = null,
    val calibrationMultiplier: Float = 1.0f,
    val hasLightSensor: Boolean = true,
    val isSteady: Boolean = true,
    val isProUnlocked: Boolean = false,
    val alertSettings: LuxAlertSettings = LuxAlertSettings(),
    val alertSilencedForCurrentBreach: Boolean = false
) {
    val effectiveMinLux: Int
        get() = selectedTaskPreset?.targetLuxMin ?: selectedPreset.effectiveLuxMin(selectedTimeOfDay)
    val effectiveMaxLux: Int
        get() = selectedTaskPreset?.targetLuxMax ?: selectedPreset.effectiveLuxMax(selectedTimeOfDay)
    val effectiveFcMin: Int
        get() = selectedTaskPreset?.targetFcMin ?: selectedPreset.effectiveFcMin(selectedTimeOfDay)
    val effectiveFcMax: Int
        get() = selectedTaskPreset?.targetFcMax ?: selectedPreset.effectiveFcMax(selectedTimeOfDay)
    val effectiveKelvin: Int
        get() = selectedTaskPreset?.recommendedKelvin ?: selectedPreset.effectiveKelvin(selectedTimeOfDay)
    val effectiveCri: String
        get() = selectedTaskPreset?.recommendedCri ?: selectedPreset.recommendedCri
    val effectiveTargetLabel: String
        get() = selectedTaskPreset?.label ?: selectedPreset.label
    val effectiveTargetCategory: String
        get() = if (selectedTaskPreset != null) "Task Preset" else selectedPreset.category.label
    val effectiveGuidance: String
        get() = selectedTaskPreset?.guidance ?: selectedPreset.specialtyTip

    val verdict: LightingVerdict
        get() = when {
            currentLux < effectiveMinLux -> LightingVerdict.TOO_DIM
            currentLux > effectiveMaxLux -> LightingVerdict.TOO_BRIGHT
            else -> LightingVerdict.OPTIMAL
        }

    val percentDelta: Int
        get() = when (verdict) {
            LightingVerdict.TOO_DIM ->
                if (effectiveMinLux > 0) -(((effectiveMinLux - currentLux).toFloat() / effectiveMinLux) * 100f).roundToInt() else 0
            LightingVerdict.TOO_BRIGHT ->
                if (effectiveMaxLux > 0) (((currentLux - effectiveMaxLux).toFloat() / effectiveMaxLux) * 100f).roundToInt() else 0
            LightingVerdict.OPTIMAL -> 0
        }

    val isSignificantDeviation: Boolean
        get() = verdict != LightingVerdict.OPTIMAL && abs(percentDelta) >= alertSettings.thresholdPct

    val luxOffTarget: Int
        get() = when (verdict) {
            LightingVerdict.TOO_DIM -> (effectiveMinLux - currentLux).coerceAtLeast(0)
            LightingVerdict.TOO_BRIGHT -> (currentLux - effectiveMaxLux).coerceAtLeast(0)
            LightingVerdict.OPTIMAL -> 0
        }

    val isVisualAlertActive: Boolean
        get() = alertSettings.visualEnabled && isSignificantDeviation && !alertSilencedForCurrentBreach

    val isAudioAlertActive: Boolean
        get() = alertSettings.audioEnabled && isSignificantDeviation && !alertSilencedForCurrentBreach
}

class LiveMeterViewModel(
    private val repository: LuxSensorRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(
        LiveMeterUiState(hasLightSensor = repository.hasLightSensor)
    )
    val uiState: StateFlow<LiveMeterUiState> = _uiState.asStateFlow()

    private var sampleSum = 0L
    private var sampleCount = 0
    private var sessionMin = Int.MAX_VALUE
    private var sessionMax = Int.MIN_VALUE
    private val recentWindow = ArrayDeque<Int>(6)

    init {
        if (repository.hasLightSensor) {
            observeLightSensor()
        }
    }

    private fun observeLightSensor() {
        viewModelScope.launch {
            repository.observeLux().collect { rawSmoothed ->
                val multiplier = _uiState.value.calibrationMultiplier
                val calibrated = (rawSmoothed * multiplier).roundToInt().coerceAtLeast(0)

                sessionMin = min(sessionMin, calibrated)
                sessionMax = max(sessionMax, calibrated)
                sampleSum += calibrated
                sampleCount += 1

                if (recentWindow.size >= 6) recentWindow.removeFirst()
                recentWindow.addLast(calibrated)
                val steady = if (recentWindow.size >= 4) {
                    val spread = recentWindow.max() - recentWindow.min()
                    spread <= max(12, (calibrated * 0.08f).roundToInt())
                } else {
                    true
                }

                _uiState.update { state ->
                    val next = state.copy(
                        currentLux = calibrated,
                        minLux = if (sessionMin == Int.MAX_VALUE) calibrated else sessionMin,
                        maxLux = if (sessionMax == Int.MIN_VALUE) calibrated else sessionMax,
                        avgLux = (sampleSum / sampleCount).toInt(),
                        isSteady = steady
                    )
                    if (!next.isSignificantDeviation && next.alertSilencedForCurrentBreach) {
                        next.copy(alertSilencedForCurrentBreach = false)
                    } else {
                        next
                    }
                }
            }
        }
    }

    fun selectPreset(preset: RoomPreset) {
        _uiState.update {
            it.copy(
                selectedPreset = preset,
                selectedTaskPreset = null,
                alertSilencedForCurrentBreach = false
            )
        }
    }

    fun selectTimeOfDay(timeOfDay: TimeOfDay) {
        _uiState.update {
            it.copy(
                selectedTimeOfDay = timeOfDay,
                selectedTaskPreset = null,
                alertSilencedForCurrentBreach = false
            )
        }
    }

    fun selectTaskPreset(task: TaskIlluminancePreset?) {
        _uiState.update { state ->
            val nextTask = if (state.selectedTaskPreset == task) null else task
            state.copy(
                selectedTaskPreset = nextTask,
                alertSilencedForCurrentBreach = false
            )
        }
    }

    fun toggleVisualAlert() {
        _uiState.update {
            it.copy(
                alertSettings = it.alertSettings.copy(visualEnabled = !it.alertSettings.visualEnabled),
                alertSilencedForCurrentBreach = false
            )
        }
    }

    fun toggleAudioAlert() {
        _uiState.update {
            it.copy(
                alertSettings = it.alertSettings.copy(audioEnabled = !it.alertSettings.audioEnabled),
                alertSilencedForCurrentBreach = false
            )
        }
    }

    fun setAlertThresholdPct(thresholdPct: Int) {
        _uiState.update {
            it.copy(
                alertSettings = it.alertSettings.copy(thresholdPct = thresholdPct.coerceIn(10, 75)),
                alertSilencedForCurrentBreach = false
            )
        }
    }

    fun setAlertCooldownSeconds(seconds: Int) {
        _uiState.update {
            it.copy(alertSettings = it.alertSettings.copy(cooldownSeconds = seconds.coerceAtLeast(0)))
        }
    }

    fun silenceCurrentAlert() {
        _uiState.update { it.copy(alertSilencedForCurrentBreach = true) }
    }

    fun updateCalibration(multiplier: Float) {
        _uiState.update { it.copy(calibrationMultiplier = multiplier.coerceIn(0.5f, 1.5f)) }
    }

    fun resetStats() {
        val current = _uiState.value.currentLux
        sampleSum = current.toLong()
        sampleCount = 1
        sessionMin = current
        sessionMax = current
        recentWindow.clear()
        _uiState.update {
            it.copy(minLux = current, avgLux = current, maxLux = current)
        }
    }

    class Factory(private val repository: LuxSensorRepository) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            LiveMeterViewModel(repository) as T
    }
}
