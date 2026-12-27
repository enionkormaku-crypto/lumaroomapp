package com.lumaroom.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.lumaroom.meter.RoomPreset

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OnboardingScreen(
    initialPreset: RoomPreset,
    initialImperialUnits: Boolean,
    liveLux: Int,
    onFinishToMeter: (RoomPreset, Boolean) -> Unit,
    onFinishToAudit: (RoomPreset, Boolean) -> Unit
) {
    var step by remember { mutableIntStateOf(1) }
    var selectedPreset by remember { mutableStateOf(initialPreset) }
    var useImperial by remember { mutableStateOf(initialImperialUnits) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Welcome to LumaRoom", fontWeight = FontWeight.Bold) },
                actions = {
                    TextButton(onClick = { onFinishToMeter(selectedPreset, useImperial) }) {
                        Text("Skip")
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
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            Text(
                text = "Step $step of 3 · Homeowner Bulb Guide",
                style = MaterialTheme.typography.labelMedium,
                fontFamily = FontFamily.Monospace,
                color = MaterialTheme.colorScheme.primary
            )

            when (step) {
                1 -> {
                    Text(
                        text = "Which room are you upgrading first?",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Pick a room to calibrate target brightness and recommended LED bulb warmth.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        RoomPreset.entries.forEach { preset ->
                            val selected = preset == selectedPreset
                            OutlinedCard(
                                onClick = { selectedPreset = preset },
                                colors = CardDefaults.outlinedCardColors(
                                    containerColor = if (selected) {
                                        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)
                                    } else {
                                        MaterialTheme.colorScheme.surface
                                    }
                                ),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(
                                            text = "${preset.label} · ${preset.category.label}",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = "${preset.recommendedKelvin}K · ${preset.recommendedCri}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = "${preset.targetFcMin}–${preset.targetFcMax} fc",
                                            style = MaterialTheme.typography.labelMedium,
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = "${preset.targetLuxMin}–${preset.targetLuxMax} lx",
                                            style = MaterialTheme.typography.labelSmall,
                                            fontFamily = FontFamily.Monospace,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = useImperial,
                            onClick = { useImperial = true },
                            label = { Text("sq ft (US)") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = !useImperial,
                            onClick = { useImperial = false },
                            label = { Text("m² (Metric)") },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Button(
                        onClick = { step = 2 },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                    ) {
                        Text("Next: Sensor Tip")
                    }
                }

                2 -> {
                    Text(
                        text = "Hold your phone flat at table or counter height",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold
                    )

                    OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Icon(Icons.Outlined.LightMode, contentDescription = null)
                                Column {
                                    Text(
                                        text = "Live Reading: $liveLux lx",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    Text(
                                        text = "Keep the top screen sensor facing the ceiling without casting a shadow.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            HorizontalDivider()

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Icon(Icons.Outlined.VerifiedUser, contentDescription = null)
                                Text(
                                    text = "100% offline on-device photometer. Zero ads, no login, and no cloud uploads.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedButton(
                            onClick = { step = 1 },
                            modifier = Modifier
                                .weight(1f)
                                .height(50.dp)
                        ) {
                            Text("Back")
                        }
                        Button(
                            onClick = { step = 3 },
                            modifier = Modifier
                                .weight(2f)
                                .height(50.dp)
                        ) {
                            Text("Next: Bulb Sizing")
                        }
                    }
                }

                else -> {
                    Text(
                        text = "Ready to size bulbs for your ${selectedPreset.label.lowercase()}",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Walk 4 corners plus the center of the room (~45 seconds). LumaRoom calculates your room uniformity, highlights your darkest corner, and tells you how many ${selectedPreset.recommendedKelvin}K lumens to add.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    OutlinedCard(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "Free Forever",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Live meter, Day/Noon/Evening/Night targets, Deviation Alerts, and your first complete 5-point room audit.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = "LumaRoom Pro (One-Time Unlock)",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Exact LED bulb shopping lists, annual electricity savings, unlimited rooms, PDF specs, and Color-Clash / LED flicker diagnostics.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Button(
                        onClick = { onFinishToAudit(selectedPreset, useImperial) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(54.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.CenterFocusWeak,
                            contentDescription = null,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Start ${selectedPreset.label} Audit")
                    }

                    OutlinedButton(
                        onClick = { onFinishToMeter(selectedPreset, useImperial) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        Text("Explore Live Meter First")
                    }
                }
            }
        }
    }
}
