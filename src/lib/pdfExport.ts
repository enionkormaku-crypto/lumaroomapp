import { jsPDF } from 'jspdf';
import {
  calculateRoomAudit,
  getEffectiveRoomPreset,
  SQFT_PER_SQM,
  TIME_OF_DAY_PROFILES,
} from './photometry';
import { SolarSchedule } from './solar';
import { AreaUnit, ElectricityTariffSettings, SavedRoomAudit } from '../types/lighting';

export function exportAuditToPdf(
  room: SavedRoomAudit,
  areaUnit: AreaUnit,
  solarSchedule?: SolarSchedule,
  tariff?: ElectricityTariffSettings
): void {
  const effectiveTariff: ElectricityTariffSettings = tariff ?? {
    ratePerKwh: 0.16,
    hoursPerDay: 4,
    currencySymbol: '$',
  };
  const slotId = room.timeOfDay ?? 'day';
  const preset = getEffectiveRoomPreset(room.presetId, slotId, solarSchedule);
  const timeProfile = TIME_OF_DAY_PROFILES[slotId];
  const windowLabel = solarSchedule?.windows[slotId].label ?? timeProfile.windowLabel;
  const analysis = calculateRoomAudit(
    room.spots,
    room.areaSqMeters,
    preset,
    room.measuredKelvin,
    effectiveTariff
  );

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // Top Header Bar
  doc.setFillColor(17, 22, 29);
  doc.rect(0, 0, pageWidth, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('LumaRoom', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text('Room Lighting Audit & LED Bulb Specification', margin, 22);

  const dateStr = new Date(room.updatedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  doc.text(dateStr, pageWidth - margin, 14, { align: 'right' });

  const areaLabel =
    areaUnit === 'sqft'
      ? `${Math.round(room.areaSqMeters * SQFT_PER_SQM)} sq ft (${room.areaSqMeters.toFixed(1)} m²)`
      : `${room.areaSqMeters.toFixed(1)} m² (${Math.round(room.areaSqMeters * SQFT_PER_SQM)} sq ft)`;
  doc.text(
    `${preset.label} · ${timeProfile.label} (${windowLabel}) · ${areaLabel}`,
    pageWidth - margin,
    22,
    { align: 'right' }
  );

  // Room Title & Verdict Box
  let y = 44;
  doc.setTextColor(17, 22, 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(room.name, margin, y);

  y += 7;
  doc.setFillColor(
    analysis.status === 'Optimal' ? 236 : analysis.status === 'Too Dim' ? 255 : 254,
    analysis.status === 'Optimal' ? 253 : analysis.status === 'Too Dim' ? 251 : 242,
    analysis.status === 'Optimal' ? 245 : analysis.status === 'Too Dim' ? 235 : 242
  );
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 26, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(
    analysis.status === 'Optimal' ? 6 : analysis.status === 'Too Dim' ? 180 : 185,
    analysis.status === 'Optimal' ? 95 : analysis.status === 'Too Dim' ? 83 : 28,
    analysis.status === 'Optimal' ? 70 : analysis.status === 'Too Dim' ? 9 : 28
  );
  const deltaText =
    analysis.status === 'Optimal'
      ? 'Within Standard Range'
      : analysis.status === 'Too Dim'
        ? `${Math.abs(analysis.percentDelta)}% below target`
        : `${analysis.percentDelta}% above target`;
  doc.text(`Verdict: ${analysis.status} (${deltaText})`, margin + 5, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const verdictLines = doc.splitTextToSize(analysis.plainEnglishVerdict, contentWidth - 10);
  doc.text(verdictLines, margin + 5, y + 15);

  // 4 KPI Summary Strip
  y += 34;
  const colW = contentWidth / 4;
  const uniformityRgb: [number, number, number] =
    analysis.uniformityGrade === 'Even Distribution'
      ? [5, 150, 105]
      : analysis.uniformityGrade === 'Moderate Contrast'
        ? [180, 83, 9]
        : [185, 28, 28];

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    subColor?: [number, number, number];
  }> = [
    {
      label: 'AVG ILLUMINANCE',
      value: `${analysis.averageLux} lx (${Math.round(analysis.averageLux / 10.7639)} fc)`,
      sub: `Target: ${preset.targetFcMin}-${preset.targetFcMax} fc (${preset.targetLuxMin}-${preset.targetLuxMax} lx)`,
    },
    {
      label: 'USEFUL LUMENS',
      value: `${analysis.estimatedUsefulLumens.toLocaleString()} lm`,
      sub: `Gap: ${analysis.lumenGap > 0 ? '+' + analysis.lumenGap.toLocaleString() + ' lm' : '0 lm'}`,
    },
    {
      label: 'COLOR TEMP',
      value: `${room.measuredKelvin.toLocaleString()} K`,
      sub: `Rec: ${preset.recommendedKelvin}K · ${preset.recommendedCri}`,
    },
    {
      label: 'UNIFORMITY (U0)',
      value: `${analysis.uniformityRatio.toFixed(2)} (${Math.round(analysis.uniformityRatio * 100)}%)`,
      sub: analysis.uniformityGrade,
      subColor: uniformityRgb,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * colW;
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, colW - 3, 22, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, y + 6);

    doc.setFontSize(11);
    doc.setTextColor(17, 22, 29);
    doc.text(kpi.value, x + 3.5, y + 13.5);

    doc.setFont('helvetica', kpi.subColor ? 'bold' : 'normal');
    doc.setFontSize(7.2);
    const [sr, sg, sb] = kpi.subColor ?? [100, 116, 139];
    doc.setTextColor(sr, sg, sb);
    doc.text(kpi.sub, x + 3.5, y + 19);
  });

  // 5-Point Floorplan Vector Map
  y += 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 22, 29);
  doc.text('5-Point Spatial Lux Map & Uniformity', margin, y);

  y += 4;
  const mapW = 86;
  const mapH = 50;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, mapW, mapH, 2, 2, 'FD');

  room.spots.forEach((spot) => {
    const cx = margin + (spot.xPercent / 100) * mapW;
    const cy = y + (spot.yPercent / 100) * mapH;
    const isDim = spot.lux < preset.targetLuxMin;
    const isBright = spot.lux > preset.targetLuxMax;
    const isDarkestCorner = spot.id === analysis.darkestCorner.cornerId;

    if (isDarkestCorner) {
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(0.5);
      doc.circle(cx, cy, 6.2, 'S');
      doc.setLineWidth(0.2);
    }

    if (isDim) doc.setFillColor(217, 119, 6);
    else if (isBright) doc.setFillColor(220, 38, 38);
    else doc.setFillColor(5, 150, 105);

    doc.circle(cx, cy, 4.3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(String(spot.id), cx, cy + 1, { align: 'center' });

    doc.setTextColor(17, 22, 29);
    doc.setFontSize(7.8);
    doc.text(`${spot.lux} lx`, cx, cy + 9, { align: 'center' });
  });

  // Right side of map: Spot table
  const rightX = margin + mapW + 8;
  const rightW = contentWidth - mapW - 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 22, 29);
  doc.text('Recorded Readings', rightX, y + 5);

  room.spots.forEach((spot, i) => {
    const rowY = y + 12 + i * 7.2;
    const isDarkestCorner = spot.id === analysis.darkestCorner.cornerId;
    doc.setFont('helvetica', isDarkestCorner ? 'bold' : 'normal');
    doc.setFontSize(8.3);
    if (isDarkestCorner) doc.setTextColor(180, 83, 9);
    else doc.setTextColor(71, 85, 105);
    const spotLabel = isDarkestCorner
      ? `${spot.id}. ${spot.label} (Darkest)`
      : `${spot.id}. ${spot.label}`;
    doc.text(spotLabel, rightX, rowY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(17, 22, 29);
    doc.text(`${spot.lux} lx`, rightX + rightW, rowY, { align: 'right' });
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Range: ${analysis.minLux}-${analysis.maxLux} lx · U0 = ${analysis.uniformityRatio.toFixed(2)} (${analysis.uniformityGrade})`,
    rightX,
    y + mapH - 1.5
  );

  // Darkest-Corner Recommendation Callout Card (full width, dynamic height)
  y += mapH + 6;
  const cornerNeedsLamp = analysis.darkestCorner.recommendedLampLumens > 0;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const cornerRecLines = doc.splitTextToSize(
    analysis.darkestCorner.recommendation,
    contentWidth - 10
  );
  const calloutH = 14 + cornerRecLines.length * 4.2;

  if (cornerNeedsLamp) {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
  }
  doc.roundedRect(margin, y, contentWidth, calloutH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(cornerNeedsLamp ? 180 : 71, cornerNeedsLamp ? 83 : 85, cornerNeedsLamp ? 9 : 105);
  doc.text('DARKEST-CORNER RECOMMENDATION', margin + 5, y + 5.5);

  doc.setFontSize(9.5);
  doc.setTextColor(17, 22, 29);
  doc.text(analysis.darkestCorner.headline, margin + 5, y + 10.5);

  if (cornerNeedsLamp) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9);
    doc.text(
      `Corner fixture: ~${analysis.darkestCorner.recommendedLampLumens} lm`,
      pageWidth - margin - 5,
      y + 5.5,
      { align: 'right' }
    );
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(cornerRecLines, margin + 5, y + 15.5);

  // Bulb Shopping List Section
  y += calloutH + 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 22, 29);
  doc.text('LED Bulb Shopping Plan', margin, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    analysis.lumenGap > 0
      ? `Recommended addition: ~${analysis.lumenGap.toLocaleString()} lumens at ${preset.recommendedKelvinLabel} (choose one option below)`
      : `No additional bulbs needed — current illumination meets ${preset.label} standards.`,
    margin,
    y
  );

  y += 6;
  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('LED Option', margin + 3, y + 5.5);
  doc.text('Qty Needed', margin + 80, y + 5.5);
  doc.text('Output', margin + 108, y + 5.5);
  doc.text('Power', margin + 132, y + 5.5);
  doc.text('Est. Bill (Mo / Yr)', pageWidth - margin - 3, y + 5.5, { align: 'right' });

  y += 8;
  const sym = effectiveTariff.currencySymbol;
  analysis.bulbOptions.forEach((opt, idx) => {
    const rowY = y + idx * 8.2;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, rowY, contentWidth, 8.2, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 22, 29);
    doc.text(opt.name, margin + 3, rowY + 5.6);
    doc.setFont('helvetica', 'bold');
    doc.text(opt.countNeeded > 0 ? `${opt.countNeeded} ${opt.unitLabel}` : '0 needed', margin + 80, rowY + 5.6);
    doc.setFont('helvetica', 'normal');
    doc.text(`${opt.totalLumens.toLocaleString()} lm`, margin + 108, rowY + 5.6);
    doc.text(`${opt.totalWatts} W`, margin + 132, rowY + 5.6);
    doc.text(
      `${sym}${opt.monthlyCost.toFixed(2)}/mo · ${sym}${opt.annualCostUsd.toFixed(2)}/yr`,
      pageWidth - margin - 3,
      rowY + 5.6,
      { align: 'right' }
    );
  });

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 12;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 4, pageWidth - margin, footerY - 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text('Audited with LumaRoom · IES / EN 12464-1 Uniformity Ratio (U0 = Emin / Eavg)', margin, footerY);
  doc.text(
    `Tariff: ${effectiveTariff.hoursPerDay} hrs/day at ${sym}${effectiveTariff.ratePerKwh.toFixed(2)}/kWh`,
    pageWidth - margin,
    footerY,
    { align: 'right' }
  );

  const safeSlug = room.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room';
  doc.save(`lumaroom-audit-${safeSlug}.pdf`);
}
